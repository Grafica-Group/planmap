import { BLOCK_IDS, PLAN_LOTS } from '../../data/plan.ts';
import { escapeHtml as e, fill, formatArea, formatPrice, statusLabel } from '../../shared/format.ts';
import { localePath, strings } from '../../shared/i18n.ts';
import type { Strings } from '../../shared/i18n.ts';
import type { Lang, LotStatus, PublicLot, PublicState } from '../../shared/types.ts';
import { STATUSES } from '../../shared/types.ts';
import type { MapPageData } from '../../shared/page-data.ts';
import { footer, mark, page } from './layout.ts';
import { planSvg } from './plan-svg.ts';

export const POLL_MS = 4000;
const PRICE_STEPS = [25_000, 30_000, 35_000] as const;

export function countByStatus(lots: readonly PublicLot[]): Record<LotStatus, number> {
  const counts: Record<LotStatus, number> = { available: 0, reserved: 0, sold: 0 };
  for (const lot of lots) counts[lot.status]++;
  return counts;
}

export function badge(status: LotStatus, s: Strings): string {
  return `<span class="badge badge-${status}">${e(statusLabel(status, s))}</span>`;
}

function header(lang: Lang, s: Strings): string {
  const other: Lang = lang === 'en' ? 'es' : 'en';
  const links = `<a href="#plan">${e(s.navPlan)}</a><a href="#how">${e(s.navHow)}</a><a href="#contact">${e(s.navContact)}</a>`;
  const langLink = `<a class="lang" href="${localePath(other, '/')}" lang="${other}" hreflang="${other}" aria-label="${e(s.langOtherLabel)}">${e(s.langOther)}</a>`;
  return `<a class="skip" href="#plan">${e(s.skip)}</a>
<header class="hd" id="top">
  <div class="wrap hd-in">
    <a class="brand" href="${localePath(lang, '/')}" aria-label="${e(s.homeLabel)}">${mark()}<span class="brand-name">${e(s.siteName)}</span></a>
    <nav class="nav" aria-label="${e(s.navLabel)}">${links}</nav>
    <div class="hd-end">
      ${langLink}
      <a class="btn btn-sm hd-cta" href="#contact">${e(s.ctaAsk)}</a>
      <button class="menu-btn" type="button" id="menu-btn" aria-expanded="false" aria-controls="menu" aria-label="${e(s.menuOpen)}" data-open="${e(s.menuOpen)}" data-close="${e(s.menuClose)}">
        <svg class="i-bars" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false"><path d="M3 6.5h18M3 12h18M3 17.5h18"/></svg>
        <svg class="i-x" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false"><path d="M5 5l14 14M19 5 5 19"/></svg>
      </button>
    </div>
  </div>
  <div class="menu" id="menu" hidden>
    <nav class="menu-nav" aria-label="${e(s.navLabel)}">${links}${langLink}</nav>
    <a class="btn menu-cta" href="#contact">${e(s.ctaAsk)}</a>
  </div>
</header>`;
}

function toolbar(s: Strings): string {
  const chips = STATUSES.map(
    (st) =>
      `<label class="chip chip-${st}"><input type="checkbox" name="status" value="${st}" checked><span class="chip-box" aria-hidden="true"></span><span>${e(statusLabel(st, s))}</span></label>`,
  ).join('');
  return `<div class="toolbar" id="toolbar">
  <div class="seg" role="group" aria-label="${e(s.viewLabel)}">
    <button type="button" class="seg-btn" data-view="map" aria-pressed="true">${e(s.viewMap)}</button>
    <button type="button" class="seg-btn" data-view="list" aria-pressed="false">${e(s.viewList)}</button>
  </div>
  <fieldset class="chips"><legend class="vh">${e(s.fStatus)}</legend>${chips}</fieldset>
  <div class="selects">
    <label class="pick"><span>${e(s.fBlock)}</span>
      <select id="f-block"><option value="">${e(s.fAllBlocks)}</option>${BLOCK_IDS.map((b) => `<option value="${b}">${e(fill(s.fBlockN, { b }))}</option>`).join('')}</select>
    </label>
    <label class="pick"><span>${e(s.fMaxPrice)}</span>
      <select id="f-price"><option value="">${e(s.fAnyPrice)}</option>${PRICE_STEPS.map((p) => `<option value="${p}">${formatPrice(p)}</option>`).join('')}</select>
    </label>
    <label class="pick"><span>${e(s.sortBy)}</span>
      <select id="f-sort"><option value="lot">${e(s.sortLot)}</option><option value="price">${e(s.sortPriceAsc)}</option><option value="area">${e(s.sortAreaDesc)}</option></select>
    </label>
  </div>
  <div class="toolbar-end">
    <p class="count" id="count" role="status"></p>
    <button type="button" class="link-btn" id="f-reset" hidden>${e(s.fReset)}</button>
  </div>
</div>`;
}

