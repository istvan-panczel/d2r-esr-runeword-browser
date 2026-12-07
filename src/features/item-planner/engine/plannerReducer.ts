/**
 * The crafter's editing state (`PlannedItem | null`) as a pure reducer for `useReducer`:
 *
 *   const [item, dispatch] = useReducer(plannerReducerFor(rules), null);
 *
 * The game data the actions need comes in as a context argument (`rules`), never in the actions. Every result passes
 * asPlannedItem: an action that would break it leaves the state as it was. The reducer keeps the item well formed and
 * within the slot limits, the sockets at most the base's limit at the item level and the fillers at most the sockets;
 * whether the affixes may roll there is shown by plannerLegality, not enforced (an item level change never removes an
 * affix). Changing the base keeps the affixes the picker would still offer on the new base (`canAddAffix`, in pick
 * order) and drops the others.
 *
 * A runeword in a magic item (`rw`, plannerRuneword.ts) owns the sockets: picking one sets the count to its row's and
 * fills them with its runes; while it is set the socket count buttons and the runes cannot be changed, and an affix that
 * would change the count (a Socketed affix of another count) is not added. Removing it keeps the count and empties the
 * sockets. An item level or base change that lowers the base's socket limit cuts the sockets like for any item (the
 * jewel sockets, the last ones, go first): the runeword stays when a shorter row of its recipe fits what is left (Gold
 * Scarab in 5 sockets with its first jewel), else it is removed the same way, as after a change to rare. What an action
 * took out of the sockets is the crafter's message (plannerPreview.ts `socketLossMessage`).
 *
 * Sockets hold filler codes and planned jewels (setFiller / setSocketJewel, in socket order; clearFiller empties either
 * kind). A jewel base takes no sockets, Ethereal, defence, perk or runeword: a base change to one drops them.
 *
 * With a runeword, its rune sockets stay locked; its jewel sockets (the sockets after the runes) take planned jewels of
 * the kind the recipe asks for there (setSocketJewel, `runewordJewelChoices`) and clearFiller empties them. The row that
 * applies follows the jewels (plannerRuneword.ts `runewordRowFor`), its rolls realigned. Removing the runeword (or
 * losing it to a quality, item level or base change) empties every socket, jewels too; replacing it keeps the planned
 * jewels when the new recipe has jewel sockets of their kinds for all of them, else drops them.
 */
import type { CraftAnnotation } from '@/features/builds/buildData';
import { baseMapleLeafStep } from '@/features/builds/utils/crafts';
import type { Affix, BaseItem, TxtRuneword } from '@/features/game-data/engine/schema';
import { plannerSocketCap } from './plannerSockets';
import {
  asPlannedItem,
  asPlannedJewel,
  JEWEL_CRAFT_KINDS,
  PLANNED_ILVL_MAX,
  PLANNED_ILVL_MIN,
  PLANNED_ITEM_VERSION,
  PLANNED_NAME_MAX_LENGTH,
  type PlannedAffix,
  type PlannedItem,
  type PlannedJewel,
  type PlannedQuality,
} from '../model/plannedItem';
import { isJewelBase, isJewelEntry, socketedFillers, socketedJewelBases } from './plannerJewels';
import {
  affixSocketCount,
  baseQualities,
  allowedOverflow,
  baseThresholds,
  canAddAffix,
  canBeEthereal,
  defaultQuality,
  extraAffixPerk,
  hasFreeSlot,
  isPlannerBase,
  slotLimits,
  toPlannedAffix,
  type PlannerType,
} from './plannerLegality';
import {
  isGemRow,
  jewelsFitRow,
  plannedRunewordFor,
  rowRunes,
  runewordJewelChoices,
  runewordRowReasons,
  runewordState,
} from './plannerRuneword';
import { clampRoll, isRollableMod, resolvePlannedAffix } from './plannerStats';
import { affixBaseOf, canBeTransformed, rareCounterparts } from './plannerTransform';

export interface PlannerRules {
  bases: readonly BaseItem[];
  affixes: readonly Affix[];
  /** For the socket thresholds and the quality flags of a base's own type */
  types: readonly PlannerType[];
  /** runewords.json `runewords`: the runewords a magic item can take */
  runewords: readonly TxtRuneword[];
}

