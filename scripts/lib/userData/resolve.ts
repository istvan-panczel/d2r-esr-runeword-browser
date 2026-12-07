/**
 * Which references of public user data no longer resolve in the current data (currentData.ts). Rows come straight from
 * the Supabase REST API, so every field is treated as unknown JSON. Pure; scripts/check-user-data.ts fetches the rows.
 *
 * Reference formats:
 * - favourites `item_id`: `runeword:<name>:<variant>`, `gemword:<name>:<variant>` (src/core/utils/recipeFavorites.ts),
 *   `htmUnique:<name>:<baseItemCode>` (src/features/htm-unique-items/utils/htmUniqueItemFavorites.ts);
 * - builds `build_data` (src/features/builds/buildData.ts): unique / mythical by snapshot name, runeword / gemword by
 *   [name, variant], set items by name, the runeword base by bases.json code, skillPoints by skills.json id, crafts by
 *   `slot:roll` / `kind:key` / `kind:material:switchItem` (src/features/builds/utils/crafts.ts), class, ascendancy,
 *   the specialization by specializations.json tree slug and perk stat names, a planned item (`planned` ref, a runeword's
 *   `magicBase`, a planned jewel in its sockets or in the `socketed` of a unique / mythical / set / runeword ref, the
 *   same checks) by its bases.json code and its affixes through the
 *   Item Planner's resolvePlannedAffix (affixes.json),
 *   a planned item's own runeword (`item.rw`, a runeword made in a magic item) through resolvePlannedRuneword
 *   (runewords.json), and the planner's own rules a data change can break: socket filler codes (itemtext.json
 *   `socketables`), affix and runeword rolls outside the current ranges, a runeword no recipe row of fits any more, a
 *   quality the base can no longer have and a socket count above the base's cap (types.json); a corruption or
 *   anointment's optional `rolls` whose count no longer matches its outcome's mods (enhance.json), a planned jewel's
 *   sanctification (its outcome roll and `rolls` count, enhance.json `sanctificationOutcomes`); a unique or set
 *   glove, belt or boot worn as another kind whose base (bases.json by name) lost that counterpart, a forging or meld made
 *   `as` a type on a slot item that is not transformed (slot flags `itemFlags` …, a planned item's `rolledAs`) and a
 *   craft a runeword cannot take (cubemain `nru`), as the app judges them;
 *   in every build variant (the top level is variant 1, `variants[i]` the others, one level deep) and for the
 *   alternative items of each slot (`itemAlternatives` / `weaponSwapAlternatives` / `mercenaryAlternatives`: ref + crafts);
 * - loot filters: the filter file, through the loot filter validator (item codes and types, stat names and ids, area
 *   ids, unique/set ids, sound rows) plus the skill ids of skill-layered stat checks.
 */
import { decodeSkillLevelLayer, statLayerKind } from '../../../src/features/game-data/engine/statLayers.ts';
import { parseLootFilter } from '../../../src/features/loot-filter/engine/parse.ts';
import type { LootFilter, StatCheck } from '../../../src/features/loot-filter/engine/types.ts';
import { validateLootFilter } from '../../../src/features/loot-filter/engine/validate.ts';
import type { Affix, AffixMod, BaseItem, TxtRunewordRow } from '../../../src/features/game-data/engine/schema.ts';
import { fitsItemTypes } from '../../../src/features/game-data/engine/bestBase.ts';
import { resolvePlannedAffix, type StoredAffixKey } from '../../../src/features/item-planner/engine/affixResolve.ts';
import {
  isJewelCode,
  jewelsFitRow,
  resolvePlannedRuneword,
  rowForJewels,
  rowRunes,
  sameRunes,
} from '../../../src/features/item-planner/engine/runewordResolve.ts';
import { plannerMaxSockets, plannerSocketCap } from '../../../src/features/item-planner/engine/plannerSockets.ts';
import {
  htmRunewordId,
  matchRunewords,
  rowsForSockets,
  type HtmRunewordLike,
} from '../../../src/features/game-data/engine/matchRunewords.ts';
import { isTransformedItem, transformProblem } from '../../../src/features/item-planner/engine/plannerTransform.ts';
import { forgeKey, recipeKey, rollKey, stackingKey, type CurrentData, type HtmLookups, type HtmRecipe } from './currentData.ts';

/** One reference that no longer resolves */
export interface Problem {
  /** What kind of reference, e.g. `runeword`, `unique`, `set item`, `skill`, `craft`, `item code` */
  readonly kind: string;
  /** The reference as stored, e.g. `runeword:Spirit:3`, `items.weapon`, `rules/4/itemCodes/0` */
  readonly ref: string;
  readonly reason: string;
}

/** The result of checking one row: its problems and the references it could not check (no HTM data). */
export interface RowCheck {
  readonly checked: number;
  readonly unchecked: number;
  readonly problems: Problem[];
}

type UnknownRecord = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is UnknownRecord => value !== null && typeof value === 'object' && !Array.isArray(value);
const asString = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);
const asNumber = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);
const asStrings = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];

class Collector {
  checked = 0;
  unchecked = 0;
  readonly problems: Problem[] = [];

  /** Counts one reference; `reason` null means it resolves, undefined means it could not be checked. */
  add(kind: string, ref: string, reason: string | null | undefined): void {
    if (reason === undefined) {
      this.unchecked++;
      return;
    }
    this.checked++;
    if (reason !== null) this.problems.push({ kind, ref, reason });
  }

  /** A problem among references already counted as checked (the loot filter validator's findings). */
  problem(kind: string, ref: string, reason: string): void {
    this.problems.push({ kind, ref, reason });
  }

  result(): RowCheck {
    return { checked: this.checked, unchecked: this.unchecked, problems: this.problems };
  }
}

const variantsText = (count: number | undefined): string =>
  count === undefined ? 'no row has that name' : count === 1 ? 'only variant 1 exists' : `variants 1–${String(count)} exist`;