export function listRow(lot: PublicLot, s: Strings): string {
  const price = lot.priceUsd === null ? s.priceSold : formatPrice(lot.priceUsd);
  return `<tr role="row" data-id="${lot.id}" data-status="${lot.status}">
<th role="rowheader" scope="row"><span class="cell-k" aria-hidden="true">${e(s.thLot)}</span><span class="mono">${lot.id}</span></th>
<td role="cell"><span class="cell-k" aria-hidden="true">${e(s.thBlock)}</span>${lot.block}</td>
<td role="cell"><span class="cell-k" aria-hidden="true">${e(s.thArea)}</span><span class="mono">${formatArea(lot.areaM2)}</span></td>
<td role="cell" data-cell="price"><span class="cell-k" aria-hidden="true">${e(s.thPrice)}</span><span class="mono">${e(price)}</span></td>
<td role="cell" data-cell="status"><span class="cell-k" aria-hidden="true">${e(s.thStatus)}</span>${badge(lot.status, s)}</td>
<td role="cell"><button type="button" class="btn btn-sm btn-outline" data-show="${lot.id}" aria-label="${e(fill(s.viewLotAria, { id: lot.id }))}">${e(s.viewLot)}</button></td>
</tr>`;
}

function listTable(lots: readonly PublicLot[], s: Strings): string {
  return `<table class="lots" role="table" id="lots-table">
<caption class="vh">${e(s.listCaption)}</caption>
<thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">${e(s.thLot)}</th><th role="columnheader" scope="col">${e(s.thBlock)}</th><th role="columnheader" scope="col">${e(s.thArea)}</th><th role="columnheader" scope="col">${e(s.thPrice)}</th><th role="columnheader" scope="col">${e(s.thStatus)}</th><th role="columnheader" scope="col">${e(s.thAction)}</th></tr></thead>
<tbody role="rowgroup" id="lots-body">${lots.map((l) => listRow(l, s)).join('')}</tbody>
</table>
<p class="empty" id="list-empty" hidden>${e(s.empty)}</p>`;
}

function contact(lang: Lang, s: Strings, lots: readonly PublicLot[], sent: boolean): string {
  const field = (id: string, label: string, control: string): string =>
    `<div class="field"><label for="${id}">${e(label)}</label>${control}<p class="err" id="${id}-err" hidden></p></div>`;
  const options = lots
    .filter((l) => l.status !== 'sold')
    .map((l) => `<option value="${l.id}">${e(s.lot)} ${l.id} · ${formatArea(l.areaM2)}</option>`)
    .join('');
  return `<section class="band band-light" id="contact" aria-labelledby="contact-h">
  <div class="wrap contact">
    <div class="contact-text">
      <p class="eyebrow">${e(s.navContact)}</p>
      <h2 id="contact-h">${e(s.contactTitle)}</h2>
      <p class="lead">${e(s.contactLead)}</p>
      <p class="small">${e(s.privacy)}</p>
      <p class="small">${e(s.demoNote)}</p>
    </div>
    <form class="form" id="enquiry" method="post" action="/api/enquiries" novalidate>
      <input type="hidden" name="lang" value="${lang}">
      ${field('e-name', s.fName, '<input id="e-name" name="name" type="text" autocomplete="name" maxlength="80" required aria-describedby="e-name-err">')}
      ${field('e-contact', s.fContact, '<input id="e-contact" name="contact" type="text" maxlength="120" required aria-describedby="e-contact-err">')}
      ${field('e-lot', s.fLot, `<select id="e-lot" name="lotId"><option value="">${e(s.fAnyLot)}</option>${options}</select>`)}
      ${field('e-message', s.fMessage, '<textarea id="e-message" name="message" rows="4" maxlength="1000" aria-describedby="e-message-err"></textarea>')}
      <div class="trap" aria-hidden="true"><label for="e-website">${e(s.fWebsite)}</label><input id="e-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
      <div class="form-end">
        <button class="btn" type="submit">${e(s.send)}</button>
        <p class="form-status" id="enquiry-status" role="status">${sent ? e(s.sent) : ''}</p>
      </div>
    </form>
  </div>
</section>`;
}