export type PlannerState = PlannedItem | null;

export type PlannerAction =
  | { type: 'setBase'; code: string }
  | { type: 'setRolledAs'; code: string | null }
  | { type: 'setQuality'; quality: PlannedQuality }
  | { type: 'setItemLevel'; ilvl: number }
  | { type: 'toggleEthereal' }
  | { type: 'setDefence'; def: number }
  | { type: 'addAffix'; kind: Affix['kind']; id: number }
  | { type: 'removeAffix'; index: number }
  | { type: 'replaceAffix'; index: number; id: number }
  | { type: 'setRoll'; index: number; mod: number; value: number }
  | { type: 'toggleExtra' }
  | { type: 'setSockets'; count: number }
  | { type: 'setFiller'; index: number; code: string }
  | { type: 'setSocketJewel'; index: number; jewel: PlannedJewel }
  | { type: 'clearFiller'; index: number }
  | { type: 'setCrafts'; crafts: readonly CraftAnnotation[] }
  | { type: 'setMapled'; on: boolean }
  | { type: 'setName'; name: string }
  | { type: 'setRuneword'; key: string; row: number }
  | { type: 'removeRuneword' }
  | { type: 'setRunewordRoll'; mod: number; value: number }
  | { type: 'load'; item: PlannedItem }
  | { type: 'clear' };

export const plannerActions = {
  setBase: (code: string): PlannerAction => ({ type: 'setBase', code }),
  /**
   * A transformed rare glove, belt or boot: the base its affixes were rolled on (a rare counterpart of the base, or the
   * base itself for an item turned back); null: not transformed. Keeps the affixes that still fit, like a base change,
   * and the enhancements.
   */
  setRolledAs: (code: string | null): PlannerAction => ({ type: 'setRolledAs', code }),
  setQuality: (quality: PlannedQuality): PlannerAction => ({ type: 'setQuality', quality }),
  setItemLevel: (ilvl: number): PlannerAction => ({ type: 'setItemLevel', ilvl }),
  toggleEthereal: (): PlannerAction => ({ type: 'toggleEthereal' }),
  setDefence: (def: number): PlannerAction => ({ type: 'setDefence', def }),
  addAffix: (kind: Affix['kind'], id: number): PlannerAction => ({ type: 'addAffix', kind, id }),
  removeAffix: (index: number): PlannerAction => ({ type: 'removeAffix', index }),
  /** Same kind as the affix at `index` */
  replaceAffix: (index: number, id: number): PlannerAction => ({ type: 'replaceAffix', index, id }),
  /** `mod`: index into the affix's `mods` / `rolls` */
  setRoll: (index: number, mod: number, value: number): PlannerAction => ({ type: 'setRoll', index, mod, value }),
  toggleExtra: (): PlannerAction => ({ type: 'toggleExtra' }),
  setSockets: (count: number): PlannerAction => ({ type: 'setSockets', count }),
  /** `index` ≤ the current filler count (equal appends) */
  setFiller: (index: number, code: string): PlannerAction => ({ type: 'setFiller', index, code }),
  /**
   * A planned jewel (a planned item on a jewel base, asPlannedJewel) into socket `index`, replacing what is there; the
   * same socket-order rule as setFiller (`index` ≤ the current count, below `sockets`). Its affix ids are made current
   * (as `load` does). With a runeword: only into a jewel socket of its recipe (not a rune's), of a kind the recipe takes
   * there (`runewordJewelChoices`); the runeword's row and rolls follow.
   */
  setSocketJewel: (index: number, jewel: PlannedJewel): PlannerAction => ({ type: 'setSocketJewel', index, jewel }),
  /** Empties socket `index` (a filler or a jewel); the later ones move up a socket. With a runeword: jewels only. */
  clearFiller: (index: number): PlannerAction => ({ type: 'clearFiller', index }),
  setCrafts: (crafts: readonly CraftAnnotation[]): PlannerAction => ({ type: 'setCrafts', crafts }),
  /** The enhancements' added level requirement was removed with Maple Leaves (`mapled`); a base change clears it */
  setMapled: (on: boolean): PlannerAction => ({ type: 'setMapled', on }),
  /** Rare items only; empty removes the name, longer than 60 characters is cut */
  setName: (name: string): PlannerAction => ({ type: 'setName', name }),
  /** Magic items only: `row` is the index into the runeword's `rows` (the variant picked) */
  setRuneword: (key: string, row: number): PlannerAction => ({ type: 'setRuneword', key, row }),
  /** Keeps the socket count, empties the sockets */
  removeRuneword: (): PlannerAction => ({ type: 'removeRuneword' }),
  /** `mod`: index into the runeword row's `mods` / `rw.rolls` */
  setRunewordRoll: (mod: number, value: number): PlannerAction => ({ type: 'setRunewordRoll', mod, value }),
  load: (item: PlannedItem): PlannerAction => ({ type: 'load', item }),
  clear: (): PlannerAction => ({ type: 'clear' }),
} as const;

