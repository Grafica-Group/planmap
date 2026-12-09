import { escapeHtml as e, fill, formatArea, formatPrice, formatWhen, statusLabel } from './format.ts';
import type { Strings } from './i18n.ts';
import { canEditPrice, nextStatuses } from './transitions.ts';
import type { AdminLot, AuditEntry, Enquiry, Lang, LotStatus, Role } from './types.ts';
import { isStatus } from './types.ts';

/**
 * The rows of the sales desk's three tables. The Worker draws them into the first response and the browser redraws
 * them from the same functions when the data changes, so the two can never show a lot differently.
 */

/** The verb on a button, by where the lot is and where the button takes it. */
export function actionLabel(from: LotStatus, to: LotStatus, s: Strings): string {
  if (to === 'reserved') return s.actReserve;
  if (to === 'sold') return s.actSell;
  return from === 'sold' ? s.actReopen : s.actRelease;
}

function statusBadge(status: LotStatus, s: Strings): string {
  return `<span class="badge badge-${status}">${e(statusLabel(status, s))}</span>`;
}

export function adminLotRows(lots: readonly AdminLot[], role: Role, s: Strings, lang: Lang): string {
  return lots
    .map((lot) => {
      const buttons = nextStatuses(role, lot.status).map((to) => {
        const label = actionLabel(lot.status, to, s);
        const kind = to === 'available' ? ' btn-outline' : '';
        return `<button type="button" class="btn btn-sm${kind}" data-act="status" data-id="${e(lot.id)}" data-to="${to}" aria-label="${e(fill(s.actFor, { action: label, id: lot.id }))}">${e(label)}</button>`;
      });
      if (canEditPrice(role)) {
        buttons.push(
          `<button type="button" class="btn btn-sm btn-outline" data-act="price" data-id="${e(lot.id)}" aria-label="${e(fill(s.actFor, { action: s.actPrice, id: lot.id }))}">${e(s.actPrice)}</button>`,
        );
      }
      const actions = buttons.length > 0 ? buttons.join('') : `<span class="muted">${e(s.noAction)}</span>`;
      const updated = lot.updatedBy ? `${formatWhen(lot.updatedAt, lang)} · ${lot.updatedBy}` : formatWhen(lot.updatedAt, lang);
      return `<tr role="row" data-id="${e(lot.id)}" data-status="${lot.status}">
<th role="rowheader" scope="row"><span class="cell-k" aria-hidden="true">${e(s.thLot)}</span><span class="mono">${e(lot.id)}</span></th>
<td role="cell"><span class="cell-k" aria-hidden="true">${e(s.thArea)}</span><span class="mono">${formatArea(lot.areaM2)}</span></td>
<td role="cell"><span class="cell-k" aria-hidden="true">${e(s.thPrice)}</span><span class="mono">${formatPrice(lot.priceUsd)}</span></td>
<td role="cell"><span class="cell-k" aria-hidden="true">${e(s.thStatus)}</span>${statusBadge(lot.status, s)}</td>
<td role="cell" class="cell-note"><span class="cell-k" aria-hidden="true">${e(s.thNote)}</span><span>${e(lot.note)}</span></td>
<td role="cell" class="cell-when"><span class="cell-k" aria-hidden="true">${e(s.thUpdated)}</span><span>${e(updated)}</span></td>
<td role="cell" class="cell-actions">${actions}</td>
</tr>`;
    })
    .join('');
}

function auditValue(entry: AuditEntry, value: string, s: Strings): string {
  if (entry.action === 'status') return isStatus(value) ? statusLabel(value, s) : value;
  if (entry.action === 'price') return formatPrice(Number(value));
  // A reset row holds "status price".
  const [status, price] = value.split(' ');
  return `${isStatus(status) ? statusLabel(status, s) : status}, ${formatPrice(Number(price))}`;
}

export function auditRows(entries: readonly AuditEntry[], s: Strings, lang: Lang): string {
  if (entries.length === 0) return `<tr role="row"><td role="cell" colspan="5" class="muted">${e(s.auditEmpty)}</td></tr>`;
  return entries
    .map((entry) => {
      const kind = entry.action === 'status' ? s.actionStatus : entry.action === 'price' ? s.actionPrice : s.actionReset;
      const change = fill(s.auditFromTo, { from: auditValue(entry, entry.from, s), to: auditValue(entry, entry.to, s) });
      return `<tr role="row" data-audit="${entry.id}">
<td role="cell"><span class="cell-k" aria-hidden="true">${e(s.thWhen)}</span><span class="mono">${e(formatWhen(entry.at, lang))}</span></td>
<td role="cell"><span class="cell-k" aria-hidden="true">${e(s.thWho)}</span>${e(entry.userName)}</td>
<td role="cell"><span class="cell-k" aria-hidden="true">${e(s.thLot)}</span><span class="mono">${e(entry.lotId)}</span></td>
<td role="cell"><span class="cell-k" aria-hidden="true">${e(s.thChange)}</span>${e(kind)}: ${e(change)}</td>
<td role="cell"><span class="cell-k" aria-hidden="true">${e(s.thNote)}</span>${e(entry.note)}</td>
</tr>`;
    })
    .join('');
}

export function enquiryRows(entries: readonly Enquiry[], s: Strings, lang: Lang): string {
  if (entries.length === 0) return `<tr role="row"><td role="cell" colspan="5" class="muted">${e(s.enqEmpty)}</td></tr>`;
  return entries
    .map(
      (q) => `<tr role="row">
<td role="cell"><span class="cell-k" aria-hidden="true">${e(s.thWhen)}</span><span class="mono">${e(formatWhen(q.at, lang))}</span></td>
<td role="cell"><span class="cell-k" aria-hidden="true">${e(s.thName)}</span>${e(q.name)}</td>
<td role="cell"><span class="cell-k" aria-hidden="true">${e(s.thContact)}</span>${e(q.contact)}</td>
<td role="cell"><span class="cell-k" aria-hidden="true">${e(s.thLot)}</span><span class="mono">${e(q.lotId ?? '')}</span></td>
<td role="cell"><span class="cell-k" aria-hidden="true">${e(s.thMessage)}</span>${e(q.message)}</td>
</tr>`,
    )
    .join('');
}

export interface DeskTotals {
  available: number;
  reserved: number;
  sold: number;
  onOfferUsd: number;
}

export function deskTotals(lots: readonly AdminLot[]): DeskTotals {
  const t: DeskTotals = { available: 0, reserved: 0, sold: 0, onOfferUsd: 0 };
  for (const lot of lots) {
    t[lot.status]++;
    if (lot.status === 'available') t.onOfferUsd += lot.priceUsd;
  }
  return t;
}
