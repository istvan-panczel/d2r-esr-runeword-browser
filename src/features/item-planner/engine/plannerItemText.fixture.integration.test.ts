/**
 * Ground truth for the planner's numbers: the magic and rare items of the owner's real saves (the modern shared stash
 * in test-fixtures/stash/ and every test-fixtures/character/*.d2s, gitignored: personal saves) against the affix data
 * and the planner's renderer.
 *
 * 1. Every item whose prefix / suffix ids all resolve in affixes.json: each saved stat its affixes predict (plannerStats
 *    `AffixMod.stats`) is on the real item, within the summed range of the affixes writing it. The real item may
 *    carry more (sockets, corruption, anointment, Dragon Stones, staffmods, a nameless technical automod).
 * 2. The simple ones (every rolled stat from exactly one mod; no stat beyond the predicted ones; only runes / gems in
 *    the sockets; no runeword; jewels and charms included, they render the same way): rebuilt as a `PlannedItem` by the save import (character/engine/plannedFromSave.ts: rolls read off the real values), rendered
 *    by `renderPlannedItem`, and compared with the stash engine's text of the real item (stat lines, base lines without
 *    durability, the magic name). The planner's base defence comes from the item: the saved one, or the Enhanced Defense
 *    rule (max + 1), which is checked on every armour piece with Enhanced Defense.
 *
 * 3. The magic runewords (Archaeologist: Power Overwhelming; "Grand Leon" on SpinToWin.d2s): rebuilt with `rw` (the
 *    runeword's rolls read off its saved runeword stats, its runes as the socket fillers) and compared with the stash
 *    engine's text of the real item: the runeword's lines, the item's own stat lines, the base lines. An item whose own
 *    stats show enhancements ("hand of Justice": Dragon Stone ×6) is rebuilt with them (`ENHANCED`) and compared the
 *    same way plus its added-up lines, without the stats no known enhancement explains.
 *
 * Known differences are pinned by name below; a new kind of difference fails the test.
 */