const findBase = (rules: PlannerRules, code: string) => rules.bases.find((base) => base.code === code);
const findAffix = (rules: PlannerRules, kind: Affix['kind'], id: number) =>
  rules.affixes.find((affix) => affix.kind === kind && affix.id === id);

/** A new item on a base: rare (magic where the base's type cannot be rare), item level 99, the best base defence. */
export function newPlannedItem(base: BaseItem, types: readonly PlannerType[]): PlannedItem {
  return {
    v: PLANNED_ITEM_VERSION,
    base: base.code,
    q: defaultQuality(base, types),
    ilvl: PLANNED_ILVL_MAX,
    ...(base.def !== null ? { def: base.def[1] } : {}),
    affixes: [],
  };
}

/** The item with `patch` applied; keys set to undefined are removed. */
function patchItem(item: PlannedItem, patch: Partial<Record<keyof PlannedItem, unknown>>): PlannedItem {
  const next: Record<string, unknown> = { ...item, ...patch };
  for (const key of Object.keys(next)) if (next[key] === undefined) Reflect.deleteProperty(next, key);
  return next as unknown as PlannedItem;
}

/**
 * The one socket rule of every action: a Socketed affix sets the count, else the chosen count; either is capped at the
 * base's limit at the item level, and fillers past the count are dropped.
 */
function syncSockets(item: PlannedItem, base: BaseItem, rules: PlannerRules, chosen = item.sockets ?? 0): PlannedItem {
  const thresholds = baseThresholds(base, rules.types);
  const fromAffix = affixSocketCount(item, base, rules.affixes, thresholds); // capped already
  const sockets = fromAffix ?? Math.min(plannerSocketCap(base, item.ilvl, thresholds), Math.max(0, chosen));
  const socketed = (item.socketed ?? []).slice(0, sockets);
  return patchItem(item, { sockets: sockets > 0 ? sockets : undefined, socketed: socketed.length > 0 ? socketed : undefined });
}

/** Whether `affix` (a game-data row) is already on the item (compared by resolved affix), skipping index `except` */
function isOnItem(item: PlannedItem, affix: Affix, rules: PlannerRules, except?: number): boolean {
  return item.affixes.some((picked, i) => i !== except && resolvePlannedAffix(picked, rules.affixes) === affix);
}

/** Removes the last affix past the limits when the item has more than the quality (and perk) allow. */
function dropOverflow(item: PlannedItem, base: BaseItem): PlannedItem {
  const limit = slotLimits(item.q, base).perKind;
  const allowed = item.extra === true && extraAffixPerk(base) !== null ? 1 : 0;
  let affixes = [...item.affixes];
  const count = (kind: PlannedAffix['k']) => affixes.filter((affix) => affix.k === kind).length;
  const overflow = () => Math.max(0, count('p') - limit) + Math.max(0, count('s') - limit);
  while (overflow() > allowed) {
    let last = affixes.length - 1;
    while (last > 0 && !(affixes[last]?.k !== 'a' && count(affixes[last]?.k ?? 'a') > limit)) last -= 1;
    affixes = affixes.filter((_, i) => i !== last);
  }
  return affixes.length === item.affixes.length ? item : patchItem(item, { affixes });
}

