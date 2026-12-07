import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Affix, TxtRuneword } from '../../../src/features/game-data/engine/schema.ts';
import { affixSignature } from '../../../src/features/item-planner/engine/affixResolve.ts';
import { REPO_ROOT } from '../esrClone.ts';
import {
  plannerAffixCheck,
  plannerBaseCheck,
  plannerEnhancementCheck,
  plannerPerksCheck,
  plannerRunewordCheck,
  plannerStorageCheck,
  storageLimits,
} from './itemPlanner.ts';

const affix = (over: Partial<Affix> = {}): Affix =>
  ({
    id: 4,
    kind: 'p',
    name: 'Shimmering',
    lvl: 13,
    maxLvl: 0,
    reqLvl: 9,
    cls: null,
    reqCls: null,
    clsReqLvl: 0,
    freq: 1,
    group: 34,
    rare: true,
    itypes: ['armo'],
    etypes: [],
    mods: [{ prop: 'res-all', param: null, min: 5, max: 10, stats: [[39, 0, 5, 10]] }],
    stats: [39],
    text: ['All Resistances +5-10%'],
    ...over,
  }) as Affix;

describe('planner.affixes', () => {
  const SIG = '13:res-all|armo|g34|r';
  const ranged = (min: number, max: number, over: Partial<Affix> = {}) =>
    affix({ mods: [{ prop: 'res-all', param: null, min, max, stats: [[39, 0, min, max]] }], ...over });
  const countsOf = (details: readonly string[]) => {
    const [, outdated, byNewField, otherRow, moved] =
      /; (\d+) outdated \((\d+) by item types, group, rare flag or class alone\), (\d+) resolve to another row, (\d+) moved/.exec(
        details[0] ?? ''
      ) ?? [];
    return { outdated: Number(outdated), byNewField: Number(byNewField), otherRow: Number(otherRow), moved: Number(moved) };
  };

  it('is ok when every affix resolves to the same row', () => {
    expect(plannerAffixCheck([affix()], [affix()]).status).toBe('ok');
  });

  it('follows a moved id (info) and reports a renamed or re-levelled affix as outdated (finding)', () => {
    expect(plannerAffixCheck([affix()], [affix({ id: 5 })]).details).toContain('moved p4 "Shimmering" → p5');
    expect(plannerAffixCheck([affix()], [affix({ id: 5 })]).status).toBe('info');

    const renamed = plannerAffixCheck([affix()], [affix({ name: 'Glimmering' })]);
    expect(renamed.status).toBe('finding');
    expect(renamed.details).toContain(`outdated p4 "Shimmering" (${SIG}): renamed to "Glimmering"`);

    const relevelled = plannerAffixCheck([affix()], [affix({ lvl: 15 })]);
    expect(relevelled.details).toContain(`outdated p4 "Shimmering" (${SIG}): level 13 → 15 on p4`);
    expect(countsOf(relevelled.details)).toMatchObject({ outdated: 1, byNewField: 0 });

    expect(plannerAffixCheck([affix()], []).details).toContain(
      `outdated p4 "Shimmering" (${SIG}): gone (no p row named "Shimmering" with this signature)`
    );
  });

  it('reports a changed item type list, group, rare flag or class on a kept row as outdated, and says it is the signature', () => {
    // the old level + mods signature kept this affix (a "rules" info line); the stronger one makes it outdated
    const check = plannerAffixCheck([affix()], [affix({ itypes: ['armo', 'ring'] })]);
    expect(check.status).toBe('finding');
    expect(check.details).toContain(
      `outdated p4 "Shimmering" (${SIG}): item types ["armo"] → ["armo","ring"] on p4 (a signature field: the stored affix no longer matches its row)`
    );
    expect(countsOf(check.details)).toMatchObject({ outdated: 1, byNewField: 1, otherRow: 0 });
    expect(check.summary).toContain("1 of them only because their row's item types, group, rare flag or class changed");

    const regrouped = plannerAffixCheck([affix()], [affix({ id: 9, group: 35, rare: false })]);
    expect(regrouped.details).toContain(
      `outdated p4 "Shimmering" (${SIG}): group 34 → 35, rare flag true → false on p9 (a signature field: the stored affix no longer matches its row)`
    );
  });

  it('catches a stored affix taken for another row when a look-alike row is inserted before or removed from its look-alikes', () => {
    // Two rows alike in everything but their ranges: the first is plain, the second #2
    const first = ranged(5, 10);
    const second = ranged(11, 15, { id: 5 });
    // A look-alike inserted before them shifts the ids and the #n: the stored ids and signatures now name the neighbours
    const inserted = plannerAffixCheck([first, second], [ranged(1, 4), { ...first, id: 5 }, { ...second, id: 6 }]);
    expect(inserted.status).toBe('finding');
    expect(countsOf(inserted.details)).toMatchObject({ outdated: 0, otherRow: 2, moved: 0 });
    expect(inserted.details).toContain(
      `another row p4 "Shimmering" (${SIG}) → p4 ${SIG}, its own row is at p5 (look-alike rows 2 → 3; ranges res-all 5-10 → res-all 1-4)`
    );
    expect(inserted.details).toContain(
      `another row p5 "Shimmering" (${SIG}#2) → p5 ${SIG}#2, its own row is at p6 (look-alike rows 2 → 3; ranges res-all 11-15 → res-all 5-10)`
    );
    expect(inserted.summary).toContain('2 silently resolve to another row');

    // The first removed: the second becomes plain, so the first's stored signature finds it and the second's is outdated
    const removed = plannerAffixCheck([first, second], [{ ...second, id: 4 }]);
    expect(countsOf(removed.details)).toMatchObject({ outdated: 1, otherRow: 1 });
    expect(removed.details).toContain(
      `another row p4 "Shimmering" (${SIG}) → p4 ${SIG} (look-alike rows 2 → 1; ranges res-all 5-10 → res-all 11-15)`
    );
    expect(removed.details).toContain(
      `outdated p5 "Shimmering" (${SIG}#2): renumbered among look-alikes: the row (p4) is now ${SIG} (look-alike rows 2 → 1)`
    );
  });

  it('reports other roll ranges and rules of the same row as info', () => {
    const check = plannerAffixCheck([affix()], [ranged(5, 8, { reqLvl: 11 })]);
    expect(check.status).toBe('info');
    expect(check.details).toContain('ranges p4 "Shimmering": res-all 5-10 → res-all 5-8');
    expect(check.details).toContain('rules p4 "Shimmering": reqLvl');
    // a rebalanced look-alike keeps its place: the same row with other ranges, not another row
    const pair = [affix(), ranged(11, 15, { id: 5 })];
    expect(plannerAffixCheck(pair, [affix(), ranged(11, 20, { id: 5 })]).status).toBe('info');
  });

  describe('on the real affixes.json', () => {
    const { affixes } = JSON.parse(readFileSync(join(REPO_ROOT, 'public/game-data/affixes.json'), 'utf8')) as { affixes: Affix[] };

    it('follows every row when a prefix row is inserted mid-table: rows move, none turns outdated or resolves to another row', () => {
      const shifted = affixes.map((row) => (row.kind === 'p' && row.id >= 100 ? { ...row, id: row.id + 1 } : row));
      const check = plannerAffixCheck(affixes, shifted);
      // info, not a finding: every prefix from p100 on is followed to its new id by name + signature (the #n of the
      // 9 look-alike pairs keeps its order); nothing else changed, so no ranges, stats or rules lines
      expect(check.status).toBe('info');
      const shiftedCount = affixes.filter((row) => row.kind === 'p' && row.id >= 100).length;
      expect(countsOf(check.details)).toEqual({ outdated: 0, byNewField: 0, otherRow: 0, moved: shiftedCount });
      expect(check.details[0]).toContain(', 0 with other roll ranges, 0 with other saved stats, 0 with other rules, 0 new');
    });

    it('catches the residual risk: a look-alike row inserted before an existing pair takes both stored affixes', () => {
      // The first row with a #2 (ESR 3.3.04: Valkyrie's +3) and its plain look-alike (+2)
      const second = affixes.find((row) => affixSignature(row, affixes).endsWith('#2'));
      expect(second).toBeDefined();
      if (second === undefined) return;
      const plain = affixSignature(second, affixes).replace(/#2$/, '');
      const first = affixes.find((row) => row.kind === second.kind && row.name === second.name && affixSignature(row, affixes) === plain);
      expect(first).toBeDefined();
      if (first === undefined) return;
      const shift = (row: Affix) => (row.kind === first.kind && row.id >= first.id ? { ...row, id: row.id + 1 } : row);
      const lookAlike = { ...first, mods: first.mods.map((mod) => ({ ...mod, max: mod.max + 1 })) };
      const inserted = affixes.flatMap((row) => (row === first ? [lookAlike, shift(row)] : [shift(row)]));
      const check = plannerAffixCheck(affixes, inserted);
      expect(check.status).toBe('finding');
      // the pair's two stored affixes resolve to the inserted row and to the first of the pair; the rest just move
      expect(countsOf(check.details)).toMatchObject({ outdated: 0, otherRow: 2 });
      expect(check.details.filter((line) => line.startsWith('another row ')).length).toBe(2);
    });
  });
});

const runeword = (over: Partial<TxtRuneword> = {}, codes = ['r19', 'r21', 'r09']): TxtRuneword =>
  ({
    key: 'Runeword651',
    name: 'Ice',
    rows: [
      {
        ingredients: [],
        codes,
        jewels: 0,
        sockets: codes.length,
        itypes: ['weap'],
        etypes: [],
        reqLvl: 1,
        mods: [{ prop: 'dmg%', param: null, min: 100, max: 150, stats: [[17, 0, 100, 150]] }],
      },
    ],
    text: [],
    ...over,
  }) as TxtRuneword;

describe('planner.runewords', () => {
  it('is ok for the same data, info for a moved key, a finding for a renamed key or a changed recipe', () => {
    expect(plannerRunewordCheck([runeword()], [runeword()]).status).toBe('ok');
    expect(plannerRunewordCheck([runeword()], [runeword({ key: 'Runeword700' })]).details).toContain(
      'moved Runeword651 "Ice" → Runeword700'
    );
    const renamed = plannerRunewordCheck([runeword()], [runeword({ name: 'Frost' })]);
    expect(renamed.status).toBe('finding');
    expect(renamed.details).toContain(
      'outdated Runeword651 "Ice" (r19+r21+r09, 3 sockets): key now "Frost", no single runeword with this name and runes'
    );
    const recipe = plannerRunewordCheck([runeword()], [runeword({}, ['r19', 'r21', 'r10'])]);
    expect(recipe.status).toBe('finding');
    expect(recipe.details.some((line) => line.startsWith('recipe gone Runeword651 "Ice"'))).toBe(true);
  });

  it('leaves gem recipes out (they cannot be made in a magic item)', () => {
    const gem = runeword({ key: 'Runeword579', name: 'ArchDimeron' }, ['gwb', 'skb']);
    expect(plannerRunewordCheck([gem], []).status).not.toBe('finding');
  });
});

describe('planner.enhancements', () => {
  const enhance = (mods: object[]) => ({ corruptionOutcomes: [{ slot: 'weapon', roll: 1, mods, lines: [] }] });
  const crafting = { forgings: [], stacking: [], stackingRows: [] };
  const mod = (max: number) => ({ code: 'dmg%', param: null, min: 150, max, stats: [[17, 0, 150, max]] });

  it('reports other ranges as info and another mod count (rolls read by index) as a finding', () => {
    expect(plannerEnhancementCheck({ enhance: enhance([mod(200)]), crafting }, { enhance: enhance([mod(200)]), crafting }).status).toBe(
      'ok'
    );
    expect(plannerEnhancementCheck({ enhance: enhance([mod(200)]), crafting }, { enhance: enhance([mod(250)]), crafting }).status).toBe(
      'info'
    );
    const count = plannerEnhancementCheck({ enhance: enhance([mod(200)]), crafting }, { enhance: enhance([mod(200), mod(10)]), crafting });
    expect(count.status).toBe('finding');
    expect(count.details).toEqual(['mod count corruption weapon:1: 1 → 2']);
  });

  it('checks the sanctification outcomes (a planned jewel stores them by roll) the same way', () => {
    const sanctify = (mods: object[]) => ({ corruptionOutcomes: [], sanctificationOutcomes: [{ roll: 36, mods, lines: [] }] });
    const count = plannerEnhancementCheck(
      { enhance: sanctify([mod(200)]), crafting },
      { enhance: sanctify([mod(200), mod(10)]), crafting }
    );
    expect(count.status).toBe('finding');
    expect(count.details).toEqual(['mod count sanctification 36: 1 → 2']);
  });

  it('applies the stacking crafts like the planner (a changed step shows as other totals)', () => {
    const stacking = (value: number) => ({
      forgings: [],
      stacking: [{ kind: 'dstone', material: { code: 'ppp' }, bySlot: { weapon: { lines: [], levelReq: 2, rows: [0] } } }],
      stackingRows: [{ if: [584, 16, 115], stats: [[93, 0, value]], raises: [[584, 5]] }],
    });
    const check = plannerEnhancementCheck({ enhance: null, crafting: stacking(5) }, { enhance: null, crafting: stacking(6) });
    expect(check.status).toBe('info');
    expect(check.details[0]).toBe('~ stacking dstone:ppp: weapon: 24 uses add 93:120 → 24 uses add 93:144');
  });
});

describe('planner.storage', () => {
  it('words a save width as the range a stat list holds', () => {
    const itemtext = { stats: [{ stat: 'strength' }, { stat: 'item_maxdamage_percent' }] };
    expect([...storageLimits({ stats: [null, [9, 11, 0]] }, itemtext)]).toEqual([['1 item_maxdamage_percent', '-11 to 500']]);
    const check = plannerStorageCheck(
      { stash: { stats: [null, [9, 11, 0]] }, itemtext },
      { stash: { stats: [null, [10, 11, 0]] }, itemtext }
    );
    expect(check.status).toBe('info');
    expect(check.details).toEqual(['1 item_maxdamage_percent: -11 to 500 → -11 to 1012']);
  });
});

describe('planner.bases', () => {
  const rules = {
    isPlannerBase: (base: Readonly<Record<string, unknown>>) => base.kind === 'armor',
    baseQualities: (base: Readonly<Record<string, unknown>>, types: readonly Readonly<Record<string, unknown>>[]) =>
      types.find((type) => type.code === base.type)?.rare === false ? ['magic'] : ['magic', 'rare'],
  };
  const side = (bases: object[], rare = true, socketables: object = { r01: [[]] }) => ({
    bases: { bases },
    types: { types: [{ code: 'helm', rare }] },
    itemtext: { socketables },
  });
  const cap = { code: 'cap', name: 'Cap', kind: 'armor', type: 'helm', socketCaps: [2, 2, 2] };

  it('is a finding for a gone base, a lost quality or a gone socket filler, info for other socket caps', () => {
    expect(plannerBaseCheck(side([cap]), side([cap]), rules).status).toBe('ok');
    expect(plannerBaseCheck(side([cap]), side([]), rules).details).toContain('cap (Cap): gone from bases.json');
    expect(plannerBaseCheck(side([cap]), side([cap], false), rules).details).toContain('cap (Cap): qualities magic+rare → magic');
    expect(plannerBaseCheck(side([cap]), side([cap], true, {}), rules).status).toBe('finding');
    const caps = plannerBaseCheck(side([cap]), side([{ ...cap, socketCaps: [2, 3, 3] }]), rules);
    expect(caps.status).toBe('info');
    expect(caps.details).toContain('cap (Cap): socketCaps [2,2,2] → [2,3,3]');
  });

  it('reports a base that lost or gained a rare counterpart (transformed items)', () => {
    const sash = { ...cap, code: 'lbl', name: 'Sash', transforms: [{ to: 'lgl', qualities: ['uni', 'set', 'rar', 'crf'] }] };
    const lost = plannerBaseCheck(side([sash]), side([{ ...sash, transforms: [{ to: 'lgl', qualities: ['uni'] }] }]), rules);
    expect(lost.status).toBe('finding');
    expect(lost.details.some((line) => line.startsWith('lbl (Sash): a rare one no longer turns into lgl'))).toBe(true);
    // unique and set ones too (a unique or set item worn as another kind in a build)
    expect(lost.details.some((line) => line.startsWith('lbl (Sash): a set one no longer turns into lgl'))).toBe(true);
    expect(lost.details.some((line) => line.startsWith('lbl (Sash): a unique one'))).toBe(false);
    const gained = plannerBaseCheck(side([{ ...sash, transforms: undefined }]), side([sash]), rules);
    expect(gained.status).toBe('info');
    expect(gained.details).toContain('lbl (Sash): a rare one now also turns into lgl');
  });
});

describe('planner.perks', () => {
  const doc = (description: string, statName = 'archaeology_13') => ({
    trees: [
      { slug: 'archaeologist', perks: [{ slug: 'power-overwhelming', statName, title: 'Power Overwhelming', description }] },
      { slug: 'blacksmith', perks: [{ slug: 'scribes-blessing', title: 'Scribe’s Blessing', description: 'x' }] },
      { slug: 'jeweler', perks: [{ slug: 'hidden-potential', title: 'Hidden Potential', description: 'y' }] },
    ],
  });

  it('is ok when the perks stay, info for a changed text, a finding for a moved stat', () => {
    expect(plannerPerksCheck(doc('a'), doc('a')).status).toBe('ok');
    expect(plannerPerksCheck(doc('a'), doc('b')).status).toBe('info');
    expect(plannerPerksCheck(doc('a'), doc('a', 'archaeology_14')).status).toBe('finding');
  });

  it('finds the three perks in the committed specializations.json', () => {
    const specializations = JSON.parse(readFileSync(join(REPO_ROOT, 'public/game-data/specializations.json'), 'utf8')) as Record<
      string,
      unknown
    >;
    expect(plannerPerksCheck(specializations, specializations).status).toBe('ok');
  });
});
