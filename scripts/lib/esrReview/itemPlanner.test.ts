import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Affix, TxtRuneword } from '../../../src/features/game-data/engine/schema.ts';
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
  it('is ok when every affix resolves to the same row', () => {
    expect(plannerAffixCheck([affix()], [affix()]).status).toBe('ok');
  });

  it('follows a moved id (info) and reports a renamed or re-modded affix as outdated (finding)', () => {
    expect(plannerAffixCheck([affix()], [affix({ id: 5 })]).details).toContain('moved p4 "Shimmering" → p5');
    expect(plannerAffixCheck([affix()], [affix({ id: 5 })]).status).toBe('info');

    const renamed = plannerAffixCheck([affix()], [affix({ name: 'Glimmering' })]);
    expect(renamed.status).toBe('finding');
    expect(renamed.details).toContain('outdated p4 "Shimmering" (13:res-all): renamed to "Glimmering"');

    const relevelled = plannerAffixCheck([affix()], [affix({ lvl: 15 })]);
    expect(relevelled.details).toContain('outdated p4 "Shimmering" (13:res-all): signature now 15:res-all');

    const twice = plannerAffixCheck([affix()], [affix({ id: 7 }), affix({ id: 8 })]);
    expect(twice.details.some((line) => line.includes('2 rows now have this name and signature (p7, p8)'))).toBe(true);
  });

  it('reports a sibling row now at the stored id (same name and signature) as swapped', () => {
    const check = plannerAffixCheck([affix(), affix({ id: 5, itypes: ['ring'] })], [affix({ itypes: ['ring'] }), affix({ id: 6 })]);
    expect(check.status).toBe('finding');
    expect(check.details).toContain(
      'swapped p4 "Shimmering": the row moved to p6, the id now holds a sibling with the same name and signature'
    );
  });

  it('reports other roll ranges and rules of the same row as info', () => {
    const narrower = affix({ mods: [{ prop: 'res-all', param: null, min: 5, max: 8, stats: [[39, 0, 5, 8]] }] });
    const check = plannerAffixCheck([affix()], [{ ...narrower, itypes: ['armo', 'ring'] }]);
    expect(check.status).toBe('info');
    expect(check.details).toContain('ranges p4 "Shimmering": res-all 5-10 → res-all 5-8');
    expect(check.details).toContain('rules p4 "Shimmering": itypes');
  });

  it('shows what a row inserted mid-table does to the real affixes.json: most rows move, same-name tiers turn outdated or swap', () => {
    const { affixes } = JSON.parse(readFileSync(join(REPO_ROOT, 'public/game-data/affixes.json'), 'utf8')) as { affixes: Affix[] };
    const shifted = affixes.map((row) => (row.kind === 'p' && row.id >= 100 ? { ...row, id: row.id + 1 } : row));
    const check = plannerAffixCheck(affixes, shifted);
    expect(check.status).toBe('finding');
    const [, outdated, swapped, moved] = /; (\d+) outdated, (\d+) swapped, (\d+) moved/.exec(check.details[0]) ?? [];
    expect(Number(moved)).toBeGreaterThan(Number(outdated));
    expect(Number(outdated)).toBeGreaterThan(0);
    expect(Number(swapped)).toBeGreaterThan(0);
    expect(check.details.some((line) => /^outdated p\d+ "Bronze" \(1:att\): \d rows now have this name and signature/.test(line))).toBe(
      true
    );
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