/** null when [name, variant] resolves, else why not; undefined without HTM data. */
function recipeReason(kind: 'runeword' | 'gemword', name: string, variant: number, htm: HtmLookups | null): string | null | undefined {
  if (htm === null) return undefined;
  const rows = kind === 'runeword' ? htm.runewords : htm.gemwords;
  if (rows.has(recipeKey(name, variant))) return null;
  const variants = (kind === 'runeword' ? htm.runewordVariants : htm.gemwordVariants).get(name);
  return `not on ${kind}s.htm (${variantsText(variants)})`;
}

/** Runes + gems, sorted (the comparison ignores order), and the socket count when known. */
function recipeSignature(recipe: { sockets?: number; runes?: readonly string[]; gems: readonly string[] }): string {
  const ingredients = [...(recipe.runes ?? []), ...recipe.gems].sort().join('+');
  return recipe.sockets === undefined ? ingredients : `${ingredients} (${String(recipe.sockets)} sockets)`;
}

/**
 * A recipe that still resolves but whose ingredients or socket count differ from the build's snapshot: the variant
 * number now points at another row (a row was inserted or removed before it), or the recipe itself changed. null when
 * they match or the snapshot has no ingredients.
 */
function recipeShift(current: HtmRecipe, snapshot: UnknownRecord): string | null {
  const runes = asStrings(snapshot.runes);
  const gems = asStrings(snapshot.gems);
  if (runes.length + gems.length === 0) return null;
  const sockets = current.sockets === undefined ? undefined : asNumber(snapshot.sockets);
  const saved = recipeSignature({ runes, gems, sockets });
  const now = recipeSignature({ ...current, sockets: sockets === undefined ? undefined : current.sockets });
  return saved === now ? null : `variant ${String(current.variant)} is now a different recipe (${saved} → ${now})`;
}

// ---------------------------------------------------------------------------
// Favourites
// ---------------------------------------------------------------------------

/** Checks one `favorite_counts.item_id`. */
export function checkFavorite(itemId: string, data: CurrentData): RowCheck {
  const collector = new Collector();
  const first = itemId.indexOf(':');
  const last = itemId.lastIndexOf(':');
  const kind = first === -1 ? '' : itemId.slice(0, first);
  const middle = first === -1 || last <= first ? '' : itemId.slice(first + 1, last);
  const tail = last === -1 ? '' : itemId.slice(last + 1);
  if (kind === 'runeword' || kind === 'gemword') {
    const variant = /^\d+$/.test(tail) ? Number(tail) : Number.NaN;
    if (middle === '' || Number.isNaN(variant)) collector.add('favourite', itemId, 'not a <kind>:<name>:<variant> id');
    else collector.add(kind, itemId, recipeReason(kind, middle, variant, data.htm));
  } else if (kind === 'htmUnique') {
    if (middle === '') collector.add('favourite', itemId, 'not an htmUnique:<name>:<code> id');
    else if (data.htm === null) collector.add('unique', itemId, undefined);
    else {
      const codes = data.htm.uniques.get(middle);
      collector.add(
        'unique',
        itemId,
        codes === undefined
          ? 'not on the unique pages'
          : codes.has(tail)
            ? null
            : `base code ${tail} is now ${[...codes].join(' / ')} (the favourite no longer matches)`
      );
    }
  } else {
    collector.add('favourite', itemId, `unknown item id kind "${kind}"`);
  }
  return collector.result();
}

// ---------------------------------------------------------------------------
// Builds
// ---------------------------------------------------------------------------

const SLOT_MAPS = ['items', 'weaponSwap', 'mercenary'] as const;
const CRAFT_MAPS = ['itemCrafts', 'weaponSwapCrafts', 'mercenaryCrafts'] as const;
const FLAG_MAPS = ['itemFlags', 'weaponSwapFlags', 'mercenaryFlags'] as const;
const ALT_MAPS = ['itemAlternatives', 'weaponSwapAlternatives', 'mercenaryAlternatives'] as const;

/**
 * Calls `visit` for each variant of a build: the top level (prefix `''`) and every record in `variants` (prefix
 * `variants[i].`). A `variants` key inside a variant is ignored, as the app does.
 */
function forEachVariant(buildData: UnknownRecord, visit: (variant: UnknownRecord, prefix: string) => void): void {
  visit(buildData, '');
  if (!Array.isArray(buildData.variants)) return;
  buildData.variants.forEach((variant: unknown, index) => {
    if (isRecord(variant)) visit(variant, `variants[${String(index)}].`);
  });
}

/** Every alternative entry of one variant: `{ path: 'itemAlternatives.ring1[2]', slot: 'ring1', alt }`; malformed entries skipped. */
function alternatives(variant: UnknownRecord): { path: string; slot: string; alt: UnknownRecord }[] {
  const entries: { path: string; slot: string; alt: UnknownRecord }[] = [];
  for (const map of ALT_MAPS) {
    const slots = variant[map];
    if (!isRecord(slots)) continue;
    for (const [slot, list] of Object.entries(slots)) {
      if (!Array.isArray(list)) continue;
      list.forEach((alt: unknown, index) => {
        if (isRecord(alt)) entries.push({ path: `${map}.${slot}[${String(index)}]`, slot, alt });
      });
    }
  }
  return entries;
}

/** A stored planned affix with the fields resolvePlannedAffix reads, or undefined when they are malformed. */
function plannedAffix(value: unknown): StoredAffixKey | undefined {
  if (!isRecord(value)) return undefined;
  const { k, id, name, sig } = value;
  if ((k !== 'p' && k !== 's' && k !== 'a') || typeof id !== 'number' || typeof name !== 'string' || typeof sig !== 'string')
    return undefined;
  return { k, id, name, sig };
}

/** The rolls of a stored list (numbers only; anything else is not a roll) */
const asRolls = (value: unknown): readonly (number | undefined)[] => (Array.isArray(value) ? value.map(asNumber) : []);

/**
 * The rolls outside their mods' current ranges, as text ("roll 600 outside 101 to 125 (dmg%)"): the planner's rule
 * (plannerStats.ts `modRange`: a mod with a ranged saved-stat entry rolls between its min and max, either order). A
 * missing roll is not a problem (the planner takes the max).
 */
