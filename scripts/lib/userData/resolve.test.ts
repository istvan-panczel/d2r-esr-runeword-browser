import { describe, expect, it } from 'vitest';
import { buildCurrentData, type CurrentData, type GameDataBundles, type HtmNames } from './currentData.ts';
import { formatScanText, ScanCollector } from './report.ts';
import { buildRecipeKeys, checkBuild, checkFavorite, checkLootFilter, reviewMentions } from './resolve.ts';

// Synthetic bundles: only the fields the resolution reads
const BUNDLES = {
  bases: { bases: [{ code: 'rin' }, { code: 'cap' }] },
  sets: { sets: [{ items: [{ name: "Tal Rasha's Lidless Eye" }] }] },
  skills: { classes: [{ name: 'Paladin', tabs: [{ skills: [{ id: 'Zeal' }, { id: 'Smite' }] }] }] },
  crafting: {
    forgings: [{ kind: 'rune', key: 'r19' }],
    stacking: [
      { kind: 'dstone', material: { code: 'sss' }, switchItem: { code: 'cap' } },
      { kind: 'meld', material: { code: 'gpv' } },
    ],
  },
  enhance: { corruptionOutcomes: [{ slot: 'weapon', roll: 1 }], anointmentOutcomes: [{ pool: 'ring', roll: 2 }] },
  lootfilter: {
    items: [{ code: 'rin', type: 'ring' }],
    stats: [
      { id: 0, name: 'strength' },
      { id: 107, name: 'item_singleskill' },
      { id: 195, name: 'item_skillonattack' },
    ],
    areas: [{ id: 1, name: 'Rogue Encampment', act: 0 }],
    sounds: ['', 'item_ring'],
    uniques: [{ id: 120, name: 'Nagelring', code: 'rin', reqLvl: 7 }],
    sets: [],
    skills: [{ id: 6, name: 'Magic Arrow' }],
  },
  types: { types: [{ code: 'ring', ancestors: ['ring', 'misc'] }], classes: [] },
  specializations: { trees: [{ slug: 'blacksmith', perks: [{ statName: 'blacksmithing_1' }, { statName: 'blacksmithing_13' }] }] },
  itemTextSkills: [{ id: 36 }],
} as unknown as GameDataBundles;

const HTM: HtmNames = {
  runewords: [
    { name: 'Spirit', variant: 1, sockets: 4, runes: ['Tal', 'Thul', 'Ort', 'Amn'], gems: [] },
    { name: 'Spirit', variant: 2, sockets: 4, runes: ['Tal', 'Thul', 'Ort', 'Amn'], gems: [] },
    { name: 'Insight', variant: 1, sockets: 4, runes: ['Ral', 'Tir', 'Tal', 'Sol'], gems: [] },
  ],
  gemwords: [{ name: 'Holy', variant: 1, sockets: 1, gems: ['Chipped Diamond'] }],
  uniques: [{ name: 'Nagelring', baseItemCode: 'rin' }],
  mythicals: [{ name: 'Mythic Thing' }],
  ascendancies: ['Battlemage'],
};

const DATA: CurrentData = buildCurrentData(BUNDLES, HTM);
const NO_HTM: CurrentData = buildCurrentData(BUNDLES, null);

describe('checkFavorite', () => {
  it('resolves runeword, gemword and unique ids', () => {
    for (const id of ['runeword:Spirit:2', 'gemword:Holy:1', 'htmUnique:Nagelring:rin']) {
      expect(checkFavorite(id, DATA), id).toEqual({ checked: 1, unchecked: 0, problems: [] });
    }
  });

  it('reports a missing variant with the variants that exist', () => {
    expect(checkFavorite('runeword:Spirit:3', DATA).problems).toEqual([
      { kind: 'runeword', ref: 'runeword:Spirit:3', reason: 'not on runewords.htm (variants 1–2 exist)' },
    ]);
    expect(checkFavorite('gemword:Gone:1', DATA).problems[0]?.reason).toBe('not on gemwords.htm (no row has that name)');
  });

  it('reports a unique whose name or base code changed', () => {
    expect(checkFavorite('htmUnique:Nagelring:amu', DATA).problems[0]?.reason).toContain('base code amu is now rin');
    expect(checkFavorite('htmUnique:Renamed:rin', DATA).problems[0]?.reason).toBe('not on the unique pages');
  });

  it('keeps names with colons and flags unknown id kinds', () => {
    expect(checkFavorite('runeword:A:B:1', DATA).problems[0]?.ref).toBe('runeword:A:B:1');
    expect(checkFavorite('mystery:x', DATA).problems[0]).toMatchObject({ kind: 'favourite', reason: 'unknown item id kind "mystery"' });
  });

  it('counts HTM references as unchecked without HTM data', () => {
    expect(checkFavorite('runeword:Spirit:9', NO_HTM)).toEqual({ checked: 0, unchecked: 1, problems: [] });
  });
});

