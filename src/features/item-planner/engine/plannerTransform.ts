/**
 * Transformed gloves, belts and boots (no path aliases: the user-data scan, scripts/lib/userData/resolve.ts, imports
 * it). cubemain `[SECRET31]`–`[SECRET36]` (the Ancient Scrolls 31–36) turn rare, set, crafted and unique gloves, belts
 * and boots into each other and keep their modifiers (output `"<code>,mod"`, a base of the same tier; bases.json
 * `transforms`). So a transformed item's affixes are those of the type it was rolled as: a planned item stores that
 * base as `rolledAs` (a rare counterpart of its `base`, or `base` itself for an item turned back to its own type), and
 * the affix rules (item types, affix level, automod pool) read that base, while defence, requirements, sockets and the
 * slot stay the item's own base's. Magic items have no such rows, so only rare planned items can be transformed.
 */
import type { BaseItem } from '../../game-data/engine/schema.ts';

type TransformBase = Pick<BaseItem, 'code' | 'name' | 'transforms'>;

/** The codes a rare item on the base can be turned into (bases.json `transforms` whose qualities hold `rar`) */
export function rareCounterparts(base: Pick<BaseItem, 'transforms'>): string[] {
  return (base.transforms ?? []).filter((entry) => entry.qualities.includes('rar')).map((entry) => entry.to);
}

/** Whether a rare item on the base can be transformed (it has a rare counterpart) */
export function canBeTransformed(base: Pick<BaseItem, 'transforms'>): boolean {
  return rareCounterparts(base).length > 0;
}

/**
 * The base whose affix rules the item follows: the base its affixes were rolled on (`rolledAs`) when the data has it,
 * else the item's own base (also when `rolledAs` is the base itself or absent)
 */
export function affixBaseOf<B extends Pick<BaseItem, 'code'>>(item: { readonly rolledAs?: string }, base: B, bases: readonly B[]): B {
  if (item.rolledAs === undefined || item.rolledAs === base.code) return base;
  return bases.find((entry) => entry.code === item.rolledAs) ?? base;
}

/**
 * What is wrong with the item's `rolledAs`, as a sentence; undefined when it is fine or absent: a magic item ("Only
 * rare items can be transformed"), a base without rare counterparts, a code the data does not have, a base that is no
 * rare counterpart of the item's (after an ESR update: "Sash cannot be transformed into Heavy Boots").
 */
export function transformProblem(
  item: { readonly rolledAs?: string; readonly q: string },
  base: TransformBase,
  bases: readonly TransformBase[]
): string | undefined {
  const code = item.rolledAs;
  if (code === undefined) return undefined;
  if (item.q !== 'rare') return 'Only rare items can be transformed (affixes rolled as another item type)';
  if (!canBeTransformed(base)) return `${base.name} cannot be transformed`;
  if (code === base.code) return undefined;
  const rolled = bases.find((entry) => entry.code === code);
  if (rolled === undefined) return `Affixes rolled as "${code}": that base is not in the current game data`;
  return rareCounterparts(base).includes(code) ? undefined : `${rolled.name} cannot be transformed into ${base.name}`;
}

/** Whether the item is marked transformed (`rolledAs` set): its enhancement target holds the three types */
export function isTransformedItem(item: { readonly rolledAs?: string }): boolean {
  return item.rolledAs !== undefined;
}

/** "gloves", "a belt", "boots": the item kind of a glove, belt or boot base in a sentence; undefined for other bases */
export function transformKindWord(base: Pick<BaseItem, 'ancestors'>): string | undefined {
  if (base.ancestors.includes('glov')) return 'gloves';
  if (base.ancestors.includes('belt')) return 'a belt';
  if (base.ancestors.includes('boot')) return 'boots';
  return undefined;
}

/**
 * The preview's line for a transformed item: "Transformed: affixes rolled as a belt (Sash).", or for an item back on
 * its own type "Transformed and turned back: …"; undefined when not transformed or the rolled-as base is unknown.
 */
export function transformNote<B extends Pick<BaseItem, 'code' | 'name' | 'ancestors'>>(
  item: { readonly rolledAs?: string },
  base: B,
  bases: readonly B[]
): string | undefined {
  if (item.rolledAs === undefined) return undefined;
  const rolled = affixBaseOf(item, base, bases);
  const word = transformKindWord(rolled);
  if (rolled.code !== item.rolledAs || word === undefined) return undefined;
  if (rolled.code === base.code)
    return `Transformed and turned back: affixes rolled as ${word} (${rolled.name}), enhancements of gloves, belts and boots.`;
  return `Transformed: affixes rolled as ${word} (${rolled.name}).`;
}

/** Said on a transformed item with D-stonings or gem melds (they add level requirement; the recipes need none) */
export const TRANSFORM_LEVEL_NOTE = 'The transform recipes need an item without added level requirement (Maple Leaves remove it).';
/** The same with the item's added level requirement marked as removed (`mapled`) */
export const TRANSFORM_MAPLED_NOTE =
  'The transform recipes need an item without added level requirement: it was removed with Maple Leaves, so it is not counted.';

/** "Gloves", "Belt", "Boots": the kind of a glove, belt or boot base as a label; undefined for other bases */
export function transformKindLabel(base: Pick<BaseItem, 'ancestors'>): string | undefined {
  if (base.ancestors.includes('glov')) return 'Gloves';
  if (base.ancestors.includes('belt')) return 'Belt';
  if (base.ancestors.includes('boot')) return 'Boots';
  return undefined;
}

export interface TransformOption {
  /** The base code `rolledAs` takes */
  readonly code: string;
  /** "Gloves", "Belt", "Boots" */
  readonly kind: string;
  readonly name: string;
  /** The item's own base (an item turned back, or rolled as itself) */
  readonly own: boolean;
}

/**
 * The crafter's "Affixes rolled as" choices for a base: the base itself first, then its rare counterparts in gloves,
 * belt, boots order; [] for a base that cannot be transformed.
 */
export function transformOptions(
  base: Pick<BaseItem, 'code' | 'name' | 'ancestors' | 'transforms'>,
  bases: readonly BaseItem[]
): TransformOption[] {
  const ownKind = transformKindLabel(base);
  if (ownKind === undefined || !canBeTransformed(base)) return [];
  const order = ['Gloves', 'Belt', 'Boots'];
  const counterparts = rareCounterparts(base).flatMap((code) => {
    const other = bases.find((entry) => entry.code === code);
    const kind = other === undefined ? undefined : transformKindLabel(other);
    return other === undefined || kind === undefined ? [] : [{ code, kind, name: other.name, own: false }];
  });
  counterparts.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  return [{ code: base.code, kind: ownKind, name: base.name, own: true }, ...counterparts];
}

/**
 * The enhancement target options of a planned item (builds `EnhancementTargetOptions`): `transformed` with `rolledAs`,
 * `runeword: 'magic'` with a runeword (`rw`; a runeword target ignores `transformed`), `mapled` with `mapled`
 */
export function plannedTargetOptions(item: { readonly rolledAs?: string; readonly rw?: unknown; readonly mapled?: true }): {
  transformed: boolean;
  runeword?: 'magic';
  mapled?: true;
} {
  return {
    transformed: isTransformedItem(item),
    ...(item.rw === undefined ? {} : { runeword: 'magic' as const }),
    ...(item.mapled === true ? { mapled: true as const } : {}),
  };
}
