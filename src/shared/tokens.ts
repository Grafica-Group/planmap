/**
 * The colour tokens, once. The build writes them into the stylesheet as custom properties, and
 * tests/unit/contrast.test.ts measures every pair below, so a colour cannot be changed into one that fails WCAG
 * without a test going red.
 */
export const TOKENS = {
  paper: '#F6F2E9',
  'paper-2': '#FFFDF8',
  rule: '#D9D2C3',
  ink: '#15233B',
  'ink-2': '#45526B',
  'ink-3': '#6B7385',
  almagre: '#A63A1F',
  'almagre-soft': '#F2C4B5',
  white: '#FFFFFF',
  'available-fill': '#CFE8D4',
  'available-ink': '#1C5F3A',
  'available-tint': '#E3F1E5',
  'reserved-fill': '#F3DFA6',
  'reserved-ink': '#6B4E00',
  'reserved-tint': '#F8EBC4',
  'sold-fill': '#C9CCD3',
  'sold-ink': '#333B4B',
  'sold-tint': '#E1E3E8',
  street: '#EDE7D8',
  park: '#DDE8CF',
  water: '#BFD9E6',
} as const;

export type Token = keyof typeof TOKENS;

/** [foreground, background, minimum ratio, where it is used]. 4.5 is text (WCAG 1.4.3), 3 is a graphic (1.4.11). */
export const CONTRAST_PAIRS: ReadonlyArray<readonly [Token, Token, number, string]> = [
  ['ink', 'paper', 4.5, 'body text'],
  ['ink', 'paper-2', 4.5, 'text on a panel'],
  ['ink-2', 'paper', 4.5, 'secondary text'],
  ['ink-2', 'paper-2', 4.5, 'secondary text on a panel'],
  ['ink-3', 'paper-2', 3, 'a field border'],
  ['ink-3', 'paper', 3, 'a field border on the page'],
  ['paper', 'ink', 4.5, 'text on a dark block, the primary button'],
  ['white', 'almagre', 4.5, 'a button under the pointer'],
  ['almagre', 'paper', 4.5, 'the eyebrow, a link under the pointer'],
  ['almagre', 'paper-2', 4.5, 'accent text on a panel'],
  ['almagre-soft', 'ink', 4.5, 'a link under the pointer on a dark block'],
  ['available-ink', 'available-tint', 4.5, 'the available badge'],
  ['reserved-ink', 'reserved-tint', 4.5, 'the reserved badge'],
  ['sold-ink', 'sold-tint', 4.5, 'the sold badge'],
  ['ink', 'available-fill', 4.5, 'a lot number on an available lot'],
  ['ink', 'reserved-fill', 4.5, 'a lot number on a reserved lot'],
  ['ink', 'sold-fill', 4.5, 'a lot number on a sold lot'],
  ['ink', 'street', 4.5, 'a street name'],
  ['ink', 'park', 4.5, 'the park name'],
  ['ink', 'water', 4.5, 'the creek name'],
  ['almagre', 'available-fill', 3, 'the selection outline on an available lot'],
  ['almagre', 'reserved-fill', 3, 'the selection outline on a reserved lot'],
  ['almagre', 'sold-fill', 3, 'the selection outline on a sold lot'],
];

function channel(value: number): number {
  const s = value / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`not a six digit hex colour: ${hex}`);
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => channel(parseInt(h as string, 16))) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG 2 contrast ratio of two opaque colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

export function tokensCss(): string {
  const lines = Object.entries(TOKENS).map(([name, value]) => `  --${name}: ${value};`);
  return `:root {\n${lines.join('\n')}\n}\n`;
}