function rollsOutside(mods: readonly Pick<AffixMod, 'prop' | 'min' | 'max' | 'stats'>[], rolls: readonly (number | undefined)[]): string[] {
  return mods.flatMap((mod, i) => {
    const roll = rolls[i];
    if (roll === undefined || !(mod.stats ?? []).some(([, , min, max]) => min !== max)) return [];
    const [low, high] = mod.min <= mod.max ? [mod.min, mod.max] : [mod.max, mod.min];
    return roll >= low && roll <= high ? [] : [`roll ${String(roll)} outside ${String(low)} to ${String(high)} (${mod.prop})`];
  });
}

/**
 * A planned item (a `planned` ref's `item`, a runeword's `magicBase`): its base by bases.json code, each affix through
 * resolvePlannedAffix (same kind and id with the same name and signature, else the only row with them) and its rolls
 * against the row's ranges, its own runeword (`rw`) through resolvePlannedRuneword (the same key with the same name,
 * else the only runeword with that name and the item's runes), the row that applies and its rolls, its socket fillers,
 * its quality and its socket count against the base. Affixes are unchecked without affixes.json, the runeword
 * without runewords.json, the fillers without itemtext.json; a base without its type or socket caps (test bundles) or
 * of a type types.json does not have skips the quality and socket checks.
 */
function checkPlannedItem(collector: Collector, label: string, value: unknown, data: CurrentData): void {
  if (!isRecord(value)) return;
  const code = asString(value.base);
  if (code !== undefined) collector.add('planned base', `${label} base ${code}`, data.baseCodes.has(code) ? null : 'not in bases.json');
  const base = code === undefined ? undefined : data.baseByCode.get(code);
  checkPlannedBaseRules(collector, label, value, base, data);
  // a transformed glove / belt / boot: the base its affixes were rolled on is the base or a rare counterpart of it
  const rolledAs = asString(value.rolledAs);
  if (rolledAs !== undefined && code !== undefined && base !== undefined) {
    const named = (entry: [string, { readonly transforms?: BaseItem['transforms'] }]) => ({ code: entry[0], name: entry[0], ...entry[1] });
    const problem = transformProblem({ rolledAs, q: asString(value.q) ?? '' }, named([code, base]), [...data.baseByCode].map(named));
    collector.add('planned transform', `${label} rolled as ${rolledAs}`, problem ?? null);
  }
  for (const filler of asStrings(value.socketed)) {
    collector.add(
      'planned socket filler',
      `${label} socket filler ${filler}`,
      data.socketables === null ? undefined : data.socketables.has(filler) ? null : 'not a socket filler of itemtext.json'
    );
  }
  // the item's own enhancements: a planned jewel's sanctification (a build strips a planned slot item's crafts, they are
  // the slot's; a library item never reaches the scan)
  checkCrafts(collector, `${label} crafts`, value.crafts, data);
  // a planned jewel in a socket (an object entry; one level deep: a jewel has no sockets) is checked like the item
  if (Array.isArray(value.socketed)) {
    (value.socketed as readonly unknown[]).forEach((entry, socket) => {
      if (isRecord(entry)) checkPlannedItem(collector, `${label} socket ${String(socket + 1)} jewel`, entry, data);
    });
  }
  if (Array.isArray(value.affixes)) {
    for (const entry of value.affixes as readonly unknown[]) {
      const affix = plannedAffix(entry);
      if (affix === undefined) continue;
      const affixLabel = `${label} affix ${affix.k}${String(affix.id)} "${affix.name}"`;
      const found: Affix | undefined = data.affixes === null ? undefined : resolvePlannedAffix(affix, data.affixes);
      collector.add(
        'planned affix',
        affixLabel,
        data.affixes === null ? undefined : found === undefined ? 'no affixes.json row with this name and signature' : null
      );
      if (found === undefined || !isRecord(entry)) continue;
      const outside = rollsOutside(found.mods, asRolls(entry.rolls));
      collector.add('planned affix roll', affixLabel, outside.length === 0 ? null : outside.join('; '));
    }
  }
  checkPlannedRuneword(collector, label, value, base, data);
}

/** The base's rules: a quality its type no longer allows, more sockets than its cap at the item level */
function checkPlannedBaseRules(
  collector: Collector,
  label: string,
  item: UnknownRecord,
  base: CurrentData['baseByCode'] extends ReadonlyMap<string, infer B> ? B | undefined : never,
  data: CurrentData
): void {
  const type = base?.type === undefined ? undefined : data.typeByCode.get(base.type);
  if (base === undefined || type === undefined) return;
  const quality = asString(item.q);
  if (quality === 'magic' || quality === 'rare') {
    const allowed = type.normal === true ? [] : type.rare === false ? ['magic'] : ['magic', 'rare'];
    collector.add(
      'planned quality',
      `${label} ${quality}`,
      allowed.includes(quality) ? null : allowed.length === 0 ? 'the base can no longer be magic or rare' : 'the base can no longer be rare'
    );
  }
  const sockets = asNumber(item.sockets) ?? 0;
  const ilvl = asNumber(item.ilvl);
  if (base.socketCaps === undefined || ilvl === undefined || sockets === 0) return;
  // the planner's limit (a quiver takes 1 socket at any item level: plannerSockets.ts)
  const cap = plannerSocketCap({ socketCaps: base.socketCaps, ancestors: base.ancestors ?? [] }, ilvl, type.thresholds ?? [25, 40]);
  collector.add(
    'planned sockets',
    `${label} ${String(sockets)} sockets`,
    sockets <= cap ? null : `the base has at most ${String(cap)} at item level ${String(ilvl)}`
  );
}

/**
 * A planned item's runeword (`rw`: key + name), resolved with the item's socket fillers as its runes; once resolved,
 * the row that applies (plannerRuneword.ts `runewordRowFor`: of the rows without gems that fit the base with the
 * item's sockets and runes, the first whose jewel codes take the planned jewels in its sockets in order, else the first)
 * and the rolls against its ranges.
 */
