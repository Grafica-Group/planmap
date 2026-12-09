import { strings } from '../shared/i18n.ts';
import type { ApiError, Lang } from '../shared/types.ts';
import { isStatus } from '../shared/types.ts';
import { checkCredentials, createSession, destroySession, sessionCookie, sessionUser, sha256Hex, SESSION_HOURS } from './auth.ts';
import { addEnquiry, adminState, changePrice, changeStatus, clearHits, dataVersion, deskStamp, hit, publicState, purgeExpired, resetDemo } from './db.ts';
import type { ChangeResult } from './db.ts';
import { adminPage, signInPage } from './render/admin-page.ts';
import { mapPage, notFoundPage, POLL_MS } from './render/map-page.ts';

export interface Env {
  DB: D1Database;
  DEMO_MODE?: string;
  SITE_INDEXABLE?: string;
}

const SIGN_IN_LIMIT = 5;
const SIGN_IN_WINDOW = 15 * 60;
const ENQUIRY_LIMIT = 5;
const ENQUIRY_WINDOW = 60 * 60;

const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "form-action 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ');

function html(body: string, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
}

function fail(status: number, error: string, extra: Partial<ApiError> = {}): Response {
  return json({ error, ...extra } satisfies ApiError, status);
}

function redirect(location: string, headers: Record<string, string> = {}): Response {
  return new Response(null, { status: 303, headers: { Location: location, 'Cache-Control': 'no-store', ...headers } });
}

/** Every response leaves through here, the errors included. */
function finish(response: Response, env: Env): Response {
  const out = new Response(response.body, response);
  if (env.SITE_INDEXABLE !== 'true') out.headers.set('X-Robots-Tag', 'noindex, nofollow');
  out.headers.set('Content-Security-Policy', CSP);
  out.headers.set('X-Content-Type-Options', 'nosniff');
  out.headers.set('X-Frame-Options', 'DENY');
  out.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  out.headers.set('Permissions-Policy', 'camera=(), geolocation=(), microphone=()');
  out.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  return out;
}

/**
 * A request that changes something must come from this site's own pages. The session cookie is SameSite=Strict,
 * which already keeps it off cross-site requests; this check does not depend on the browser honouring that.
 */
function sameOrigin(request: Request, url: URL): boolean {
  const origin = request.headers.get('Origin');
  if (origin !== null) return origin === url.origin;
  return request.headers.get('Sec-Fetch-Site') === 'same-origin';
}

async function clientKey(request: Request): Promise<string> {
  return (await sha256Hex(request.headers.get('CF-Connecting-IP') ?? 'local')).slice(0, 32);
}

