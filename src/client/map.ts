import { escapeHtml as e, fill, formatArea, formatPrice, lotLabel, pricePerM2, statusLabel } from '../shared/format.ts';
import type { MapPageData } from '../shared/page-data.ts';
import type { LotStatus, PublicLot, PublicState } from '../shared/types.ts';
import { STATUSES } from '../shared/types.ts';
import { $, initEnquiryForm, initMenu, readPageData } from './common.ts';

/**
 * The map page. The server has already drawn the plan, the list and the counts; this script makes them one thing:
 * filters, selection, keyboard movement over the plan, and the poll that changes a lot's status without a reload.
 */

const data = readPageData<MapPageData>();
const s = data.s;
const order = data.state.lots.map((l) => l.id);
const lots = new Map<string, PublicLot>(data.state.lots.map((l) => [l.id, l]));
let version = data.state.version;

const filters = { statuses: new Set<LotStatus>(STATUSES), block: '', maxPrice: 0, sort: 'lot' };
let selected: string | null = null;
let view: 'map' | 'list' = 'map';

const body = document.body;
const listbox = $<SVGGElement>('plan-lots');
const scroller = $<HTMLDivElement>('plan-scroll');
const selRing = $<SVGPolygonElement>('sel-ring');
const focusRing = $<SVGPolygonElement>('focus-ring');
const tbody = $<HTMLTableSectionElement>('lots-body');
const cardBody = $<HTMLDivElement>('card-body');
const cardClose = $<HTMLButtonElement>('card-close');
const count = $<HTMLParagraphElement>('count');
const reset = $<HTMLButtonElement>('f-reset');
const live = $<HTMLParagraphElement>('live');
const liveText = $<HTMLSpanElement>('live-text');
const phone = window.matchMedia('(max-width: 768px)');

function lotEl(id: string): SVGGElement | null {
  return document.getElementById(`lot-${id}`) as SVGGElement | null;
}

function matches(lot: PublicLot): boolean {
  if (!filters.statuses.has(lot.status)) return false;
  if (filters.block !== '' && lot.block !== filters.block) return false;
  // A sold lot publishes no price, so it cannot answer a price filter.
  if (filters.maxPrice > 0 && (lot.priceUsd === null || lot.priceUsd > filters.maxPrice)) return false;
  return true;
}

function filtersAreDefault(): boolean {
  return filters.statuses.size === STATUSES.length && filters.block === '' && filters.maxPrice === 0;
}

function sorted(): PublicLot[] {
  const all = order.map((id) => lots.get(id) as PublicLot);
  if (filters.sort === 'price') {
    return all.sort((a, b) => (a.priceUsd ?? Number.MAX_SAFE_INTEGER) - (b.priceUsd ?? Number.MAX_SAFE_INTEGER) || order.indexOf(a.id) - order.indexOf(b.id));
  }
  if (filters.sort === 'area') return all.sort((a, b) => b.areaM2 - a.areaM2);
  return all;
}

function hatchFill(status: LotStatus): string {
  return status === 'reserved' ? 'url(#hatch-reserved)' : status === 'sold' ? 'url(#hatch-sold)' : 'none';
}

/** Draws the current state into what the server already built: the plan, the table, the counts and the card. */
function render(): void {
  let shown = 0;
  const counts: Record<LotStatus, number> = { available: 0, reserved: 0, sold: 0 };
  for (const lot of lots.values()) {
    counts[lot.status]++;
    const ok = matches(lot);
    if (ok) shown++;
    const g = lotEl(lot.id);
    if (g) {
      g.dataset.status = lot.status;
      g.setAttribute('aria-label', lotLabel(lot, s));
      g.classList.toggle('is-dim', !ok);
      g.querySelector('.lot-hatch')?.setAttribute('fill', hatchFill(lot.status));
    }
  }
  for (const lot of sorted()) {
    const row = tbody.querySelector<HTMLTableRowElement>(`tr[data-id="${lot.id}"]`);
    if (!row) continue;
    row.hidden = !matches(lot);
    if (row.dataset.status !== lot.status) {
      row.dataset.status = lot.status;
      const cell = row.querySelector('[data-cell="status"] .badge');
      if (cell) {
        cell.className = `badge badge-${lot.status}`;
        cell.textContent = statusLabel(lot.status, s);
      }
    }
    const price = row.querySelector('[data-cell="price"] .mono');
    if (price) price.textContent = lot.priceUsd === null ? s.priceSold : formatPrice(lot.priceUsd);
    tbody.append(row);
  }
  count.textContent = fill(s.resultCount, { n: shown, t: lots.size });
  reset.hidden = filtersAreDefault();
  $<HTMLParagraphElement>('list-empty').hidden = shown > 0;
  $<HTMLTableElement>('lots-table').hidden = shown === 0;
  for (const el of document.querySelectorAll<HTMLElement>('[data-count]')) {
    const key = el.dataset.count as LotStatus;
    const template = key === 'available' ? s.cAvailable : key === 'reserved' ? s.cReserved : s.cSold;
    el.textContent = fill(template, { n: counts[key] });
  }
  renderCard();
}

