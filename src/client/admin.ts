import { actionLabel, adminLotRows, auditRows, deskTotals, enquiryRows } from '../shared/admin-view.ts';
import { fill, formatPrice, statusLabel } from '../shared/format.ts';
import { localePath } from '../shared/i18n.ts';
import type { AdminPageData } from '../shared/page-data.ts';
import { isValidPrice, noteRequired } from '../shared/transitions.ts';
import type { AdminLot, AdminState, ApiError, LotStatus } from '../shared/types.ts';
import { isStatus } from '../shared/types.ts';
import { $, readPageData } from './common.ts';

/**
 * The sales desk. Every change goes to the Worker with the version of the lot this page last saw; the Worker
 * decides. This script only asks, shows the answer, and keeps the three tables current.
 */

const data = readPageData<AdminPageData>();
const s = data.s;
let state = data.state;
let stamp = '';

const lotsBody = $<HTMLTableSectionElement>('desk-lots');
const auditBody = $<HTMLTableSectionElement>('desk-audit');
const enquiriesBody = $<HTMLTableSectionElement>('desk-enquiries');
const status = $<HTMLParagraphElement>('desk-status');
const search = $<HTMLInputElement>('a-search');
const statusDialog = $<HTMLDialogElement>('dlg-status');
const priceDialog = $<HTMLDialogElement>('dlg-price');
const note = $<HTMLInputElement>('dlg-note');
const priceInput = $<HTMLInputElement>('dlg-price-in');

let pending: { id: string; to: LotStatus } | null = null;
let pendingPrice: string | null = null;
/** Where focus goes back to when a dialog closes: the same button, found again after the table is redrawn. */
let returnTo: { id: string; act: string; to: string } | null = null;

function say(message: string): void {
  status.textContent = message;
  status.classList.toggle('is-shown', message !== '');
}

function lotById(id: string): AdminLot | undefined {
  return state.lots.find((l) => l.id === id);
}

function applyFilter(): void {
  const q = search.value.trim().toUpperCase();
  const st = document.querySelector<HTMLInputElement>('input[name="a-status"]:checked')?.value ?? '';
  let shown = 0;
  for (const row of lotsBody.querySelectorAll<HTMLTableRowElement>('tr')) {
    const ok = (q === '' || (row.dataset.id ?? '').includes(q)) && (st === '' || row.dataset.status === st);
    row.hidden = !ok;
    if (ok) shown++;
  }
  $<HTMLParagraphElement>('desk-empty').hidden = shown > 0;
}

function render(fresh: string | null = null): void {
  lotsBody.innerHTML = adminLotRows(state.lots, state.user.role, s, data.lang);
  auditBody.innerHTML = auditRows(state.audit, s, data.lang);
  enquiriesBody.innerHTML = enquiryRows(state.enquiries, s, data.lang);
  const t = deskTotals(state.lots);
  for (const el of document.querySelectorAll<HTMLElement>('[data-total]')) {
    const key = el.dataset.total;
    el.textContent = key === 'onOffer' ? formatPrice(t.onOfferUsd) : String(t[key as 'available' | 'reserved' | 'sold']);
  }
  if (fresh) lotsBody.querySelector(`tr[data-id="${fresh}"]`)?.classList.add('is-fresh');
  applyFilter();
}

function restoreFocus(): void {
  const r = returnTo;
  returnTo = null;
  if (!r) return;
  const row = lotsBody.querySelector<HTMLTableRowElement>(`tr[data-id="${r.id}"]`);
  const same = row?.querySelector<HTMLButtonElement>(`button[data-act="${r.act}"]${r.to ? `[data-to="${r.to}"]` : ''}`);
  // The button may be gone: a lot that was reserved no longer offers Reserve. The row's first button is the next best.
  (same ?? row?.querySelector<HTMLButtonElement>('button') ?? $<HTMLElement>('lots')).focus();
}

async function refresh(fresh: string | null = null, force = false): Promise<void> {
  const headers: Record<string, string> = force || stamp === '' ? {} : { 'If-None-Match': stamp };
  const response = await fetch('/api/admin/state', { headers, cache: 'no-store' });
  if (response.status === 401) return sessionEnded();
  if (response.status !== 200) return;
  stamp = response.headers.get('ETag') ?? '';
  const holder = document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
  const held = holder && lotsBody.contains(holder) ? { id: holder.dataset.id ?? '', act: holder.dataset.act ?? '', to: holder.dataset.to ?? '' } : null;
  state = (await response.json()) as AdminState;
  render(fresh);
  if (held && !returnTo) {
    returnTo = held;
    restoreFocus();
  }
}

function sessionEnded(): void {
  say(s.mSession);
  window.setTimeout(() => window.location.assign(localePath(data.lang, '/admin/sign-in')), 1800);
}