import { existsSync, readdirSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';
import type {
  Affix,
  AffixesBundle,
  BaseItem,
  BasesBundle,
  CraftingBundle,
  EnhanceBundle,
  ItemTextBundle,
  MaterialsBundle,
  StashBundle,
  StashNamesBundle,
  TxtRunewordsBundle,
  TypesBundle,
} from '@/features/game-data/engine/schema';
import { createCharacterData } from '@/features/character/parser/characterData';
import { parseCharacter } from '@/features/character/parser/parseCharacter';
import { stashCatalog, withNames } from '@/features/stash/engine/catalog';
import { buildItemTypeIndex } from '@/features/stash/engine/itemTypes';
import type { CraftAnnotation } from '@/features/builds/buildData';
import { craftLookups } from '@/features/builds/utils/crafts';
import { totalStats } from '@/features/stash/engine/items/baseLines';
import { createItemTextContext, renderItemText, statLines } from '@/features/stash/engine/items/itemText';
import { createTextData } from '@/features/stash/engine/items/textData';
import { itemDisplayName } from '@/features/stash/engine/items/itemNames';
import { foldSecondary } from '@/features/stash/engine/items/textData';
import { readStash } from '@/features/stash/engine/readStash';
import { walkStashItems } from '@/features/stash/engine/walk';
import type { StashItem } from '@/features/stash/parser/types';
import { plannedFromSave } from '@/features/character/engine/plannedFromSave';
import type { PlannedItem } from '../model/plannedItem';
import { isPlannerBase, itemProblems } from './plannerLegality';
import { runewordRowFor } from './plannerRuneword';
import { plannedToStashItem, renderPlannedItem, type PlannerTextData } from './plannerItemText';

const ROOT = resolve(__dirname, '../../../..');
const STASH = resolve(ROOT, 'test-fixtures/stash');
const CHARACTERS = resolve(ROOT, 'test-fixtures/character');
const json = <T>(file: string) => JSON.parse(readFileSync(resolve(ROOT, 'public/game-data', file), 'utf-8')) as T;
const files = (dir: string, ext: string) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((name) => name.endsWith(ext))
        .map((name) => resolve(dir, name))
    : [];

// The old shared stash (save version 0x63) is not readable: only the modern one
const saves = [...files(STASH, '.d2i').filter((file) => file.includes('Modern')), ...files(CHARACTERS, '.d2s')];

/** item_armor_percent (Enhanced Defense) */
const ARMOR_PERCENT = 16;
/** item_charged_skill: value `max charges << 8 | charges left` */
const CHARGED = 204;

/**
 * Known differences between the affix data and the real items, by class. Each is a fact about the saves, not a bug
 * of the planner (the planner shows a fresh item):
 * - `charges-used`: a charged skill's charges left (low byte) go down with use; the max charges (high byte) match.
 */
const KNOWN_STAT_CLASSES: readonly string[] = ['charges-used'];

/**
 * Known differences of the rendered lines (part 2), by class:
 * - `quantity`: a quiver's "Quantity: N" base line. The planner has no quantity (the stack a rare quiver drops with
 *   is not in the data it reads); otherwise the lines are the same.
 */
const KNOWN_LINE_CLASSES: readonly string[] = ['quantity'];

/**
 * Real magic runewords whose own stats show enhancements, by `<code> <runeword name>`: the enhancements that give
 * exactly those saved stats, and the stat ids no known enhancement gives (left out of the comparison).
 * - "hand of Justice" (Hellfire Sword, SpinToWin.d2s): `item_levelreq` 12, `item_fasterattackrate` 30 and its cap stat
 *   `item_fasterattackrate_cap` (584) 30 are Dragon Stone ×6 on a weapon (crafting.json rows: +5 attack speed, +2
 *   required level and +5 cap per use). `item_maxdamage_percent_perlevel` (219) 20 (+2.5% per level) is in no corruption,
 *   anointment, forging, D-stoning or meld of the data (the Vessel of Souls tier 3 recipe gives +1.25% per use, max 2,
 *   but on the Vessel only): unexplained.
 */
const ENHANCED: Readonly<Record<string, { crafts: CraftAnnotation[]; unexplained: number[] }>> = {
  '0fb hand of Justice': { crafts: [{ kind: 'dstone', material: 'ppp', uses: 6 }], unexplained: [219] },
};

describe.skipIf(saves.length === 0)('planned items against the real saves', () => {
  const stashBundle = json<StashBundle>('stash.json');
  const types = json<TypesBundle>('types.json').types;
  const catalog = stashCatalog(withNames(stashBundle, json<StashNamesBundle>('stashnames.json')), buildItemTypeIndex(types));
  const itemText = json<ItemTextBundle>('itemtext.json');
  const ctx = createItemTextContext(itemText, catalog);
  const data: PlannerTextData = {
    bases: json<BasesBundle>('bases.json').bases,
    affixes: json<AffixesBundle>('affixes.json').affixes,
    types,
    itemText,
    materials: json<MaterialsBundle>('materials.json').items,
    statSave: stashBundle.stats,
  };
  const affixByKey = new Map(data.affixes.map((affix) => [`${affix.kind}${String(affix.id)}`, affix]));
  const baseByCode = new Map(data.bases.map((base) => [base.code, base]));
  const characterData = createCharacterData(stashBundle);
  const stashNames = json<StashNamesBundle>('stashnames.json');
  const runewords = json<TxtRunewordsBundle>('runewords.json').runewords;
  /** With the enhancement data and the storage limits (part 3's enhanced items) */
  const fullData: PlannerTextData = {
    ...data,
    runewords,
    craftLookups: craftLookups(json<CraftingBundle>('crafting.json'), json<EnhanceBundle>('enhance.json'), data.bases),
    typeByCode: new Map(types.map((type) => [type.code, type])),
  };
  const textData = createTextData(itemText);

  /** Every listed item of every save, with the save's name (socketed items are their parent's children) */
  const items: { file: string; item: StashItem }[] = saves.flatMap((file) => {
    const bytes = new Uint8Array(readFileSync(file));
    const name = file.slice(ROOT.length + 1);
    if (file.endsWith('.d2i')) {
      const result = readStash(bytes, catalog.bundle);
      if (!result.ok) throw new Error(`${name}: ${result.error.message}`);
      return walkStashItems(result.stash, { tabs: 'all' }).map(({ item }) => ({ file: name, item }));
    }
    const character = parseCharacter(bytes, characterData);
    return [...character.items.player, ...character.items.merc].map((item) => ({ file: name, item }));
  });

  interface Resolved {
    affixes: Affix[];
    /** A nameless automagic row (quivers' `noconsume`, weapons' tinkering points): not in affixes.json, its stats are extra */
    technicalAutomod: boolean;
  }

  /** The item's affixes as affixes.json rows; null when a prefix, suffix or named automod does not resolve */
  const resolveItem = (item: StashItem): Resolved | null => {
    const keys = [
      ...item.prefixIds.filter((id) => id > 0).map((id) => `p${String(id - 1)}`),
      ...item.suffixIds.filter((id) => id > 0).map((id) => `s${String(id - 1)}`),
    ];
    const affixes: Affix[] = [];
    for (const key of keys) {
      const affix = affixByKey.get(key);
      if (affix === undefined) return null;
      affixes.push(affix);
    }
    let technicalAutomod = false;
    if (item.autoAffixId !== null && item.autoAffixId > 0) {
      const automod = affixByKey.get(`a${String(item.autoAffixId - 1)}`);
      if (automod !== undefined) affixes.push(automod);
      else if ((itemText.autoAffixes[item.autoAffixId] ?? null) === null) technicalAutomod = true;
      else return null;
    }
    return { affixes, technicalAutomod };
  };

  const statKey = (id: number, param: number) => `${String(id)}|${String(param)}`;

  interface Prediction {
    lo: number;
    hi: number;
    /** The mods writing the stat */
    from: string[];
    /** Some mod writes it with a range (rolled) */
    ranged: boolean;
  }

  /** The predicted ranges by stat key */
  const predict = (affixes: readonly Affix[]) => {
    const predicted = new Map<string, Prediction>();
    for (const affix of affixes) {
      for (const mod of affix.mods) {
        for (const [id, param, min, max] of mod.stats ?? []) {
          const key = statKey(id, param);
          const entry = predicted.get(key) ?? { lo: 0, hi: 0, from: [], ranged: false };
          predicted.set(key, {
            lo: entry.lo + Math.min(min, max),
            hi: entry.hi + Math.max(min, max),
            from: [...entry.from, `${affix.kind}${String(affix.id)} ${affix.name} (${mod.prop})`],
            ranged: entry.ranged || min !== max,
          });
        }
      }
    }
    return predicted;
  };

  /** The real item's own stats by key, two-hand damage folded like the stash renderer does */
  const realStats = (item: StashItem) => {
    const real = new Map<string, number>();
    for (const { id, param, value } of foldSecondary(item.stats)) real.set(statKey(id, param), (real.get(statKey(id, param)) ?? 0) + value);
    return real;
  };

  interface Checked {
    file: string;
    item: StashItem;
    resolved: Resolved;
    predicted: Map<string, Prediction>;
    real: Map<string, number>;
    classes: Set<string>;
  }

  const counts = { magicRare: 0, unresolved: 0, checked: 0, clean: 0 };
  const statMismatches = new Map<string, string[]>();
  const checked: Checked[] = [];

  for (const { file, item } of items) {
    if (item.quality !== 'magic' && item.quality !== 'rare') continue;
    counts.magicRare++;
    const resolved = resolveItem(item);
    if (resolved === null) {
      counts.unresolved++;
      continue;
    }
    counts.checked++;
    const predicted = predict(resolved.affixes);
    const real = realStats(item);
    const classes = new Set<string>();
    for (const [key, range] of predicted) {
      const id = Number(key.split('|')[0]);
      const where = `${file} ${item.code} ${item.quality} [${range.from.join(', ')}] stat ${key}: predicted ${String(range.lo)}..${String(range.hi)}`;
      const value = real.get(key);
      let kind: string | null = null;
      let detail = '';
      if (value === undefined) {
        kind = `missing-${String(id)}`;
        detail = `real has ${[...real.keys()].filter((other) => other.startsWith(`${String(id)}|`)).join(' ') || 'no such stat'}`;
      } else if (id === CHARGED && value >> 8 === range.hi >> 8 && (value & 0xff) < (range.hi & 0xff)) {
        kind = 'charges-used';
        detail = `real ${String(value >> 8)} max charges, ${String(value & 0xff)} left`;
      } else if (value < range.lo || value > range.hi) {
        kind = `range-${String(id)}`;
        detail = `real ${String(value)}`;
      }
      if (kind === null) continue;
      classes.add(kind);
      statMismatches.set(kind, [...(statMismatches.get(kind) ?? []), `${where}, ${detail}`]);
    }
    if (classes.size === 0) counts.clean++;
    checked.push({ file, item, resolved, predicted, real, classes });
  }

  const show = (groups: Map<string, string[]>) =>
    [...groups]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([kind, lines]) => `  ${kind}: ${String(lines.length)}\n    ${lines.slice(0, 3).join('\n    ')}`)
      .join('\n');

  it('finds every predicted stat on the real items, within the summed range', () => {
    console.log(
      `Planner ground truth (stats): ${String(counts.magicRare)} magic / rare items, ${String(counts.unresolved)} with an affix ` +
        `not in affixes.json, ${String(counts.checked)} checked, ${String(counts.clean)} with every predicted stat in range\n${show(statMismatches)}`
    );
    expect(counts.checked).toBeGreaterThan(100);
    expect([...statMismatches.keys()].filter((kind) => !KNOWN_STAT_CLASSES.includes(kind))).toEqual([]);
  });

  it('gives no affix stat a param that a save does not store (affixes.json writes param 0 for them)', () => {
    const paramless = new Set<number>();
    for (const affix of data.affixes) {
      for (const mod of affix.mods) {
        for (const [id, param] of mod.stats ?? []) {
          // stash.json stats: [save bits, save add, save param bits]
          const def = stashBundle.stats[id];
          if (param !== 0 && def !== null && def !== undefined && def[2] === 0) paramless.add(id);
        }
      }
    }
    expect([...paramless]).toEqual([]);
  });

  const hasEnhancedDefense = (item: StashItem) => item.stats.some((entry) => entry.id === ARMOR_PERCENT && entry.value !== 0);

  it('confirms that Enhanced Defense sets the base defence to its maximum + 1', () => {
    const outcome = { maxPlusOne: 0, other: [] as string[] };
    for (const { file, item } of items) {
      const base = baseByCode.get(item.code);
      if (base?.def == null || item.defense === null || !hasEnhancedDefense(item) || item.runewordId !== null) continue;
      if (item.quality === 'unique' || item.quality === 'set') continue;
      const atMax = Math.floor(item.ethereal ? (base.def[1] + 1) * 1.5 : base.def[1] + 1);
      if (item.defense === atMax) outcome.maxPlusOne++;
      else outcome.other.push(`${file} ${item.code} ${String(item.quality)}: ${String(item.defense)}, base ${JSON.stringify(base.def)}`);
    }
    console.log(`Enhanced Defense rule: ${String(outcome.maxPlusOne)} items at max + 1, ${String(outcome.other.length)} others`);
    expect(outcome.maxPlusOne).toBeGreaterThan(10);
    expect(outcome.other).toEqual([]);
  });

  it('renders the simple real items like the stash engine', () => {
    const lines = { candidates: 0, plannerBases: 0, matched: 0, shared: 0, technicalAutomod: 0, coldFromTwo: 0 };
    const lineMismatches = new Map<string, string[]>();
    const add = (kind: string, line: string) => lineMismatches.set(kind, [...(lineMismatches.get(kind) ?? []), line]);

    for (const { file, item, resolved, predicted, real, classes } of checked) {
      const base = baseByCode.get(item.code);
      // jewels and charms are no planner bases, but they render the same way (and carry the cold damage pairs); a
      // technical automod's stats are the only extras allowed (the line comparison shows whether they are visible)
      if (base === undefined || classes.size > 0) continue;
      if (!resolved.technicalAutomod && [...real.keys()].some((key) => !predicted.has(key))) continue;
      if (item.socketed.some((child) => !child.compact)) continue;
      // a magic runeword (Archaeologist: Power Overwhelming) carries runeword stats and the runeword's name
      if (item.runewordId !== null) continue;
      lines.candidates++;
      if (isPlannerBase(base, types)) lines.plannerBases++;

      const planned = toPlanned(item, base);
      const view = renderPlannedItem(planned.item, data);
      const text = renderItemText(item, ctx);
      const affixNames = resolved.affixes.map((affix) => `${affix.kind}${String(affix.id)} ${affix.name}`).join(', ');
      const label = `${file} ${item.code} ${item.quality} [${affixNames}]`;
      let ok = true;
      if (planned.defenseClass !== null) {
        ok = false;
        add(planned.defenseClass, `${label}: saved defense ${String(item.defense)}, base ${JSON.stringify(base.def)}`);
      }
      if (JSON.stringify(view.stats) !== JSON.stringify(text.stats)) {
        ok = false;
        add('stat-lines', `${label}:\n      planned ${JSON.stringify(view.stats)}\n      real    ${JSON.stringify(text.stats)}`);
      }
      // durability is deliberately not shown (plannerItemText.ts header): neither "Durability: x of y" nor "Indestructible"
      const realBase = text.base.filter((line) => !line.startsWith('Durability:') && line !== 'Indestructible');
      if (planned.defenseClass === null && JSON.stringify(view.base) !== JSON.stringify(realBase)) {
        ok = false;
        const withoutQuantity = realBase.filter((line) => !line.startsWith('Quantity:'));
        const kind = JSON.stringify(view.base) === JSON.stringify(withoutQuantity) ? 'quantity' : 'base-lines';
        add(kind, `${label}:\n      planned ${JSON.stringify(view.base)}\n      real    ${JSON.stringify(realBase)}`);
      }
      const realName = itemDisplayName(item, catalog, ctx);
      if (item.quality === 'magic' && view.name !== realName) {
        ok = false;
        add('name', `${label}: planned "${view.name}", real "${realName}"`);
      }
      if (ok) lines.matched++;
      if ([...predicted.values()].some((range) => range.from.length > 1)) lines.shared++;
      if (resolved.technicalAutomod) lines.technicalAutomod++;
      if ((predicted.get('54|0')?.from.length ?? 0) > 1) {
        lines.coldFromTwo++;
        if (ok) console.log(`Cold damage from two affixes, ${label}: ${view.stats.filter((line) => line.includes('Cold')).join(' / ')}`);
      }
    }
    console.log(
      `Planner ground truth (lines): ${String(lines.candidates)} simple items rebuilt (${String(lines.plannerBases)} on planner bases), ` +
        `${String(lines.matched)} render exactly like the real item ` +
        `(${String(lines.shared)} with a stat from two affixes, ${String(lines.coldFromTwo)} of them cold damage; ` +
        `${String(lines.technicalAutomod)} with a nameless technical automod)\n${show(lineMismatches)}`
    );
    expect(lines.candidates).toBeGreaterThan(150);
    expect(lines.coldFromTwo).toBeGreaterThan(0);
    expect([...lineMismatches.keys()].filter((kind) => !KNOWN_LINE_CLASSES.includes(kind))).toEqual([]);
  });

  it('rebuilds the real magic runewords like the stash engine', () => {
    const rebuilt: string[] = [];
    const mismatches: string[] = [];
    const known: string[] = [];
    for (const { file, item, real, predicted } of checked) {
      if (item.quality !== 'magic' || item.runewordId === null) continue;
      const base = baseByCode.get(item.code);
      const key = stashNames.runewords.find((entry) => entry.id === item.runewordId)?.key;
      const runeword = runewords.find((entry) => entry.key === key);
      if (base === undefined || runeword === undefined) {
        mismatches.push(`${file} ${item.code}: runeword ${String(item.runewordId)} (${String(key)}) or its base not in the data`);
        continue;
      }
      const runes = item.socketed.map((child) => child.code);
      const row = runewordRowFor(runeword, base, item.sockets ?? 0, runes);
      if (row === undefined) {
        mismatches.push(`${file} ${item.code} ${runeword.name}: no row for ${runes.join(',')} in ${String(item.sockets)} sockets`);
        continue;
      }
      // a rollable mod's roll: the saved value of its first ranged stat
      const rwRolls = (row.mods ?? []).map((mod) => {
        const ranged = (mod.stats ?? []).find(([, , min, max]) => min !== max);
        if (ranged === undefined) return mod.max;
        return item.runewordStats.find((stat) => stat.id === ranged[0] && stat.param === ranged[1])?.value ?? mod.max;
      });
      const own = toPlanned(item, base).item;
      const planned: PlannedItem = { ...own, rw: { key: runeword.key, name: runeword.name, rolls: rwRolls } };
      const view = renderPlannedItem(planned, { ...data, runewords });
      const text = renderItemText(item, ctx);
      const label = `${file} ${item.code} magic runeword ${runeword.name}`;
      rebuilt.push(label);
      const realBase = text.base.filter((line) => !line.startsWith('Durability:') && line !== 'Indestructible');
      const compare = (what: string, planned: readonly string[], actual: readonly string[]) => {
        if (JSON.stringify(planned) !== JSON.stringify(actual))
          mismatches.push(`${label} ${what}:\n      planned ${JSON.stringify(planned)}\n      real    ${JSON.stringify(actual)}`);
      };
      compare('runeword lines', view.runeword?.lines ?? [], text.runeword);
      compare('problems', itemProblems(planned, base, data.affixes, types, runewords), []);
      const extra = [...real.keys()].filter((statKey) => !predicted.has(statKey));
      const enhanced = ENHANCED[`${item.code} ${runeword.name}`];
      if (enhanced !== undefined) {
        // rebuilt with its enhancements; the stats no known enhancement gives are left out of the real item's lines
        const withCrafts: PlannedItem = { ...planned, crafts: enhanced.crafts };
        const enhancedView = renderPlannedItem(withCrafts, fullData);
        const unexplained = new Set(
          statLines(
            item.stats.filter((stat) => enhanced.unexplained.includes(stat.id)),
            textData
          )
        );
        const explainedOnly = (lines: readonly string[]) => lines.filter((line) => !unexplained.has(line));
        compare(
          'stat lines with its enhancements',
          renderItemText(plannedToStashItem(withCrafts, fullData), ctx).stats,
          explainedOnly(text.stats)
        );
        compare('added-up lines', enhancedView.addedUp.lines, explainedOnly(statLines(totalStats(item, textData), textData)));
        compare('base lines with its enhancements', enhancedView.base, realBase);
        compare('enhancement notes', [...enhancedView.addedUp.notAdded, ...enhancedView.storage, ...enhancedView.notes], []);
        known.push(
          `${label}: rebuilt with ${enhancedView.addedUp.sources.join(' · ')}; ${String(unexplained.size)} line(s) of unexplained stats ` +
            `(${enhanced.unexplained.join(' ')}) not compared: ${[...unexplained].join(' / ')}`
        );
        continue;
      }
      // KNOWN: own stats no affix gives and no ENHANCED entry explains change the stat lines and the required level;
      // such items are compared by their runeword lines only
      if (extra.length > 0) {
        known.push(`${label}: own stats beyond its affixes (${extra.join(' ')}), stat and base lines not compared`);
        continue;
      }
      compare('stat lines', view.stats, text.stats);
      compare('base lines', view.base, realBase);
    }
    console.log(
      `Planner ground truth (magic runewords): ${String(rebuilt.length)} rebuilt\n  ${[...rebuilt, ...known, ...mismatches].join('\n  ')}`
    );
    expect(rebuilt.length).toBeGreaterThan(0);
    expect(mismatches).toEqual([]);
    // the enhanced item was found and compared (not silently skipped)
    expect(known.filter((line) => line.includes('rebuilt with')).length).toBe(Object.keys(ENHANCED).length);
  });

  /**
   * The save import over every real magic / rare item: what converts, why the rest does not, and the notes. Known
   * note kinds: `other-bonuses` (a class base's random skills, corruption, forging … stay out of the planned item) and
   * `enhanced-rolls` (an enhancement's marker stat on an item with rolled stats: the rolls are estimates).
   * Any other note (a value the affixes cannot roll, a planner rule a real item breaks) fails the test.
   */
  it('turns the real magic and rare items on planner bases into planned items without breaking a planner rule', () => {
    const outcome = { converted: 0, estimated: 0, withNotes: 0 };
    const skipped = new Map<string, number>();
    const unknownNotes: string[] = [];
    for (const { file, item } of items) {
      if (item.quality !== 'magic' && item.quality !== 'rare') continue;
      const result = plannedFromSave(item, data);
      if (result === null) {
        const base = baseByCode.get(item.code);
        const why =
          base === undefined ? 'no base' : isPlannerBase(base, types) ? 'affix not in affixes.json' : `not a planner base (${base.type})`;
        skipped.set(why, (skipped.get(why) ?? 0) + 1);
        continue;
      }
      outcome.converted++;
      if (result.estimated) outcome.estimated++;
      if (result.notes.length > 0) outcome.withNotes++;
      for (const note of result.notes) {
        if (!note.startsWith('This item has other bonuses that were not imported') && !/^This item is [^:]+: a rolled value may/.test(note))
          unknownNotes.push(`${file} ${item.code} ${item.quality}: ${note}`);
      }
    }
    console.log(
      `Save import: ${String(outcome.converted)} planned items (${String(outcome.estimated)} with estimated rolls, ` +
        `${String(outcome.withNotes)} with other bonuses left out); not converted: ` +
        [...skipped].map(([why, count]) => `${why} ${String(count)}`).join(', ')
    );
    // A floor, not a pin (the fixture saves are fixed; ESR 3.3.04 converts about 450): far fewer means affixes.json lost
    // rows the saves use (an ESR update renumbered or removed affixes: the 'affix not in affixes.json' count grows)
    expect(outcome.converted, 'far fewer real items convert: see the skipped reasons in the log').toBeGreaterThan(400);
    expect(unknownNotes, 'a note kind the import should not give a real item (a range or a planner rule the data broke)').toEqual([]);
  });

  /**
   * The planned item of a real one, through the save import's `plannedFromSave` (rolls read off the real values; any
   * base, so jewels and charms too). `defenseClass`: the saved defence is not one the planner can reproduce.
   */
  function toPlanned(item: StashItem, base: BaseItem) {
    const converted = plannedFromSave(item, data, { anyBase: true });
    if (converted === null) throw new Error(`${item.code}: not converted`);
    const missingDef = base.def !== null && item.defense !== null && !hasEnhancedDefense(item) && converted.item.def === undefined;
    return { item: converted.item, defenseClass: missingDef ? 'defense-not-in-base-range' : null };
  }
});
