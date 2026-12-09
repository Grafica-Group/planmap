import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLAN_LOTS, SEED_LOTS, VIEW, polygonArea } from '../../src/data/plan.ts';
import { escapeHtml, fill, formatArea, formatPrice, lotLabel } from '../../src/shared/format.ts';
import { STRINGS, localePath } from '../../src/shared/i18n.ts';
import { CONTRAST_PAIRS, TOKENS, contrast } from '../../src/shared/tokens.ts';
import { canEditPrice, canTransition, isValidPrice, nextStatuses, noteRequired } from '../../src/shared/transitions.ts';
import { hashPassword, timingSafeEqual, verifyPassword } from '../../src/worker/auth.ts';
import { jsonBlock } from '../../src/worker/render/layout.ts';
import { seedSql } from '../../scripts/gen-seed.ts';

describe('the sales rules', () => {
  it('lets an agent reserve, release and sell a reserved lot', () => {
    expect(canTransition('agent', 'available', 'reserved')).toBe(true);
    expect(canTransition('agent', 'reserved', 'available')).toBe(true);
    expect(canTransition('agent', 'reserved', 'sold')).toBe(true);
  });
  it('keeps a direct sale and the undoing of a sale for a manager', () => {
    expect(canTransition('agent', 'available', 'sold')).toBe(false);
    expect(canTransition('agent', 'sold', 'available')).toBe(false);
    expect(canTransition('manager', 'available', 'sold')).toBe(true);
    expect(canTransition('manager', 'sold', 'available')).toBe(true);
  });
  it('lets nobody move a sold lot to reserved, or a lot to where it already is', () => {
    for (const role of ['agent', 'manager'] as const) {
      expect(canTransition(role, 'sold', 'reserved')).toBe(false);
      expect(canTransition(role, 'sold', 'sold')).toBe(false);
    }
  });
  it('lists the next statuses and asks for a note only when a sale is undone', () => {
    expect(nextStatuses('agent', 'available')).toEqual(['reserved']);
    expect(nextStatuses('manager', 'available')).toEqual(['reserved', 'sold']);
    expect(nextStatuses('agent', 'sold')).toEqual([]);
    expect(noteRequired('sold', 'available')).toBe(true);
    expect(noteRequired('reserved', 'available')).toBe(false);
  });
  it('accepts only whole prices in range, from a manager', () => {
    expect(canEditPrice('manager')).toBe(true);
    expect(canEditPrice('agent')).toBe(false);
    expect(isValidPrice(31500)).toBe(true);
    for (const bad of [999, 2_000_001, 31500.5, '31500', NaN, null]) expect(isValidPrice(bad)).toBe(false);
  });
});

describe('the plan', () => {
  it('has 60 lots with unique ids, inside the drawing', () => {
    expect(PLAN_LOTS).toHaveLength(60);
    expect(new Set(PLAN_LOTS.map((l) => l.id)).size).toBe(60);
    for (const lot of PLAN_LOTS) {
      for (const [x, y] of lot.points) {
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(VIEW.w);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(VIEW.h);
      }
    }
  });
  it('derives each area from its outline and prices every lot', () => {
    for (const lot of PLAN_LOTS) expect(lot.areaM2).toBeCloseTo(polygonArea(lot.points) * 0.09, 0);
    for (const lot of SEED_LOTS) {
      expect(lot.areaM2).toBeGreaterThan(300);
      expect(lot.areaM2).toBeLessThan(650);
      expect(lot.priceUsd % 100).toBe(0);
      expect(lot.priceUsd).toBeGreaterThan(15_000);
    }
  });
  it('is the same on every run, and the committed seed matches it', async () => {
    expect(SEED_LOTS.filter((l) => l.status === 'available')).toHaveLength(29);
    expect(readFileSync('migrations/0002_seed.sql', 'utf8')).toBe(await seedSql());
  });
});

describe('formats', () => {
  it('writes prices, areas and the label a screen reader hears', () => {
    expect(formatPrice(31500)).toBe('US$31,500');
    expect(formatArea(452)).toBe('452.0 m²');
    const lot = { id: 'A-01', block: 'A', number: 1, areaM2: 489.8, priceUsd: 32200, status: 'available' as const };
    expect(lotLabel(lot, STRINGS.en)).toBe('Lot A-01, 489.8 m², US$32,200, Available');
    expect(lotLabel({ ...lot, status: 'sold', priceUsd: null }, STRINGS.es)).toBe('Lote A-01, 489.8 m², Vendido');
    expect(fill('{n} of {t}', { n: 3, t: 60 })).toBe('3 of 60');
  });
  it('escapes what goes into HTML and into the data block', () => {
    expect(escapeHtml(`<a href="x">'&`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
    expect(jsonBlock('d', { note: '</script><script>alert(1)' })).not.toContain('</script><script>');
  });
  it('builds the address of a page in each language', () => {
    expect(localePath('en', '/')).toBe('/');
    expect(localePath('es', '/')).toBe('/es/');
    expect(localePath('es', '/admin')).toBe('/es/admin');
  });
});

describe('copy (DS35)', () => {
  it('has every string in both languages, none empty', () => {
    expect(Object.keys(STRINGS.es).sort()).toEqual(Object.keys(STRINGS.en).sort());
    for (const lang of ['en', 'es'] as const) for (const [k, v] of Object.entries(STRINGS[lang])) expect(v, `${lang}.${k}`).not.toBe('');
  });
  it('carries no em dash, en dash or guillemet', () => {
    const banned = /[—–«»‹›]/;
    for (const lang of ['en', 'es'] as const) for (const [k, v] of Object.entries(STRINGS[lang])) expect(banned.test(v), `${lang}.${k}: ${v}`).toBe(false);
  });
});

describe('colour contrast (WCAG 1.4.3 and 1.4.11)', () => {
  it('measures black on white as 21', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  });
  it.each(CONTRAST_PAIRS.map(([fg, bg, min, use]) => ({ fg, bg, min, use })))('$fg on $bg is at least $min ($use)', ({ fg, bg, min }) => {
    expect(contrast(TOKENS[fg], TOKENS[bg])).toBeGreaterThanOrEqual(min);
  });
});

describe('passwords', () => {
  it('verifies the right password and refuses a wrong one or a broken hash', async () => {
    const hash = await hashPassword('correct horse');
    expect(hash.startsWith('pbkdf2-sha256$100000$')).toBe(true);
    expect(await verifyPassword('correct horse', hash)).toBe(true);
    expect(await verifyPassword('correct horsf', hash)).toBe(false);
    expect(await verifyPassword('x', 'not-a-hash')).toBe(false);
    expect(await hashPassword('correct horse')).not.toBe(hash);
  });
  it('compares bytes without stopping early', () => {
    expect(timingSafeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true);
    expect(timingSafeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4]))).toBe(false);
    expect(timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2, 3]))).toBe(false);
  });
});