/** The item without its runeword: the count is kept, the sockets emptied (the runes were the runeword's). */
function withoutRuneword(item: PlannedItem): PlannedItem {
  return item.rw === undefined ? item : patchItem(item, { rw: undefined, socketed: undefined });
}

/**
 * `next` without its runeword when the runeword fitted `before` but no row of it fits `next` (an item level or base
 * change); a runeword that did not fit before (loaded so, or outdated) is left for the problems list to report.
 */
function dropUnfitRuneword(before: PlannedItem, beforeBase: BaseItem, next: PlannedItem, base: BaseItem, rules: PlannerRules): PlannedItem {
  if (next.rw === undefined || runewordState(before, beforeBase, rules.runewords).status !== 'ok') return next;
  const state = runewordState(next, base, rules.runewords);
  if (state.status !== 'ok') return withoutRuneword(next);
  // the row can change with the base (Grief: a two-handed sword row and a sword / axe row): realign the rolls
  return patchItem(next, { rw: plannedRunewordFor(state.runeword, state.row, next.rw.rolls) });
}

function reduce(item: PlannedItem | null, action: PlannerAction, rules: PlannerRules): PlannerState {
  if (action.type === 'clear') return null;
  if (action.type === 'load') return loadItem(action.item, rules) ?? item;
  if (action.type === 'setBase') {
    const base = findBase(rules, action.code);
    if (base === undefined || !isPlannerBase(base, rules.types)) return item;
    return setBase(item, base, rules);
  }
  if (item === null) return null;
  const base = findBase(rules, item.base);
  if (base === undefined) return item;

  switch (action.type) {
    case 'setQuality': {
      if (action.quality === item.q || !baseQualities(base, rules.types).includes(action.quality)) return item;
      // a runeword in a magic item needs magic quality
      if (action.quality === 'rare') return patchItem(withoutRuneword(item), { q: 'rare' });
      const affixes = magicAffixes(item, base);
      const magic = patchItem(item, { q: 'magic', name: undefined, affixes });
      // magic items cannot be transformed: the affixes are judged on the item's own base again (those that fit stay)
      if (item.rolledAs !== undefined)
        return syncSockets(withFittingAffixes(patchItem(magic, { rolledAs: undefined }), affixes, base, rules), base, rules);
      return syncSockets(magic, base, rules);
    }
    case 'setItemLevel': {
      if (!Number.isFinite(action.ilvl)) return item;
      const ilvl = Math.min(PLANNED_ILVL_MAX, Math.max(PLANNED_ILVL_MIN, Math.round(action.ilvl)));
      if (ilvl === item.ilvl) return item;
      return dropUnfitRuneword(item, base, syncSockets(patchItem(item, { ilvl }), base, rules), base, rules);
    }
    case 'toggleEthereal':
      if (item.eth === true) return patchItem(item, { eth: undefined });
      return canBeEthereal(base) ? patchItem(item, { eth: true }) : item;
    case 'setDefence': {
      if (base.def === null || !Number.isFinite(action.def)) return item;
      const def = Math.min(base.def[1], Math.max(base.def[0], Math.round(action.def)));
      return patchItem(item, { def });
    }
    case 'addAffix': {
      const affix = findAffix(rules, action.kind, action.id);
      if (affix === undefined) return item;
      if (isOnItem(item, affix, rules)) return item;
      if (!hasFreeSlot(item, base, affix.kind)) return item;
      if (affix.kind === 'a' && isJewelBase(base)) return item; // a jewel has no automod
      // An automod replaces the one already there
      const kept = affix.kind === 'a' ? item.affixes.filter((picked) => picked.k !== 'a') : item.affixes;
      return keepRunewordSockets(
        item,
        syncSockets(patchItem(item, { affixes: [...kept, toPlannedAffix(affix, rules.affixes)] }), base, rules)
      );
    }
    case 'removeAffix': {
      if (action.index < 0 || action.index >= item.affixes.length) return item;
      return syncSockets(patchItem(item, { affixes: item.affixes.filter((_, i) => i !== action.index) }), base, rules);
    }
    case 'replaceAffix': {
      if (action.index < 0 || action.index >= item.affixes.length) return item;
      const old = item.affixes[action.index];
      const affix = findAffix(rules, old.k, action.id);
      if (affix === undefined) return item;
      if (isOnItem(item, affix, rules, action.index)) return item;
      const affixes = item.affixes.map((picked, i) => (i === action.index ? toPlannedAffix(affix, rules.affixes) : picked));
      return keepRunewordSockets(item, syncSockets(patchItem(item, { affixes }), base, rules));
    }
    case 'setRoll': {
      if (action.index < 0 || action.index >= item.affixes.length) return item;
      const planned = item.affixes[action.index];
      const affix = resolvePlannedAffix(planned, rules.affixes);
      const mod = affix?.mods[action.mod];
      // only a rollable mod has a roll to set
      if (affix === undefined || mod === undefined || !isRollableMod(mod)) return item;
      // Realign the rolls with the affix's mods (a remapped affix may have stored too few)
      const rolls = affix.mods.map((m, i) => (i === action.mod ? clampRoll(mod, action.value) : clampRoll(m, planned.rolls[i] ?? m.max)));
      const affixes = item.affixes.map((picked, i) => (i === action.index ? { ...picked, rolls } : picked));
      return syncSockets(patchItem(item, { affixes }), base, rules);
    }
    case 'toggleExtra': {
      if (item.extra === true) return dropOverflow(patchItem(item, { extra: undefined }), base);
      return extraAffixPerk(base) !== null ? patchItem(item, { extra: true }) : item;
    }
    case 'setSockets': {
      if (!Number.isFinite(action.count)) return item;
      const thresholds = baseThresholds(base, rules.types);
      if (affixSocketCount(item, base, rules.affixes, thresholds) !== null) return item; // the Socketed affix decides
      if (item.rw !== undefined) return item; // the runeword decides
      return syncSockets(item, base, rules, Math.round(action.count));
    }
    case 'setFiller': {
      if (item.rw !== undefined) return item; // the runeword's runes
      const socketed = [...(item.socketed ?? [])];
      if (action.code === '' || action.index < 0 || action.index > socketed.length || action.index >= (item.sockets ?? 0)) return item;
      socketed[action.index] = action.code;
      return patchItem(item, { socketed });
    }
    case 'setSocketJewel': {
      if (item.rw !== undefined) return setRunewordJewel(item, base, action.index, action.jewel, rules);
      const socketed = [...(item.socketed ?? [])];
      if (action.index < 0 || action.index > socketed.length || action.index >= (item.sockets ?? 0)) return item;
      const jewel = asPlannedJewel(action.jewel);
      if (jewel === undefined) return item;
      socketed[action.index] = withCurrentAffixIds(jewel, rules);
      return patchItem(item, { socketed });
    }
    case 'clearFiller': {
      const entry = item.socketed?.[action.index];
      // a runeword's runes stay; its planned jewels can go
      if (item.rw !== undefined && (entry === undefined || !isJewelEntry(entry))) return item;
      const socketed = (item.socketed ?? []).filter((_, i) => i !== action.index);
      return withRunewordRow(patchItem(item, { socketed: socketed.length > 0 ? socketed : undefined }), base, rules);
    }
    case 'setCrafts':
      // a jewel takes only its own kinds (Sanctification), as asPlannedItem requires
      if (isJewelBase(base) && action.crafts.some((craft) => !JEWEL_CRAFT_KINDS.includes(craft.kind))) return item;
      return patchItem(item, { crafts: action.crafts.length > 0 ? action.crafts : undefined });
    case 'setMapled':
      // a jewel has no enhancement that adds a level requirement; no Maple Leaf recipe takes a quiver (it can only
      // be unticked there)
      if (action.on && (isJewelBase(base) || baseMapleLeafStep(base) === undefined)) return item;
      return patchItem(item, { mapled: action.on ? true : undefined });
    case 'setRolledAs': {
      const code = action.code ?? undefined;
      if (code === item.rolledAs) return item;
      if (code !== undefined) {
        // canBeTransformed: gloves, belts and boots only (never a jewel)
        if (item.q !== 'rare' || !canBeTransformed(base) || findBase(rules, code) === undefined) return item;
        if (code !== base.code && !rareCounterparts(base).includes(code)) return item;
      }
      // the affixes only: the sockets and what they hold (planned jewels too) stay as they are
      return withFittingAffixes(patchItem(item, { rolledAs: code }), item.affixes, base, rules);
    }
    case 'setName': {
      if (item.q !== 'rare') return item;
      const name = action.name.slice(0, PLANNED_NAME_MAX_LENGTH);
      return patchItem(item, { name: name.length > 0 ? name : undefined });
    }
    case 'setRuneword':
      return setRuneword(item, base, action.key, action.row, rules);
    case 'removeRuneword':
      return withoutRuneword(item);
    case 'setRunewordRoll': {
      const state = runewordState(item, base, rules.runewords);
      const mod = state.status === 'ok' ? state.row.mods?.[action.mod] : undefined;
      if (state.status !== 'ok' || mod === undefined || !isRollableMod(mod) || !Number.isFinite(action.value)) return item;
      const rw = plannedRunewordFor(state.runeword, state.row, state.rw.rolls);
      return patchItem(item, { rw: { ...rw, rolls: rw.rolls.map((roll, i) => (i === action.mod ? clampRoll(mod, action.value) : roll)) } });
    }
  }
}

