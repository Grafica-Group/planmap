import type { LotStatus } from '../shared/types.ts';

/**
 * Cerro Almagre is invented, and so is its plan: four blocks of lots drawn by this file from a handful of corner
 * points and one fixed random seed. Nothing here is copied from a real parcel map.
 *
 * The outline of each lot is static and ships with the code. What changes (price, status) lives in D1 and starts
 * from `SEED_LOTS`; migrations/0002_seed.sql is generated from it and a test fails when the two drift.
 */

export type Point = readonly [number, number];

export interface PlanLot {
  id: string;
  block: string;
  number: number;
  /** The outline in drawing units, clockwise from the lot's top left. */
  points: readonly Point[];
  /** Where the lot number is written. */
  center: Point;
  areaM2: number;
  corner: boolean;
}

export interface SeedLot {
  id: string;
  block: string;
  number: number;
  areaM2: number;
  priceUsd: number;
  status: LotStatus;
}

export const VIEW = { w: 1200, h: 660 } as const;
/** One drawing unit is 0.3 m, so a square unit is 0.09 m². */
export const M_PER_UNIT = 0.3;

const TILT_DEG = -2.5;
const PIVOT: Point = [600, 330];

/** mulberry32: a small seeded generator, so the plan and the seed are the same on every machine. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lerp(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

export function tilt(p: Point): Point {
  const r = (TILT_DEG * Math.PI) / 180;
  const dx = p[0] - PIVOT[0];
  const dy = p[1] - PIVOT[1];
  return [
    Math.round((PIVOT[0] + dx * Math.cos(r) - dy * Math.sin(r)) * 100) / 100,
    Math.round((PIVOT[1] + dx * Math.sin(r) + dy * Math.cos(r)) * 100) / 100,
  ];
}

/** The shoelace formula, in square drawing units. */
export function polygonArea(points: readonly Point[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i] as Point;
    const b = points[(i + 1) % points.length] as Point;
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(sum) / 2;
}

function centroid(points: readonly Point[]): Point {
  const x = points.reduce((s, p) => s + p[0], 0) / points.length;
  const y = points.reduce((s, p) => s + p[1], 0) / points.length;
  return [Math.round(x * 100) / 100, Math.round(y * 100) / 100];
}

interface BlockSpec {
  id: string;
  /** Top left, top right, bottom right, bottom left, before the tilt. */
  corners: readonly [Point, Point, Point, Point];
  columns: number;
  /** US$ per square metre. */
  rate: number;
}

export const BLOCKS: readonly BlockSpec[] = [
  { id: 'A', corners: [[86, 78], [556, 64], [562, 246], [96, 262]], columns: 8, rate: 62 },
  { id: 'B', corners: [[626, 62], [1104, 84], [1094, 268], [632, 246]], columns: 8, rate: 68 },
  { id: 'C', corners: [[100, 318], [512, 302], [518, 476], [112, 494]], columns: 7, rate: 55 },
  { id: 'D', corners: [[736, 302], [1090, 324], [1078, 506], [730, 480]], columns: 7, rate: 74 },
];

function buildBlock(spec: BlockSpec, rand: () => number): PlanLot[] {
  const [tl, tr, br, bl] = spec.corners;
  const n = spec.columns;
  // Column widths vary by up to 12 %, as they do on a plan drawn around real ground.
  const weights = Array.from({ length: n }, () => 0.88 + rand() * 0.24);
  const total = weights.reduce((s, w) => s + w, 0);
  const cuts: number[] = [0];
  for (const w of weights) cuts.push((cuts[cuts.length - 1] as number) + w / total);
  cuts[n] = 1;
  const split = 0.5 + (rand() - 0.5) * 0.06;

  const lots: PlanLot[] = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < n; col++) {
      const f0 = cuts[col] as number;
      const f1 = cuts[col + 1] as number;
      const edge = (f: number, t: number): Point => lerp(lerp(tl, tr, f), lerp(bl, br, f), t);
      const [t0, t1] = row === 0 ? [0, split] : [split, 1];
      const points = [edge(f0, t0), edge(f1, t0), edge(f1, t1), edge(f0, t1)].map(tilt);
      // Numbered like a plan: the top row left to right, the bottom row back from right to left.
      const number = row === 0 ? col + 1 : 2 * n - col;
      lots.push({
        id: `${spec.id}-${String(number).padStart(2, '0')}`,
        block: spec.id,
        number,
        points,
        center: centroid(points),
        areaM2: Math.round(polygonArea(points) * M_PER_UNIT * M_PER_UNIT * 10) / 10,
        corner: col === 0 || col === n - 1,
      });
    }
  }
  return lots.sort((a, b) => a.number - b.number);
}

function build(): { plan: PlanLot[]; seed: SeedLot[] } {
  const rand = prng(2282);
  const plan = BLOCKS.flatMap((spec) => buildBlock(spec, rand));
  const seed = plan.map((lot): SeedLot => {
    const spec = BLOCKS.find((b) => b.id === lot.block) as BlockSpec;
    const premium = lot.corner ? 1.06 : 1;
    const priceUsd = Math.round((lot.areaM2 * spec.rate * premium) / 100) * 100;
    const roll = rand();
    const status: LotStatus = roll < 0.28 ? 'sold' : roll < 0.42 ? 'reserved' : 'available';
    return { id: lot.id, block: lot.block, number: lot.number, areaM2: lot.areaM2, priceUsd, status };
  });
  return { plan, seed };
}

const BUILT = build();

export const PLAN_LOTS: readonly PlanLot[] = BUILT.plan;
export const SEED_LOTS: readonly SeedLot[] = BUILT.seed;
export const BLOCK_IDS: readonly string[] = BLOCKS.map((b) => b.id);

/** The fixed drawing around the lots: streets, the park, the creek. Proper names, the same in both languages. */
export const PLAN_FEATURES = {
  streets: [
    { name: 'Calle Ocre', from: [70, 290] as Point, to: [1130, 286] as Point, width: 34 },
    { name: 'Avenida Almagre', from: [594, 40] as Point, to: [624, 560] as Point, width: 44 },
    { name: 'Calle del Mirador', from: [70, 528] as Point, to: [1130, 540] as Point, width: 30 },
  ],
  park: {
    name: 'Parque del Mirador',
    points: [[656, 318], [704, 316], [700, 488], [652, 492]] as Point[],
  },
  creek: {
    name: 'Quebrada Izcaya',
    path: [[40, 606], [220, 584], [400, 618], [600, 592], [800, 622], [1000, 596], [1170, 612]] as Point[],
  },
} as const;