export function mapPage(lang: Lang, origin: string, state: PublicState, indexable: boolean, sent: boolean): string {
  const s = strings(lang);
  const counts = countByStatus(state.lots);
  const centers: Record<string, readonly [number, number]> = {};
  const outlines: Record<string, string> = {};
  for (const lot of PLAN_LOTS) {
    centers[lot.id] = lot.center;
    outlines[lot.id] = lot.points.map((p) => `${p[0]},${p[1]}`).join(' ');
  }
  const data: MapPageData = { lang, pollMs: POLL_MS, state, centers, outlines, s };

  const body = `${header(lang, s)}
<main id="main">
  <section class="intro" id="intro">
    <div class="wrap intro-in">
      <div>
        <p class="eyebrow">${e(s.eyebrow)}</p>
        <h1>${e(s.h1)}</h1>
      </div>
      <div class="intro-side">
        <p class="lead">${e(s.lead)}</p>
        <ul class="tally" aria-label="${e(s.fLots)}">
          <li><span class="dot dot-available" aria-hidden="true"></span><span data-count="available">${e(fill(s.cAvailable, { n: counts.available }))}</span></li>
          <li><span class="dot dot-reserved" aria-hidden="true"></span><span data-count="reserved">${e(fill(s.cReserved, { n: counts.reserved }))}</span></li>
          <li><span class="dot dot-sold" aria-hidden="true"></span><span data-count="sold">${e(fill(s.cSold, { n: counts.sold }))}</span></li>
        </ul>
      </div>
    </div>
  </section>

  <section class="work" id="plan" aria-label="${e(s.planLabel)}" tabindex="-1">
    <div class="wrap">
      ${toolbar(s)}
      <div class="stage">
        <div class="panel" id="view-map">
          <div class="plan-bar">
            <p class="live" id="live" role="status"><span class="live-dot" aria-hidden="true"></span><span id="live-text">${e(s.liveIdle)}</span></p>
            <div class="zoom" role="group" aria-label="${e(s.zoomLabel)}">
              <button type="button" class="icon-btn" id="zoom-out" aria-label="${e(s.zoomOut)}"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M5 12h14"/></svg></button>
              <button type="button" class="icon-btn" id="zoom-in" aria-label="${e(s.zoomIn)}"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M5 12h14M12 5v14"/></svg></button>
              <button type="button" class="icon-btn" id="zoom-reset" aria-label="${e(s.zoomReset)}"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button>
            </div>
          </div>
          <div class="plan-scroll" id="plan-scroll" data-zoom="1">${planSvg(state.lots, s)}</div>
          <p class="vh" id="plan-help">${e(s.planHelp)}</p>
          <div class="plan-foot">
            <ul class="legend" aria-label="${e(s.legend)}">
              <li><span class="swatch swatch-available" aria-hidden="true"></span>${e(s.stAvailable)}</li>
              <li><span class="swatch swatch-reserved" aria-hidden="true"></span>${e(s.stReserved)}</li>
              <li><span class="swatch swatch-sold" aria-hidden="true"></span>${e(s.stSold)}</li>
            </ul>
            <p class="small">${e(s.scaleNote)}</p>
          </div>
        </div>
        <div class="panel panel-list" id="view-list">${listTable(state.lots, s)}</div>
        <aside class="card" id="card" aria-labelledby="card-title">
          <button type="button" class="icon-btn card-close" id="card-close" aria-label="${e(s.close)}" hidden><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="M5 5l14 14M19 5 5 19"/></svg></button>
          <div id="card-body">
            <h2 class="card-title" id="card-title">${e(s.cardPickTitle)}</h2>
            <p>${e(s.cardPick)}</p>
          </div>
        </aside>
      </div>
    </div>
  </section>

  <section class="band band-dark" id="how" aria-labelledby="how-h">
    <div class="wrap">
      <p class="eyebrow">${e(s.navHow)}</p>
      <h2 id="how-h">${e(s.howTitle)}</h2>
      <ol class="steps">
        <li><span class="step-n mono" aria-hidden="true">01</span><h3>${e(s.how1t)}</h3><p>${e(s.how1)}</p></li>
        <li><span class="step-n mono" aria-hidden="true">02</span><h3>${e(s.how2t)}</h3><p>${e(s.how2)}</p></li>
        <li><span class="step-n mono" aria-hidden="true">03</span><h3>${e(s.how3t)}</h3><p>${e(s.how3)}</p></li>
      </ol>
    </div>
  </section>

  ${contact(lang, s, state.lots, sent)}
</main>
${footer(lang, counts)}
<a class="btn sticky-cta" id="sticky-cta" href="#contact" hidden>${e(s.ctaAsk)}</a>`;

  return page({
    lang,
    origin,
    path: '/',
    title: s.metaTitle,
    description: s.metaDesc,
    indexable,
    body,
    scripts: ['map.js'],
    data,
    bodyClass: 'page-map no-js',
  });
}

export function notFoundPage(lang: Lang, origin: string, path: string): string {
  const s = strings(lang);
  const body = `<header class="hd"><div class="wrap hd-in"><a class="brand" href="${localePath(lang, '/')}" aria-label="${e(s.homeLabel)}">${mark()}<span class="brand-name">${e(s.siteName)}</span></a></div></header>
<main id="main" class="simple"><div class="wrap simple-in">
  <p class="eyebrow mono">404</p>
  <h1>${e(s.notFoundTitle)}</h1>
  <p class="lead">${e(s.notFoundBody)}</p>
  <p><a class="btn" href="${localePath(lang, '/')}">${e(s.backHome)}</a></p>
</div></main>
${footer(lang, null)}`;
  return page({ lang, origin, path, title: `${s.notFoundTitle} · ${s.siteName}`, description: s.notFoundBody, indexable: false, body, scripts: [], bodyClass: 'page-simple' });
}