/**
 * The affixes a switch to magic keeps: the first prefix, the first suffix, the automod and, with the perk, the next
 * prefix or suffix in pick order (a transformed item then loses those that cannot roll on its own base too)
 */
export function magicAffixes(item: PlannedItem, base: BaseItem): PlannedAffix[] {
  const firstP = item.affixes.findIndex((affix) => affix.k === 'p');
  const firstS = item.affixes.findIndex((affix) => affix.k === 's');
  const extra =
    allowedOverflow(item, base) > 0 ? item.affixes.findIndex((affix, i) => affix.k !== 'a' && i !== firstP && i !== firstS) : -1;
  return item.affixes.filter((affix, i) => affix.k === 'a' || i === firstP || i === firstS || i === extra);
}

/** `next`, unless the item has a runeword and `next` changed its socket count (a Socketed affix of another count): then `item`. */
function keepRunewordSockets(item: PlannedItem, next: PlannedItem): PlannedItem {
  return item.rw !== undefined && (next.sockets ?? 0) !== (item.sockets ?? 0) ? item : next;
}

/** The item with its runeword's rolls realigned with the row that applies now (the planned jewels choose among rows). */
function withRunewordRow(item: PlannedItem, base: BaseItem, rules: PlannerRules): PlannedItem {
  if (item.rw === undefined) return item;
  const state = runewordState(item, base, rules.runewords);
  return state.status === 'ok' ? patchItem(item, { rw: plannedRunewordFor(state.runeword, state.row, item.rw.rolls) }) : item;
}

