// Screenshots for reading the design at the widths the standard names. Usage: node scripts/shots.mjs BASE OUTDIR [path...]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const [base, out, ...paths] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const widths = (process.env.WIDTHS ?? '375,768,1440').split(',').map(Number);
const browser = await chromium.launch();
for (const w of widths) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 769 ? 760 : 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  for (const p of paths.length ? paths : ['/']) {
    await page.goto(base + p, { waitUntil: 'networkidle' });
    if (process.env.CLICK) await page.locator(process.env.CLICK).first().click();
    const name = `${out}/${(p.replace(/[^a-z0-9]+/gi, '_') || 'home')}-${w}${process.env.TAG ?? ''}.png`;
    await page.screenshot({ path: name, fullPage: process.env.FULL !== '0' });
    console.log(name);
  }
  await ctx.close();
}
await browser.close();
