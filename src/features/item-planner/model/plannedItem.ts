/**
 * A planned magic or rare item: one self-contained JSON value used by the local library, the share code and (later) a
 * build's item. {@link asPlannedItem} is the only way in: it checks the shape and ranges without game data (whether the
 * affixes may roll on the base is engine/plannerLegality.ts) and rebuilds the item with a fixed key order, so the JSON
 * of an item is stable.
 */
import { asCraftAnnotation, CRAFTS_MAX_PER_SLOT, type CraftAnnotation } from '@/features/builds/buildData';
import { isJewelCode } from '../engine/plannerJewels';

export const PLANNED_ITEM_VERSION = 1;

export type PlannedQuality = 'magic' | 'rare';

/** `k`: prefix, suffix or automod (automagic.txt); `id`: `Affix.id` (0-based row of its own txt file) */
export interface PlannedAffix {
  readonly k: 'p' | 's' | 'a';
  readonly id: number;
  /** The affix name when it was picked: tells an outdated id apart after an ESR update */
  readonly name: string;
  /**
   * The affix's signature when it was picked (affixResolve.ts `affixSignature`: its level, its mods' property codes
   * and params, item types, group, rare flag and class, e.g. `"48:ac%|tors,shld|g104|r"`, `#2` for the second of rows
   * alike in all that): with the name it tells apart same-name rows of different stats, tiers or item types
   */
  readonly sig: string;
  /** One roll per `Affix.mods` entry, aligned by index */
  readonly rolls: readonly number[];
}

/**
 * A runeword made in a magic item (the Archaeologist perk Power Overwhelming). `key` is the runes.txt key
 * (runewords.json `TxtRuneword.key`, "Runeword789"): names repeat (five runewords are called "Rain"). The row of the
 * runeword is not stored: it is the first row (file order) that fits the base's item types with the item's socket
 * count and its runes (`PlannedItem.socketed`, the rune codes in recipe order); engine/plannerRuneword.ts.
 */
export interface PlannedRuneword {
  readonly key: string;
  /** The runeword's name when it was picked: tells a moved key apart after an ESR update */
  readonly name: string;
  /** One roll per mod of the runeword's row (`TxtRunewordRow.mods`), aligned by index; the affix roll rules */
  readonly rolls: readonly number[];
}

export interface PlannedItem {
  readonly v: 1;
  /** bases.json code */
  readonly base: string;
  /**
   * A transformed glove, belt or boot (cubemain Ancient Scrolls 31–36 turn rare, set, crafted and unique ones into each
   * other keeping their modifiers): the bases.json code of the base the affixes were rolled on, a rare counterpart of
   * `base` (`BaseItem.transforms`), or `base` itself for an item that is back on its own type but carries enhancements
   * made as another type. Absent = not transformed. Rare items only (plannerLegality `itemProblems` reports the rest;
   * this only checks the shape).
   */
  readonly rolledAs?: string;
  readonly q: PlannedQuality;
  /** 1..99 */
  readonly ilvl: number;
  readonly eth?: true;
  /** Chosen base defence (armour) */
  readonly def?: number;
  /** In pick order; at most one automod (`k: 'a'`) */
  readonly affixes: readonly PlannedAffix[];
  /** Scribe's Blessing / Hidden Potential: one affix more than the quality allows */
  readonly extra?: true;
  /** Omitted when 0 */
  readonly sockets?: number;
  /**
   * What the sockets hold in socket order, at most `sockets`, without gaps (the first sockets are the filled ones):
   * socket filler codes (runes, gems) and planned jewels; omitted when empty
   */
  readonly socketed?: readonly PlannedSocketEntry[];
  /** Omitted when empty */
  readonly crafts?: readonly CraftAnnotation[];
  /**
   * The level requirement the enhancements added (D-stoning, gem melds) was removed with Maple Leaves (cubemain
   * `[SECRET50]`): all of it; the enhancements' `item_levelreq` is left out of the numbers
   */
  readonly mapled?: true;
  /** Rare items only, 1..60 characters */
  readonly name?: string;
  /** Magic items only: a runeword made in the item; `socketed` holds its runes, `sockets` its socket count */
  readonly rw?: PlannedRuneword;
}

/**
 * A jewel planned in a socket of a planned item: a planned item on a jewel base (`jew` / `mjw`, plannerJewels.ts),
 * which never has Ethereal, a base defence, the extra-affix perk, sockets, socketed items (so it is one level deep), a
 * runeword, a transform (`rolledAs`: only gloves, belts and boots) or `mapled` (a jewel has no enhancement that adds a
 * level requirement) (asPlannedItem rejects a jewel item with any of them). A standalone jewel in the library is the
 * same shape.
 */
