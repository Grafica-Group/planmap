import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetDemo } from '../../src/worker/db.ts';
import type { AdminLot, AdminState, PublicState } from '../../src/shared/types.ts';
import { harness, post } from './helpers.ts';
import type { Harness } from './helpers.ts';

let h: Harness;
let agent: string;
let manager: string;

beforeAll(async () => {
  h = await harness();
  agent = await h.signIn('marta');
  manager = await h.signIn('inigo');
});
afterAll(() => h.dispose());

async function lot(id: string): Promise<AdminLot> {
  const state = (await (await h.fetch('/api/admin/state', { cookie: manager })).json()) as AdminState;
  return state.lots.find((l) => l.id === id) as AdminLot;
}
/** The first seeded lot with this status, so a test does not depend on a lot's number. */
async function first(status: string, skip = 0): Promise<AdminLot> {
  const state = (await (await h.fetch('/api/admin/state', { cookie: manager })).json()) as AdminState;
  return state.lots.filter((l) => l.status === status)[skip] as AdminLot;
}

describe('public pages', () => {
  it('serves the plan in both languages with 60 lots and one h1', async () => {
    for (const [path, lang, h1] of [['/', 'en', 'Choose your lot on the plan'], ['/es/', 'es', 'Elige tu lote en el plano']] as const) {
      const response = await h.fetch(path);
      const html = await response.text();
      expect(response.status).toBe(200);
      expect(html).toContain(`<html lang="${lang}">`);
      expect(html.match(/<h1>/g)).toHaveLength(1);
      expect(html).toContain(`<h1>${h1}</h1>`);
      expect(html.match(/class="lot" id="lot-/g)).toHaveLength(60);
      expect(html.match(/<tr role="row" data-id=/g)).toHaveLength(60);
    }
  });
  it('answers a made-up path with 404, and /es with a redirect', async () => {
    expect((await h.fetch('/nope/made-up')).status).toBe(404);
    expect((await h.fetch('/es/nada')).status).toBe(404);
    expect((await h.fetch('/api/nope')).status).toBe(404);
    expect((await h.fetch('/es')).status).toBe(308);
  });
  it('marks every response noindex and sets the security headers (LA1)', async () => {
    for (const path of ['/', '/es/', '/admin/sign-in', '/nope', '/api/lots', '/api/admin/state', '/robots.txt']) {
      const response = await h.fetch(path);
      expect(response.headers.get('X-Robots-Tag'), path).toBe('noindex, nofollow');
      expect(response.headers.get('Content-Security-Policy'), path).toContain("script-src 'self'");
      expect(response.headers.get('X-Frame-Options'), path).toBe('DENY');
    }
    expect(await (await h.fetch('/')).text()).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(await (await h.fetch('/robots.txt')).text()).toBe('User-agent: *\nDisallow: /\n');
    expect(readFileSync('public/_headers', 'utf8')).toMatch(/^\/\*\n {2}X-Robots-Tag: noindex, nofollow$/m);
  });
  it('drops noindex only when SITE_INDEXABLE is "true"', async () => {
    const open = await harness({ SITE_INDEXABLE: 'true' });
    const response = await open.fetch('/');
    expect(response.headers.get('X-Robots-Tag')).toBeNull();
    expect(await response.text()).not.toContain('name="robots"');
    await open.dispose();
  });
  it('carries no em dash, en dash or guillemet in any page (DS35)', async () => {
    for (const path of ['/', '/es/', '/admin/sign-in', '/es/admin/sign-in', '/nope']) {
      expect(await (await h.fetch(path)).text(), path).not.toMatch(/[—–«»]/);
    }
  });
});

describe('the public API', () => {
  it('lists 60 lots, hides the price of a sold lot and leaks no note', async () => {
    const response = await h.fetch('/api/lots');
    const state = (await response.json()) as PublicState;
    expect(state.lots).toHaveLength(60);
    for (const l of state.lots) {
      expect(Object.keys(l).sort()).toEqual(['areaM2', 'block', 'id', 'number', 'priceUsd', 'status']);
      expect(l.priceUsd === null).toBe(l.status === 'sold');
    }
    expect(response.headers.get('ETag')).toBe(`"v${state.version}"`);
  });
  it('answers 304 to a page that holds the current version, 200 after a change', async () => {
    const etag = (await h.fetch('/api/lots')).headers.get('ETag') as string;
    expect((await h.fetch('/api/lots', { headers: { 'If-None-Match': etag } })).status).toBe(304);
    const target = await first('available');
    await h.fetch(`/api/admin/lots/${target.id}/status`, { ...post({ to: 'reserved', expectedVersion: target.version }), cookie: agent });
    const after = await h.fetch('/api/lots', { headers: { 'If-None-Match': etag } });
    expect(after.status).toBe(200);
    expect(((await after.json()) as PublicState).lots.find((l) => l.id === target.id)?.status).toBe('reserved');
  });
});

describe('the admin refuses a request without a session', () => {
  it('answers 401 on every admin API route, reads and writes', async () => {
    const before = (await lot('A-01')).version;
    expect((await h.fetch('/api/admin/state')).status).toBe(401);
    expect((await h.fetch('/api/admin/lots/A-01/status', post({ to: 'reserved', expectedVersion: 1 }))).status).toBe(401);
    expect((await h.fetch('/api/admin/lots/A-01/price', post({ priceUsd: 1000, expectedVersion: 1 }))).status).toBe(401);
    expect((await h.fetch('/api/admin/state', { cookie: 'pm_session=made-up; __Host-pm_session=made-up' })).status).toBe(401);
    expect((await lot('A-01')).version).toBe(before);
  });
  it('sends the admin page to the sign-in', async () => {
    const response = await h.fetch('/admin');
    expect(response.status).toBe(303);
    expect(response.headers.get('Location')).toBe('/admin/sign-in');
    expect((await h.fetch('/es/admin')).headers.get('Location')).toBe('/es/admin/sign-in');
  });
  it('refuses a wrong password, and locks after five failures', async () => {
    const attempt = (password: string): Promise<Response> =>
      h.fetch('/admin/sign-in', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ username: 'nobody', password }).toString() });
    for (let i = 0; i < 5; i++) expect((await attempt('wrong')).status).toBe(401);
    const locked = await attempt('wrong');
    expect(locked.status).toBe(429);
    expect(locked.headers.get('Set-Cookie')).toBeNull();
  });
  it('sets a session cookie that scripts cannot read, and ends it on sign-out', async () => {
    const response = await h.fetch('/admin/sign-in', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'username=marta&password=plano-en-vivo' });
    const set = response.headers.get('Set-Cookie') as string;
    expect(set).toMatch(/^__Host-pm_session=[\w-]{40,}; Path=\/; HttpOnly; SameSite=Strict; Max-Age=43200; Secure$/);
    const cookie = set.split(';')[0] as string;
    expect((await h.fetch('/api/admin/state', { cookie })).status).toBe(200);
    expect((await h.fetch('/admin/sign-out', { method: 'POST', cookie })).status).toBe(303);
    expect((await h.fetch('/api/admin/state', { cookie })).status).toBe(401);
  });
  it('stores only a hash of the session token', async () => {
    const token = agent.split('=')[1] as string;
    const { results } = await h.env.DB.prepare('SELECT token_hash FROM sessions').all<{ token_hash: string }>();
    expect(results.length).toBeGreaterThan(0);
    for (const row of results) expect(row.token_hash).not.toBe(token);
  });
  it('refuses a write that comes from another origin, with a valid session', async () => {
    const target = await first('available');
    const response = await h.fetch(`/api/admin/lots/${target.id}/status`, {
      ...post({ to: 'reserved', expectedVersion: target.version }),
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      cookie: agent,
    });
    expect(response.status).toBe(403);
    expect((await lot(target.id)).status).toBe('available');
  });
});

