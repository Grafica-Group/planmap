import { expect, test } from '@playwright/test';
import type { AdminState } from '../../src/shared/types.ts';
import { lotWith, signIn } from './helpers.ts';

test.describe('the sales desk without a session', () => {
  test('the admin page sends a visitor to the sign-in, and the admin API answers 401', async ({ page, request }) => {
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/sign-in$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in to the sales desk');
    expect((await request.get('/api/admin/state')).status()).toBe(401);
    const write = await request.post('/api/admin/lots/A-01/status', { data: { to: 'sold', expectedVersion: 1 } });
    expect(write.status()).toBe(401);
  });

  test('a wrong password is refused with a message, and no session is set @local', async ({ page, context }) => {
    await page.goto('/admin/sign-in');
    await page.getByLabel('User name').fill('marta');
    await page.getByLabel('Password').fill('not-the-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toHaveText('The user name or the password is not right.');
    await expect(page.getByLabel('User name')).toHaveValue('marta');
    expect(await context.cookies()).toHaveLength(0);
  });
});

test.describe('the sales desk @local', () => {
  test.beforeEach(({ isMobile }) => test.skip(isMobile, 'changes data: runs once, on the desktop project'));

  test('an agent sees the actions of an agent; the cookie is HttpOnly and SameSite=Strict; sign-out ends it', async ({ page, context }) => {
    await signIn(page, 'marta');
    await expect(page.locator('.who')).toHaveText('Marta Lagos, agent');
    await expect(page.getByRole('button', { name: /^Edit price/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Reopen/ })).toHaveCount(0);
    const cookies = await context.cookies();
    expect(cookies).toHaveLength(1);
    expect(cookies[0]).toMatchObject({ httpOnly: true, sameSite: 'Strict' });
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/admin\/sign-in$/);
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/sign-in$/);
  });

  test('a manager edits a price in a dialog; Escape returns focus to the button that opened it', async ({ page, request }) => {
    const lot = await lotWith(request, 'available', 3);
    await signIn(page, 'inigo');
    const edit = page.getByRole('button', { name: `Edit price, lot ${lot.id}` });
    await edit.click();
    await expect(page.getByRole('dialog', { name: `Price of lot ${lot.id}` })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(edit).toBeFocused();
    await edit.click();
    await page.getByLabel('Price in US$').fill('12');
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.locator('#dlg-price-err')).toHaveText('Write a whole number between 1,000 and 2,000,000.');
    await page.getByLabel('Price in US$').fill('41,300');
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.locator('#desk-status')).toHaveText(`Lot ${lot.id} now costs US$41,300.`);
    await expect(page.locator(`#desk-lots tr[data-id="${lot.id}"]`)).toContainText('US$41,300');
    await expect(page.locator('#desk-audit tr').first()).toContainText('Price');
    expect(((await (await request.get('/api/lots')).json()) as { lots: { id: string; priceUsd: number }[] }).lots.find((l) => l.id === lot.id)?.priceUsd).toBe(41300);
  });

  test('two desks, one lot: the second writer is told someone was first and nothing is saved', async ({ page, browser, request }) => {
    const lot = await lotWith(request, 'available', 5);
    await signIn(page, 'marta');
    // Marta's desk stops hearing about changes, as on a slow connection.
    await page.route('**/api/admin/state', (route) => route.abort());
    const other = await browser.newContext();
    const manager = await other.newPage();
    await signIn(manager, 'inigo');
    const state = (await (await manager.request.get('/api/admin/state')).json()) as AdminState;
    const version = state.lots.find((l) => l.id === lot.id)?.version;
    const sold = await manager.request.post(`/api/admin/lots/${lot.id}/status`, { data: { to: 'sold', expectedVersion: version }, headers: { Origin: new URL(manager.url()).origin } });
    expect(sold.status()).toBe(200);

    await page.getByRole('button', { name: `Reserve, lot ${lot.id}` }).click();
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.locator('#desk-status')).toHaveText(`Someone changed lot ${lot.id} first. It is now sold. Nothing was saved.`);
    const after = (await (await manager.request.get('/api/admin/state')).json()) as AdminState;
    expect(after.lots.find((l) => l.id === lot.id)?.status).toBe('sold');
    expect(after.audit.filter((a) => a.lotId === lot.id)).toHaveLength(1);
    await other.close();
  });

  test('undoing a sale needs a manager and a note', async ({ page, request }) => {
    const lot = await lotWith(request, 'sold', 2);
    await signIn(page, 'inigo');
    await page.getByRole('button', { name: `Reopen, lot ${lot.id}` }).click();
    await expect(page.locator('#dlg-note-help')).toHaveText('Required: say why the sale is undone.');
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.locator('#dlg-note-err')).toHaveText('Write a note saying why.');
    await page.getByLabel('Note').fill('Financing fell through');
    await page.getByRole('button', { name: 'Confirm' }).click();
    await expect(page.locator('#desk-status')).toHaveText(`Lot ${lot.id} is now available.`);
    await expect(page.locator(`#desk-lots tr[data-id="${lot.id}"]`)).toContainText('Financing fell through');
  });

  test('the desk finds a lot by its number and filters by status', async ({ page }) => {
    await signIn(page, 'marta');
    await page.getByLabel('Find a lot').fill('c-0');
    const rows = page.locator('#desk-lots tr:not([hidden])');
    await expect(rows).toHaveCount(9);
    await page.getByLabel('Find a lot').fill('');
    await page.getByRole('radio', { name: 'Reserved' }).check();
    for (const status of await rows.evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.status))) expect(status).toBe('reserved');
  });

  test('an enquiry sent from the public page reaches the desk', async ({ page, request, baseURL }) => {
    const sent = await request.post('/api/enquiries', { data: { name: 'Desk Check', contact: '555 0100 31', lotId: 'D-01', message: 'Seen from the desk' }, headers: { Origin: new URL(baseURL as string).origin } });
    expect(sent.status()).toBe(201);
    await signIn(page, 'marta');
    await expect(page.locator('#desk-enquiries tr').first()).toContainText('Desk Check');
    await expect(page.locator('#desk-enquiries tr').first()).toContainText('D-01');
  });
});