function renderCard(): void {
  const lot = selected ? lots.get(selected) : undefined;
  body.classList.toggle('has-lot', Boolean(lot));
  cardClose.hidden = !lot;
  if (!lot) {
    cardBody.innerHTML = `<h2 class="card-title" id="card-title">${e(s.cardPickTitle)}</h2><p>${e(s.cardPick)}</p>`;
    return;
  }
  const price = lot.priceUsd === null ? s.priceSold : formatPrice(lot.priceUsd);
  const perM2 = lot.priceUsd === null ? '' : `<div><dt>${e(s.cPerM2)}</dt><dd class="mono">${pricePerM2(lot.priceUsd, lot.areaM2)}</dd></div>`;
  const note = lot.status === 'sold' ? s.soldNote : lot.status === 'reserved' ? s.reservedNote : '';
  const action =
    lot.status === 'sold'
      ? `<button type="button" class="btn btn-outline" data-card="available">${e(s.seeAvailable)}</button>`
      : `<button type="button" class="btn" data-card="ask">${e(s.askThis)}</button>`;
  cardBody.innerHTML = `<div class="card-head"><h2 class="card-title" id="card-title">${e(s.lot)} <span class="mono">${lot.id}</span></h2><span class="badge badge-${lot.status}">${e(statusLabel(lot.status, s))}</span></div>
<dl>
<div><dt>${e(s.cArea)}</dt><dd class="mono">${formatArea(lot.areaM2)}</dd></div>
<div><dt>${e(s.cPrice)}</dt><dd class="mono">${e(price)}</dd></div>
<div><dt>${e(s.cBlock)}</dt><dd>${lot.block}</dd></div>
${perM2}
</dl>
${note ? `<p class="card-note">${e(note)}</p>` : ''}
${action}`;
}

function select(id: string | null, focus = false): void {
  selected = id && lots.has(id) ? id : null;
  for (const g of listbox.querySelectorAll<SVGGElement>('.lot')) {
    const on = g.dataset.id === selected;
    g.setAttribute('aria-selected', String(on));
  }
  selRing.setAttribute('points', selected ? (data.outlines[selected] ?? '') : '');
  if (selected) setTabStop(selected);
  const url = new URL(window.location.href);
  if (selected) url.searchParams.set('lot', selected);
  else url.searchParams.delete('lot');
  url.searchParams.delete('sent');
  window.history.replaceState(null, '', url);
  renderCard();
  // On a phone the card is a sheet over the lower part of the screen: bring the plan up so the lot stays in sight.
  if (selected && phone.matches && view === 'map') scroller.scrollIntoView({ block: 'start' });
  if (selected && focus) focusLot(selected);
}

/** One Tab stop for the whole plan: the lot that holds it is the one the arrow keys last reached. */
function setTabStop(id: string): void {
  for (const g of listbox.querySelectorAll<SVGGElement>('.lot')) g.setAttribute('tabindex', g.dataset.id === id ? '0' : '-1');
}

