import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { orphans, overflowing, signIn, textContrast } from './helpers.ts';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function violations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`);
}

test.describe('accessibility, read by axe (WCAG 2.2 AA)', () => {
  test('axe reports a planted fault, so its silence means something', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      document.querySelector('main')?.insertAdjacentHTML('afterbegin', '<p id="planted">low contrast</p><button id="planted-btn"></button>');
      const style = new CSSStyleSheet();
      style.replaceSync('#planted { color: #ddd; background: #fff; }');
      document.adoptedStyleSheets = [style];
    });
    const found = await violations(page);
    expect(found.some((v) => v.startsWith('color-contrast'))).toBe(true);
    expect(found.some((v) => v.startsWith('button-name'))).toBe(true);
  });

  test('the plan, with a lot chosen', async ({ page }) => {
    await page.goto('/?lot=B-03');
    await expect(page.locator('#lot-B-03')).toHaveAttribute('aria-selected', 'true');
    expect(await violations(page)).toEqual([]);
  });

  test('the list view, in Spanish', async ({ page }) => {
    await page.goto('/es/');
    await page.getByRole('button', { name: 'Lista', exact: true }).click();
    expect(await violations(page)).toEqual([]);
  });

  test('the phone menu, open', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone only');
    await page.goto('/');
    await page.getByRole('button', { name: 'Open the menu' }).click();
    expect(await violations(page)).toEqual([]);
  });

  test('the enquiry form with its errors shown', async ({ page }) => {
    await page.goto('/');
    await page.locator('#enquiry button[type="submit"]').click();
    await expect(page.locator('#e-name-err')).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });

  test('the sign-in and the 404', async ({ page }) => {
    await page.goto('/admin/sign-in');
    expect(await violations(page)).toEqual([]);
    await page.goto('/no/such/page');
    expect(await violations(page)).toEqual([]);
  });

  test('the sales desk, and its dialog @local', async ({ page }) => {
    await signIn(page, 'inigo');
    expect(await violations(page)).toEqual([]);
    await page.getByRole('button', { name: /^Edit price/ }).first().click();
    expect(await violations(page)).toEqual([]);
  });
});

test.describe('layout (BU1 to BU5, DS12, DS20), each detector with its planted fault', () => {
  const WIDTHS = [375, 390, 768, 769, 770, 991, 992, 1024, 1025, 1440];

  test('BU1 and BU2: nothing passes the window and every width keeps a side margin', async ({ page, isMobile }) => {
    test.skip(isMobile, 'sets its own widths');
    for (const path of ['/', '/es/', '/admin/sign-in', '/no/such/page']) {
      await page.goto(path);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        expect(await overflowing(page), `${path} at ${width}`).toEqual([]);
        const margin = await page.locator('h1').evaluate((el) => el.getBoundingClientRect().left);
        expect(margin, `${path} at ${width}`).toBeGreaterThanOrEqual(16);
      }
    }
    // The red: a block wider than the window must be reported.
    await page.goto('/');
    await page.setViewportSize({ width: 375, height: 800 });
    await page.evaluate(() => document.querySelector('.intro')?.insertAdjacentHTML('beforeend', '<div class="planted-wide" id="wide">x</div>'));
    await page.evaluate(() => {
      const style = new CSSStyleSheet();
      style.replaceSync('#wide { width: 900px; height: 10px; }');
      document.adoptedStyleSheets = [style];
    });
    expect((await overflowing(page)).length).toBeGreaterThan(0);
  });

  test('BU1 on the sales desk: the same widths, signed in @local', async ({ page, isMobile }) => {
    test.skip(isMobile, 'sets its own widths');
    await signIn(page, 'inigo');
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      expect(await overflowing(page), `desk at ${width}`).toEqual([]);
    }
  });

  test('BU3: on a tablet the plan, the list and the card stay inside the window', async ({ page, isMobile }) => {
    test.skip(isMobile, 'sets its own widths');
    for (const width of [769, 834, 1024]) {
      await page.setViewportSize({ width, height: 1100 });
      await page.goto('/?lot=C-04');
      await expect(page.locator('#card-title')).toHaveText('Lot C-04');
      for (const id of ['view-map', 'card']) {
        const box = await page.locator(`#${id}`).boundingBox();
        expect(box?.x ?? -1, `${id} at ${width}`).toBeGreaterThanOrEqual(16);
        expect((box?.x ?? 0) + (box?.width ?? 0), `${id} at ${width}`).toBeLessThanOrEqual(width - 16);
      }
      expect(await overflowing(page), `tablet ${width}`).toEqual([]);
    }
  });

  test('BU5: with reduced motion nothing animates; without it the changed lot pulses', async ({ page }) => {
    const animation = (): Promise<string> =>
      page.evaluate(() => {
        const lot = document.querySelector('#lot-A-01');
        lot?.classList.add('is-changed');
        return getComputedStyle(lot?.querySelector('.lot-shape') as Element).animationName;
      });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    expect(await animation()).toBe('none');
    expect(await page.locator('.btn').first().evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0s');
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto');
    // The red: the same reading with motion allowed.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    expect(await animation()).toBe('lot-pulse');
  });

  test('DS20: no heading or paragraph ends on a single word', async ({ page, isMobile }) => {
    test.skip(isMobile, 'sets its own widths');
    for (const path of ['/', '/es/']) {
      await page.goto(path);
      for (const width of [375, 390, 768, 770, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await orphans(page), `${path} at ${width}`).toEqual([]);
      }
    }
    // The red: a paragraph made to break before its last word must be reported.
    await page.evaluate(() => {
      document.querySelector('.intro-side')?.insertAdjacentHTML('beforeend', '<p id="orphan">one two three four five six</p>');
      const style = new CSSStyleSheet();
      style.replaceSync('#orphan { width: 24ch; font: 16px monospace; text-wrap: wrap; }');
      document.adoptedStyleSheets = [style];
    });
    expect(await orphans(page)).toEqual(['one two three four five six']);
  });

  test('DS12: every hover state stays legible at 4.5 to 1', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a phone has no pointer to hover with');
    await page.goto('/');
    for (const selector of ['.nav a', '.hd .lang', '.hd-cta', '.seg-btn[aria-pressed="false"]', '.chip', '#zoom-in', '#enquiry .btn', '.ft-group a', '.ft-base a']) {
      await page.locator(selector).first().scrollIntoViewIfNeeded();
      await page.locator(selector).first().hover();
      await page.waitForTimeout(250);
      expect(await textContrast(page, selector), `${selector} under the pointer`).toBeGreaterThanOrEqual(4.5);
    }
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await page.locator('#lots-body .btn').first().hover();
    await page.waitForTimeout(250);
    expect(await textContrast(page, '#lots-body .btn')).toBeGreaterThanOrEqual(4.5);
    // The red: the fault the owner named (R58), a link that turns to its ground's colour under the pointer.
    await page.evaluate(() => {
      const style = new CSSStyleSheet();
      style.replaceSync('.nav a:hover { color: #F6F2E9; }');
      document.adoptedStyleSheets = [style];
    });
    await page.locator('.nav a').first().scrollIntoViewIfNeeded();
    await page.locator('.nav a').first().hover();
    await page.waitForTimeout(250);
    expect(await textContrast(page, '.nav a')).toBeLessThan(4.5);
  });

  test('DS12: the page is walked with Tab and every stop shows where it is', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard walk on the desktop layout');
    await page.goto('/');
    const seen: string[] = [];
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      const stop = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        const ring = el.closest('.lot') ? (document.getElementById('focus-ring')?.getAttribute('points') ?? '') !== '' : false;
        const holder = (el.closest('.chip') as HTMLElement | null) ?? el;
        const style = getComputedStyle(holder);
        return { name: `${el.tagName.toLowerCase()}#${el.id}.${el.className}`, shown: ring || (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2) };
      });
      if (!stop) break;
      expect(stop.shown, `${stop.name} shows no focus`).toBe(true);
      seen.push(stop.name);
    }
    // The plan is one stop among them, and the walk reaches the form past it.
    expect(seen.filter((n) => n.startsWith('g#lot-'))).toHaveLength(1);
    expect(seen.some((n) => n.startsWith('input#e-name'))).toBe(true);
  });
});