function checkPlannedRuneword(
  collector: Collector,
  label: string,
  item: UnknownRecord,
  base: { readonly ancestors?: readonly string[] } | undefined,
  data: CurrentData
): void {
  if (!isRecord(item.rw)) return;
  const key = asString(item.rw.key);
  const name = asString(item.rw.name);
  if (key === undefined || name === undefined) return;
  const runes = rowRunes({ codes: asStrings(item.socketed) });
  const found = data.runewords === null ? undefined : resolvePlannedRuneword({ key, name }, runes, data.runewords);
  const rwLabel = `${label} runeword ${key} "${name}"`;
  collector.add(
    'planned runeword',
    rwLabel,
    data.runewords === null
      ? undefined
      : found === undefined
        ? 'no runewords.json runeword with this key and name, or with this name and runes'
        : null
  );
  if (found === undefined || base?.ancestors === undefined) return;
  const ancestors = base.ancestors;
  const sockets = asNumber(item.sockets) ?? 0;
  const isGemRow = (row: TxtRunewordRow) => row.codes.some((code) => !isJewelCode(code) && !/^r\d\d$/.test(code));
  const rows = found.rows.filter(
    (entry) =>
      !isGemRow(entry) &&
      entry.sockets === sockets &&
      fitsItemTypes({ ancestors: [...ancestors] }, entry) &&
      sameRunes(rowRunes(entry), runes)
  );
  // the planned jewels' bases in socket order (object entries; the fillers are the runes)
  const jewels = (Array.isArray(item.socketed) ? (item.socketed as readonly unknown[]) : []).flatMap((entry) => {
    const code = isRecord(entry) ? asString(entry.base) : undefined;
    return code === undefined ? [] : [code];
  });
  const row = rowForJewels(rows, jewels);
  if (row === undefined) {
    collector.add('planned runeword fit', rwLabel, "no recipe row of it fits the item's base, sockets and runes any more");
    return;
  }
  // rowForJewels falls back to the first row when none takes the jewels: the app reports a jewel of the wrong kind
  if (jewels.length > 0)
    collector.add(
      'planned runeword jewels',
      rwLabel,
      jewelsFitRow(row, jewels) ? null : `no recipe row takes its planned jewels (${jewels.join(', ')}) socket by socket`
    );
  const outside = rollsOutside(row.mods ?? [], asRolls(item.rw.rolls));
  collector.add('planned runeword roll', rwLabel, outside.length === 0 ? null : outside.join('; '));
}

/**
 * The planned jewels among a unique, mythical, set or runeword ref's socket fillers (object entries of `socketed`; the
 * names are free text and not checked): each like a planned item, the socket named.
 */
function checkSocketedJewels(collector: Collector, ref: string, value: UnknownRecord, data: CurrentData): void {
  if (!Array.isArray(value.socketed)) return;
  (value.socketed as readonly unknown[]).forEach((entry, socket) => {
    if (isRecord(entry)) checkPlannedItem(collector, `${ref} socket ${String(socket + 1)} jewel`, entry, data);
  });
}

/**
 * The runewords.json rows of a runeword ref's own variant, as the app's `runewordBaseCandidates` finds them: the HTM
 * recipes of the name (the ref's own from its snapshot when the HTM pages are not read or lack it) matched with
 * `matchRunewords` (item types breaking ties), then narrowed to the recipe's socket range (`rowsForSockets`, all of
 * the match when that leaves none). Undefined when the variant does not match (the app then has no rows either).
 */
function variantRows(name: string, variant: number, snapshot: UnknownRecord, data: CurrentData): readonly TxtRunewordRow[] | undefined {
  if (data.runewords === null) return undefined;
  const fromSnapshot: HtmRunewordLike = {
    name,
    variant,
    sockets: asNumber(snapshot.sockets) ?? 0,
    ...(asNumber(snapshot.socketsMax) === undefined ? {} : { socketsMax: asNumber(snapshot.socketsMax) }),
    ingredients: [...asStrings(snapshot.runes), ...asStrings(snapshot.gems)],
    allowedItems: asStrings(snapshot.allowedItems),
  };
  const toLike = (recipe: HtmRecipe): HtmRunewordLike => ({
    ...recipe,
    sockets: recipe.sockets ?? 0,
    ingredients: recipe.ingredients ?? [...(recipe.runes ?? []), ...recipe.gems],
  });
  const sameName = [...(data.htm?.runewords.values() ?? [])].filter((recipe) => recipe.name === name).map(toLike);
  const own = sameName.find((recipe) => recipe.variant === variant) ?? fromSnapshot;
  const recipes = sameName.some((recipe) => recipe.variant === variant) ? sameName : [...sameName, own];
  const match = matchRunewords(recipes, { runewords: [...data.runewords] }, { typeNames: data.typeNames }).byHtm.get(htmRunewordId(own));
  if (match === undefined) return undefined;
  const socketRows = rowsForSockets(match.rows, own);
  return socketRows.length > 0 ? socketRows : match.rows;
}

/**
 * A build's runeword ref with planned jewels among its fillers (its jewel sockets, in the recipe's jewel order): some
 * row must take them socket by socket (the app's `runewordJewelProblem`, `jewelsFitRow`; a named filler fits any jewel
 * socket). The rows are the app's: the ref's own variant (variantRows), narrowed to the chosen base like `rowsForBase`
 * (its item types fit and `plannerMaxSockets(base)` reaches the row's sockets; all of them when that leaves none). A
 * variant that does not match falls back to every row of the name, narrowed to the base's item types and the
 * snapshot's socket range. Unchecked without runewords.json or a runeword of that name in it.
 */