function focusLot(id: string): void {
  const g = lotEl(id);
  if (!g) return;
  setTabStop(id);
  g.focus({ preventScroll: true });
  g.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/** The nearest lot in the direction of the arrow, among the lots the filters leave on. */
function neighbour(from: string, dx: number, dy: number): string | null {
  const here = data.centers[from];
  if (!here) return null;
  let best: string | null = null;
  let bestScore = Infinity;
  for (const lot of lots.values()) {
    if (lot.id === from || !matches(lot)) continue;
    const c = data.centers[lot.id];
    if (!c) continue;
    const along = (c[0] - here[0]) * dx + (c[1] - here[1]) * dy;
    const across = Math.abs((c[0] - here[0]) * dy) + Math.abs((c[1] - here[1]) * dx);
    if (along <= 4) continue;
    // Straight ahead beats near but off to the side.
    const score = along + across * 2.5;
    if (score < bestScore) {
      bestScore = score;
      best = lot.id;
    }
  }
  return best;
}

listbox.addEventListener('keydown', (event) => {
  const g = (event.target as Element).closest<SVGGElement>('.lot');
  const id = g?.dataset.id;
  if (!id) return;
  const moves: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
  const move = moves[event.key];
  let target: string | null = null;
  if (move) target = neighbour(id, move[0], move[1]);
  else if (event.key === 'Home') target = order.find((o) => matches(lots.get(o) as PublicLot)) ?? null;
  else if (event.key === 'End') target = [...order].reverse().find((o) => matches(lots.get(o) as PublicLot)) ?? null;
  else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    select(id);
    return;
  } else if (event.key === 'Escape' && selected) {
    select(null);
    return;
  } else return;
  event.preventDefault();
  if (target) focusLot(target);
});

listbox.addEventListener('click', (event) => {
  const id = (event.target as Element).closest<SVGGElement>('.lot')?.dataset.id;
  if (id) select(id === selected ? null : id);
});
listbox.addEventListener('focusin', (event) => {
  const g = (event.target as Element).closest<SVGGElement>('.lot');
  const id = g?.dataset.id;
  // The ring is drawn only for keyboard focus, as :focus-visible would.
  focusRing.setAttribute('points', id && g?.matches(':focus-visible') ? (data.outlines[id] ?? '') : '');
});
listbox.addEventListener('focusout', () => focusRing.setAttribute('points', ''));

function setView(next: 'map' | 'list'): void {
  view = next;
  body.classList.toggle('view-map', view === 'map');
  body.classList.toggle('view-list', view === 'list');
  for (const btn of document.querySelectorAll<HTMLButtonElement>('.seg-btn')) btn.setAttribute('aria-pressed', String(btn.dataset.view === view));
}
for (const btn of document.querySelectorAll<HTMLButtonElement>('.seg-btn')) {
  btn.addEventListener('click', () => setView(btn.dataset.view === 'list' ? 'list' : 'map'));
}

tbody.addEventListener('click', (event) => {
  const id = (event.target as Element).closest<HTMLButtonElement>('[data-show]')?.dataset.show;
  if (!id) return;
  setView('map');
  select(id, true);
});

cardBody.addEventListener('click', (event) => {
  const act = (event.target as Element).closest<HTMLButtonElement>('[data-card]')?.dataset.card;
  if (act === 'ask' && selected) {
    const id = selected;
    const lotField = $<HTMLSelectElement>('e-lot');
    if ([...lotField.options].some((o) => o.value === id)) lotField.value = id;
    select(null);
    $<HTMLElement>('contact').scrollIntoView();
    $<HTMLInputElement>('e-name').focus({ preventScroll: true });
  } else if (act === 'available') {
    filters.statuses = new Set<LotStatus>(['available']);
    syncControls();
    select(null);
    render();
  }
});
cardClose.addEventListener('click', () => {
  const id = selected;
  select(null);
  if (id) lotEl(id)?.focus({ preventScroll: true });
});

const statusBoxes = [...document.querySelectorAll<HTMLInputElement>('input[name="status"]')];
const blockPick = $<HTMLSelectElement>('f-block');
const pricePick = $<HTMLSelectElement>('f-price');
const sortPick = $<HTMLSelectElement>('f-sort');

function syncControls(): void {
  for (const box of statusBoxes) box.checked = filters.statuses.has(box.value as LotStatus);
  blockPick.value = filters.block;
  pricePick.value = filters.maxPrice === 0 ? '' : String(filters.maxPrice);
}
for (const box of statusBoxes) {
  box.addEventListener('change', () => {
    if (box.checked) filters.statuses.add(box.value as LotStatus);
    else filters.statuses.delete(box.value as LotStatus);
    render();
  });
}
blockPick.addEventListener('change', () => {
  filters.block = blockPick.value;
  render();
});
pricePick.addEventListener('change', () => {
  filters.maxPrice = Number(pricePick.value) || 0;
  render();
});
sortPick.addEventListener('change', () => {
  filters.sort = sortPick.value;
  render();
});
reset.addEventListener('click', () => {
  filters.statuses = new Set<LotStatus>(STATUSES);
  filters.block = '';
  filters.maxPrice = 0;
  syncControls();
  render();
  statusBoxes[0]?.focus();
});

