import { expect, test } from '@playwright/test';
import { lotWith, signIn } from './helpers.ts';

test.describe('the public plan', () => {
  test('loads with 60 lots, one h1 and the noindex header; a made-up path is a 404', async ({ page, request }) => {
    const response = await page.goto('/');
    expect(response?.status()).toBe(200);
    expect(response?.headers()['x-robots-tag']).toBe('noindex, nofollow');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Choose your lot on the plan');
    await expect(page.locator('#plan-lots .lot')).toHaveCount(60);
    const missing = await request.get('/this/page/was/made-up');
    expect(missing.status()).toBe(404);
    expect(missing.headers()['x-robots-tag']).toBe('noindex, nofollow');
    for (const asset of ['/assets/site.css', '/favicon.svg']) expect((await request.get(asset)).headers()['x-robots-tag'], asset).toBe('noindex, nofollow');
  });

  test('is in Spanish at /es/, and each language links to the other', async ({ page, isMobile }) => {
    await page.goto('/es/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Elige tu lote en el plano');
    if (isMobile) await page.getByRole('button', { name: 'Abrir el menú' }).click();
    await page.getByRole('link', { name: 'Read this page in English' }).first().click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('the plan is one Tab stop; arrows move between lots, Enter chooses, Escape lets go', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#plan-lots [tabindex="0"]')).toHaveCount(1);
    await page.locator('#lot-A-01').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#lot-A-02')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    const below = await page.evaluate(() => (document.activeElement as HTMLElement).dataset.id);
    expect(below).toMatch(/^A-1[3-6]$/);
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('#lot-A-02')).toBeFocused();
    await page.keyboard.press('End');
    await expect(page.locator('#lot-D-14')).toBeFocused();
    await page.keyboard.press('Home');
    await expect(page.locator('#lot-A-01')).toBeFocused();
    await expect(page.locator('#plan-lots [tabindex="0"]')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await expect(page.locator('#lot-A-01')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#card-title')).toHaveText('Lot A-01');
    await expect(page).toHaveURL(/lot=A-01/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#lot-A-01')).toHaveAttribute('aria-selected', 'false');
  });

  test('every lot has a name that says its area, price and status in words', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('listbox', { name: 'Lots on the plan' })).toBeVisible();
    const names = await page.locator('#plan-lots .lot').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? ''));
    for (const name of names) expect(name).toMatch(/^Lot [A-D]-\d\d, [\d.]+ m², (US\$[\d,]+, )?(Available|Reserved|Sold)$/);
    expect(names.filter((n) => n.endsWith('Sold')).every((n) => !n.includes('US$'))).toBe(true);
  });

  test('the list view is the plan as a table: same lots, filters, and a way back to the plan', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'List', exact: true }).click();
    const rows = page.locator('#lots-body tr:not([hidden])');
    await expect(page.getByRole('table', { name: 'The lots of Cerro Almagre' })).toBeVisible();
    await expect(rows).toHaveCount(60);
    await expect(page.locator('#view-map')).toBeHidden();
    const sold = await page.locator('#lots-body tr[data-status="sold"]').count();
    await page.getByRole('checkbox', { name: 'Sold' }).uncheck();
    await expect(rows).toHaveCount(60 - sold);
    await expect(page.locator('#count')).toHaveText(`${60 - sold} of 60 lots`);
    await page.getByLabel('Block').selectOption('C');
    await expect(rows.first().locator('th')).toContainText('C-');
    await page.getByLabel('Sort by').selectOption('price');
    const prices = await rows.locator('[data-cell="price"] .mono').allTextContents();
    const numbers = prices.map((p) => Number(p.replace(/\D/g, '')));
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(rows).toHaveCount(60);
    await page.getByRole('button', { name: 'View lot B-05' }).click();
    await expect(page.locator('#view-map')).toBeVisible();
    await expect(page.locator('#lot-B-05')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#lot-B-05')).toBeFocused();
  });

  test('a lot that fails the filters is dimmed on the plan and skipped by the arrow keys', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('checkbox', { name: 'Sold' }).uncheck();
    await page.getByRole('checkbox', { name: 'Reserved' }).uncheck();
    const dimmed = await page.locator('#plan-lots .lot.is-dim').count();
    expect(dimmed).toBe(await page.locator('#plan-lots .lot:not([data-status="available"])').count());
    await page.locator('#plan-lots .lot:not(.is-dim)').first().focus();
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('ArrowRight');
      expect(await page.evaluate(() => document.activeElement?.classList.contains('is-dim'))).toBe(false);
    }
  });

  test('the enquiry form names what is missing, then sends and thanks @local', async ({ page }) => {
    await page.goto('/');
    await page.locator('#contact').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.locator('#e-name-err')).toHaveText('Fill in this field.');
    await expect(page.locator('#e-name')).toBeFocused();
    await expect(page.locator('#e-name')).toHaveAttribute('aria-invalid', 'true');
    // R51: the field in error is not left under the sticky header.
    const box = await page.locator('#e-name').boundingBox();
    const header = await page.locator('.hd').boundingBox();
    expect(box?.y ?? 0).toBeGreaterThan((header?.height ?? 0) - 1);
    await page.getByLabel('Your name').fill('Playwright Visitor');
    await page.getByLabel('Phone or e-mail').fill('555 0100 77');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.locator('#enquiry-status')).toHaveText('Thank you. The sales desk will answer you soon.');
    await expect(page.getByLabel('Your name')).toHaveValue('');
  });
});