async function send(id: string, kind: 'status' | 'price', payload: Record<string, unknown>): Promise<void> {
  const lot = lotById(id);
  if (!lot) return;
  let response: Response;
  try {
    response = await fetch(`/api/admin/lots/${id}/${kind}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, expectedVersion: lot.version }),
    });
  } catch {
    say(s.mError);
    return;
  }
  if (response.status === 401) return sessionEnded();
  const body = (await response.json().catch(() => ({}))) as { lot?: AdminLot } & Partial<ApiError>;
  if (response.ok && body.lot) {
    say(
      kind === 'status'
        ? fill(s.mSaved, { id, status: statusLabel(body.lot.status, s).toLowerCase() })
        : fill(s.mPriceSaved, { id, price: formatPrice(body.lot.priceUsd) }),
    );
  } else if (response.status === 409 && body.current) {
    say(fill(s.mConflict, { id, status: statusLabel(body.current.status, s).toLowerCase() }));
  } else if (response.status === 403) say(s.mForbidden);
  else if (response.status === 422 && body.error === 'note_required') say(s.mNoteNeeded);
  else say(s.mError);
  await refresh(response.ok ? id : null, true);
  restoreFocus();
}

function fieldError(input: HTMLInputElement, errId: string, message: string): void {
  const err = $<HTMLParagraphElement>(errId);
  err.textContent = message;
  err.hidden = message === '';
  if (message) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

lotsBody.addEventListener('click', (event) => {
  const button = (event.target as Element).closest<HTMLButtonElement>('button[data-act]');
  const id = button?.dataset.id;
  const lot = id ? lotById(id) : undefined;
  if (!button || !id || !lot) return;
  returnTo = { id, act: button.dataset.act ?? '', to: button.dataset.to ?? '' };
  if (button.dataset.act === 'status' && isStatus(button.dataset.to)) {
    const to = button.dataset.to;
    pending = { id, to };
    const required = noteRequired(lot.status, to);
    $<HTMLHeadingElement>('dlg-status-h').textContent = fill(s.dlgStatusTitle, { action: actionLabel(lot.status, to, s), id });
    $<HTMLParagraphElement>('dlg-status-lot').textContent = fill(s.auditFromTo, { from: statusLabel(lot.status, s), to: statusLabel(to, s) });
    $<HTMLParagraphElement>('dlg-note-help').textContent = required ? s.dlgNoteRequired : s.dlgNoteHelp;
    note.required = required;
    note.value = '';
    fieldError(note, 'dlg-note-err', '');
    statusDialog.showModal();
  } else if (button.dataset.act === 'price') {
    pendingPrice = id;
    $<HTMLHeadingElement>('dlg-price-h').textContent = fill(s.dlgPriceTitle, { id });
    priceInput.value = String(lot.priceUsd);
    fieldError(priceInput, 'dlg-price-err', '');
    priceDialog.showModal();
    priceInput.select();
  }
});

$<HTMLFormElement>('dlg-status-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (!pending) return;
  if (note.required && note.value.trim() === '') {
    fieldError(note, 'dlg-note-err', s.mNoteNeeded);
    note.focus();
    return;
  }
  const { id, to } = pending;
  pending = null;
  statusDialog.close();
  void send(id, 'status', { to, note: note.value });
});

$<HTMLFormElement>('dlg-price-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (!pendingPrice) return;
  const digits = priceInput.value.replace(/[\s,.$US]/gi, '');
  const value = /^\d+$/.test(digits) ? Number(digits) : NaN;
  if (!isValidPrice(value) || value === lotById(pendingPrice)?.priceUsd) {
    fieldError(priceInput, 'dlg-price-err', s.mPriceInvalid);
    priceInput.focus();
    return;
  }
  const id = pendingPrice;
  pendingPrice = null;
  priceDialog.close();
  void send(id, 'price', { priceUsd: value });
});

for (const dialog of [statusDialog, priceDialog]) {
  dialog.querySelector<HTMLButtonElement>('[data-close]')?.addEventListener('click', () => dialog.close());
  // Closed without a change (Cancel or Escape): focus returns to the button that opened it.
  dialog.addEventListener('close', () => {
    if (dialog === statusDialog && pending) {
      pending = null;
      restoreFocus();
    }
    if (dialog === priceDialog && pendingPrice) {
      pendingPrice = null;
      restoreFocus();
    }
  });
}

search.addEventListener('input', applyFilter);
for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="a-status"]')) radio.addEventListener('change', applyFilter);

/* Two agents at two desks see each other's changes: the desk polls like the public plan does. */
let timer = 0;
function schedule(): void {
  window.clearTimeout(timer);
  if (document.hidden) return;
  timer = window.setTimeout(() => {
    const busy = statusDialog.open || priceDialog.open;
    void (busy ? Promise.resolve() : refresh().catch(() => undefined)).then(schedule);
  }, data.pollMs);
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void refresh().catch(() => undefined).then(schedule);
});

document.body.classList.add('js');
applyFilter();
schedule();
