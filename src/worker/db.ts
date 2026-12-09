import { SEED_LOTS } from '../data/plan.ts';
import { NOTE_MAX, canEditPrice, canTransition, isValidPrice, noteRequired } from '../shared/transitions.ts';
import type {
  AdminLot,
  AdminState,
  AuditAction,
  AuditEntry,
  Enquiry,
  LotStatus,
  PublicLot,
  PublicState,
  SessionUser,
} from '../shared/types.ts';

interface LotRow {
  id: string;
  block: string;
  number: number;
  area_m2: number;
  price_usd: number;
  status: LotStatus;
  note: string;
  version: number;
  updated_at: string;
  updated_by_name: string | null;
}

const LOT_SELECT = `SELECT l.id, l.block, l.number, l.area_m2, l.price_usd, l.status, l.note, l.version, l.updated_at,
  u.name AS updated_by_name FROM lots l LEFT JOIN users u ON u.id = l.updated_by`;

/** Every audited change adds one row, so the newest row's id is the version of the whole data set. */
const VERSION_SELECT = 'SELECT COALESCE(MAX(id), 0) AS version FROM audit_log';

function toAdminLot(row: LotRow): AdminLot {
  return {
    id: row.id,
    block: row.block,
    number: row.number,
    areaM2: row.area_m2,
    priceUsd: row.price_usd,
    status: row.status,
    note: row.note,
    version: row.version,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by_name,
  };
}

/** The public shape: no note, no author, and no price once a lot is sold. */
export function toPublicLot(lot: AdminLot): PublicLot {
  return {
    id: lot.id,
    block: lot.block,
    number: lot.number,
    areaM2: lot.areaM2,
    priceUsd: lot.status === 'sold' ? null : lot.priceUsd,
    status: lot.status,
  };
}

export async function dataVersion(db: D1Database): Promise<number> {
  const row = await db.prepare(VERSION_SELECT).first<{ version: number }>();
  return row?.version ?? 0;
}

/** What the sales desk polls on: the data version and the newest enquiry. */
export async function deskStamp(db: D1Database): Promise<string> {
  const row = await db
    .prepare('SELECT (SELECT COALESCE(MAX(id), 0) FROM audit_log) AS version, (SELECT COALESCE(MAX(id), 0) FROM enquiries) AS enquiry')
    .first<{ version: number; enquiry: number }>();
  return `${row?.version ?? 0}-${row?.enquiry ?? 0}`;
}

async function lotsAndVersion(db: D1Database): Promise<{ lots: AdminLot[]; version: number }> {
  const [lots, version] = await db.batch<LotRow | { version: number }>([
    db.prepare(`${LOT_SELECT} ORDER BY l.block, l.number`),
    db.prepare(VERSION_SELECT),
  ]);
  return {
    lots: ((lots?.results ?? []) as LotRow[]).map(toAdminLot),
    version: ((version?.results ?? [])[0] as { version: number } | undefined)?.version ?? 0,
  };
}

export async function publicState(db: D1Database): Promise<PublicState> {
  const { lots, version } = await lotsAndVersion(db);
  return { version, lots: lots.map(toPublicLot) };
}

export async function adminState(db: D1Database, user: SessionUser): Promise<AdminState> {
  const [{ lots, version }, audit, enquiries] = await Promise.all([lotsAndVersion(db), auditEntries(db, 100), listEnquiries(db, 50)]);
  return { version, user, lots, audit, enquiries };
}

async function getLot(db: D1Database, id: string): Promise<AdminLot | null> {
  const row = await db.prepare(`${LOT_SELECT} WHERE l.id = ?1`).bind(id).first<LotRow>();
  return row ? toAdminLot(row) : null;
}

export type ChangeResult =
  | { ok: true; lot: AdminLot }
  | { ok: false; code: 'not_found' | 'forbidden' | 'note_required' | 'invalid' }
  | { ok: false; code: 'conflict'; current: AdminLot };

function auditInsert(db: D1Database, user: SessionUser, at: string, lotId: string, action: AuditAction, from: string, to: string, note: string, changeId: string): D1PreparedStatement {
  // The row is written only if the UPDATE before it, in the same batch, was the one that set this change_id.
  return db
    .prepare(
      `INSERT INTO audit_log (at, user_id, user_name, lot_id, action, from_value, to_value, note)
       SELECT ?1, ?2, ?3, id, ?4, ?5, ?6, ?7 FROM lots WHERE id = ?8 AND change_id = ?9`,
    )
    .bind(at, user.id, user.name, action, from, to, note, lotId, changeId);
}