function changeResponse(result: ChangeResult): Response {
  if (result.ok) return json({ lot: result.lot });
  switch (result.code) {
    case 'not_found':
      return fail(404, 'not_found');
    case 'forbidden':
      return fail(403, 'forbidden');
    case 'note_required':
      return fail(422, 'note_required');
    case 'invalid':
      return fail(422, 'invalid');
    case 'conflict':
      return fail(409, 'conflict', { current: result.current });
  }
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  if (!(request.headers.get('Content-Type') ?? '').startsWith('application/json')) return null;
  try {
    const body: unknown = await request.json();
    return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

async function api(request: Request, env: Env, url: URL, now: Date): Promise<Response> {
  const path = url.pathname;
  const method = request.method;

  if (path === '/api/lots') {
    if (method !== 'GET' && method !== 'HEAD') return fail(405, 'method_not_allowed');
    // The cheap read first: a page that already holds this version gets 304 and no lot is read.
    const version = await dataVersion(env.DB);
    const etag = `"v${version}"`;
    if (request.headers.get('If-None-Match') === etag) return new Response(null, { status: 304, headers: { ETag: etag, 'Cache-Control': 'no-cache' } });
    const state = await publicState(env.DB);
    return json(state, 200, { ETag: `"v${state.version}"`, 'Cache-Control': 'no-cache' });
  }

  if (path === '/api/enquiries') {
    if (method !== 'POST') return fail(405, 'method_not_allowed');
    if (!sameOrigin(request, url)) return fail(403, 'bad_origin');
    const asForm = !(request.headers.get('Content-Type') ?? '').startsWith('application/json');
    let body: Record<string, unknown> | null;
    if (asForm) {
      try {
        body = Object.fromEntries((await request.formData()).entries());
      } catch {
        body = null;
      }
    } else {
      body = await readJson(request);
    }
    const lang: Lang = text(body?.lang) === 'es' ? 'es' : 'en';
    const back = (sent: boolean): Response => redirect(`${lang === 'es' ? '/es/' : '/'}?sent=${sent ? 1 : 0}#contact`);
    if (!body) return asForm ? back(false) : fail(400, 'bad_request');
    // The trap field: a person never sees it. A filled one is answered like a success and nothing is stored.
    if (text(body.website) !== '') return asForm ? back(true) : json({ ok: true }, 201);
    // Counted before anything is stored, in one statement, so a burst of parallel requests cannot slip under the limit.
    const key = `enquiry:${await clientKey(request)}`;
    if ((await hit(env.DB, key, ENQUIRY_WINDOW, now)) > ENQUIRY_LIMIT) return asForm ? back(false) : fail(429, 'rate_limited');
    const bad = await addEnquiry(
      env.DB,
      { name: text(body.name), contact: text(body.contact), lotId: text(body.lotId) || null, message: text(body.message), lang },
      now,
    );
    if (bad.length > 0) return asForm ? back(false) : json({ error: 'invalid', fields: bad }, 422);
    return asForm ? back(true) : json({ ok: true }, 201);
  }

  if (path.startsWith('/api/admin/')) {
    // No session, no answer: this guard stands in front of every admin route, reads included.
    const user = await sessionUser(env.DB, request, now);
    if (!user) return fail(401, 'unauthorized');

    if (path === '/api/admin/state') {
      if (method !== 'GET') return fail(405, 'method_not_allowed');
      // The desk's stamp also moves when an enquiry arrives, which the public version does not.
      const etag = `"a${await deskStamp(env.DB)}"`;
      if (request.headers.get('If-None-Match') === etag) return new Response(null, { status: 304, headers: { ETag: etag } });
      return json(await adminState(env.DB, user), 200, { ETag: etag });
    }

    const match = /^\/api\/admin\/lots\/([A-Z]-\d{2})\/(status|price)$/.exec(path);
    if (match) {
      if (method !== 'POST') return fail(405, 'method_not_allowed');
      if (!sameOrigin(request, url)) return fail(403, 'bad_origin');
      const body = await readJson(request);
      const lotId = match[1] as string;
      if (!body || typeof body.expectedVersion !== 'number' || !Number.isInteger(body.expectedVersion)) return fail(400, 'bad_request');
      if (match[2] === 'status') {
        if (!isStatus(body.to)) return fail(400, 'bad_request');
        return changeResponse(await changeStatus(env.DB, user, lotId, body.to, body.expectedVersion, text(body.note), now));
      }
      return changeResponse(await changePrice(env.DB, user, lotId, body.priceUsd, body.expectedVersion, now));
    }
  }

  return fail(404, 'not_found');
}

async function signIn(request: Request, env: Env, url: URL, lang: Lang, now: Date): Promise<Response> {
  const s = strings(lang);
  const demo = env.DEMO_MODE === 'true';
  const adminPath = lang === 'es' ? '/es/admin' : '/admin';
  if (request.method === 'GET' || request.method === 'HEAD') {
    if (await sessionUser(env.DB, request, now)) return redirect(adminPath);
    return html(signInPage(lang, url.origin, demo, null, ''));
  }
  if (request.method !== 'POST') return html(notFoundPage(lang, url.origin, '/admin/sign-in'), 405, { Allow: 'GET, POST' });
  if (!sameOrigin(request, url)) return html(signInPage(lang, url.origin, demo, s.signInErr, ''), 403);

  let username = '';
  let password = '';
  try {
    const form = await request.formData();
    username = text(form.get('username')).trim().toLowerCase().slice(0, 64);
    password = text(form.get('password')).slice(0, 256);
  } catch {
    // An unreadable body is a failed attempt like any other.
  }
  // Attempts are counted per connection and user name, so guessing one account cannot lock out another. The count
  // is taken in one statement before the password is looked at, so parallel guesses cannot slip under the limit;
  // a success clears it.
  const key = `signin:${await clientKey(request)}:${await sha256Hex(username)}`;
  if ((await hit(env.DB, key, SIGN_IN_WINDOW, now)) > SIGN_IN_LIMIT) {
    return html(signInPage(lang, url.origin, demo, s.signInRate, username), 429, { 'Retry-After': String(SIGN_IN_WINDOW) });
  }
  const user = await checkCredentials(env.DB, username, password);
  if (!user) return html(signInPage(lang, url.origin, demo, s.signInErr, username), 401);
  await clearHits(env.DB, key);
  await purgeExpired(env.DB, now);
  const token = await createSession(env.DB, user.id, now);
  return redirect(adminPath, { 'Set-Cookie': sessionCookie(url, token, SESSION_HOURS * 3600) });
}

async function route(request: Request, env: Env, now: Date): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/')) return api(request, env, url, now);

  if (url.pathname === '/robots.txt') {
    const body = env.SITE_INDEXABLE === 'true' ? 'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /es/admin\nDisallow: /api/\n' : 'User-agent: *\nDisallow: /\n';
    return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  if (url.pathname === '/es') return new Response(null, { status: 308, headers: { Location: '/es/' } });

  const lang: Lang = url.pathname.startsWith('/es/') ? 'es' : 'en';
  const path = lang === 'es' ? url.pathname.slice(3) : url.pathname;
  const read = request.method === 'GET' || request.method === 'HEAD';
  const indexable = env.SITE_INDEXABLE === 'true';

  if (path === '/') {
    if (!read) return html(notFoundPage(lang, url.origin, path), 405, { Allow: 'GET, HEAD' });
    const state = await publicState(env.DB);
    return html(mapPage(lang, url.origin, state, indexable, url.searchParams.get('sent') === '1'), 200, { 'Cache-Control': 'no-cache' });
  }
  if (path === '/admin/sign-in') return signIn(request, env, url, lang, now);
  if (path === '/admin/sign-out') {
    if (request.method !== 'POST') return html(notFoundPage(lang, url.origin, path), 405, { Allow: 'POST' });
    if (!sameOrigin(request, url)) return html(notFoundPage(lang, url.origin, path), 403);
    await destroySession(env.DB, request);
    return redirect(lang === 'es' ? '/es/admin/sign-in' : '/admin/sign-in', { 'Set-Cookie': sessionCookie(url, '', 0) });
  }
  if (path === '/admin') {
    if (!read) return html(notFoundPage(lang, url.origin, path), 405, { Allow: 'GET, HEAD' });
    const user = await sessionUser(env.DB, request, now);
    if (!user) return redirect(lang === 'es' ? '/es/admin/sign-in' : '/admin/sign-in');
    return html(adminPage(lang, url.origin, await adminState(env.DB, user), POLL_MS));
  }
  return html(notFoundPage(lang, url.origin, path), 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return finish(await route(request, env, new Date()), env);
    } catch (error) {
      console.error('unhandled', error instanceof Error ? error.stack : error);
      return finish(fail(500, 'server_error'), env);
    }
  },

  /** The daily reset. It exists only for the demonstration and does nothing when DEMO_MODE is off. */
  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    if (env.DEMO_MODE !== 'true') return;
    const changed = await resetDemo(env.DB, new Date());
    console.log(`demo reset: ${changed} lots put back`);
  },
} satisfies ExportedHandler<Env>;