/**
 * A planned jewel into a jewel socket of the item's runeword (it must apply, `ok`): socket `index` is a jewel socket
 * holding a jewel or the first empty socket (the sockets after the runes are the recipe's jewel sockets), and the jewel
 * is of a kind the recipe takes there with the other jewels as they are (runewordJewelChoices).
 */
function setRunewordJewel(item: PlannedItem, base: BaseItem, index: number, value: PlannedJewel, rules: PlannerRules): PlannedItem {
  const state = runewordState(item, base, rules.runewords);
  if (state.status !== 'ok') return item;
  const socketed = [...(item.socketed ?? [])];
  if (index < 0 || index > socketed.length || index >= (item.sockets ?? 0)) return item;
  const current = socketed.at(index);
  if (current !== undefined && !isJewelEntry(current)) return item; // a rune of the recipe
  const jewel = asPlannedJewel(value);
  if (jewel === undefined) return item;
  const position = socketed.slice(0, index).filter(isJewelEntry).length;
  const choices = runewordJewelChoices(
    state.runeword,
    base,
    item.sockets ?? 0,
    socketedFillers(socketed),
    socketedJewelBases(socketed),
    position
  );
  if (!choices.includes(jewel.base)) return item;
  socketed[index] = withCurrentAffixIds(jewel, rules);
  return withRunewordRow(patchItem(item, { socketed }), base, rules);
}