export type PlannedJewel = Omit<PlannedItem, 'eth' | 'def' | 'extra' | 'sockets' | 'socketed' | 'rw' | 'rolledAs' | 'mapled'>;

/** One socket's content: a socket filler code (rune, gem …) or a planned jewel */
export type PlannedSocketEntry = string | PlannedJewel;

/**
 * The enhancement kinds a jewel item may carry in `crafts` (asPlannedItem rejects a jewel with any other kind):
 * Sanctification (Lucion's Relic, cubemain "Add Sanctification Dummy Stat - Jewel"), the jewel's own enhancement.
 */
export const JEWEL_CRAFT_KINDS: readonly CraftAnnotation['kind'][] = ['sanctification'];

export const PLANNED_ILVL_MIN = 1;
export const PLANNED_ILVL_MAX = 99;
export const PLANNED_NAME_MAX_LENGTH = 60;
/** Highest socket count of any base */
export const PLANNED_SOCKETS_MAX = 6;
/** Most prefixes (or suffixes) on any item: 3 on a rare plus the extra-affix perk */
export const PLANNED_AFFIXES_PER_KIND_MAX = 4;
/** 4 prefixes or suffixes in total with the perk (3 + 3 + 1 fits) + one automod */
export const PLANNED_AFFIXES_MAX = 8;
/** Most mods of one affix in the data is 3, of a runeword row 7 (T1Code1-7) */
export const PLANNED_ROLLS_MAX = 8;
export const PLANNED_DEF_MAX = 9999;
const ROLL_LIMIT = 1_000_000;
const AFFIX_ID_MAX = 100_000;
const AFFIX_NAME_MAX_LENGTH = 100;
const AFFIX_SIG_MAX_LENGTH = 200;
const CODE_MAX_LENGTH = 32;

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

const isIntIn = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;

const isCode = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= CODE_MAX_LENGTH;

function asPlannedAffix(value: unknown): PlannedAffix | undefined {
  if (!isRecord(value)) return undefined;
  const { k, id, name, sig, rolls } = value;
  if (k !== 'p' && k !== 's' && k !== 'a') return undefined;
  if (!isIntIn(id, 0, AFFIX_ID_MAX)) return undefined;
  if (typeof name !== 'string' || name.length > AFFIX_NAME_MAX_LENGTH) return undefined;
  if (typeof sig !== 'string' || sig.length === 0 || sig.length > AFFIX_SIG_MAX_LENGTH) return undefined;
  if (!Array.isArray(rolls) || rolls.length > PLANNED_ROLLS_MAX) return undefined;
  const list: readonly unknown[] = rolls;
  if (!list.every((roll) => isIntIn(roll, -ROLL_LIMIT, ROLL_LIMIT))) return undefined;
  return { k, id, name, sig, rolls: [...list] };
}

function asAffixList(value: unknown): readonly PlannedAffix[] | undefined {
  if (!Array.isArray(value) || value.length > PLANNED_AFFIXES_MAX) return undefined;
  const affixes: PlannedAffix[] = [];
  for (const entry of value as readonly unknown[]) {
    const affix = asPlannedAffix(entry);
    if (affix === undefined) return undefined;
    affixes.push(affix);
  }
  const count = (kind: PlannedAffix['k']) => affixes.filter((affix) => affix.k === kind).length;
  if (count('p') > PLANNED_AFFIXES_PER_KIND_MAX || count('s') > PLANNED_AFFIXES_PER_KIND_MAX || count('a') > 1) return undefined;
  return affixes;
}

function asPlannedRuneword(value: unknown): PlannedRuneword | undefined {
  if (!isRecord(value)) return undefined;
  const { key, name, rolls } = value;
  if (!isCode(key)) return undefined;
  if (typeof name !== 'string' || name.length > AFFIX_NAME_MAX_LENGTH) return undefined;
  if (!Array.isArray(rolls) || rolls.length > PLANNED_ROLLS_MAX) return undefined;
  const list: readonly unknown[] = rolls;
  if (!list.every((roll) => isIntIn(roll, -ROLL_LIMIT, ROLL_LIMIT))) return undefined;
  return { key, name, rolls: [...list] };
}

/** Optional `true` flag: absent is fine, anything but `true` is malformed. */
const flagOk = (value: unknown) => value === undefined || value === true;

/**
 * A planned jewel in a socket: a valid planned item (asPlannedItem, the same checks and key order) on a jewel base, so
 * without sockets of its own; undefined otherwise.
 */
export function asPlannedJewel(value: unknown): PlannedJewel | undefined {
  const item = asPlannedItem(value);
  return item !== undefined && isJewelCode(item.base) ? item : undefined;
}

