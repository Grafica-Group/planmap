import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { getPlatformProxy } from 'wrangler';
import worker from '../../src/worker/index.ts';
import type { Env } from '../../src/worker/index.ts';
import { DEMO_PASSWORD } from '../../src/shared/demo.ts';

export const ORIGIN = 'https://planmap.test';

/** Splits a migration into statements, keeping a trigger's BEGIN ... END; body whole. */
export function statements(sql: string): string[] {
  const out: string[] = [];
  let current = '';
  let inTrigger = false;
  for (const raw of sql.split('\n')) {
    const line = raw.replace(/--.*$/, '').trimEnd();
    if (line.trim() === '') continue;
    current += (current ? '\n' : '') + line;
    if (/^\s*CREATE TRIGGER/i.test(line)) inTrigger = true;
    const ends = inTrigger ? /^\s*END;$/i.test(line) : line.endsWith(';');
    if (ends) {
      out.push(current);
      current = '';
      inTrigger = false;
    }
  }
  return out;
}

export interface Harness {
  env: Env;
  fetch: (path: string, init?: RequestInit & { cookie?: string }) => Promise<Response>;
  signIn: (username: string) => Promise<string>;
  dispose: () => Promise<void>;
}

/** A fresh in-memory D1 (the real engine, through Miniflare) with the real migrations, and the Worker's own fetch. */
export async function harness(vars: Partial<Env> = {}): Promise<Harness> {
  const proxy = await getPlatformProxy<Env>({ persist: false });
  const db = proxy.env.DB;
  for (const file of readdirSync('migrations').sort()) {
    for (const sql of statements(readFileSync(join('migrations', file), 'utf8'))) await db.prepare(sql).run();
  }
  const env: Env = { DB: db, DEMO_MODE: 'true', SITE_INDEXABLE: 'false', ...vars };
  const call: Harness['fetch'] = (path, init = {}) => {
    const { cookie, ...rest } = init;
    const headers = new Headers(rest.headers);
    if (cookie) headers.set('Cookie', cookie);
    if (rest.method && rest.method !== 'GET' && !headers.has('Origin')) headers.set('Origin', ORIGIN);
    return worker.fetch(new Request(ORIGIN + path, { ...rest, headers, redirect: 'manual' }) as never, env);
  };
  return {
    env,
    fetch: call,
    async signIn(username) {
      const response = await call('/admin/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ username, password: DEMO_PASSWORD }).toString(),
      });
      const cookie = (response.headers.get('Set-Cookie') ?? '').split(';')[0] ?? '';
      if (response.status !== 303 || !cookie) throw new Error(`sign-in failed: ${response.status}`);
      return cookie;
    },
    dispose: () => proxy.dispose(),
  };
}

export function post(body: unknown): RequestInit {
  return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}