/**
 * Makes the runeword's row `rowIndex` in a magic item (replacing any runeword): the row must have no gem, fit the base's
 * item types, have at most the base's socket limit at the item level, and the socket count a Socketed affix sets. The
 * socket count becomes the row's, the sockets hold its runes, the rolls start at max. The item's planned jewels go into
 * the recipe's jewel sockets after the runes when a row of it takes all of them in their order; otherwise they are
 * dropped with the other socket fillers.
 */
function setRuneword(item: PlannedItem, base: BaseItem, key: string, rowIndex: number, rules: PlannerRules): PlannedItem {
  if (item.q !== 'magic') return item;
  const runeword = rules.runewords.find((entry) => entry.key === key);
  const row = runeword?.rows[rowIndex];
  if (runeword === undefined || row === undefined || isGemRow(row)) return item;
  const thresholds = baseThresholds(base, rules.types);
  const reasons = runewordRowReasons(base, row, {
    cap: plannerSocketCap(base, item.ilvl, thresholds),
    fromAffix: affixSocketCount(item, base, rules.affixes, thresholds),
  });
  if (reasons.length > 0) return item;
  const runes = rowRunes(row);
  const jewels = (item.socketed ?? []).filter(isJewelEntry);
  const withJewels = jewels.length > 0 && runes.length + jewels.length <= row.sockets ? [...runes, ...jewels] : runes;
  const made = (socketed: PlannedItem['socketed']) => {
    const next = patchItem(item, { sockets: row.sockets, socketed });
    // the row that applies is the first one with these sockets, runes and jewels (it may be another row than the one picked)
    const state = runewordState({ ...next, rw: { key, name: runeword.name, rolls: [] } }, base, rules.runewords);
    if (state.status !== 'ok' || !jewelsFitRow(state.row, socketedJewelBases(socketed))) return undefined;
    return patchItem(next, { rw: plannedRunewordFor(state.runeword, state.row) });
  };
  return made(withJewels) ?? made(runes) ?? item;
}

/**
 * `next` with those of `from` (in pick order, their rolls kept) that the picker would offer on it (canAddAffix on its
 * base and its affix base, plannerTransform `affixBaseOf`: judged one after the other, so the result has no slot or
 * group problem); the others (outdated ones included) are dropped. The one path of a base and a rolled-as change.
 */
function withFittingAffixes(next: PlannedItem, from: readonly PlannedAffix[], base: BaseItem, rules: PlannerRules): PlannedItem {
  const affixBase = affixBaseOf(next, base, rules.bases);
  let result = patchItem(next, { affixes: [] });
  for (const planned of from) {
    const affix = resolvePlannedAffix(planned, rules.affixes);
    if (affix === undefined || !canAddAffix(result, base, rules.affixes, affix, rules.types, affixBase)) continue;
    result = patchItem(result, { affixes: [...result.affixes, { ...planned, id: affix.id }] });
  }
  return result;
}

/**
 * A new base: the item level, the quality where the base allows it (else magic, nameless), Ethereal, the perk, the
 * rare name and a transformed item's `rolledAs` (when it is the new base or a rare counterpart of it) are kept where
 * they apply; the base defence starts at the new base's best. The picked affixes are kept, with their rolls, when the
 * picker would still offer them on the new base (withFittingAffixes); the others (outdated ones included) are dropped.
 * Sockets and fillers are kept up to the new base's limit; the enhancements are cleared (they depend on the slot and
 * item type), and with them `mapled` (their level requirement removed with Maple Leaves), except a sanctification
 * between bases that take it (takesSanctification: jewels, rings, amulets).
 */