/** A socket entry: a filler code (kept as it is) or a planned jewel (rebuilt); undefined when malformed. */
function asSocketEntry(value: unknown): PlannedSocketEntry | undefined {
  if (typeof value === 'string') return isCode(value) ? value : undefined;
  return asPlannedJewel(value);
}

/**
 * A stored or pasted planned item rebuilt with only its known keys, in a fixed order; undefined when any field is
 * malformed. Empty `socketed` / `crafts` and `sockets: 0` are dropped (they mean the same as absent). A jewel item
 * (base `jew` / `mjw`) with what a jewel cannot have (Ethereal, a base defence, the extra-affix perk, sockets, socketed
 * items, a runeword, `rolledAs`, `mapled`, an enhancement kind not in JEWEL_CRAFT_KINDS) is malformed, like a runeword on a rare item; the
 * planned jewels in `socketed` are checked by this same function.
 */
export function asPlannedItem(value: unknown): PlannedItem | undefined {
  if (!isRecord(value)) return undefined;
  const { v, base, rolledAs, q, ilvl, eth, def, extra, mapled, name } = value;
  if (v !== PLANNED_ITEM_VERSION) return undefined;
  if (!isCode(base)) return undefined;
  if (rolledAs !== undefined && !isCode(rolledAs)) return undefined;
  if (q !== 'magic' && q !== 'rare') return undefined;
  if (!isIntIn(ilvl, PLANNED_ILVL_MIN, PLANNED_ILVL_MAX)) return undefined;
  if (!flagOk(eth) || !flagOk(extra) || !flagOk(mapled)) return undefined;
  if (def !== undefined && !isIntIn(def, 0, PLANNED_DEF_MAX)) return undefined;

  const affixes = asAffixList(value.affixes);
  if (affixes === undefined) return undefined;

  const sockets = value.sockets ?? 0;
  if (!isIntIn(sockets, 0, PLANNED_SOCKETS_MAX)) return undefined;

  let socketed: readonly PlannedSocketEntry[] = [];
  if (value.socketed !== undefined) {
    if (!Array.isArray(value.socketed) || value.socketed.length > sockets) return undefined;
    const list = (value.socketed as readonly unknown[]).map(asSocketEntry);
    if (list.some((entry) => entry === undefined)) return undefined;
    socketed = list as readonly PlannedSocketEntry[];
  }

  let crafts: readonly CraftAnnotation[] = [];
  if (value.crafts !== undefined) {
    if (!Array.isArray(value.crafts) || value.crafts.length > CRAFTS_MAX_PER_SLOT) return undefined;
    const list = (value.crafts as readonly unknown[]).map(asCraftAnnotation);
    if (list.some((craft) => craft === undefined)) return undefined;
    crafts = list as readonly CraftAnnotation[];
  }

  if (name !== undefined) {
    if (typeof name !== 'string' || name.length === 0 || name.length > PLANNED_NAME_MAX_LENGTH || q !== 'rare') return undefined;
  }

  // a runeword only in a magic item
  const rw = value.rw === undefined ? undefined : asPlannedRuneword(value.rw);
  if (value.rw !== undefined && (rw === undefined || q !== 'magic')) return undefined;

  // a jewel: none of what only gear has; only the enhancement kinds a jewel takes
  if (isJewelCode(base)) {
    if (eth !== undefined || def !== undefined || extra !== undefined || sockets > 0 || rw !== undefined) return undefined;
    if (rolledAs !== undefined || mapled !== undefined) return undefined;
    if (crafts.some((craft) => !JEWEL_CRAFT_KINDS.includes(craft.kind))) return undefined;
  }

  return {
    v: PLANNED_ITEM_VERSION,
    base,
    ...(rolledAs !== undefined ? { rolledAs } : {}),
    q,
    ilvl,
    ...(eth === true ? { eth: true as const } : {}),
    ...(def !== undefined ? { def } : {}),
    affixes,
    ...(extra === true ? { extra: true as const } : {}),
    ...(sockets > 0 ? { sockets } : {}),
    ...(socketed.length > 0 ? { socketed } : {}),
    ...(crafts.length > 0 ? { crafts } : {}),
    ...(mapled === true ? { mapled: true as const } : {}),
    ...(name !== undefined ? { name } : {}),
    ...(rw !== undefined ? { rw } : {}),
  };
}

/** True when {@link asPlannedItem} accepts the value (it may still hold unknown keys or empty optional fields). */
export function isPlannedItem(value: unknown): value is PlannedItem {
  return asPlannedItem(value) !== undefined;
}
