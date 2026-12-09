import type { Strings } from './i18n.ts';
import type { Lang, LotStatus, PublicLot } from './types.ts';

const LOCALE: Record<Lang, string> = { en: 'en-US', es: 'es-HN' };

/** US$31,500 in both languages: the development sells in dollars and writes them one way. */
export function formatPrice(usd: number): string {
  return `US$${usd.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

export function formatArea(m2: number): string {
  return `${m2.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m²`;
}

export function pricePerM2(usd: number, m2: number): string {
  return `US$${Math.round(usd / m2).toLocaleString('en-US')}`;
}

export function statusLabel(status: LotStatus, s: Strings): string {
  return status === 'available' ? s.stAvailable : status === 'reserved' ? s.stReserved : s.stSold;
}

/** The one sentence a screen reader hears for a lot, on the plan and wherever the lot is named. */
export function lotLabel(lot: PublicLot, s: Strings): string {
  const parts = [`${s.lot} ${lot.id}`, formatArea(lot.areaM2)];
  if (lot.priceUsd !== null) parts.push(formatPrice(lot.priceUsd));
  parts.push(statusLabel(lot.status, s));
  return parts.join(', ');
}

/** A pattern over the colour: reserved is hatched and sold cross-hatched, so status never rests on colour alone. */
export function hatchFill(status: LotStatus): string {
  return status === 'reserved' ? 'url(#hatch-reserved)' : status === 'sold' ? 'url(#hatch-sold)' : 'none';
}

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
}

/** 09/12/2026 14:05, in the reader's language, from an ISO instant. The time zone is the development's. */
export function formatWhen(iso: string, lang: Lang): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(LOCALE[lang], {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'America/Tegucigalpa',
  }).format(d);
}

export function escapeHtml(value: string | number): string {
  return String(value).replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