function setBase(item: PlannedItem | null, base: BaseItem, rules: PlannerRules): PlannedItem {
  const fresh = newPlannedItem(base, rules.types);
  if (item === null) return fresh;
  // the quality is kept where the new base allows it (a rare on a base that cannot be rare becomes magic, nameless)
  const q = baseQualities(base, rules.types).includes(item.q) ? item.q : fresh.q;
  let next: PlannedItem = {
    ...fresh,
    q,
    ilvl: item.ilvl,
    ...(item.eth === true && canBeEthereal(base) ? { eth: true as const } : {}),
    ...(item.extra === true && extraAffixPerk(base) !== null ? { extra: true as const } : {}),
    ...(item.name !== undefined && q === 'rare' ? { name: item.name } : {}),
  };
  const rolledAs = item.rolledAs;
  if (rolledAs !== undefined && q === 'rare' && (rolledAs === base.code || rareCounterparts(base).includes(rolledAs)))
    next = { ...next, rolledAs };
  next = withFittingAffixes(next, item.affixes, base, rules);
  next = syncSockets(patchItem(next, { sockets: item.sockets, socketed: item.socketed }), base, rules);
  // a sanctification stays between bases that take it (the same 217 outcomes on jewels, rings and amulets)
  const oldSanctifiable = findBase(rules, item.base);
  const kept = (item.crafts ?? []).filter((craft) => craft.kind === 'sanctification');
  if (kept.length > 0 && oldSanctifiable !== undefined && takesSanctification(oldSanctifiable) && takesSanctification(base))
    next = patchItem(next, { crafts: kept });
  if (item.rw === undefined) return next;
  // the runeword stays when it is magic still and a row of it fits the new base; else the sockets are emptied
  const oldBase = findBase(rules, item.base);
  next = patchItem(next, { rw: item.rw });
  if (next.q !== 'magic' || oldBase === undefined || isJewelBase(base)) return withoutRuneword(next);
  return dropUnfitRuneword(item, oldBase, next, base, rules);
}

/**
 * Whether a base takes Lucion's Relic of Sanctification: a jewel, or a ring or amulet (with the Jeweler perk Hallowed
 * Accessories; cubemain "Add Sanctification Dummy Stat - Jewel / Amulet / Ring", enhance.json `sanctification.item` and
 * `perkItems`), all with the same outcomes, so a base change among them keeps the sanctification
 */
function takesSanctification(base: BaseItem): boolean {
  return isJewelBase(base) || base.ancestors.includes('ring') || base.ancestors.includes('amul');
}

/** The item with its affixes moved to their current ids when an ESR update moved the rows (see resolvePlannedAffix). */
function withCurrentAffixIds<T extends Pick<PlannedItem, 'affixes'>>(item: T, rules: PlannerRules): T {
  const affixes = item.affixes.map((planned) => {
    const affix = resolvePlannedAffix(planned, rules.affixes);
    return affix === undefined || affix.id === planned.id ? planned : { ...planned, id: affix.id };
  });
  return affixes.every((planned, i) => planned === item.affixes[i]) ? item : { ...item, affixes };
}

/**
 * A loaded item, its affixes and those of the planned jewels in its sockets moved to their current ids (see
 * resolvePlannedAffix).
 */
function loadItem(value: PlannedItem, rules: PlannerRules): PlannedItem | undefined {
  const item = asPlannedItem(value);
  if (item === undefined) return undefined;
  const { affixes } = withCurrentAffixIds(item, rules);
  const socketed = item.socketed?.map((entry) => (typeof entry === 'string' ? entry : withCurrentAffixIds(entry, rules)));
  // a runeword: its current key and rolls aligned with its row (an outdated or unfit one is kept for the problems list)
  const base = findBase(rules, item.base);
  const state = runewordState(item, base, rules.runewords);
  const rw = state.status === 'ok' ? plannedRunewordFor(state.runeword, state.row, state.rw.rolls) : item.rw;
  return patchItem(item, { affixes, socketed, rw });
}

/** The reducer with its game data: pure, returns the same state when the action changes nothing or would break it. */
export function reducePlanner(state: PlannerState, action: PlannerAction, rules: PlannerRules): PlannerState {
  const next = reduce(state, action, rules);
  if (next === state || next === null) return next;
  return asPlannedItem(next) ?? state;
}

/** `useReducer(plannerReducerFor(rules), null)` */
export function plannerReducerFor(rules: PlannerRules): (state: PlannerState, action: PlannerAction) => PlannerState {
  return (state, action) => reducePlanner(state, action, rules);
}
