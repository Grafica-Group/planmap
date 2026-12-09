import { adminLotRows, auditRows, deskTotals, enquiryRows } from '../../shared/admin-view.ts';
import { DEMO_PASSWORD } from '../../shared/demo.ts';
import { escapeHtml as e, fill, formatPrice } from '../../shared/format.ts';
import { localePath, strings } from '../../shared/i18n.ts';
import type { Strings } from '../../shared/i18n.ts';
import type { AdminPageData } from '../../shared/page-data.ts';
import { NOTE_MAX, PRICE_MAX, PRICE_MIN } from '../../shared/transitions.ts';
import type { AdminState, Lang, SessionUser } from '../../shared/types.ts';
import { STATUSES } from '../../shared/types.ts';
import { footer, mark, page } from './layout.ts';


function deskHeader(lang: Lang, s: Strings, user: SessionUser | null, path: string): string {
  const other: Lang = lang === 'en' ? 'es' : 'en';
  const who = user
    ? `<span class="who">${e(fill(s.signedInAs, { name: user.name, role: user.role === 'manager' ? s.roleManager : s.roleAgent }))}</span>
       <form method="post" action="${localePath(lang, '/admin/sign-out')}"><button class="btn btn-sm btn-outline" type="submit">${e(s.signOut)}</button></form>`
    : '';
  return `<a class="skip" href="#main">${e(s.adminTitle)}</a>
<header class="hd hd-desk">
  <div class="wrap hd-in">
    <a class="brand" href="${localePath(lang, '/')}" aria-label="${e(s.homeLabel)}">${mark()}<span class="brand-name">${e(s.siteName)}</span></a>
    <div class="hd-end">
      <a class="lang" href="${localePath(other, path)}" lang="${other}" hreflang="${other}" aria-label="${e(s.langOtherLabel)}">${e(s.langOther)}</a>
      ${who}
    </div>
  </div>
</header>`;
}

export function signInPage(lang: Lang, origin: string, demo: boolean, error: string | null, username: string): string {
  const s = strings(lang);
  const body = `${deskHeader(lang, s, null, '/admin/sign-in')}
<main id="main" class="simple"><div class="wrap simple-in">
  <p class="eyebrow">${e(s.adminTitle)}</p>
  <h1>${e(s.signInTitle)}</h1>
  <form class="form form-narrow" method="post" action="${localePath(lang, '/admin/sign-in')}">
    ${error ? `<p class="form-alert" role="alert" id="signin-error">${e(error)}</p>` : ''}
    <div class="field"><label for="s-user">${e(s.username)}</label><input id="s-user" name="username" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" required value="${e(username)}"></div>
    <div class="field"><label for="s-pass">${e(s.password)}</label><input id="s-pass" name="password" type="password" autocomplete="current-password" required></div>
    <div class="form-end"><button class="btn" type="submit">${e(s.signIn)}</button></div>
  </form>
  ${demo ? `<div class="note-box"><h2>${e(s.demoAccounts)}</h2><p>${e(fill(s.demoAccountsBody, { p: DEMO_PASSWORD }))}</p></div>` : ''}
</div></main>
${footer(lang, null)}`;
  return page({ lang, origin, path: '/admin/sign-in', title: s.signInMeta, description: s.signInTitle, indexable: false, body, scripts: [], bodyClass: 'page-simple' });
}