function checkRunewordJewelSockets(
  collector: Collector,
  label: string,
  value: UnknownRecord,
  name: string,
  snapshot: UnknownRecord,
  data: CurrentData
): void {
  const socketed = Array.isArray(value.socketed) ? (value.socketed as readonly unknown[]) : [];
  if (!socketed.some(isRecord)) return;
  const fills = socketed.map((entry) => (isRecord(entry) ? (asString(entry.base) ?? null) : null));
  const all = (data.runewords ?? []).filter((runeword) => runeword.name === name).flatMap((runeword) => runeword.rows);
  if (data.runewords === null || all.length === 0) {
    collector.add('runeword jewels', `${label} jewel sockets`, undefined);
    return;
  }
  const narrow = (rows: readonly TxtRunewordRow[], keep: (row: TxtRunewordRow) => boolean) => {
    const kept = rows.filter(keep);
    return kept.length > 0 ? kept : rows;
  };
  const baseCode = isRecord(value.base) ? asString(value.base.code) : undefined;
  const base = baseCode === undefined ? undefined : data.baseByCode.get(baseCode);
  const ancestors = base?.ancestors;
  const fitsBase = (row: TxtRunewordRow) => ancestors === undefined || fitsItemTypes({ ancestors: [...ancestors] }, row);
  const variant = asNumber(value.variant);
  const own = variant === undefined ? undefined : variantRows(name, variant, snapshot, data);
  let rows: readonly TxtRunewordRow[];
  if (own !== undefined) {
    // the app's rowsForBase: the base's types and its socket limit
    const socketCaps = base?.socketCaps;
    rows = narrow(own, (row) =>
      ancestors === undefined || socketCaps === undefined
        ? fitsBase(row)
        : fitsBase(row) && plannerMaxSockets({ ancestors, socketCaps }) >= row.sockets
    );
  } else {
    const sockets = asNumber(snapshot.sockets);
    const socketsMax = asNumber(snapshot.socketsMax) ?? sockets;
    rows = narrow(all, fitsBase);
    rows = narrow(
      rows,
      (row) => sockets === undefined || socketsMax === undefined || (row.sockets >= sockets && row.sockets <= socketsMax)
    );
  }
  const codes = fills.map((code) => code ?? 'a named filler').join(', ');
  collector.add(
    'runeword jewels',
    `${label} jewel sockets`,
    rows.some((row) => jewelsFitRow(row, fills)) ? null : `no recipe row takes its jewels (${codes}) socket by socket`
  );
}

function checkItemRef(collector: Collector, ref: string, value: unknown, data: CurrentData): void {
  if (!isRecord(value)) return;
  const snapshot = isRecord(value.snapshot) ? value.snapshot : {};
  const type = asString(value.type);
  const htm = data.htm;
  if (type === 'unique' || type === 'mythical' || type === 'set' || type === 'runeword') checkSocketedJewels(collector, ref, value, data);
  switch (type) {
    case 'unique':
    case 'mythical': {
      const name = asString(snapshot.name);
      if (name === undefined) return;
      const found = htm === null ? undefined : type === 'unique' ? htm.uniques.has(name) : htm.mythicals.has(name);
      collector.add(type, `${ref} "${name}"`, found === undefined ? undefined : found ? null : `not on the ${type} pages`);
      return;
    }
    case 'runeword':
    case 'gemword': {
      const name = asString(value.name);
      const variant = asNumber(value.variant);
      if (name === undefined || variant === undefined) return;
      const label = `${ref} ${type}:${name}:${String(variant)}`;
      const reason = recipeReason(type, name, variant, htm);
      const current = htm === null ? undefined : (type === 'runeword' ? htm.runewords : htm.gemwords).get(recipeKey(name, variant));
      collector.add(type, label, reason === null && current !== undefined ? recipeShift(current, snapshot) : reason);
      if (type === 'runeword' && isRecord(value.base)) {
        const code = asString(value.base.code);
        if (code !== undefined) collector.add('base', `${ref} base ${code}`, data.baseCodes.has(code) ? null : 'not in bases.json');
      }
      if (type === 'runeword' && value.magicBase !== undefined) checkPlannedItem(collector, `${ref} magicBase`, value.magicBase, data);
      if (type === 'runeword') checkRunewordJewelSockets(collector, label, value, name, snapshot, data);
      return;
    }
    case 'planned': {
      const name = asString(value.name) ?? '';
      checkPlannedItem(collector, `${ref} planned "${name}"`, value.item, data);
      // a jewel is no gear (the picker never offers one; hand-edited JSON can hold it, and the validator keeps it):
      // reported, not counted as a check of its own (the planned item's checks above count)
      const base = isRecord(value.item) ? asString(value.item.base) : undefined;
      if (base !== undefined && isJewelCode(base)) collector.add('planned slot', `${ref} planned "${name}"`, 'a jewel in a gear slot');
      return;
    }
    case 'set': {
      const name = asString(value.name);
      if (name !== undefined) collector.add('set item', `${ref} "${name}"`, data.setItems.has(name) ? null : 'not in sets.json');
      return;
    }
    default:
      // freetext and unknown types reference nothing
      return;
  }
}

/** " as belt" for a forging or meld made as another type of a transformed item (`as`); '' without one */
const asLabel = (craft: UnknownRecord): string => (craft.as === undefined ? '' : ` as ${asString(craft.as) ?? JSON.stringify(craft.as)}`);

/** A forging or meld's `as`: a family the option has rows for (unchecked without the families) */
function asReason(craft: UnknownRecord, key: string, data: CurrentData): string | null {
  if (craft.as === undefined) return null;
  const as = asString(craft.as);
  if (as === undefined || !['gloves', 'belt', 'boots'].includes(as)) return 'made as an unknown item type';
  const families = data.craftFamilies?.get(key);
  return families === undefined || families.has(as) ? null : `crafting.json has no ${as} row for it`;
}

