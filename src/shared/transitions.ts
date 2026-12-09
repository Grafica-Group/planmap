import type { LotStatus, Role } from './types.ts';

/**
 * The sales rules, in one place. The Worker enforces them; the admin page reads the same table to decide which
 * buttons to draw, so the two cannot drift.
 *
 *   available -> reserved   agent, manager
 *   reserved  -> available  agent, manager   (a reservation is released)
 *   reserved  -> sold       agent, manager
 *   available -> sold       manager          (a sale with no reservation is unusual: it takes a manager)
 *   sold      -> available  manager          (a sale that fell through), and a note is required
 *   sold      -> reserved   nobody
 */
const RULES: Record<LotStatus, Partial<Record<LotStatus, readonly Role[]>>> = {
  available: { reserved: ['agent', 'manager'], sold: ['manager'] },
  reserved: { available: ['agent', 'manager'], sold: ['agent', 'manager'] },
  sold: { available: ['manager'] },
};

export function canTransition(role: Role, from: LotStatus, to: LotStatus): boolean {
  return RULES[from][to]?.includes(role) ?? false;
}

/** The statuses this role may move a lot to from where it is, in a stable order. */
export function nextStatuses(role: Role, from: LotStatus): LotStatus[] {
  return (['available', 'reserved', 'sold'] as const).filter((to) => canTransition(role, from, to));
}

/** Undoing a sale must say why. */
export function noteRequired(from: LotStatus, to: LotStatus): boolean {
  return from === 'sold' && to === 'available';
}

export function canEditPrice(role: Role): boolean {
  return role === 'manager';
}

export const NOTE_MAX = 140;
export const PRICE_MIN = 1_000;
export const PRICE_MAX = 2_000_000;

export function isValidPrice(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= PRICE_MIN && value <= PRICE_MAX;
}