describe('checkBuild', () => {
  const resolving = {
    items: {
      weapon: {
        type: 'runeword',
        name: 'Spirit',
        variant: 1,
        snapshot: { sockets: 4, runes: ['Tal', 'Thul', 'Ort', 'Amn'] },
        base: { code: 'rin' },
      },
      ring1: { type: 'unique', id: 3, snapshot: { name: 'Nagelring' } },
      amulet: { type: 'freetext', name: 'anything' },
    },
    mercenary: { helmet: { type: 'set', name: "Tal Rasha's Lidless Eye", snapshot: {} } },
    itemCrafts: {
      amulet: [
        { kind: 'forge', forge: 'rune', key: 'r19' },
        { kind: 'corruption', slot: 'weapon', roll: 1 },
        { kind: 'dstone', material: 'sss', switchItem: 'cap', uses: 2 },
        { kind: 'meld', material: 'gpv', uses: 1 },
      ],
      ring1: [{ kind: 'anointment', itemType: 'ring', roll: 2 }],
    },
    skillPoints: { Zeal: 20 },
    ascendancy: 'Battlemage',
    specialization: { tree: 'blacksmith', perks: ['blacksmithing_1', 'blacksmithing_13'] },
  };

  it('resolves every kind of reference', () => {
    const result = checkBuild('Paladin', resolving, DATA);
    expect(result.problems).toEqual([]);
    expect(result.checked).toBe(15);
  });

  it('reports each reference that no longer resolves', () => {
    const stale = {
      items: {
        weapon: { type: 'runeword', name: 'Spirit', variant: 5, snapshot: {}, base: { code: 'zzz' } },
        ring1: { type: 'unique', snapshot: { name: 'Gone Ring' } },
        ring2: { type: 'mythical', snapshot: { name: 'Gone Myth' } },
      },
      weaponSwap: { shield2: { type: 'set', name: 'Gone Set Item', snapshot: {} } },
      itemCrafts: {
        amulet: [
          { kind: 'forge', forge: 'rune', key: 'r99' },
          { kind: 'corruption', slot: 'weapon', roll: 7 },
        ],
      },
      skillPoints: { 'Old Skill': 1 },
      ascendancy: 'Gone',
      specialization: { tree: 'blacksmith', perks: ['blacksmithing_1', 'blacksmithing_99'] },
    };
    const kinds = checkBuild('Necromancer', stale, DATA).problems.map((problem) => `${problem.kind}: ${problem.ref}`);
    expect(kinds).toEqual([
      'class: Necromancer',
      'runeword: items.weapon runeword:Spirit:5',
      'base: items.weapon base zzz',
      'unique: items.ring1 "Gone Ring"',
      'mythical: items.ring2 "Gone Myth"',
      'set item: weaponSwap.shield2 "Gone Set Item"',
      'craft: itemCrafts.amulet forge rune:r99',
      'craft: itemCrafts.amulet corruption weapon:7',
      'skill: Old Skill',
      'ascendancy: Gone',
      'perk: blacksmith blacksmithing_99',
    ]);
  });

  it('reports a specialization tree the data no longer has, with its perks', () => {
    const renamed = { specialization: { tree: 'smith', perks: ['blacksmithing_1'] } };
    expect(checkBuild('Paladin', renamed, DATA).problems).toEqual([
      { kind: 'specialization', ref: 'smith', reason: 'not a specializations.json tree' },
      { kind: 'perk', ref: 'smith blacksmithing_1', reason: 'not a perk of the smith tree' },
    ]);
    expect(checkBuild('Paladin', { specialization: { tree: 'blacksmith', perks: [] } }, DATA).problems).toEqual([]);
  });

  it('reports a variant that now points at another recipe', () => {
    const shifted = {
      items: { weapon: { type: 'runeword', name: 'Insight', variant: 1, snapshot: { sockets: 4, runes: ['Tal', 'Thul', 'Ort', 'Amn'] } } },
    };
    expect(checkBuild('Paladin', shifted, DATA).problems).toEqual([
      {
        kind: 'runeword',
        ref: 'items.weapon runeword:Insight:1',
        reason: 'variant 1 is now a different recipe (Amn+Ort+Tal+Thul (4 sockets) → Ral+Sol+Tal+Tir (4 sockets))',
      },
    ]);
  });

  it('ignores malformed build data', () => {
    expect(checkBuild(null, 'oops', DATA)).toEqual({ checked: 0, unchecked: 0, problems: [] });
    expect(checkBuild('Paladin', { items: { weapon: 7, ring1: { type: 'runeword' } } }, DATA).problems).toEqual([]);
  });

  it('lists the recipe keys for the review cross-reference', () => {
    expect(buildRecipeKeys(resolving)).toEqual(['runeword:Spirit:1']);
  });

  const gone = { type: 'unique', snapshot: { name: 'Gone Ring' } };

  it('scans every variant with the variant in the reference', () => {
    const variants = {
      items: { ring1: { type: 'unique', snapshot: { name: 'Nagelring' } } },
      variants: [
        'oops',
        {
          items: { ring1: gone },
          // ESR 3.2 shape (per-slot pool): outdated whatever its roll
          itemCrafts: { ring1: [{ kind: 'anointment', pool: 'ring', roll: 2 }] },
          skillPoints: { Zeal: 1, 'Old Skill': 1 },
          ascendancy: 'Gone',
        },
      ],
    };
    const result = checkBuild('Paladin', variants, DATA);
    expect(result.problems.map((problem) => `${problem.kind}: ${problem.ref}`)).toEqual([
      'unique: variants[1].items.ring1 "Gone Ring"',
      'craft: variants[1].itemCrafts.ring1 anointment ring:2',
      'skill: variants[1] Old Skill',
      'ascendancy: variants[1] Gone',
    ]);
    expect(result.checked).toBe(7);
  });

  it('scans alternative items and their crafts', () => {
    const withAlternatives = {
      itemAlternatives: {
        ring1: [
          { ref: { type: 'unique', snapshot: { name: 'Nagelring' } } },
          { ref: gone, note: 'budget', crafts: [{ kind: 'forge', forge: 'rune', key: 'r99' }] },
        ],
      },
      weaponSwapAlternatives: { weapon2: [{ ref: { type: 'runeword', name: 'Spirit', variant: 7, snapshot: {} } }] },
      variants: [{ mercenaryAlternatives: { helmet: [{ ref: { type: 'set', name: 'Gone Set Item', snapshot: {} } }] } }],
    };
    expect(checkBuild('Paladin', withAlternatives, DATA).problems.map((problem) => `${problem.kind}: ${problem.ref}`)).toEqual([
      'unique: itemAlternatives.ring1[1] "Gone Ring"',
      'craft: itemAlternatives.ring1[1] forge rune:r99',
      'runeword: weaponSwapAlternatives.weapon2[0] runeword:Spirit:7',
      'set item: variants[0].mercenaryAlternatives.helmet[0] "Gone Set Item"',
    ]);
  });

  it('ignores malformed alternatives and nested variants', () => {
    const malformed = {
      itemAlternatives: {
        ring1: [null, 7, { note: 'no ref' }, { ref: 'oops', crafts: 'oops' }, { ref: gone, crafts: [null, 3] }],
        ring2: 'oops',
      },
      weaponSwapAlternatives: [{ ref: gone }],
      mercenaryAlternatives: 'oops',
      variants: [{ variants: [{ items: { ring1: gone } }] }],
    };
    expect(checkBuild('Paladin', malformed, DATA)).toEqual({
      checked: 2,
      unchecked: 0,
      problems: [{ kind: 'unique', ref: 'itemAlternatives.ring1[4] "Gone Ring"', reason: 'not on the unique pages' }],
    });
    expect(checkBuild('Paladin', { variants: 'oops' }, DATA).checked).toBe(1);
  });

  it('lists the recipe keys of every variant and alternative once', () => {
    const spirit = { type: 'runeword', name: 'Spirit', variant: 1 };
    const keys = buildRecipeKeys({
      items: { weapon: spirit },
      itemAlternatives: { weapon: [{ ref: { type: 'runeword', name: 'Insight', variant: 1 } }, { ref: spirit }, 'oops'] },
      variants: [
        { weaponSwap: { weapon2: spirit }, mercenaryAlternatives: { weapon: [{ ref: { type: 'gemword', name: 'Holy', variant: 1 } }] } },
        { variants: [{ items: { weapon: { type: 'runeword', name: 'Nested', variant: 1 } } }] },
      ],
    });
    expect(keys).toEqual(['runeword:Spirit:1', 'runeword:Insight:1', 'gemword:Holy:1']);
  });
});

