import { describe, expect, it } from 'vitest';
import { plannerMaxSockets, plannerSocketCap, plannerSocketCapByLevel } from './plannerSockets';

describe('plannerSockets', () => {
  const arrows = { socketCaps: [0, 0, 0] as [number, number, number], ancestors: ['aq2', 'bowq', 'misl', 'seco'] };
  const sword = { socketCaps: [3, 4, 4] as [number, number, number], ancestors: ['swor', 'mele', 'weap'] };
  const ring = { socketCaps: [0, 0, 0] as [number, number, number], ancestors: ['ring', 'misc'] };

  it('gives a quiver one socket at any item level, so its limit does not depend on the level', () => {
    expect(plannerSocketCap(arrows, 1, [25, 40])).toBe(1);
    expect(plannerSocketCap(arrows, 99, [25, 40])).toBe(1);
    expect(plannerMaxSockets(arrows)).toBe(1);
    expect(plannerSocketCapByLevel(arrows)).toBe(false);
  });

  it('says whether a base limit changes with the item level', () => {
    expect(plannerSocketCapByLevel(sword)).toBe(true);
    expect(plannerSocketCapByLevel(ring)).toBe(false);
  });
});