/* Zoom: three sizes of the drawing inside a scrolling frame, so panning is the browser's own scroll. */
function setZoom(level: number): void {
  const z = Math.min(3, Math.max(1, level));
  const midX = (scroller.scrollLeft + scroller.clientWidth / 2) / scroller.scrollWidth;
  const midY = (scroller.scrollTop + scroller.clientHeight / 2) / scroller.scrollHeight;
  scroller.dataset.zoom = String(z);
  scroller.scrollLeft = midX * scroller.scrollWidth - scroller.clientWidth / 2;
  scroller.scrollTop = midY * scroller.scrollHeight - scroller.clientHeight / 2;
  $<HTMLButtonElement>('zoom-out').disabled = z === 1;
  $<HTMLButtonElement>('zoom-in').disabled = z === 3;
  $<HTMLButtonElement>('zoom-reset').disabled = z === 1;
}
const zoomNow = (): number => Number(scroller.dataset.zoom) || 1;
$<HTMLButtonElement>('zoom-in').addEventListener('click', () => setZoom(zoomNow() + 1));
$<HTMLButtonElement>('zoom-out').addEventListener('click', () => setZoom(zoomNow() - 1));
$<HTMLButtonElement>('zoom-reset').addEventListener('click', () => setZoom(1));

/* The live part: ask for the lots every few seconds, sending the version this page holds. Unchanged is a 304. */
let failures = 0;
let timer = 0;

function announce(changed: PublicLot[]): void {
  const lines = changed.slice(0, 3).map((lot) => fill(s.liveChanged, { id: lot.id, status: statusLabel(lot.status, s).toLowerCase() }));
  liveText.textContent = lines.join(' ');
  live.classList.add('is-new');
  for (const lot of changed) {
    const g = lotEl(lot.id);
    if (!g) continue;
    g.classList.add('is-changed');
    window.setTimeout(() => g.classList.remove('is-changed'), 3000);
  }
}

function apply(state: PublicState): void {
  const changed: PublicLot[] = [];
  for (const next of state.lots) {
    const prev = lots.get(next.id);
    if (prev && prev.status !== next.status) changed.push(next);
    lots.set(next.id, next);
  }
  version = state.version;
  render();
  if (changed.length > 0) announce(changed);
}

async function poll(): Promise<void> {
  try {
    const response = await fetch('/api/lots', { headers: { 'If-None-Match': `"v${version}"` }, cache: 'no-store' });
    if (response.status === 200) apply((await response.json()) as PublicState);
    else if (response.status !== 304) throw new Error(String(response.status));
    if (failures > 0) liveText.textContent = s.liveIdle;
    failures = 0;
    live.classList.remove('is-off');
  } catch {
    failures++;
    if (failures >= 2) {
      live.classList.add('is-off');
      live.classList.remove('is-new');
      liveText.textContent = s.offline;
    }
  }
}

function schedule(): void {
  window.clearTimeout(timer);
  if (document.hidden) return;
  // After failures the page asks less often, up to once in 30 seconds.
  const wait = Math.min(30_000, data.pollMs * 2 ** Math.min(failures, 3));
  timer = window.setTimeout(() => void poll().then(schedule), wait);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) window.clearTimeout(timer);
  else void poll().then(schedule);
});

/* DS29: the floating call to action shows on phones once the intro has scrolled past, and steps aside at the form. */
const sticky = $<HTMLAnchorElement>('sticky-cta');
const seen = { intro: true, form: false };
const watcher = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.target.id === 'intro') seen.intro = entry.isIntersecting;
    if (entry.target.id === 'enquiry') seen.form = entry.isIntersecting;
  }
  sticky.hidden = seen.intro || seen.form;
});
watcher.observe($<HTMLElement>('intro'));
watcher.observe($<HTMLElement>('enquiry'));

body.classList.remove('no-js');
body.classList.add('js');
initMenu();
initEnquiryForm(s);
setView('map');
setZoom(phone.matches ? 2 : 1);
render();
const wanted = new URL(window.location.href).searchParams.get('lot');
if (wanted && lots.has(wanted)) select(wanted);
schedule();
