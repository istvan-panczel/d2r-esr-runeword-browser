/**
 * Affix identity on the committed affixes.json: how many rows the stored fields (kind, name, signature) cannot tell
 * apart, and an ESR update simulated by inserting one prefix row: every stored affix resolves to its own (moved) row
 * or is reported outdated, never silently to another row.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Affix, AffixesBundle } from '@/features/game-data/engine/schema';
import { affixSignature, resolvePlannedAffix } from './affixResolve';

const affixes = (JSON.parse(readFileSync(resolve(__dirname, '../../../../public/game-data/affixes.json'), 'utf-8')) as AffixesBundle)
  .affixes;

/** Rows in groups of two or more that share kind, name and the given key */
function indistinguishable(key: (affix: Affix) => string): number {
  const groups = new Map<string, number>();
  for (const affix of affixes) {
    const id = `${affix.kind}\u0000${affix.name}\u0000${key(affix)}`;
    groups.set(id, (groups.get(id) ?? 0) + 1);
  }
  return [...groups.values()].filter((count) => count > 1).reduce((sum, count) => sum + count, 0);
}

/** affixes.json with a new prefix row inserted before prefix `at`: the later prefixes' ids move up by one */
function withPrefixInserted(at: number): { after: Affix[]; moved: Map<Affix, Affix> } {
  const moved = new Map<Affix, Affix>();
  const after: Affix[] = [];
  for (const affix of affixes) {
    if (affix.kind === 'p' && affix.id === at) {
      after.push({ ...affix, name: 'Inserted Row', group: 99_999 });
    }
    const copy = affix.kind === 'p' && affix.id >= at ? { ...affix, id: affix.id + 1 } : affix;
    moved.set(affix, copy);
    after.push(copy);
  }
  return { after, moved };
}

describe('affix identity (committed affixes.json)', () => {
  it('leaves only rows alike in all but their ranges and frequency to the place among them', () => {
    // The signature before ESR 3.3.04's fix pass: level and mods only
    const old = indistinguishable((affix) => `${String(affix.lvl)}:${affix.mods.map((mod) => `${mod.prop}=${mod.param ?? ''}`).join(',')}`);
    const plain = indistinguishable((affix) => affixSignature(affix, [affix]));
    const stored = indistinguishable((affix) => affixSignature(affix, affixes));
    console.log(`Affixes alike in kind + name + signature: ${String(old)} rows with the old signature, ${String(plain)} without the #n`);
    // Pinned (ESR 3.3.04: 643 → 18, the class skill prefixes +2 / +3 and Fascinating). After an ESR update a larger
    // number means new same-name rows that differ only in ranges or frequency (fine: #n tells them apart) or in a
    // field the signature leaves out (check affixResolve.ts `plainSignature` covers what tells them apart)
    expect(plain, 'same-name affix rows the signature fields cannot tell apart').toBeLessThanOrEqual(18);
    expect(stored).toBe(0);
  });

  it('never resolves a stored affix to another row after one prefix row is inserted', () => {
    const prefixIds = affixes.filter((affix) => affix.kind === 'p').map((affix) => affix.id);
    const middle = prefixIds[Math.floor(prefixIds.length / 2)] ?? 0;
    // the middle, and just before each pair alike but for their ranges (Fascinating p560 / p561 among them)
    const positions = [middle, 387, 391, 560, 561];
    for (const at of positions) {
      const { after, moved } = withPrefixInserted(at);
      const counts = { same: 0, outdated: 0, wrong: [] as string[] };
      for (const affix of affixes) {
        const stored = { k: affix.kind, id: affix.id, name: affix.name, sig: affixSignature(affix, affixes) };
        const found = resolvePlannedAffix(stored, after);
        if (found === undefined) counts.outdated++;
        else if (found === moved.get(affix)) counts.same++;
        else counts.wrong.push(`${affix.kind}${String(affix.id)} ${affix.name} → ${found.kind}${String(found.id)}`);
      }
      expect(counts.wrong, `a prefix row inserted at p${String(at)}: stored affixes taken for another row`).toEqual([]);
      expect(counts.same).toBe(affixes.length);
    }
  });
});