describe('checkLootFilter', () => {
  const filter = (rules: unknown[]) => JSON.stringify({ formatVersion: 1, rules });

  it('passes a filter whose ids all resolve', () => {
    const result = checkLootFilter(
      filter([
        { itemCodes: ['rin'], uniqueOrSetIds: [120], areas: [1], itemStats: [{ stat: 'strength', value: 1 }], sound: 1 },
        { itemStats: [{ stat: 'item_singleskill', param: 6, value: 1 }], itemTypes: ['ring'] },
      ]),
      DATA
    );
    expect(result.problems).toEqual([]);
    expect(result.checked).toBeGreaterThanOrEqual(7);
  });

  it('reports unknown codes, types, ids, stats, sounds and skills', () => {
    const result = checkLootFilter(
      filter([
        {
          itemCodes: ['xyz'],
          itemTypes: ['nope'],
          uniqueOrSetIds: [999],
          areas: [500],
          itemStats: [{ stat: 'gone_stat', value: 1 }],
          sound: 77,
        },
        { itemStats: [{ stat: 195, param: (900 << 6) | 3, value: 1 }] },
      ]),
      DATA
    );
    expect(result.problems.map((problem) => problem.kind).sort()).toEqual([
      'area',
      'item code',
      'item type',
      'skill id',
      'sound',
      'stat',
      'unique or set id',
    ]);
  });

  it('reports a file that does not parse', () => {
    expect(checkLootFilter('{ nope', DATA).problems[0]?.kind).toBe('parse');
  });
});

describe('reviewMentions', () => {
  it('finds whole-token mentions in the details of checks that are not ok', () => {
    const review = {
      checks: [
        { id: 'variants.runewords', status: 'finding', details: ['runeword:Spirit:2 "a" -> "b"', 'runeword:Spirit:20 gone'] },
        { id: 'other', status: 'ok', details: ['runeword:Insight:1'] },
      ],
    };
    const mentions = reviewMentions(review, ['runeword:Spirit:2', 'runeword:Insight:1', 'runeword:Spirit:1']);
    expect([...mentions]).toEqual([['runeword:Spirit:2', ['variants.runewords: runeword:Spirit:2 "a" -> "b"']]]);
  });
});

describe('ScanCollector + formatScanText', () => {
  it('counts per category and kind and lists the affected items', () => {
    const collector = new ScanCollector();
    collector.add('favourite', 'runeword:Spirit:3 (2 favourites)', checkFavorite('runeword:Spirit:3', DATA));
    collector.add('favourite', 'runeword:Spirit:1 (1 favourite)', checkFavorite('runeword:Spirit:1', DATA));
    collector.add('build', '"B" by Someone#1234', checkBuild('Necromancer', {}, DATA));
    collector.version('build', '3.2.24');
    const report = collector.report(['ctx'], new Date(0));
    expect(report.counts.favourite).toEqual({ rows: 2, checked: 2, unchecked: 0, affectedRows: 1, problems: 1 });
    expect(report.byKind).toEqual({ 'build class': 1, 'favourite runeword': 1 });
    const text = formatScanText(report, 1);
    expect(text).toContain(
      '  favourite: runeword:Spirit:3 (2 favourites) → runeword runeword:Spirit:3: not on runewords.htm (variants 1–2 exist)'
    );
    expect(text).toContain('… +1 more (--limit 0 lists all)');
    expect(text).toContain('ESR version stamps of builds: 3.2.24: 1');
  });
});