function craftReason(craft: UnknownRecord, data: CurrentData): { label: string; reason: string | null | undefined } | undefined {
  const kind = asString(craft.kind);
  switch (kind) {
    // a planned jewel's (a ring's or amulet's slot crafts too): enhance.json `sanctificationOutcomes` by roll
    case 'sanctification': {
      const roll = asNumber(craft.roll);
      if (roll === undefined) return undefined;
      const known = data.sanctification;
      return {
        label: `sanctification ${String(roll)}`,
        reason: known === undefined ? undefined : known.has(roll) ? null : 'not in enhance.json sanctificationOutcomes',
      };
    }
    case 'corruption':
    case 'anointment': {
      // ESR 3.3 anointments name their item type pool (`itemType`); the 3.2 per-slot `pool` is shown as outdated
      if (kind === 'anointment' && craft.itemType === undefined) {
        const pool = asString(craft.pool);
        const roll = asNumber(craft.roll);
        if (pool === undefined || roll === undefined) return undefined;
        return { label: `anointment ${rollKey(pool, roll)}`, reason: 'ESR 3.2 per-slot pool (outdated since ESR 3.3)' };
      }
      const slot = asString(kind === 'corruption' ? craft.slot : craft.itemType);
      const roll = asNumber(craft.roll);
      if (slot === undefined || roll === undefined) return undefined;
      const key = rollKey(slot, roll);
      const known = kind === 'corruption' ? data.corruption : data.anointment;
      return { label: `${kind} ${key}`, reason: known.has(key) ? null : `not in enhance.json ${kind}Outcomes` };
    }
    case 'forge': {
      const forge = asString(craft.forge);
      const key = asString(craft.key);
      if (forge === undefined || key === undefined) return undefined;
      const known = data.forgings.has(forgeKey(forge, key));
      return {
        label: `forge ${forgeKey(forge, key)}${asLabel(craft)}`,
        reason: known ? asReason(craft, forgeKey(forge, key), data) : 'not in crafting.json forgings',
      };
    }
    case 'dstone':
    case 'meld': {
      const material = asString(craft.material);
      if (material === undefined) return undefined;
      const key = stackingKey(kind, material, kind === 'dstone' ? asString(craft.switchItem) : undefined);
      const label = `${key}${kind === 'meld' ? asLabel(craft) : ''}`;
      if (!data.stacking.has(key)) return { label, reason: 'not in crafting.json stacking' };
      return { label, reason: kind === 'meld' ? asReason(craft, key, data) : null };
    }
    default:
      return undefined;
  }
}

function checkCrafts(collector: Collector, path: string, list: unknown, data: CurrentData): void {
  if (!Array.isArray(list)) return;
  for (const craft of list) {
    const result = isRecord(craft) ? craftReason(craft, data) : undefined;
    if (result === undefined) continue;
    collector.add('craft', `${path} ${result.label}`, result.reason);
    // A corruption / anointment / sanctification's optional rolls: one per outcome mod (buildData.ts `CraftAnnotation`)
    if (result.reason === null && isRecord(craft) && Array.isArray(craft.rolls)) {
      const counts = data.outcomeModCounts.get(result.label.replace(' ', ':'));
      const count = craft.rolls.length;
      if (counts !== undefined)
        collector.add(
          'craft rolls',
          `${path} ${result.label}`,
          counts.has(count) ? null : `${String(count)} rolls for an outcome with ${[...counts].join(' or ')} mods`
        );
    }
  }
}

/** The glove / belt / boot kinds the transform recipes (cubemain `[SECRET31]`–`[SECRET36]`) turn into each other: item type code */
const TRANSFORM_KIND_TYPES: Readonly<Partial<Record<string, string>>> = { gloves: 'glov', belt: 'belt', boots: 'boot' };
/** A unique / set item category's transform kind ("Gloves" → gloves; builds `transformKindOfCategory`) */
const CATEGORY_KINDS: Readonly<Partial<Record<string, string>>> = { gloves: 'gloves', belt: 'belt', boots: 'boots' };

/**
 * One slot's transform and the crafts that depend on it, as the app judges them (builds utils/slotFlags.ts and
 * crafts.ts): a unique or set glove, belt or boot in another kind's slot is transformed, and its base (bases.json by
 * the snapshot's `baseItem`) must still have a counterpart of the slot's kind for its quality (`transform`; unchecked
 * for a base bases.json does not have, the unique-only bases); one in its own slot is transformed with its flag
 * `transformed`, a planned item with a valid `rolledAs` (isTransformedItem). A forging or meld made `as` a type other
 * than the item's own on an item that is not transformed adds nothing (`craft as`); a runeword (a gemword too) takes no
 * corruption, no anointment and not every forging (`craft runeword`, runewordBlocks).
 */
function checkSlotTransform(
  collector: Collector,
  path: string,
  craftsPath: string,
  slot: string,
  ref: unknown,
  flags: unknown,
  crafts: unknown,
  data: CurrentData
): void {
  if (!isRecord(ref)) return;
  const type = asString(ref.type);
  const snapshot = isRecord(ref.snapshot) ? ref.snapshot : {};
  const kind = type === 'unique' || type === 'set' ? CATEGORY_KINDS[(asString(snapshot.category) ?? '').toLowerCase()] : undefined;
  const slotType = TRANSFORM_KIND_TYPES[slot];
  const placed = kind !== undefined && slotType !== undefined && kind !== slot;
  if (placed) {
    const baseName = asString(snapshot.baseItem) ?? '';
    const code = data.baseCodeByName?.get(baseName.toLowerCase());
    const base = code === undefined ? undefined : data.baseByCode.get(code);
    const quality = type === 'set' ? 'set' : 'uni';
    const fits = (base?.transforms ?? []).some(
      (entry) => entry.qualities.includes(quality) && data.baseByCode.get(entry.to)?.ancestors?.includes(slotType) === true
    );
    const name = asString(snapshot.name) ?? asString(ref.name) ?? '';
    collector.add(
      'transform',
      `${path} "${name}" as ${slot}`,
      base === undefined ? undefined : fits ? null : `${baseName} cannot be transformed into ${slot}`
    );
  }
  const item = isRecord(ref.item) ? ref.item : {};
  // a planned item is transformed only with a valid rolledAs (the app's isTransformedItem: rare, its base or a rare
  // counterpart of it); an invalid one is its 'planned transform' line
  const plannedCode = asString(item.base);
  const plannedBase = plannedCode === undefined ? undefined : data.baseByCode.get(plannedCode);
  const rolledAs = asString(item.rolledAs);
  const plannedTransformed =
    type === 'planned' &&
    plannedCode !== undefined &&
    plannedBase !== undefined &&
    isTransformedItem({ rolledAs, q: asString(item.q) ?? '' }, { code: plannedCode, transforms: plannedBase.transforms });
  const transformed = placed || plannedTransformed || (kind === slot && isRecord(flags) && flags.transformed === true);
  // a runeword ref (magic with a magicBase), a gemword ref (a runes.txt runeword too), or a planned item with its own
  // runeword (always magic)
  const runeword =
    type === 'runeword'
      ? ref.magicBase === undefined
        ? 'normal'
        : 'magic'
      : type === 'gemword'
        ? 'normal'
        : type === 'planned' && item.rw !== undefined
          ? 'magic'
          : undefined;
  if (!Array.isArray(crafts)) return;
  for (const craft of crafts as readonly unknown[]) {
    if (!isRecord(craft)) continue;
    const craftKind = asString(craft.kind);
    if ((craftKind === 'forge' || craftKind === 'meld') && craft.as !== undefined) {
      const as = asString(craft.as) ?? '';
      // `as` the item's own kind (the slot's, for an item in its own kind's slot) is the same as no `as`
      collector.add(
        'craft as',
        `${craftsPath} ${craftKind} as ${as}`,
        transformed || as === slot ? null : `made as ${as}, and the item is not transformed`
      );
    }
    if (runeword !== undefined && runewordBlocks(craft, runeword))
      collector.add('craft runeword', `${craftsPath} ${craftKind ?? ''}`, `a runeword cannot take it (cubemain nru)`);
  }
}

