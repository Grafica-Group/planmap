import type { Strings } from './i18n.ts';
import type { AdminState, Lang, PublicState } from './types.ts';

/** What the map page's script receives: the state the page was drawn from, where each lot sits, and the strings. */
export interface MapPageData {
  lang: Lang;
  pollMs: number;
  state: PublicState;
  /** The centre of each lot in drawing units, for moving between lots with the arrow keys. */
  centers: Record<string, readonly [number, number]>;
  /** The outline of each lot, for the selection and focus rings drawn above the lots. */
  outlines: Record<string, string>;
  s: Strings;
}

export interface AdminPageData {
  lang: Lang;
  pollMs: number;
  state: AdminState;
  s: Strings;
}
