import { ASSET_VERSION } from '../../generated/manifest.ts';
import { escapeHtml as e } from '../../shared/format.ts';
import { localePath, strings } from '../../shared/i18n.ts';
import type { Lang } from '../../shared/types.ts';

export interface PageOptions {
  lang: Lang;
  origin: string;
  /** The path without its language prefix, for example `/` or `/admin`. */
  path: string;
  title: string;
  description: string;
  indexable: boolean;
  body: string;
  /** Script bundles to load, by file name under /assets. */
  scripts: readonly string[];
  /** JSON handed to the page's script. It is data, not code: the Content-Security-Policy allows no inline script. */
  data?: unknown;
  bodyClass?: string;
}

/** BU9: every stylesheet and script address carries the hash of its content. */
export function asset(name: string): string {
  return `/assets/${name}?v=${ASSET_VERSION[name] ?? 'dev'}`;
}

/** The mark is a survey monument: the diamond a surveyor draws at a measured corner, with its point in red ochre. */
export function mark(): string {
  return '<svg class="mark" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" focusable="false"><path class="mark-line" d="M16 2.5 29.5 16 16 29.5 2.5 16Z"/><path class="mark-dot" d="M16 11.5 20.5 16 16 20.5 11.5 16Z"/></svg>';
}

/** JSON that is safe inside a script element: no `<`, so no closing tag and no comment can start. */
export function jsonBlock(id: string, data: unknown): string {
  const json = JSON.stringify(data).replace(/[<\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  return `<script type="application/json" id="${id}">${json}</script>`;
}

export function page(o: PageOptions): string {
  const s = strings(o.lang);
  const url = o.origin + localePath(o.lang, o.path);
  const robots = o.indexable ? '' : '<meta name="robots" content="noindex, nofollow">';
  return `<!doctype html>
<html lang="${o.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${e(o.title)}</title>
<meta name="description" content="${e(o.description)}">
${robots}
<link rel="canonical" href="${e(url)}">
<link rel="alternate" hreflang="en" href="${e(o.origin + localePath('en', o.path))}">
<link rel="alternate" hreflang="es" href="${e(o.origin + localePath('es', o.path))}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${e(s.siteName)}">
<meta property="og:locale" content="${o.lang === 'en' ? 'en_US' : 'es_HN'}">
<meta property="og:title" content="${e(o.title)}">
<meta property="og:description" content="${e(o.description)}">
<meta property="og:url" content="${e(url)}">
<meta property="og:image" content="${e(o.origin)}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${e(s.planLabel)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#15233B">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-48.png" type="image/png" sizes="48x48">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/archivo-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/ibm-plex-mono-latin-500-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${asset('site.css')}">
${o.scripts.map((name) => `<script src="${asset(name)}" defer></script>`).join('\n')}
</head>
<body class="${e(o.bodyClass ?? '')}">
${o.body}
${o.data === undefined ? '' : jsonBlock('page-data', o.data)}
</body>
</html>
`;
}

export interface FooterCounts {
  available: number;
  reserved: number;
  sold: number;
}

export function footer(lang: Lang, counts: FooterCounts | null): string {
  const s = strings(lang);
  const home = localePath(lang, '/');
  const lots = counts
    ? `<div class="ft-group"><h2 class="ft-h">${e(s.fLots)}</h2><ul class="ft-tally">
        <li><span class="dot dot-available" aria-hidden="true"></span><span data-count="available">${e(s.cAvailable.replace('{n}', String(counts.available)))}</span></li>
        <li><span class="dot dot-reserved" aria-hidden="true"></span><span data-count="reserved">${e(s.cReserved.replace('{n}', String(counts.reserved)))}</span></li>
        <li><span class="dot dot-sold" aria-hidden="true"></span><span data-count="sold">${e(s.cSold.replace('{n}', String(counts.sold)))}</span></li>
      </ul></div>`
    : '';
  return `<footer class="ft">
  <div class="wrap ft-in">
    <div class="ft-brand">
      <a class="brand brand-light" href="${home}" aria-label="${e(s.homeLabel)}">${mark()}<span class="brand-name">${e(s.siteName)}</span></a>
      <p>${e(s.fTagline)}</p>
    </div>
    <div class="ft-group"><h2 class="ft-h">${e(s.fSite)}</h2><ul>
      <li><a href="${home}#plan">${e(s.navPlan)}</a></li>
      <li><a href="${home}#how">${e(s.navHow)}</a></li>
      <li><a href="${home}#contact">${e(s.navContact)}</a></li>
    </ul></div>
    <div class="ft-group"><h2 class="ft-h">${e(s.fDesk)}</h2><ul>
      <li><a href="${localePath(lang, '/admin')}">${e(s.fSignin)}</a></li>
    </ul></div>
    ${lots}
  </div>
  <div class="ft-base"><div class="wrap ft-base-in"><span>© 2026 ${e(s.siteName)}</span><span>${e(s.powered)} <a href="https://grafica.group/" target="_blank" rel="noopener">GCG</a></span></div></div>
</footer>`;
}
