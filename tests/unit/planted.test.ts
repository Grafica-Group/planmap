import { expect, it } from 'vitest';
import { canTransition } from '../../src/shared/transitions.ts';

// Planted on purpose (Commission 2282): CI must go red on this branch. It is never merged.
it('planted red: an agent may undo a sale (false, so this fails)', () => {
  expect(canTransition('agent', 'sold', 'available')).toBe(true);
});