/**
 * Moves a lot to another status. The rules are checked against the lot as it is now; the write itself matches only
 * the version the caller read, so two agents who reserve the same lot at once get one success and one 409.
 * The UPDATE and its audit row are one D1 batch, which is one transaction.
 */
export async function changeStatus(
  db: D1Database,
  user: SessionUser,
  lotId: string,
  to: LotStatus,
  expectedVersion: number,
  note: string,
  now: Date,
): Promise<ChangeResult> {
  const lot = await getLot(db, lotId);
  if (!lot) return { ok: false, code: 'not_found' };
  if (note.length > NOTE_MAX) return { ok: false, code: 'invalid' };
  if (lot.status === to || !canTransition(user.role, lot.status, to)) {
    return lot.version === expectedVersion ? { ok: false, code: 'forbidden' } : { ok: false, code: 'conflict', current: lot };
  }
  if (noteRequired(lot.status, to) && note.trim() === '') return { ok: false, code: 'note_required' };

  const at = now.toISOString();
  const changeId = crypto.randomUUID();
  const [update] = await db.batch([
    db
      .prepare(
        `UPDATE lots SET status = ?1, note = ?2, version = version + 1, change_id = ?3, updated_at = ?4, updated_by = ?5
         WHERE id = ?6 AND version = ?7 AND status = ?8`,
      )
      .bind(to, note.trim(), changeId, at, user.id, lotId, expectedVersion, lot.status),
    auditInsert(db, user, at, lotId, 'status', lot.status, to, note.trim(), changeId),
  ]);
  const after = (await getLot(db, lotId)) as AdminLot;
  if ((update?.meta.changes ?? 0) !== 1) return { ok: false, code: 'conflict', current: after };
  return { ok: true, lot: after };
}

export async function changePrice(
  db: D1Database,
  user: SessionUser,
  lotId: string,
  priceUsd: unknown,
  expectedVersion: number,
  now: Date,
): Promise<ChangeResult> {
  if (!canEditPrice(user.role)) return { ok: false, code: 'forbidden' };
  if (!isValidPrice(priceUsd)) return { ok: false, code: 'invalid' };
  const lot = await getLot(db, lotId);
  if (!lot) return { ok: false, code: 'not_found' };
  if (lot.priceUsd === priceUsd) return { ok: false, code: 'invalid' };

  const at = now.toISOString();
  const changeId = crypto.randomUUID();
  const [update] = await db.batch([
    db
      .prepare(
        `UPDATE lots SET price_usd = ?1, version = version + 1, change_id = ?2, updated_at = ?3, updated_by = ?4
         WHERE id = ?5 AND version = ?6`,
      )
      .bind(priceUsd, changeId, at, user.id, lotId, expectedVersion),
    auditInsert(db, user, at, lotId, 'price', String(lot.priceUsd), String(priceUsd), '', changeId),
  ]);
  const after = (await getLot(db, lotId)) as AdminLot;
  if ((update?.meta.changes ?? 0) !== 1) return { ok: false, code: 'conflict', current: after };
  return { ok: true, lot: after };
}

interface AuditRow {
  id: number;
  at: string;
  user_name: string;
  lot_id: string;
  action: AuditAction;
  from_value: string;
  to_value: string;
  note: string;
}

export async function auditEntries(db: D1Database, limit: number): Promise<AuditEntry[]> {
  const { results } = await db
    .prepare('SELECT id, at, user_name, lot_id, action, from_value, to_value, note FROM audit_log ORDER BY id DESC LIMIT ?1')
    .bind(limit)
    .all<AuditRow>();
  return results.map((r) => ({
    id: r.id,
    at: r.at,
    userName: r.user_name,
    lotId: r.lot_id,
    action: r.action,
    from: r.from_value,
    to: r.to_value,
    note: r.note,
  }));
}

export async function listEnquiries(db: D1Database, limit: number): Promise<Enquiry[]> {
  const { results } = await db
    .prepare('SELECT id, at, lot_id, name, contact, message FROM enquiries ORDER BY id DESC LIMIT ?1')
    .bind(limit)
    .all<{ id: number; at: string; lot_id: string | null; name: string; contact: string; message: string }>();
  return results.map((r) => ({ id: r.id, at: r.at, lotId: r.lot_id, name: r.name, contact: r.contact, message: r.message }));
}