describe('checkBuild with planned items', () => {
  // A ring prefix row of affixes.json: kind, id, name and the fields its signature reads (level, mods' props, item
  // types, group, rare, class), and the range its roll is checked against
  const AFFIX = {
    kind: 'p',
    id: 4,
    name: 'Shimmering',
    lvl: 12,
    itypes: ['ring'],
    group: 4,
    rare: true,
    cls: null,
    mods: [{ prop: 'res-all', param: null, min: 5, max: 10, stats: [[39, 0, 5, 10]] }],
  };
  const WITH_AFFIXES = buildCurrentData({ ...BUNDLES, affixes: { affixes: [AFFIX] } } as unknown as GameDataBundles, HTM);
  const affix = (extra: object = {}) => ({ k: 'p', id: 4, name: 'Shimmering', sig: '12:res-all|ring|g4|r', rolls: [10], ...extra });
  const planned = (item: object) => ({
    type: 'planned',
    name: 'Shimmering Ring',
    item: { v: 1, base: 'rin', q: 'magic', ilvl: 30, ...item },
  });

  it('resolves a planned item by base code and affixes, and a magic runeword base the same way', () => {
    const build = {
      items: {
        ring1: planned({ affixes: [affix()] }),
        weapon: {
          type: 'runeword',
          name: 'Spirit',
          variant: 1,
          snapshot: {},
          base: { code: 'rin' },
          magicBase: planned({ affixes: [affix()] }).item,
        },
      },
    };
    const result = checkBuild('Paladin', build, WITH_AFFIXES);
    expect(result.problems).toEqual([]);
    // the class; ring1: base + affix + its rolls; weapon: runeword, base, magic base + its affix + its rolls
    expect(result.checked).toBe(9);
  });

  it('finds an affix by name and signature when its row moved', () => {
    expect(checkBuild('Paladin', { items: { ring1: planned({ affixes: [affix({ id: 9 })] }) } }, WITH_AFFIXES).problems).toEqual([]);
  });

  it('reports an unknown base code and affixes that no longer resolve', () => {
    const build = {
      items: { ring1: planned({ base: 'zzz', affixes: [affix({ sig: '13:res-all' })] }) },
      itemAlternatives: {
        ring2: [
          {
            ref: {
              type: 'runeword',
              name: 'Spirit',
              variant: 1,
              snapshot: {},
              base: { code: 'rin' },
              magicBase: { base: 'rin', affixes: [affix({ name: 'Gone' })] },
            },
          },
        ],
      },
    };
    expect(checkBuild('Paladin', build, WITH_AFFIXES).problems).toEqual([
      { kind: 'planned base', ref: 'items.ring1 planned "Shimmering Ring" base zzz', reason: 'not in bases.json' },
      {
        kind: 'planned affix',
        ref: 'items.ring1 planned "Shimmering Ring" affix p4 "Shimmering"',
        reason: 'no affixes.json row with this name and signature',
      },
      {
        kind: 'planned affix',
        ref: 'itemAlternatives.ring2[0] magicBase affix p4 "Gone"',
        reason: 'no affixes.json row with this name and signature',
      },
    ]);
  });

  describe("a planned item's own runeword (item.rw)", () => {
    // runewords.json rows: only the fields the resolution reads (key, name, the rows' ingredient codes)
    const ICE = { key: 'Runeword651', name: 'Ice', rows: [{ codes: ['r19', 'r21', 'r09'] }] };
    const RAIN_A = { key: 'Runeword700', name: 'Rain', rows: [{ codes: ['r04', 'r05'] }] };
    const RAIN_B = { key: 'Runeword701', name: 'Rain', rows: [{ codes: ['r04', 'r05'] }] };
    const withRunewords = (runewords: object[]) =>
      buildCurrentData({ ...BUNDLES, affixes: { affixes: [AFFIX] }, runewords: { runewords } } as unknown as GameDataBundles, HTM);
    const magicIce = (rw: object, socketed = ['r19', 'r21', 'r09']) =>
      planned({ affixes: [affix()], sockets: socketed.length, socketed, rw: { rolls: [], ...rw } });

    it('resolves by key and name, and by name and runes when the key moved', () => {
      const data = withRunewords([ICE]);
      const byKey = checkBuild('Paladin', { items: { ring1: magicIce({ key: 'Runeword651', name: 'Ice' }) } }, data);
      expect(byKey.problems).toEqual([]);
      // the class; base, affix, its rolls and the runeword (its row needs the base's item types: not in these bundles);
      // the three socket fillers unchecked without itemtext.json
      expect(byKey).toMatchObject({ checked: 5, unchecked: 3 });
      expect(checkBuild('Paladin', { items: { ring1: magicIce({ key: 'Runeword999', name: 'Ice' }) } }, data).problems).toEqual([]);
    });

    it('reports a runeword that no longer resolves, like an outdated affix', () => {
      const build = {
        items: {
          // the key is now another runeword's and no runeword is called Frost
          ring1: magicIce({ key: 'Runeword651', name: 'Frost' }),
          // two runewords are called Rain with these runes: ambiguous after the key moved
          ring2: magicIce({ key: 'Runeword999', name: 'Rain' }, ['r04', 'r05']),
        },
        // the key still names Ice: resolves whatever the runes
        itemAlternatives: { ring1: [{ ref: magicIce({ key: 'Runeword651', name: 'Ice' }, ['r01']) }] },
      };
      expect(checkBuild('Paladin', build, withRunewords([ICE, RAIN_A, RAIN_B])).problems).toEqual([
        {
          kind: 'planned runeword',
          ref: 'items.ring1 planned "Shimmering Ring" runeword Runeword651 "Frost"',
          reason: 'no runewords.json runeword with this key and name, or with this name and runes',
        },
        {
          kind: 'planned runeword',
          ref: 'items.ring2 planned "Shimmering Ring" runeword Runeword999 "Rain"',
          reason: 'no runewords.json runeword with this key and name, or with this name and runes',
        },
      ]);
    });

    it('counts the runeword as unchecked without runewords.json, and skips a malformed one', () => {
      const result = checkBuild('Paladin', { items: { ring1: magicIce({ key: 'Runeword651', name: 'Ice' }) } }, WITH_AFFIXES);
      expect(result).toEqual({ checked: 4, unchecked: 4, problems: [] });
      const malformed = checkBuild('Paladin', { items: { ring1: magicIce({ key: 651, name: 'Ice' }) } }, withRunewords([ICE]));
      expect(malformed).toEqual({ checked: 4, unchecked: 3, problems: [] });
    });
  });

  describe("the planner's rules a data change can break", () => {
    // full enough rows: a ring base (type, item types, socket caps), its type's flags, two socket fillers, runewords
    // with mods, outcomes with mods
    const RING = { code: 'rin', type: 'ring', ancestors: ['ring', 'misc'], socketCaps: [1, 1, 1] };
    const FROST = {
      key: 'Runeword651',
      name: 'Frost',
      rows: [
        {
          codes: ['r01'],
          sockets: 1,
          itypes: ['ring'],
          etypes: [],
          mods: [{ prop: 'res-cold', min: 10, max: 20, stats: [[43, 0, 10, 20]] }],
        },
      ],
    };
    const data = buildCurrentData(
      {
        ...BUNDLES,
        bases: { bases: [RING] },
        types: { types: [{ code: 'ring', ancestors: ['ring', 'misc'], thresholds: [25, 40], rare: false, normal: false }], classes: [] },
        enhance: {
          corruptionOutcomes: [{ slot: 'ring', roll: 3, mods: [{}, {}], variants: [{ qualities: ['nor'], mods: [{}] }] }],
          anointmentOutcomes: [],
        },
        affixes: { affixes: [AFFIX] },
        runewords: { runewords: [FROST] },
        socketables: ['r01'],
      } as unknown as GameDataBundles,
      HTM
    );

    it('reports socket fillers, rolls, the quality and the socket count the current data no longer allows', () => {
      const build = {
        items: {
          ring1: planned({
            q: 'rare',
            sockets: 2,
            socketed: ['r01', 'zzz'],
            affixes: [affix({ rolls: [12] })],
            rw: { key: 'Runeword651', name: 'Frost', rolls: [25] },
          }),
        },
        itemCrafts: { ring1: [{ kind: 'corruption', slot: 'ring', roll: 3, rolls: [1, 2, 3] }] },
      };
      const label = 'items.ring1 planned "Shimmering Ring"';
      expect(checkBuild('Paladin', build, data).problems).toEqual([
        { kind: 'planned quality', ref: `${label} rare`, reason: 'the base can no longer be rare' },
        { kind: 'planned sockets', ref: `${label} 2 sockets`, reason: 'the base has at most 1 at item level 30' },
        { kind: 'planned socket filler', ref: `${label} socket filler zzz`, reason: 'not a socket filler of itemtext.json' },
        { kind: 'planned affix roll', ref: `${label} affix p4 "Shimmering"`, reason: 'roll 12 outside 5 to 10 (res-all)' },
        // two sockets with r01 + zzz: no row of Frost (one socket, El) fits
        {
          kind: 'planned runeword fit',
          ref: `${label} runeword Runeword651 "Frost"`,
          reason: "no recipe row of it fits the item's base, sockets and runes any more",
        },
        { kind: 'craft rolls', ref: 'itemCrafts.ring1 corruption ring:3', reason: '3 rolls for an outcome with 2 or 1 mods' },
        // the item holds a runeword (Power Overwhelming): no corruption (every cubemain corruption row has nru)
        { kind: 'craft runeword', ref: 'itemCrafts.ring1 corruption', reason: 'a runeword cannot take it (cubemain nru)' },
      ]);
    });

    it('checks a planned jewel in a socket like the item: its base, affixes and rolls, the socket named', () => {
      const jewel = { v: 1, base: 'jzz', q: 'rare', ilvl: 30, affixes: [affix({ rolls: [12] })] };
      const build = { items: { ring1: planned({ sockets: 1, socketed: [jewel] }) } };
      const label = 'items.ring1 planned "Shimmering Ring" socket 1 jewel';
      expect(checkBuild('Paladin', build, data).problems).toEqual([
        { kind: 'planned base', ref: `${label} base jzz`, reason: 'not in bases.json' },
        { kind: 'planned affix roll', ref: `${label} affix p4 "Shimmering"`, reason: 'roll 12 outside 5 to 10 (res-all)' },
      ]);
    });

    it("checks the planned jewels among a unique, set or runeword ref's socket fillers, the socket named; names stay unchecked", () => {
      const jewel = { v: 1, base: 'jzz', q: 'rare', ilvl: 30, affixes: [affix({ rolls: [12] })] };
      const build = {
        items: {
          ring1: { type: 'unique', id: 3, snapshot: { name: 'Nagelring' }, socketed: ['Anything', jewel] },
          weapon: { type: 'runeword', name: 'Spirit', variant: 5, snapshot: {}, socketed: [jewel] },
        },
        mercenary: { helmet: { type: 'set', name: "Tal Rasha's Lidless Eye", snapshot: {}, socketed: [jewel] } },
      };
      const kinds = (ref: string) => [
        { kind: 'planned base', ref: `${ref} base jzz`, reason: 'not in bases.json' },
        { kind: 'planned affix roll', ref: `${ref} affix p4 "Shimmering"`, reason: 'roll 12 outside 5 to 10 (res-all)' },
      ];
      const problems = checkBuild('Paladin', build, data).problems.filter((problem) => problem.kind.startsWith('planned'));
      expect(problems).toEqual([
        ...kinds('items.ring1 socket 2 jewel'),
        ...kinds('items.weapon socket 1 jewel'),
        ...kinds('mercenary.helmet socket 1 jewel'),
      ]);
    });

    it('passes an item the data still allows, and checks the runeword row and its rolls', () => {
      const ok = planned({ sockets: 1, socketed: ['r01'], affixes: [affix()], rw: { key: 'Runeword651', name: 'Frost', rolls: [15] } });
      const build = {
        items: { ring1: ok, ring2: planned({ affixes: [affix()] }) },
        itemCrafts: { ring2: [{ kind: 'corruption', slot: 'ring', roll: 3, rolls: [1] }] },
      };
      expect(checkBuild('Paladin', build, data).problems).toEqual([]);
      const tooHigh = planned({
        sockets: 1,
        socketed: ['r01'],
        affixes: [affix()],
        rw: { key: 'Runeword651', name: 'Frost', rolls: [25] },
      });
      expect(checkBuild('Paladin', { items: { ring1: tooHigh } }, data).problems).toEqual([
        {
          kind: 'planned runeword roll',
          ref: 'items.ring1 planned "Shimmering Ring" runeword Runeword651 "Frost"',
          reason: 'roll 25 outside 10 to 20 (res-cold)',
        },
      ]);
    });
  });

  describe("a planned jewel's sanctification", () => {
    const data = buildCurrentData(
      {
        ...BUNDLES,
        affixes: { affixes: [AFFIX] },
        enhance: { ...BUNDLES.enhance, sanctificationOutcomes: [{ roll: 36, mods: [{}, {}, {}] }] },
      } as unknown as GameDataBundles,
      HTM
    );
    const jewel = (crafts: object[]) => ({ v: 1, base: 'rin', q: 'rare', ilvl: 30, affixes: [affix()], crafts });

    it("checks its outcome roll and its rolls count, in a planned item's socket and a unique's socket filler", () => {
      const build = {
        items: {
          ring1: planned({ sockets: 1, socketed: [jewel([{ kind: 'sanctification', roll: 36, rolls: [1, 2] }])] }),
          ring2: { type: 'unique', id: 3, snapshot: { name: 'Nagelring' }, socketed: [jewel([{ kind: 'sanctification', roll: 999 }])] },
        },
      };
      expect(checkBuild('Paladin', build, data).problems).toEqual([
        {
          kind: 'craft rolls',
          ref: 'items.ring1 planned "Shimmering Ring" socket 1 jewel crafts sanctification 36',
          reason: '2 rolls for an outcome with 3 mods',
        },
        {
          kind: 'craft',
          ref: 'items.ring2 socket 1 jewel crafts sanctification 999',
          reason: 'not in enhance.json sanctificationOutcomes',
        },
      ]);
      const fine = {
        items: { ring1: planned({ sockets: 1, socketed: [jewel([{ kind: 'sanctification', roll: 36, rolls: [1, 2, 1] }])] }) },
      };
      expect(checkBuild('Paladin', fine, data).problems).toEqual([]);
    });

    it('leaves it unchecked without the sanctification outcomes', () => {
      const build = { items: { ring1: planned({ sockets: 1, socketed: [jewel([{ kind: 'sanctification', roll: 999 }])] }) } };
      const result = checkBuild('Paladin', build, WITH_AFFIXES);
      expect(result.problems).toEqual([]);
      expect(result.unchecked).toBeGreaterThan(0);
    });
  });

  describe('a transformed glove, belt or boot (rolledAs, `as`)', () => {
    const transforms = (...codes: string[]) => codes.map((to) => ({ to, qualities: ['uni', 'set', 'rar', 'crf'] }));
    const data = buildCurrentData(
      {
        ...BUNDLES,
        bases: {
          bases: [
            { code: 'lgl', type: 'glov', ancestors: ['glov', 'armo'], transforms: transforms('lbl', 'lbt') },
            { code: 'lbl', type: 'belt', ancestors: ['belt', 'armo'], transforms: transforms('lgl', 'lbt') },
            { code: 'vbt', type: 'boot', ancestors: ['boot', 'armo'], transforms: transforms('vgl', 'vbl') },
            { code: 'jew', type: 'jewl', ancestors: ['jewl', 'misc'] },
          ],
        },
        crafting: {
          forgings: [{ kind: 'rune', key: 'r19', bySlot: { gloves: [], belt: [], boots: [] } }],
          stacking: [{ kind: 'meld', material: { code: 'gpv' }, bySlot: { gloves: [], boots: [] } }],
        },
      } as unknown as GameDataBundles,
      HTM
    );
    const gloves = (over: object) => ({
      type: 'planned',
      name: 'Grim Grip',
      item: { v: 1, base: 'lgl', q: 'rare', ilvl: 99, affixes: [], ...over },
    });

    it('passes a counterpart, the base itself and crafts made as a type with rows', () => {
      const build = {
        items: {
          gloves: gloves({ rolledAs: 'lbl' }),
          // turned back to its own type
          belt: gloves({ rolledAs: 'lgl' }),
        },
        itemCrafts: {
          gloves: [
            { kind: 'forge', forge: 'rune', key: 'r19', as: 'belt' },
            { kind: 'meld', material: 'gpv', uses: 1, as: 'boots' },
          ],
        },
      };
      expect(checkBuild('Paladin', build, data).problems).toEqual([]);
    });

    it('judges the slot: a unique or set item worn as another kind needs a counterpart, `as` needs a transformed item', () => {
      const unique = (name: string, baseItem: string, category: string) => ({
        type: 'unique',
        id: 1,
        snapshot: { name, baseItem, category },
      });
      const named = buildCurrentData(
        {
          ...BUNDLES,
          bases: {
            bases: [
              { code: 'lgl', name: 'Leather Gloves', ancestors: ['glov', 'armo'], transforms: transforms('lbl', 'lbt') },
              { code: 'lbl', name: 'Sash', ancestors: ['belt', 'armo'], transforms: transforms('lgl') },
              { code: 'lbt', name: 'Boots', ancestors: ['boot', 'armo'], transforms: [] },
            ],
          },
        } as unknown as GameDataBundles,
        HTM
      );
      const asBelt = { kind: 'meld', material: 'gpv', uses: 1, as: 'belt' };
      const build = {
        items: {
          // worn as a belt: Leather Gloves have a belt counterpart
          belt: unique('Magefist', 'Leather Gloves', 'Gloves'),
          // worn as boots: Sash has no boots counterpart any more
          boots: unique('Goldwrap', 'Sash', 'Belt'),
          // a unique-only base bases.json does not have: unchecked
          gloves: unique('Arachnid Mesh', 'Spiderweb Sash', 'Belt'),
        },
        mercenary: { gloves: unique('Magefist', 'Leather Gloves', 'Gloves'), belt: unique('Goldwrap', 'Sash', 'Belt') },
        mercenaryFlags: { gloves: { transformed: true } },
        // the belt's meld as belt is its own kind (the same as no `as`); as gloves it needs a transformed belt
        mercenaryCrafts: { gloves: [asBelt], belt: [asBelt, { ...asBelt, as: 'gloves' }] },
        itemAlternatives: { gloves: [{ ref: unique('Goldwrap', 'Sash', 'Belt'), crafts: [{ ...asBelt, as: 'boots' }] }] },
      };
      // (the unique names are not on the test's HTM pages: those problems are left out here)
      const problems = checkBuild('Paladin', build, named).problems.filter((problem) => problem.kind !== 'unique');
      expect(problems).toEqual([
        { kind: 'transform', ref: 'items.boots "Goldwrap" as boots', reason: 'Sash cannot be transformed into boots' },
        { kind: 'craft as', ref: 'mercenaryCrafts.belt meld as gloves', reason: 'made as gloves, and the item is not transformed' },
      ]);
    });

    it('checks a planned jewel in a transformed host on its own base: a jewel with rolledAs is reported, the host passes', () => {
      const jewel = { v: 1, base: 'jew', q: 'rare', ilvl: 50, affixes: [] };
      const host = (socketed: unknown[]) => ({ items: { gloves: gloves({ rolledAs: 'lbl', sockets: 2, socketed }) } });
      expect(checkBuild('Paladin', host([jewel]), data).problems).toEqual([]);
      expect(checkBuild('Paladin', host(['r01', { ...jewel, rolledAs: 'lbl' }]), data).problems).toEqual([
        {
          kind: 'planned transform',
          ref: 'items.gloves planned "Grim Grip" socket 2 jewel rolled as lbl',
          reason: 'jew cannot be transformed',
        },
      ]);
    });

    it('reports a base that is no counterpart any more, a magic item and a type without rows', () => {
      const build = {
        items: { gloves: gloves({ rolledAs: 'vbt' }), boots: gloves({ q: 'magic', rolledAs: 'lbl' }) },
        itemCrafts: {
          gloves: [
            { kind: 'meld', material: 'gpv', uses: 1, as: 'belt' },
            { kind: 'forge', forge: 'rune', key: 'r19', as: 'helm' },
          ],
        },
      };
      expect(checkBuild('Paladin', build, data).problems).toEqual([
        { kind: 'planned transform', ref: 'items.gloves planned "Grim Grip" rolled as vbt', reason: 'vbt cannot be transformed into lgl' },
        {
          kind: 'planned transform',
          ref: 'items.boots planned "Grim Grip" rolled as lbl',
          reason: 'Only rare items can be transformed (affixes rolled as another item type)',
        },
        { kind: 'craft', ref: 'itemCrafts.gloves meld:gpv: as belt', reason: 'crafting.json has no belt row for it' },
        { kind: 'craft', ref: 'itemCrafts.gloves forge rune:r19 as helm', reason: 'made as an unknown item type' },
        // an invalid rolledAs leaves the item untransformed, as in the app (isTransformedItem)
        { kind: 'craft as', ref: 'itemCrafts.gloves meld as belt', reason: 'made as belt, and the item is not transformed' },
        { kind: 'craft as', ref: 'itemCrafts.gloves forge as helm', reason: 'made as helm, and the item is not transformed' },
      ]);
    });

    it('a gemword is a runeword: no corruption, no anointment, no forging', () => {
      const build = {
        items: { weapon: { type: 'gemword', name: 'Holy', variant: 1, snapshot: {} } },
        itemCrafts: {
          weapon: [
            { kind: 'corruption', slot: 'weapon', roll: 1 },
            { kind: 'dstone', material: 'ppp', uses: 1 },
          ],
        },
      };
      const problems = checkBuild('Paladin', build, data).problems.filter((problem) => problem.kind === 'craft runeword');
      expect(problems).toEqual([
        { kind: 'craft runeword', ref: 'itemCrafts.weapon corruption', reason: 'a runeword cannot take it (cubemain nru)' },
      ]);
    });

    it('no forging of any kind on a runeword, a magic one included (ESR 3.4: the magic rows have nru too)', () => {
      const crafts = [
        { kind: 'forge', forge: 'rune', key: 'r19' },
        { kind: 'forge', forge: 'all', key: 'all' },
        { kind: 'forge', forge: 'stat', key: 'gcr' },
        { kind: 'meld', material: 'gpv', uses: 1 },
      ];
      const reason = 'a runeword cannot take it (cubemain nru)';
      const blocked = [1, 2, 3].map(() => ({ kind: 'craft runeword', ref: 'itemCrafts.weapon forge', reason }));
      for (const weapon of [
        { type: 'runeword', name: 'Frost', snapshot: {} },
        { type: 'runeword', name: 'Frost', snapshot: {}, magicBase: { v: 1, base: 'crs', q: 'magic', ilvl: 30, affixes: [] } },
        { type: 'gemword', name: 'Holy', variant: 1, snapshot: {} },
      ]) {
        const build = { items: { weapon }, itemCrafts: { weapon: crafts } };
        const problems = checkBuild('Paladin', build, data).problems.filter((problem) => problem.kind === 'craft runeword');
        expect(problems, JSON.stringify(weapon)).toEqual(blocked);
      }
    });
  });

  it("reads a planned runeword's row by its planned jewels, as the planner does (runewordRowFor)", () => {
    // a Jewel row before a Mythical Jewel row of the same runes; only the Mythical Jewel row's range takes roll 25
    const GLOW = {
      key: 'Runeword652',
      name: 'Glow',
      rows: ['jew', 'mjw'].map((jewel, i) => ({
        ingredients: ['El Rune'],
        codes: [jewel, 'r01'],
        sockets: 2,
        itypes: ['ring'],
        etypes: [],
        mods: [{ prop: 'res-cold', min: 10, max: i === 0 ? 20 : 30, stats: [[43, 0, 10, i === 0 ? 20 : 30]] }],
      })),
    };
    const bundles = {
      bases: { bases: [{ code: 'rin', type: 'ring', ancestors: ['ring', 'misc'], socketCaps: [2, 2, 2] }] },
      types: { types: [{ code: 'ring', ancestors: ['ring', 'misc'], thresholds: [25, 40], rare: true, normal: false }], classes: [] },
      affixes: { affixes: [AFFIX] },
      socketables: ['r01'],
    } as unknown as Partial<GameDataBundles>;
    const data = buildCurrentData({ ...BUNDLES, ...bundles, runewords: { runewords: [GLOW] } } as unknown as GameDataBundles, HTM);
    const item = (jewel: string | null) =>
      planned({
        sockets: 2,
        socketed: ['r01', ...(jewel === null ? [] : [{ v: 1, base: jewel, q: 'magic', ilvl: 30, affixes: [] }])],
        affixes: [affix()],
        rw: { key: 'Runeword652', name: 'Glow', rolls: [25] },
      });
    const rollProblems = (jewel: string | null) =>
      checkBuild('Paladin', { items: { ring1: item(jewel) } }, data).problems.filter((problem) => problem.kind === 'planned runeword roll');
    expect(rollProblems('mjw')).toEqual([]);
    // a Jewel or no jewel: the first row (10 to 20)
    expect(rollProblems('jew').map((problem) => problem.reason)).toEqual(['roll 25 outside 10 to 20 (res-cold)']);
    expect(rollProblems(null).map((problem) => problem.reason)).toEqual(['roll 25 outside 10 to 20 (res-cold)']);
    const jewelProblems = (rows: typeof GLOW.rows, build: unknown) =>
      checkBuild(
        'Paladin',
        build,
        buildCurrentData({ ...BUNDLES, ...bundles, runewords: { runewords: [{ ...GLOW, rows }] } } as unknown as GameDataBundles, HTM)
      ).problems.filter((problem) => problem.kind.endsWith('jewels'));
    // no row takes a Mythical Jewel any more: the planned item is reported, not read on the first row silently
    const jewOnly = GLOW.rows.slice(0, 1);
    expect(jewelProblems(jewOnly, { items: { ring1: item('mjw') } })).toEqual([
      {
        kind: 'planned runeword jewels',
        ref: 'items.ring1 planned "Shimmering Ring" runeword Runeword652 "Glow"',
        reason: 'no recipe row takes its planned jewels (mjw) socket by socket',
      },
    ]);
    expect(jewelProblems(GLOW.rows, { items: { ring1: item('mjw') } })).toEqual([]);
    // a build's runeword ref: its fillers are its jewel sockets; a named filler fits any
    const ref = (socketed: unknown[]) => ({
      items: { ring1: { type: 'runeword', name: 'Glow', variant: 1, base: { code: 'rin', name: 'Ring' }, snapshot: {}, socketed } },
    });
    const mythical = { v: 1, base: 'mjw', q: 'magic', ilvl: 30, affixes: [] };
    expect(jewelProblems(jewOnly, ref([mythical]))).toEqual([
      {
        kind: 'runeword jewels',
        ref: 'items.ring1 runeword:Glow:1 jewel sockets',
        reason: 'no recipe row takes its jewels (mjw) socket by socket',
      },
    ]);
    expect(jewelProblems(GLOW.rows, ref([mythical]))).toEqual([]);
    expect(jewelProblems(jewOnly, ref(['Rainbow Facet']))).toEqual([]);
    expect(jewelProblems(jewOnly, ref([mythical, mythical]))).toHaveLength(1);
  });

  it("checks a runeword ref's jewels against its own variant's rows that the base can hold (the app's rowsForBase)", () => {
    // ESR's Shinigami: two keys of one recipe, told apart by their item types; rows of 2 to 4 sockets with 0 to 2 Jewels
    const rows = (itype: string) =>
      [2, 3, 4].map((sockets) => ({
        ingredients: ['Kanji Rune 95', 'Kanji Rune 97'],
        codes: [...Array.from({ length: sockets - 2 }, () => 'jew'), 'r95', 'r97'],
        jewels: sockets - 2,
        sockets,
        itypes: [itype],
        etypes: [],
        reqLvl: 1,
        text: [],
      }));
    const runewords = [
      { key: 'Runeword969', name: 'Shinigami', rows: rows('2hsw') },
      { key: 'Runeword970', name: 'Shinigami', rows: rows('mele') },
    ];
    const bundles = {
      // Two-Handed Sword: at most 3 sockets
      bases: { bases: [{ code: '2hs', type: 'swor', ancestors: ['swor', '2hsw', 'mele', 'weap'], socketCaps: [3, 3, 3] }] },
      types: {
        types: [
          { code: '2hsw', name: 'Two-Handed Melee Weapon', ancestors: ['2hsw'] },
          { code: 'mele', name: 'Melee Weapon', ancestors: ['mele'] },
        ],
        classes: [],
      },
      runewords: { runewords },
    } as unknown as Partial<GameDataBundles>;
    const recipe = { sockets: 2, socketsMax: 4, runes: ['Kanji Rune 95', 'Kanji Rune 97'], gems: [] };
    const htm: HtmNames = {
      ...HTM,
      runewords: [
        { name: 'Shinigami', variant: 1, ...recipe, allowedItems: ['Two-Handed Melee Weapon'] },
        { name: 'Shinigami', variant: 2, ...recipe, allowedItems: ['Melee Weapon'] },
      ],
    };
    const data = buildCurrentData({ ...BUNDLES, ...bundles } as unknown as GameDataBundles, htm);
    const jewel = { v: 1, base: 'jew', q: 'magic', ilvl: 30, affixes: [] };
    const build = (count: number) => ({
      items: {
        weapon: {
          type: 'runeword',
          name: 'Shinigami',
          variant: 1,
          base: { code: '2hs', name: 'Two-Handed Sword' },
          snapshot: { ...recipe, allowedItems: ['Two-Handed Melee Weapon'] },
          socketed: Array.from({ length: count }, () => jewel),
        },
      },
    });
    const jewelProblems = (count: number) =>
      checkBuild('Paladin', build(count), data).problems.filter((problem) => problem.kind === 'runeword jewels');
    // two Jewels need the 4-socket row, which the base cannot hold: reported, as the app shows "These jewels fit no recipe…"
    expect(jewelProblems(2)).toEqual([
      {
        kind: 'runeword jewels',
        ref: 'items.weapon runeword:Shinigami:1 jewel sockets',
        reason: 'no recipe row takes its jewels (jew, jew) socket by socket',
      },
    ]);
    expect(jewelProblems(1)).toEqual([]);
  });

  it('reports a planned jewel in a gear slot (hand-edited JSON)', () => {
    const jewel = { type: 'planned', name: 'Gloom Eye', item: { v: 1, base: 'jew', q: 'rare', ilvl: 80, affixes: [] } };
    const slotProblems = (ref: unknown) =>
      checkBuild('Paladin', { items: { ring1: ref } }, DATA).problems.filter((problem) => problem.kind === 'planned slot');
    expect(slotProblems(jewel)).toEqual([
      { kind: 'planned slot', ref: 'items.ring1 planned "Gloom Eye"', reason: 'a jewel in a gear slot' },
    ]);
    expect(slotProblems({ ...jewel, item: { ...jewel.item, base: 'rin' } })).toEqual([]);
  });

  it('counts the affixes as unchecked without affixes.json', () => {
    const result = checkBuild('Paladin', { items: { ring1: planned({ affixes: [affix(), affix({ k: 's' })] }) } }, DATA);
    // the class and the base checked, the two affixes not
    expect(result).toEqual({ checked: 2, unchecked: 2, problems: [] });
  });
});