test.describe('live update @local', () => {
  test('a lot reserved at the sales desk changes on an open public page with no reload', async ({ page, browser, request, isMobile }) => {
    test.skip(isMobile, 'changes data: runs once, on the desktop project');
    const lot = await lotWith(request, 'available');
    await page.goto('/');
    await page.evaluate(() => Object.assign(window, { loadedOnce: true }));
    await expect(page.locator(`#lot-${lot.id}`)).toHaveAttribute('data-status', 'available');
    const availableBefore = await page.locator('[data-count="available"]').first().textContent();

    const deskContext = await browser.newContext();
    const desk = await deskContext.newPage();
    await signIn(desk, 'marta');
    await desk.getByRole('button', { name: `Reserve, lot ${lot.id}` }).click();
    await desk.getByLabel('Note').fill('Deposit ref e2e');
    await desk.getByRole('button', { name: 'Confirm' }).click();
    await expect(desk.locator('#desk-status')).toHaveText(`Lot ${lot.id} is now reserved.`);
    await expect(desk.locator('#desk-audit tr').first()).toContainText(`${lot.id}`);
    await expect(desk.locator('#desk-audit tr').first()).toContainText('Marta Lagos');
    await expect(desk.locator('#desk-audit tr').first()).toContainText('Available to Reserved');
    await expect(desk.locator('#desk-audit tr').first()).toContainText('Deposit ref e2e');

    await expect(page.locator(`#lot-${lot.id}`)).toHaveAttribute('data-status', 'reserved', { timeout: 12_000 });
    await expect(page.locator(`#lot-${lot.id}`)).toHaveAttribute('aria-label', /Reserved$/);
    await expect(page.locator('#live-text')).toHaveText(`Lot ${lot.id} is now reserved.`);
    await expect(page.locator('[data-count="available"]').first()).not.toHaveText(availableBefore ?? '');
    expect(await page.evaluate(() => (window as unknown as { loadedOnce?: boolean }).loadedOnce)).toBe(true);
    await deskContext.close();
  });
});

test.describe('phone layout', () => {
  test('the menu opens to full height, holds the page still, scrolls to its last link, and Escape closes it', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone only');
    await page.goto('/');
    await page.getByRole('button', { name: 'Open the menu' }).click();
    const menu = page.locator('#menu');
    await expect(menu).toBeVisible();
    const box = await menu.boundingBox();
    const viewport = page.viewportSize();
    expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(viewport?.height);
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe('hidden');
    expect(await page.evaluate(() => document.querySelector('main')?.inert)).toBe(true);
    await page.setViewportSize({ width: 390, height: 360 });
    await menu.getByRole('link', { name: 'Ask about a lot' }).scrollIntoViewIfNeeded();
    await expect(menu.getByRole('link', { name: 'Ask about a lot' })).toBeInViewport();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(page.getByRole('button', { name: 'Open the menu' })).toBeFocused();
  });

  test('one floating call to action appears once the intro has scrolled past, with no bar behind it (DS29)', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone only');
    await page.goto('/');
    const cta = page.locator('#sticky-cta');
    await expect(cta).toBeHidden();
    await page.locator('.plan-foot').scrollIntoViewIfNeeded();
    await expect(cta).toBeVisible();
    await page.locator('#how h2').scrollIntoViewIfNeeded();
    await expect(cta).toBeVisible();
    expect(await cta.evaluate((el) => getComputedStyle(el).position)).toBe('fixed');
    expect(await page.locator('.sticky-cta:visible, .hd-cta:visible').count()).toBeLessThanOrEqual(2);
    await page.locator('#e-message').scrollIntoViewIfNeeded();
    await expect(cta).toBeHidden();
  });

  test('a chosen lot opens as a sheet with a close button, and lots are at least 24 px to touch', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone only');
    await page.goto('/');
    const smallest = await page.locator('#plan-lots .lot-shape').evaluateAll((els) => Math.min(...els.map((el) => Math.min(el.getBoundingClientRect().width, el.getBoundingClientRect().height))));
    expect(smallest).toBeGreaterThanOrEqual(24);
    await page.locator('#lot-A-01').click();
    await expect(page.locator('#card')).toBeVisible();
    expect(await page.locator('#card').evaluate((el) => getComputedStyle(el).position)).toBe('fixed');
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page.locator('#card')).toBeHidden();
  });
});

test.describe('without JavaScript @local', () => {
  test.use({ javaScriptEnabled: false });

  test('the plan and the whole list are there, and the enquiry form still sends', async ({ page, isMobile }) => {
    test.skip(isMobile, 'writes an enquiry: runs once, on the desktop project');
    await page.goto('/es/');
    await expect(page.locator('#plan-lots .lot')).toHaveCount(60);
    await expect(page.locator('#plan-svg')).toBeVisible();
    await expect(page.locator('#lots-body tr')).toHaveCount(60);
    await expect(page.locator('#lots-body tr').first()).toBeVisible();
    await page.getByLabel('Tu nombre').fill('Sin Script');
    await page.getByLabel('Teléfono o correo').fill('555 0100 45');
    await page.getByRole('button', { name: 'Enviar' }).click();
    await expect(page).toHaveURL(/\/es\/\?sent=1#contact$/);
    await expect(page.locator('#enquiry-status')).toHaveText('Gracias. Ventas te responderá pronto.');
  });

  test('the sign-in works and the desk shows its tables', async ({ page, isMobile }) => {
    test.skip(isMobile, 'runs once, on the desktop project');
    await page.goto('/admin/sign-in');
    await page.getByLabel('User name').fill('marta');
    await page.getByLabel('Password').fill('plano-en-vivo');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.locator('#desk-lots tr')).toHaveCount(60);
  });
});