export interface EnquiryInput {
  name: string;
  contact: string;
  lotId: string | null;
  message: string;
  lang: string;
}

/** Returns the fields that failed, by name; an empty list means the enquiry was stored. */
export async function addEnquiry(db: D1Database, input: EnquiryInput, now: Date): Promise<string[]> {
  const bad: string[] = [];
  const name = input.name.trim();
  const contact = input.contact.trim();
  const message = input.message.trim();
  if (name.length < 1 || name.length > 80) bad.push('name');
  if (contact.length < 3 || contact.length > 120) bad.push('contact');
  if (message.length > 1000) bad.push('message');
  let lotId: string | null = null;
  if (input.lotId) {
    const lot = await db.prepare('SELECT id FROM lots WHERE id = ?1').bind(input.lotId).first<{ id: string }>();
    if (lot) lotId = lot.id;
    else bad.push('lot');
  }
  if (bad.length > 0) return bad;
  await db
    .prepare('INSERT INTO enquiries (at, lot_id, name, contact, message, lang) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
    .bind(now.toISOString(), lotId, name, contact, message, input.lang === 'es' ? 'es' : 'en')
    .run();
  return [];
}

/** Counts one more event under `key` in a fixed window and says how many the window now holds. */
export async function hit(db: D1Database, key: string, windowSeconds: number, now: Date): Promise<number> {
  const t = Math.floor(now.getTime() / 1000);
  const row = await db
    .prepare(
      `INSERT INTO rate_limits (key, count, window_start) VALUES (?1, 1, ?2)
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN rate_limits.window_start <= ?2 - ?3 THEN 1 ELSE rate_limits.count + 1 END,
         window_start = CASE WHEN rate_limits.window_start <= ?2 - ?3 THEN ?2 ELSE rate_limits.window_start END
       RETURNING count`,
    )
    .bind(key, t, windowSeconds)
    .first<{ count: number }>();
  return row?.count ?? 1;
}

export async function clearHits(db: D1Database, key: string): Promise<void> {
  await db.prepare('DELETE FROM rate_limits WHERE key = ?1').bind(key).run();
}

/** Housekeeping done at each sign-in: sessions past their time and counters whose window is long over. */
export async function purgeExpired(db: D1Database, now: Date): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at <= ?1').bind(now.toISOString()),
    db.prepare('DELETE FROM rate_limits WHERE window_start < ?1').bind(Math.floor(now.getTime() / 1000) - 86_400),
  ]);
}

/**
 * The daily reset of the demonstration: every lot back to its seed price and status, each change written to the
 * audit log as the system's; enquiries, sessions and counters emptied. The audit log itself is never emptied.
 * Returns how many lots it put back.
 */
export async function resetDemo(db: D1Database, now: Date): Promise<number> {
  const { results } = await db.prepare('SELECT id, price_usd, status FROM lots').all<{ id: string; price_usd: number; status: LotStatus }>();
  const current = new Map(results.map((r) => [r.id, r]));
  const at = now.toISOString();
  const statements: D1PreparedStatement[] = [];
  let changed = 0;
  for (const seed of SEED_LOTS) {
    const row = current.get(seed.id);
    if (!row || (row.status === seed.status && row.price_usd === seed.priceUsd)) continue;
    changed++;
    statements.push(
      db
        .prepare(
          `UPDATE lots SET status = ?1, price_usd = ?2, note = '', version = version + 1, change_id = '', updated_at = ?3,
           updated_by = NULL WHERE id = ?4`,
        )
        .bind(seed.status, seed.priceUsd, at, seed.id),
      db
        .prepare(
          `INSERT INTO audit_log (at, user_id, user_name, lot_id, action, from_value, to_value, note)
           VALUES (?1, NULL, 'system', ?2, 'reset', ?3, ?4, '')`,
        )
        .bind(at, seed.id, `${row.status} ${row.price_usd}`, `${seed.status} ${seed.priceUsd}`),
    );
  }
  statements.push(db.prepare('DELETE FROM enquiries'), db.prepare('DELETE FROM sessions'), db.prepare('DELETE FROM rate_limits'));
  await db.batch(statements);
  return changed;
}
