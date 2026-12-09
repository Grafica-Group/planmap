import type { Role, SessionUser } from '../shared/types.ts';

/**
 * Sign-in with no secret to keep: a password is stored as a PBKDF2 hash with its own salt, and a session is a random
 * token whose SHA-256 is the only thing written to D1. A copy of the database opens no session.
 */

/** Measured working on the deployed free plan (about 0.3 s a sign-in). A higher count was not measured there. */
export const PBKDF2_ITERATIONS = 100_000;
export const SESSION_HOURS = 12;

const encoder = new TextEncoder();

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function pbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password: string, salt?: Uint8Array): Promise<string> {
  const s = salt ?? crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, s, PBKDF2_ITERATIONS);
  return `pbkdf2-sha256$${PBKDF2_ITERATIONS}$${toBase64(s)}$${toBase64(hash)}`;
}

/** Compares every byte whatever the first difference, so the time taken says nothing about where it was. */
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= (a[i] as number) ^ (b[i] as number);
  return diff === 0;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2-sha256') return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > PBKDF2_ITERATIONS) return false;
  try {
    const expected = fromBase64(parts[3] as string);
    const actual = await pbkdf2(password, fromBase64(parts[2] as string), iterations);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** `__Host-` binds the cookie to this host over HTTPS; plain HTTP exists only on a developer's own machine. */
export function cookieName(url: URL): string {
  return url.protocol === 'https:' ? '__Host-pm_session' : 'pm_session';
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('Cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}

export function sessionCookie(url: URL, token: string, maxAgeSeconds: number): string {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${cookieName(url)}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSeconds}${secure}`;
}

interface UserRow {
  id: number;
  username: string;
  name: string;
  role: Role;
  password_hash: string;
}

/** A hash of nothing anyone knows: verifying against it costs the same as a real one, so a missing user is not faster. */
const DUMMY_HASH = `pbkdf2-sha256$${PBKDF2_ITERATIONS}$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=`;

export async function checkCredentials(db: D1Database, username: string, password: string): Promise<SessionUser | null> {
  const row = await db
    .prepare('SELECT id, username, name, role, password_hash FROM users WHERE username = ?1')
    .bind(username)
    .first<UserRow>();
  const ok = await verifyPassword(password, row?.password_hash ?? DUMMY_HASH);
  if (!row || !ok) return null;
  return { id: row.id, username: row.username, name: row.name, role: row.role };
}

export async function createSession(db: D1Database, userId: number, now: Date): Promise<string> {
  const token = toBase64(crypto.getRandomValues(new Uint8Array(32))).replace(/[+/=]/g, (c) => (c === '+' ? '-' : c === '/' ? '_' : ''));
  const expires = new Date(now.getTime() + SESSION_HOURS * 3_600_000);
  await db
    .prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)')
    .bind(await sha256Hex(token), userId, now.toISOString(), expires.toISOString())
    .run();
  return token;
}

export async function sessionUser(db: D1Database, request: Request, now: Date): Promise<SessionUser | null> {
  const token = readCookie(request, cookieName(new URL(request.url)));
  if (!token) return null;
  const row = await db
    .prepare(
      `SELECT u.id, u.username, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?1 AND s.expires_at > ?2`,
    )
    .bind(await sha256Hex(token), now.toISOString())
    .first<SessionUser>();
  return row ?? null;
}

export async function destroySession(db: D1Database, request: Request): Promise<void> {
  const token = readCookie(request, cookieName(new URL(request.url)));
  if (!token) return;
  await db.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(await sha256Hex(token)).run();
}