describe('changing a lot', () => {
  it('reserves a lot and writes one audit row with who, what and the note', async () => {
    const target = await first('available');
    const response = await h.fetch(`/api/admin/lots/${target.id}/status`, { ...post({ to: 'reserved', expectedVersion: target.version, note: 'Deposit ref 1042' }), cookie: agent });
    expect(response.status).toBe(200);
    const after = await lot(target.id);
    expect(after).toMatchObject({ status: 'reserved', version: target.version + 1, note: 'Deposit ref 1042', updatedBy: 'Marta Lagos' });
    const state = (await (await h.fetch('/api/admin/state', { cookie: agent })).json()) as AdminState;
    expect(state.audit[0]).toMatchObject({ lotId: target.id, action: 'status', from: 'available', to: 'reserved', userName: 'Marta Lagos', note: 'Deposit ref 1042' });
    expect(state.version).toBe(state.audit[0]?.id);
  });
  it('answers 409 to the second of two writers and writes no audit row for it', async () => {
    const target = await first('available');
    // The manager changes the price first: the lot is still available, but it is no longer the version the agent read.
    expect((await h.fetch(`/api/admin/lots/${target.id}/price`, { ...post({ priceUsd: target.priceUsd + 500, expectedVersion: target.version }), cookie: manager })).status).toBe(200);
    const before = ((await (await h.fetch('/api/admin/state', { cookie: manager })).json()) as AdminState).audit.length;
    const late = await h.fetch(`/api/admin/lots/${target.id}/status`, { ...post({ to: 'reserved', expectedVersion: target.version }), cookie: agent });
    expect(late.status).toBe(409);
    expect(((await late.json()) as { current: AdminLot }).current).toMatchObject({ status: 'available', priceUsd: target.priceUsd + 500, version: target.version + 1 });
    expect((await lot(target.id)).status).toBe('available');
    expect(((await (await h.fetch('/api/admin/state', { cookie: manager })).json()) as AdminState).audit.length).toBe(before);
  });
  it('lets exactly one of two simultaneous writers win, for a status and for a price', async () => {
    const target = await first('available');
    const audits = async (): Promise<number> => (await h.env.DB.prepare('SELECT COUNT(*) AS n FROM audit_log WHERE lot_id = ?1').bind(target.id).first<{ n: number }>())?.n ?? 0;
    const before = await audits();
    // Both requests leave together with the same version: neither has seen the other.
    const reserve = (cookie: string): Promise<Response> => h.fetch(`/api/admin/lots/${target.id}/status`, { ...post({ to: 'reserved', expectedVersion: target.version }), cookie });
    const both = await Promise.all([reserve(agent), reserve(manager)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await audits()).toBe(before + 1);
    const now = await lot(target.id);
    expect(now).toMatchObject({ status: 'reserved', version: target.version + 1 });
    const price = (usd: number): Promise<Response> => h.fetch(`/api/admin/lots/${target.id}/price`, { ...post({ priceUsd: usd, expectedVersion: now.version }), cookie: manager });
    const prices = await Promise.all([price(40_000), price(41_000)]);
    expect(prices.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await audits()).toBe(before + 2);
    expect((await lot(target.id)).version).toBe(target.version + 2);
  });
  it('refuses a price sent with a version that is no longer current', async () => {
    const target = await first('available');
    expect((await h.fetch(`/api/admin/lots/${target.id}/price`, { ...post({ priceUsd: target.priceUsd + 100, expectedVersion: target.version }), cookie: manager })).status).toBe(200);
    const late = await h.fetch(`/api/admin/lots/${target.id}/price`, { ...post({ priceUsd: target.priceUsd + 900, expectedVersion: target.version }), cookie: manager });
    expect(late.status).toBe(409);
    expect((await lot(target.id)).priceUsd).toBe(target.priceUsd + 100);
  });
  it('holds the roles: an agent cannot sell directly, undo a sale or edit a price', async () => {
    const free = await first('available');
    const sold = await first('sold');
    expect((await h.fetch(`/api/admin/lots/${free.id}/status`, { ...post({ to: 'sold', expectedVersion: free.version }), cookie: agent })).status).toBe(403);
    expect((await h.fetch(`/api/admin/lots/${sold.id}/status`, { ...post({ to: 'available', expectedVersion: sold.version, note: 'x' }), cookie: agent })).status).toBe(403);
    expect((await h.fetch(`/api/admin/lots/${free.id}/price`, { ...post({ priceUsd: 20000, expectedVersion: free.version }), cookie: agent })).status).toBe(403);
    expect((await lot(free.id)).version).toBe(free.version);
  });
  it('asks a manager for a note before a sale is undone', async () => {
    const sold = await first('sold');
    const url = `/api/admin/lots/${sold.id}/status`;
    expect((await h.fetch(url, { ...post({ to: 'available', expectedVersion: sold.version, note: '  ' }), cookie: manager })).status).toBe(422);
    expect((await h.fetch(url, { ...post({ to: 'available', expectedVersion: sold.version, note: 'Financing fell through' }), cookie: manager })).status).toBe(200);
  });
  it('refuses a malformed request', async () => {
    expect((await h.fetch('/api/admin/lots/A-01/status', { ...post({ to: 'gone', expectedVersion: 1 }), cookie: manager })).status).toBe(400);
    expect((await h.fetch('/api/admin/lots/A-01/status', { ...post({ to: 'sold' }), cookie: manager })).status).toBe(400);
    expect((await h.fetch('/api/admin/lots/Z-99/status', { ...post({ to: 'sold', expectedVersion: 1 }), cookie: manager })).status).toBe(404);
    expect((await h.fetch('/api/admin/lots/A-01/price', { ...post({ priceUsd: 12.5, expectedVersion: 1 }), cookie: manager })).status).toBe(422);
    expect((await h.fetch('/api/admin/lots/A-01/status', { method: 'POST', body: 'to=sold', cookie: manager })).status).toBe(400);
  });
  it('keeps the audit log append-only in the database itself', async () => {
    // The triggers fire per row, so the test writes a row of its own first.
    const target = await first('available');
    expect((await h.fetch(`/api/admin/lots/${target.id}/status`, { ...post({ to: 'reserved', expectedVersion: target.version }), cookie: agent })).status).toBe(200);
    const count = async (): Promise<number> => (await h.env.DB.prepare('SELECT COUNT(*) AS n FROM audit_log').first<{ n: number }>())?.n ?? 0;
    const before = await count();
    expect(before).toBeGreaterThan(0);
    await expect(h.env.DB.prepare('DELETE FROM audit_log').run()).rejects.toThrow(/append-only/);
    await expect(h.env.DB.prepare("UPDATE audit_log SET note = 'edited'").run()).rejects.toThrow(/append-only/);
    expect(await count()).toBe(before);
  });
});

describe('enquiries', () => {
  const send = (body: Record<string, string>, ip = '203.0.113.7'): Promise<Response> =>
    h.fetch('/api/enquiries', { ...post(body), headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip } });
  it('stores a valid enquiry and shows it to the desk, a phone number with spaces included (BU14)', async () => {
    expect((await send({ name: 'Test Visitor', contact: '555 0100 22', lotId: 'A-01', message: 'Is it free?', lang: 'es' })).status).toBe(201);
    const state = (await (await h.fetch('/api/admin/state', { cookie: agent })).json()) as AdminState;
    expect(state.enquiries[0]).toMatchObject({ name: 'Test Visitor', contact: '555 0100 22', lotId: 'A-01' });
  });
  it('names the fields that fail', async () => {
    const response = await send({ name: '', contact: 'x', lotId: 'Q-77', message: '' });
    expect(response.status).toBe(422);
    expect(((await response.json()) as { fields: string[] }).fields).toEqual(['name', 'contact', 'lot']);
  });
  it('answers a filled trap field like a success and stores nothing (BU13)', async () => {
    const before = ((await (await h.fetch('/api/admin/state', { cookie: agent })).json()) as AdminState).enquiries.length;
    expect((await send({ name: 'Bot', contact: 'bot contact', website: 'http://spam.example' })).status).toBe(201);
    expect(((await (await h.fetch('/api/admin/state', { cookie: agent })).json()) as AdminState).enquiries.length).toBe(before);
  });
  it('holds the limit against a burst sent all at once', async () => {
    const burst = await Promise.all(Array.from({ length: 12 }, () => send({ name: 'Burst', contact: '555 0103' }, '203.0.113.200')));
    expect(burst.filter((r) => r.status === 201)).toHaveLength(5);
    expect(burst.filter((r) => r.status === 429)).toHaveLength(7);
  });
  it('limits one connection to five an hour', async () => {
    for (let i = 0; i < 5; i++) expect((await send({ name: 'Many', contact: '555 0101' }, '203.0.113.99')).status).toBe(201);
    expect((await send({ name: 'Many', contact: '555 0101' }, '203.0.113.99')).status).toBe(429);
  });
  it('takes a plain form post, for a browser without scripts', async () => {
    const response = await h.fetch('/api/enquiries', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'CF-Connecting-IP': '203.0.113.50' }, body: 'name=No+Script&contact=555+0102&lang=es' });
    expect(response.status).toBe(303);
    expect(response.headers.get('Location')).toBe('/es/?sent=1#contact');
  });
});

describe('the daily reset of the demonstration', () => {
  it('puts every lot back, records it in the audit log, and empties enquiries and sessions', async () => {
    const changed = await resetDemo(h.env.DB, new Date());
    expect(changed).toBeGreaterThan(0);
    const state = (await (await h.fetch('/api/lots')).json()) as PublicState;
    expect(state.lots.filter((l) => l.status === 'available')).toHaveLength(29);
    const { results } = await h.env.DB.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'reset'").all<{ n: number }>();
    expect(results[0]?.n).toBe(changed);
    expect((await h.fetch('/api/admin/state', { cookie: agent })).status).toBe(401);
    expect(await resetDemo(h.env.DB, new Date())).toBe(0);
  });
});
