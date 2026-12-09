import { BLOCKS, PLAN_FEATURES, PLAN_LOTS, VIEW, tilt } from '../../data/plan.ts';
import type { Point } from '../../data/plan.ts';
import { escapeHtml, lotLabel } from '../../shared/format.ts';
import type { Strings } from '../../shared/i18n.ts';
import type { LotStatus, PublicLot } from '../../shared/types.ts';

const TILT = -2.5;

/** A pattern over the colour: reserved is hatched and sold cross-hatched, so status never rests on colour alone. */
export function hatchFill(status: LotStatus): string {
  return status === 'reserved' ? 'url(#hatch-reserved)' : status === 'sold' ? 'url(#hatch-sold)' : 'none';
}

function pts(points: readonly Point[]): string {
  return points.map((p) => `${p[0]},${p[1]}`).join(' ');
}

function street(name: string, from: Point, to: Point, width: number): string {
  const a = tilt(from);
  const b = tilt(to);
  const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  // The avenue runs top to bottom: its name is written along it, a quarter of the way down, clear of the cross streets.
  const vertical = Math.abs(angle) > 45;
  const at: Point = vertical ? [a[0] + (b[0] - a[0]) * 0.27, a[1] + (b[1] - a[1]) * 0.27] : [a[0] + (b[0] - a[0]) * 0.2, mid[1]];
  const y = vertical ? at[1] : a[1] + (b[1] - a[1]) * 0.2;
  return (
    `<line class="street" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke-width="${width}"/>` +
    `<text class="street-name" x="${at[0].toFixed(1)}" y="${y.toFixed(1)}" transform="rotate(${angle.toFixed(2)} ${at[0].toFixed(1)} ${y.toFixed(1)})" dy="4.5">${escapeHtml(name)}</text>`
  );
}

function creek(points: readonly Point[]): string {
  const p = points;
  let d = `M${p[0]?.[0]},${p[0]?.[1]}`;
  for (let i = 1; i < p.length - 1; i++) {
    const c = p[i] as Point;
    const n = p[i + 1] as Point;
    const end: Point = i === p.length - 2 ? n : [(c[0] + n[0]) / 2, (c[1] + n[1]) / 2];
    d += ` Q${c[0]},${c[1]} ${end[0]},${end[1]}`;
  }
  return d;
}

/**
 * The plan as inline SVG, drawn on the server so it is there before any script runs.
 *
 * For assistive technology the lots are one listbox: a single Tab stop, the arrow keys move between lots (the
 * browser script does the spatial part), and each option's name says the lot, its area, its price and its status.
 * Status is never colour alone: reserved lots are hatched, sold lots cross-hatched, and the name says it in words.
 */
export function planSvg(lots: readonly PublicLot[], s: Strings): string {
  const byId = new Map(lots.map((l) => [l.id, l]));
  const f = PLAN_FEATURES;
  const parkPoints = f.park.points.map(tilt);
  const parkMid: Point = [
    parkPoints.reduce((a, p) => a + p[0], 0) / parkPoints.length,
    parkPoints.reduce((a, p) => a + p[1], 0) / parkPoints.length,
  ];
  const creekPath = creek(f.creek.path);

  const blockMarks = BLOCKS.map((b) => {
    const [tl, tr, br, bl] = b.corners;
    const left = b.id === 'A' || b.id === 'C';
    const raw: Point = left ? [(tl[0] + bl[0]) / 2 - 26, (tl[1] + bl[1]) / 2] : [(tr[0] + br[0]) / 2 + 26, (tr[1] + br[1]) / 2];
    const [x, y] = tilt(raw);
    return `<g class="block-mark"><circle cx="${x}" cy="${y}" r="15"/><text x="${x}" y="${y}" dy="6">${b.id}</text></g>`;
  }).join('');

  const lotShapes = PLAN_LOTS.map((shape, i) => {
    const lot = byId.get(shape.id);
    if (!lot) return '';
    return (
      `<g class="lot" id="lot-${lot.id}" role="option" tabindex="${i === 0 ? 0 : -1}" aria-selected="false" ` +
      `data-id="${lot.id}" data-status="${lot.status}" aria-label="${escapeHtml(lotLabel(lot, s))}">` +
      `<polygon class="lot-shape" points="${pts(shape.points)}"/>` +
      `<polygon class="lot-hatch" points="${pts(shape.points)}" fill="${hatchFill(lot.status)}"/>` +
      `<text class="lot-num" x="${shape.center[0]}" y="${shape.center[1]}" dy="6" aria-hidden="true">${String(lot.number).padStart(2, '0')}</text>` +
      `</g>`
    );
  }).join('');

  return (
    `<svg id="plan-svg" class="plan-svg" viewBox="0 0 ${VIEW.w} ${VIEW.h}" role="group" aria-label="${escapeHtml(s.planLabel)}" aria-describedby="plan-help" preserveAspectRatio="xMidYMid meet">` +
    `<defs>` +
    `<pattern id="hatch-reserved" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="hatch-line-reserved" x1="0" y1="0" x2="0" y2="9"/></pattern>` +
    `<pattern id="hatch-sold" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="hatch-line-sold" x1="0" y1="0" x2="0" y2="9"/><line class="hatch-line-sold" x1="0" y1="0" x2="9" y2="0"/></pattern>` +
    `</defs>` +
    `<g aria-hidden="true">` +
    `<rect class="ground" width="${VIEW.w}" height="${VIEW.h}"/>` +
    `<path class="creek" d="${creekPath}"/>` +
    `<text class="feature-name" x="250" y="640" transform="rotate(${TILT} 250 640)">${escapeHtml(f.creek.name)}</text>` +
    f.streets.map((st) => street(st.name, st.from, st.to, st.width)).join('') +
    `<polygon class="park" points="${pts(parkPoints)}"/>` +
    `<text class="feature-name park-name" x="${parkMid[0].toFixed(1)}" y="${parkMid[1].toFixed(1)}" transform="rotate(${-90 + TILT} ${parkMid[0].toFixed(1)} ${parkMid[1].toFixed(1)})" dy="5">${escapeHtml(f.park.name)}</text>` +
    blockMarks +
    `<g class="north" transform="translate(1146 604)"><path d="M0 -30 9 6 0 0 -9 6Z"/><text x="0" y="26">${escapeHtml(s.northLabel)}</text></g>` +
    `<g class="scale" transform="translate(960 630)"><path d="M0 -6V0H100V-6M50 -4V0"/><text x="50" y="-12">${escapeHtml(s.scaleBar)}</text></g>` +
    `</g>` +
    `<g id="plan-lots" role="listbox" aria-label="${escapeHtml(s.lotsLabel)}" aria-orientation="horizontal">${lotShapes}</g>` +
    // Drawn above every lot, so a ring is never half hidden under a neighbour. The script sets their points.
    `<polygon class="sel-ring" id="sel-ring" points="" aria-hidden="true"/><polygon class="focus-ring" id="focus-ring" points="" aria-hidden="true"/>` +
    `</svg>`
  );
}