export function adminPage(lang: Lang, origin: string, state: AdminState, pollMs: number): string {
  const s = strings(lang);
  const t = deskTotals(state.lots);
  const data: AdminPageData = { lang, pollMs, state, s };
  const th = (label: string): string => `<th role="columnheader" scope="col">${e(label)}</th>`;
  const filter = ['', ...STATUSES]
    .map((st, i) => {
      const label = st === '' ? s.aAll : st === 'available' ? s.stAvailable : st === 'reserved' ? s.stReserved : s.stSold;
      return `<label class="chip"><input type="radio" name="a-status" value="${st}"${i === 0 ? ' checked' : ''}><span class="chip-box chip-radio" aria-hidden="true"></span><span>${e(label)}</span></label>`;
    })
    .join('');

  const body = `${deskHeader(lang, s, state.user, '/admin')}
<main id="main" class="desk">
  <div class="wrap">
    <div class="desk-top">
      <div><p class="eyebrow">${e(s.siteName)}</p><h1>${e(s.adminTitle)}</h1></div>
      <nav class="desk-nav" aria-label="${e(s.navLabel)}"><a href="#lots">${e(s.aLots)}</a><a href="#audit">${e(s.aAudit)}</a><a href="#enquiries">${e(s.aEnquiries)}</a><a href="${localePath(lang, '/')}">${e(s.toPublic)}</a></nav>
    </div>
    <ul class="tiles">
      <li class="tile"><span class="tile-n mono" data-total="available">${t.available}</span><span class="tile-k"><span class="dot dot-available" aria-hidden="true"></span>${e(s.stAvailable)}</span></li>
      <li class="tile"><span class="tile-n mono" data-total="reserved">${t.reserved}</span><span class="tile-k"><span class="dot dot-reserved" aria-hidden="true"></span>${e(s.stReserved)}</span></li>
      <li class="tile"><span class="tile-n mono" data-total="sold">${t.sold}</span><span class="tile-k"><span class="dot dot-sold" aria-hidden="true"></span>${e(s.stSold)}</span></li>
      <li class="tile"><span class="tile-n mono" data-total="onOffer">${formatPrice(t.onOfferUsd)}</span><span class="tile-k">${e(s.sOnOffer)}</span></li>
    </ul>
    <p class="desk-status" id="desk-status" role="status"></p>

    <section id="lots" aria-labelledby="lots-h" tabindex="-1">
      <div class="sec-head">
        <h2 id="lots-h">${e(s.aLots)}</h2>
        <div class="desk-tools">
          <label class="pick"><span>${e(s.aSearch)}</span><input id="a-search" type="search" autocomplete="off" spellcheck="false" maxlength="8"></label>
          <fieldset class="chips"><legend class="vh">${e(s.fStatus)}</legend>${filter}</fieldset>
        </div>
      </div>
      <div class="panel">
        <table class="lots lots-desk" role="table"><caption class="vh">${e(s.adminLotsCaption)}</caption>
          <thead role="rowgroup"><tr role="row">${th(s.thLot)}${th(s.thArea)}${th(s.thPrice)}${th(s.thStatus)}${th(s.thNote)}${th(s.thUpdated)}${th(s.thActions)}</tr></thead>
          <tbody role="rowgroup" id="desk-lots">${adminLotRows(state.lots, state.user.role, s, lang)}</tbody>
        </table>
        <p class="empty" id="desk-empty" hidden>${e(s.empty)}</p>
      </div>
    </section>

    <section id="audit" aria-labelledby="audit-h" tabindex="-1">
      <div class="sec-head"><h2 id="audit-h">${e(s.aAudit)}</h2><p class="small">${e(s.auditCaption)}</p></div>
      <div class="panel">
        <table class="lots lots-log" role="table"><caption class="vh">${e(s.auditCaption)}</caption>
          <thead role="rowgroup"><tr role="row">${th(s.thWhen)}${th(s.thWho)}${th(s.thLot)}${th(s.thChange)}${th(s.thNote)}</tr></thead>
          <tbody role="rowgroup" id="desk-audit">${auditRows(state.audit, s, lang)}</tbody>
        </table>
      </div>
    </section>

    <section id="enquiries" aria-labelledby="enq-h" tabindex="-1">
      <div class="sec-head"><h2 id="enq-h">${e(s.aEnquiries)}</h2><p class="small">${e(s.enqCaption)}</p></div>
      <div class="panel">
        <table class="lots lots-log" role="table"><caption class="vh">${e(s.enqCaption)}</caption>
          <thead role="rowgroup"><tr role="row">${th(s.thWhen)}${th(s.thName)}${th(s.thContact)}${th(s.thLot)}${th(s.thMessage)}</tr></thead>
          <tbody role="rowgroup" id="desk-enquiries">${enquiryRows(state.enquiries, s, lang)}</tbody>
        </table>
      </div>
    </section>
  </div>
</main>

<dialog class="dlg" id="dlg-status" aria-labelledby="dlg-status-h">
  <form method="dialog" id="dlg-status-form" novalidate>
    <h2 id="dlg-status-h"></h2>
    <p class="dlg-lot" id="dlg-status-lot"></p>
    <div class="field"><label for="dlg-note">${e(s.dlgNote)}</label><input id="dlg-note" name="note" type="text" maxlength="${NOTE_MAX}" autocomplete="off" aria-describedby="dlg-note-help dlg-note-err"><p class="help" id="dlg-note-help">${e(s.dlgNoteHelp)}</p><p class="err" id="dlg-note-err" hidden></p></div>
    <div class="dlg-end"><button class="btn btn-outline" type="button" value="cancel" data-close>${e(s.dlgCancel)}</button><button class="btn" type="submit" value="ok">${e(s.dlgConfirm)}</button></div>
  </form>
</dialog>
<dialog class="dlg" id="dlg-price" aria-labelledby="dlg-price-h">
  <form method="dialog" id="dlg-price-form" novalidate>
    <h2 id="dlg-price-h"></h2>
    <div class="field"><label for="dlg-price-in">${e(s.dlgPrice)}</label><input id="dlg-price-in" name="price" type="text" inputmode="numeric" autocomplete="off" aria-describedby="dlg-price-err" data-min="${PRICE_MIN}" data-max="${PRICE_MAX}"><p class="err" id="dlg-price-err" hidden></p></div>
    <div class="dlg-end"><button class="btn btn-outline" type="button" value="cancel" data-close>${e(s.dlgCancel)}</button><button class="btn" type="submit" value="ok">${e(s.dlgConfirm)}</button></div>
  </form>
</dialog>
${footer(lang, null)}`;

  return page({ lang, origin, path: '/admin', title: s.adminMeta, description: s.adminTitle, indexable: false, body, scripts: ['admin.js'], data, bodyClass: 'page-desk' });
}
