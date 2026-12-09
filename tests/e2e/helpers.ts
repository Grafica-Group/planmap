import { expect } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';
import type { PublicLot, PublicState } from '../../src/shared/types.ts';

export const DEMO_PASSWORD = 'plano-en-vivo';

export async function signIn(page: Page, username: 'marta' | 'inigo'): Promise<void> {
  await page.goto('/admin/sign-in');
  await page.getByLabel('User name').fill(username);
  await page.getByLabel('Password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

/** A lot that has this status now, so a test does not depend on what an earlier test did. */
export async function lotWith(request: APIRequestContext, status: PublicLot['status'], skip = 0): Promise<PublicLot> {
  const state = (await (await request.get('/api/lots')).json()) as PublicState;
  const lot = state.lots.filter((l) => l.status === status)[skip];
  if (!lot) throw new Error(`no ${status} lot left`);
  return lot;
}

/* The detectors below run inside the page. Each is proved in its own test by a planted fault it must report. */

/** BU1: elements whose right or left edge passes the window, outside the frames that scroll on purpose. */
export function overflowing(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const found: string[] = [];
    if (document.documentElement.scrollWidth > w) found.push(`document is ${document.documentElement.scrollWidth} wide in a ${w} window`);
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      if (el.closest('.plan-scroll, .trap, .vh, .skip, [hidden], dialog:not([open]), .desk .panel, thead')) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right > w + 1 || r.left < -1) found.push(`${el.tagName.toLowerCase()}.${el.className} ${Math.round(r.left)}..${Math.round(r.right)} of ${w}`);
    }
    return found.slice(0, 8);
  });
}

/** DS20: blocks of text whose last line holds a single word. */
export function orphans(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('main h1, main h2, main h3, main p, footer p')) {
      if (el.closest('[hidden], .vh, .trap') || el.children.length > 0 || el.getClientRects().length === 0) continue;
      const node = el.firstChild;
      const text = el.textContent ?? '';
      if (!node || node.nodeType !== Node.TEXT_NODE || text.trim().split(/\s+/).length < 4) continue;
      const tops: number[] = [];
      const range = document.createRange();
      for (const m of text.matchAll(/\S+/g)) {
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        tops.push(Math.round(range.getBoundingClientRect().top));
      }
      const last = tops[tops.length - 1];
      const lines = new Set(tops).size;
      if (lines > 1 && tops.filter((t) => t === last).length === 1) found.push(text.trim().slice(0, 60));
    }
    return found;
  });
}

/** WCAG contrast of an element's text against the first opaque background behind it, as the page is right now. */
export function textContrast(page: Page, selector: string): Promise<number> {
  return page.locator(selector).first().evaluate((el) => {
    const parse = (c: string): [number, number, number, number] => {
      const m = c.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 1];
      return [m[0] ?? 0, m[1] ?? 0, m[2] ?? 0, m[3] ?? 1];
    };
    const lum = (rgb: number[]): number => {
      const [r, g, b] = rgb.map((v) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      }) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    let bg: [number, number, number, number] = [255, 255, 255, 1];
    for (let node: Element | null = el; node; node = node.parentElement) {
      const c = parse(getComputedStyle(node).backgroundColor);
      if (c[3] > 0.99) {
        bg = c;
        break;
      }
    }
    const a = lum(parse(getComputedStyle(el).color));
    const b = lum(bg);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
}