/**
 * Whether cubemain keeps a craft off a runeword (`nru` on every row that could take it; builds `craftUnfitReason`): any
 * corruption or anointment; Rune and Skill Forging; All Skills and Stat Forging on a normal runeword (their magic rows
 * have no `nru`).
 */
function runewordBlocks(craft: UnknownRecord, runeword: 'normal' | 'magic'): boolean {
  if (craft.kind === 'corruption' || craft.kind === 'anointment') return true;
  if (craft.kind !== 'forge') return false;
  return craft.forge === 'rune' || craft.forge === 'skill' || ((craft.forge === 'all' || craft.forge === 'stat') && runeword === 'normal');
}

/** The ref of a variant-level reference (skill id, ascendancy): bare on the top level, `variants[i] <ref>` otherwise. */
const variantRef = (prefix: string, ref: string): string => (prefix === '' ? ref : `${prefix.slice(0, -1)} ${ref}`);

function checkVariant(collector: Collector, variant: UnknownRecord, prefix: string, data: CurrentData): void {
  for (const map of SLOT_MAPS) {
    const slots = variant[map];
    if (!isRecord(slots)) continue;
    for (const [slot, value] of Object.entries(slots)) checkItemRef(collector, `${prefix}${map}.${slot}`, value, data);
  }
  for (const { path, slot, alt } of alternatives(variant)) {
    checkItemRef(collector, `${prefix}${path}`, alt.ref, data);
    checkCrafts(collector, `${prefix}${path}`, alt.crafts, data);
    checkSlotTransform(collector, `${prefix}${path}`, `${prefix}${path}`, slot, alt.ref, alt.flags, alt.crafts, data);
  }
  for (const map of CRAFT_MAPS) {
    const slots = variant[map];
    if (!isRecord(slots)) continue;
    for (const [slot, list] of Object.entries(slots)) checkCrafts(collector, `${prefix}${map}.${slot}`, list, data);
  }
  SLOT_MAPS.forEach((map, index) => {
    const slots = variant[map];
    if (!isRecord(slots)) return;
    const flags = variant[FLAG_MAPS[index]];
    const crafts = variant[CRAFT_MAPS[index]];
    for (const [slot, ref] of Object.entries(slots)) {
      checkSlotTransform(
        collector,
        `${prefix}${map}.${slot}`,
        `${prefix}${CRAFT_MAPS[index]}.${slot}`,
        slot,
        ref,
        isRecord(flags) ? flags[slot] : undefined,
        isRecord(crafts) ? crafts[slot] : undefined,
        data
      );
    }
  });
  if (isRecord(variant.skillPoints)) {
    for (const id of Object.keys(variant.skillPoints))
      collector.add('skill', variantRef(prefix, id), data.skillIds.has(id) ? null : 'not a skills.json skill id');
  }
  const ascendancy = asString(variant.ascendancy);
  if (ascendancy !== undefined && ascendancy !== '') {
    collector.add(
      'ascendancy',
      variantRef(prefix, ascendancy),
      data.htm === null ? undefined : data.htm.ascendancies.has(ascendancy) ? null : 'not on ascendancies.htm'
    );
  }
  if (isRecord(variant.specialization)) {
    const tree = asString(variant.specialization.tree) ?? '';
    const perks = data.specializationPerks.get(tree);
    collector.add('specialization', variantRef(prefix, tree), perks === undefined ? 'not a specializations.json tree' : null);
    // With an unknown tree the app looks the perks up in the tree that has the first one; here each is just reported
    const stored: unknown[] = Array.isArray(variant.specialization.perks) ? variant.specialization.perks : [];
    for (const perk of stored) {
      if (typeof perk !== 'string') continue;
      collector.add('perk', variantRef(prefix, `${tree} ${perk}`), perks?.has(perk) === true ? null : `not a perk of the ${tree} tree`);
    }
  }
}

/** Checks one public build (`class` column + `build_data`, every variant). */
export function checkBuild(cls: unknown, buildData: unknown, data: CurrentData): RowCheck {
  const collector = new Collector();
  const className = asString(cls);
  if (className !== undefined) collector.add('class', className, data.classes.has(className) ? null : 'not a skills.json class');
  if (!isRecord(buildData)) return collector.result();
  forEachVariant(buildData, (variant, prefix) => {
    checkVariant(collector, variant, prefix, data);
  });
  return collector.result();
}

// ---------------------------------------------------------------------------
// Loot filters
// ---------------------------------------------------------------------------

