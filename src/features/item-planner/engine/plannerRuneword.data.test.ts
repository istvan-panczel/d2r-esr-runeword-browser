/**
 * Every runeword recipe of runewords.json against every planner base it is for: the planner makes it in a magic item
 * at item level 99 without problems wherever the base can have its socket count, and every recipe without gems has
 * at least one such base (charm recipes aside: charms are no planner bases).
 *
 * After an ESR update: `failures` lists the recipe and base the planner cannot make (a new item type or socket rule:
 * check plannerRuneword.ts `runewordRowReasons` and the reducer), `unreachable` a recipe no planner base has the
 * sockets for (a new recipe for a base type the planner leaves out: add it to isPlannerBase or to the exceptions
 * here with the reason). The counts are floors (ESR 3.3.04: 505 rows, 39 693 made), not exact pins.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fitsItemTypes } from '@/features/game-data/engine/bestBase';
import type { AffixesBundle, BasesBundle, TxtRunewordsBundle, TypesBundle } from '@/features/game-data/engine/schema';
import { socketCapAt } from '@/features/game-data/engine/sockets';
import { baseQualities, baseThresholds, isPlannerBase, itemProblems } from './plannerLegality';
import { plannerActions as act, reducePlanner, type PlannerRules, type PlannerState } from './plannerReducer';
import { isGemRow } from './plannerRuneword';

const json = <T>(file: string) => JSON.parse(readFileSync(resolve(__dirname, '../../../../public/game-data', file), 'utf-8')) as T;

describe('every runeword recipe on every planner base it is for', () => {
  const rules: PlannerRules = {
    bases: json<BasesBundle>('bases.json').bases,
    affixes: json<AffixesBundle>('affixes.json').affixes,
    types: json<TypesBundle>('types.json').types,
    runewords: json<TxtRunewordsBundle>('runewords.json').runewords,
  };
  const bases = rules.bases.filter((base) => isPlannerBase(base, rules.types) && baseQualities(base, rules.types).includes('magic'));

  it('makes each one without problems where the base has the sockets', () => {
    const counts = { rows: 0, gemRows: 0, pairs: 0, made: 0, tooFewSockets: 0 };
    const failures: string[] = [];
    const unreachable: string[] = [];
    const notGear: string[] = [];
    for (const runeword of rules.runewords) {
      runeword.rows.forEach((row, index) => {
        if (isGemRow(row)) {
          counts.gemRows++;
          return;
        }
        counts.rows++;
        let madeSomewhere = false;
        const fitting = bases.filter((entry) => fitsItemTypes(entry, row));
        // charm recipes (item type `char`): charms are no planner bases
        if (fitting.length === 0) {
          notGear.push(`${runeword.name} (${row.itypes.join('/')})`);
          return;
        }
        for (const base of fitting) {
          counts.pairs++;
          if (row.sockets > socketCapAt(base, 99, baseThresholds(base, rules.types))) {
            counts.tooFewSockets++;
            continue;
          }
          const start: PlannerState = reducePlanner(reducePlanner(null, act.setBase(base.code), rules), act.setQuality('magic'), rules);
          const item = reducePlanner(start, act.setRuneword(runeword.key, index), rules);
          const label = `${runeword.name} (${runeword.key} row ${String(index)}) in ${base.name}`;
          if (item?.rw === undefined) {
            failures.push(`${label}: not made`);
            continue;
          }
          // the item has no affixes: the affix list only slows the check down
          const problems = itemProblems(item, base, [], rules.types, rules.runewords);
          if (problems.length > 0) failures.push(`${label}: ${problems.join('; ')}`);
          else {
            counts.made++;
            madeSomewhere = true;
          }
        }
        if (!madeSomewhere)
          unreachable.push(
            `${runeword.name} (${runeword.key} row ${String(index)}, ${String(row.sockets)} sockets, ${row.itypes.join('/')})`
          );
      });
    }
    console.log(
      `Magic runewords: ${String(counts.rows)} recipe rows without gems (${String(counts.gemRows)} with gems left out), ` +
        `${String(counts.pairs)} row × base pairs, ${String(counts.made)} made, ${String(counts.tooFewSockets)} where the base has too few sockets; ` +
        `${String(notGear.length)} rows for no planner base (${notGear.join(', ')}); ` +
        `${String(unreachable.length)} rows no planner base has the sockets for${unreachable.length > 0 ? `:\n  ${unreachable.join('\n  ')}` : ''}`
    );
    expect(
      notGear.filter((entry) => !entry.endsWith('(char)')),
      'recipes for item types no planner base has (charms aside)'
    ).toEqual([]);
    expect(counts.made, 'far fewer runewords made than in ESR 3.3.04 (39 693 pairs): check the runeword data').toBeGreaterThan(1000);
    expect(failures, 'recipes the planner cannot make on a base they are for').toEqual([]);
    expect(unreachable, 'recipes no planner base has the sockets for').toEqual([]);
  });
});