/** Validator messages that mean "this id or name is not in the game data" (validate.ts); other diagnostics are ignored. */
const UNRESOLVED_MESSAGES: readonly { kind: string; test: (message: string) => boolean }[] = [
  { kind: 'item code', test: (message) => message.startsWith('Unknown item code ') },
  { kind: 'item type', test: (message) => message.startsWith('Unknown item type ') },
  { kind: 'area', test: (message) => message.startsWith('Unknown area id ') },
  { kind: 'unique or set id', test: (message) => message.startsWith('Unknown unique or set id ') },
  { kind: 'stat', test: (message) => message.startsWith('Unknown stat ') },
  { kind: 'sound', test: (message) => message.startsWith('sounds.txt has no row ') || message.includes('is neither a sounds.txt sound') },
];

const STAT_LISTS = ['itemStats', 'itemStatsAnyOf', 'playerStats', 'playerStatsAnyOf'] as const;
const ID_LISTS = [
  'itemCodes',
  'excludeItemCodes',
  'itemTypes',
  'excludeItemTypes',
  'areas',
  'excludeAreas',
  'uniqueOrSetIds',
  'excludeUniqueOrSetIds',
] as const;

/** The game-data references the validator checks: listed ids and codes, stat checks and sounds (rules and styles). */
function filterReferenceCount(filter: LootFilter): number {
  let count = Object.values(filter.styles ?? {}).filter((style) => style.sound !== undefined).length;
  for (const rule of filter.rules) {
    for (const list of ID_LISTS) count += rule[list]?.length ?? 0;
    for (const list of STAT_LISTS) count += rule[list]?.length ?? 0;
    if (rule.sound !== undefined) count++;
  }
  return count;
}

/** The skill id a skill-layered stat check names, or undefined for other checks. */
function checkSkill(check: StatCheck, data: CurrentData): number | undefined {
  const name = typeof check.stat === 'number' ? data.lootFilterReference.statNamesById.get(check.stat) : check.stat;
  const kind = name === undefined ? undefined : statLayerKind(name);
  if (kind === undefined || check.param === undefined) return undefined;
  if (kind === 'skill') return check.param & 0xffff;
  if (kind === 'event' || kind === 'charged') return decodeSkillLevelLayer(check.param)?.skill;
  return undefined;
}

function checkFilterSkills(collector: Collector, filter: LootFilter, data: CurrentData): void {
  filter.rules.forEach((rule, index) => {
    for (const list of STAT_LISTS) {
      rule[list]?.forEach((check, checkIndex) => {
        const skill = checkSkill(check, data);
        if (skill === undefined) return;
        collector.add(
          'skill id',
          `rule ${String(index + 1)} ${list}/${String(checkIndex)} skill ${String(skill)}`,
          data.lootFilterSkillIds.has(skill) ? null : 'neither a class skill nor a skill items carry'
        );
      });
    }
  });
}

/** Checks one public loot filter's file content. A file that does not parse yields one `parse` problem. */
export function checkLootFilter(content: unknown, data: CurrentData): RowCheck {
  const collector = new Collector();
  if (typeof content !== 'string') return collector.result();
  let filter: LootFilter;
  try {
    filter = parseLootFilter(content).filter;
  } catch (error) {
    collector.add('parse', 'file', `does not parse: ${error instanceof Error ? error.message : String(error)}`);
    return collector.result();
  }
  collector.checked += filterReferenceCount(filter);
  for (const diagnostic of validateLootFilter(filter, data.lootFilterReference)) {
    const match = UNRESOLVED_MESSAGES.find((entry) => entry.test(diagnostic.message));
    if (match !== undefined) collector.problem(match.kind, diagnostic.path, diagnostic.message);
  }
  checkFilterSkills(collector, filter, data);
  return collector.result();
}

// ---------------------------------------------------------------------------
// Review cross-reference
// ---------------------------------------------------------------------------

/** The part of esr-update-review.ts's JSON output read here. */
export interface ReviewJson {
  readonly checks?: readonly { readonly id?: unknown; readonly status?: unknown; readonly details?: unknown }[];
}

/**
 * The review's detail lines (of checks that are not ok) that mention one of `keys` (`runeword:Name:N`,
 * `gemword:Name:N`, `htmUnique:Name:code`) as a whole token: a variant shift resolves but points at another recipe,
 * and the review's variant diff lists it. key → `<check id>: <line>`.
 */
export function reviewMentions(review: ReviewJson, keys: Iterable<string>): Map<string, string[]> {
  const lines = (review.checks ?? []).flatMap((check) =>
    check.status === 'ok' || !Array.isArray(check.details)
      ? []
      : check.details.filter((line): line is string => typeof line === 'string').map((line) => ({ id: String(check.id), line }))
  );
  const mentions = new Map<string, string[]>();
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`(^|[^\\w:])${escaped}(?![\\w:])`);
    const hits = lines.filter((entry) => pattern.test(entry.line)).map((entry) => `${entry.id}: ${entry.line}`);
    if (hits.length > 0) mentions.set(key, hits);
  }
  return mentions;
}

/**
 * The recipe keys a build references, in the favourites' id format (for reviewMentions): every variant, main items and
 * alternatives, deduplicated.
 */
export function buildRecipeKeys(buildData: unknown): string[] {
  if (!isRecord(buildData)) return [];
  const keys = new Set<string>();
  const add = (value: unknown): void => {
    if (!isRecord(value)) return;
    const type = asString(value.type);
    const name = asString(value.name);
    const variant = asNumber(value.variant);
    if ((type === 'runeword' || type === 'gemword') && name !== undefined && variant !== undefined) {
      keys.add(`${type}:${name}:${String(variant)}`);
    }
  };
  forEachVariant(buildData, (variant) => {
    for (const map of SLOT_MAPS) {
      const slots = variant[map];
      if (isRecord(slots)) Object.values(slots).forEach(add);
    }
    for (const { alt } of alternatives(variant)) add(alt.ref);
  });
  return [...keys];
}
