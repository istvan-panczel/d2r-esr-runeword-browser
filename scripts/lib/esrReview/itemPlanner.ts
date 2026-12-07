/**
 * The Item Planner's view of an update (docs/features/ITEM-PLANNER.md): what a regenerated bundle set changes for the
 * planned items players keep in their browsers (library, draft, share codes and `?item=` links) and in PROD builds
 * (`planned` refs, a runeword's `magicBase`, the slot crafts with their `rolls`). A planned item stores an affix as kind +
 * id + name + signature, a magic runeword as key + name (+ its runes in the sockets), its base and socket fillers by
 * code and its enhancements as the builds' craft keys; the numbers come from the saved-stat data of affixes.json,
 * runewords.json, enhance.json, crafting.json and the save limits of stash.json. Each check below compares HEAD (the
 * previous version) with the working tree through the planner's own resolution (`affixResolve.ts`,
 * `runewordResolve.ts`), so "outdated" here means exactly what the planner will show.
 */
import type { Affix, StackingCraftRow, TxtRuneword } from '../../../src/features/game-data/engine/schema.ts';
import { stackingCraftStats } from '../../../src/features/game-data/engine/stackingCraft.ts';
import { affixSignature, resolvePlannedAffix } from '../../../src/features/item-planner/engine/affixResolve.ts';
import { isJewelCode, resolvePlannedRuneword, rowRunes, sameRunes } from '../../../src/features/item-planner/engine/runewordResolve.ts';
import { capLines, finding, info, ok, type Check } from './report.ts';

type Doc = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Doc => typeof value === 'object' && value !== null && !Array.isArray(value);
const rows = (doc: Doc | null, name: string): Doc[] => {
  const value = doc?.[name];
  return Array.isArray(value) ? (value as unknown[]).filter(isRecord) : [];
};
const json = (value: unknown) => JSON.stringify(value ?? null);
const s = (n: number) => String(n);

const STORED_WHERE =
  "browsers (My items library, drafts, share codes and ?item= links posted on Discord: not scannable) and PROD builds (`planned` refs and runeword `magicBase`: the user-data scan's 'planned …' lines)";

// ---------------------------------------------------------------------------------------------------------------------
// Affixes

const affixLabel = (affix: Pick<Affix, 'kind' | 'id' | 'name'>) => `${affix.kind}${s(affix.id)} "${affix.name}"`;
const modRanges = (affix: Affix) => affix.mods.map((mod) => `${mod.prop}${mod.param ? `=${mod.param}` : ''} ${s(mod.min)}-${s(mod.max)}`);
const modCodes = (affix: Affix) => affix.mods.map((mod) => (mod.param ? `${mod.prop}=${mod.param}` : mod.prop)).join(',');
/**
 * The fields the planner's legality reads besides identity and rolls (a change can make a stored affix illegal on its
 * base). Item types, group, rare flag and class are not here: they are part of the signature, so a change to them makes
 * the stored affix outdated instead.
 */
const RULE_FIELDS = ['maxLvl', 'reqLvl', 'freq', 'reqCls', 'etypes'] as const;
/** The signature fields that were not in the old `lvl:mods` signature (a change to one on a kept row is a new cost) */
const NEW_SIGNATURE_FIELDS = ['itypes', 'group', 'rare', 'cls'] as const;
const NEW_FIELD_WORDS: Record<(typeof NEW_SIGNATURE_FIELDS)[number], string> = {
  itypes: 'item types',
  group: 'group',
  rare: 'rare flag',
  cls: 'class',
};

/** An affix row without its id: the same content at another id is the same row moved */
const content = (affix: Affix) => json({ ...affix, id: undefined });
/** The signature without its `#n`: rows of one kind and name with the same plain signature are look-alikes */
const plainOf = (sig: string) => sig.replace(/#\d+$/, '');
const lookAlikeKey = (affix: Affix, sig: string) => `${affix.kind}\u0000${affix.name}\u0000${plainOf(sig)}`;
const countBy = (keys: readonly string[]) => {
  const map = new Map<string, number>();
  for (const key of keys) map.set(key, (map.get(key) ?? 0) + 1);
  return map;
};

/**
 * Every HEAD affix as a stored planned affix (kind, id, name, signature `lvl:mods|itypes|g<group>[|r][|<class>]` with
 * `#n` among look-alikes) resolved in the working data like the planner does (`resolvePlannedAffix`), classed by what it
 * means for a stored item:
 * - outdated (finding): no row has the kind, name and signature any more; the planner shows "Outdated affix" and leaves
 *   its stats out. The reason names the row's counterpart: renamed, a changed level or mods, a changed item type list,
 *   group, rare flag or class (signature fields since the fix pass: such an edit on an otherwise kept row now makes the
 *   stored affix outdated, the cost of the stronger signature), renumbered look-alikes (`#n`), or gone.
 * - another row (finding, silent): it resolves, but not to its own row. The signature is unique per list, so only the
 *   `#n` numbering can do this: a look-alike row (same kind, name and plain signature, other ranges) inserted before,
 *   removed from or reordered among existing ones. Seen as a resolved row with other content while the stored row's exact
 *   content is at another id, or while the number of look-alikes changed.
 * - moved (info): the same row at another id, followed on load.
 * - the same row with other roll ranges, saved stats or rules (level requirement, frequency, …) (info).
 */
export function plannerAffixCheck(head: readonly Affix[], working: readonly Affix[]): Check {
  const id = 'planner.affixes';
  const title = 'Item Planner: stored affixes';
  const outdated: string[] = [];
  let outdatedByNewField = 0;
  const otherRow: string[] = [];
  const moved: string[] = [];
  const ranges: string[] = [];
  const stats: string[] = [];
  const rules: string[] = [];
  const byKey = new Map(working.map((affix) => [`${affix.kind}${s(affix.id)}`, affix]));
  const byContent = new Map<string, Affix[]>();
  for (const affix of working) byContent.set(content(affix), [...(byContent.get(content(affix)) ?? []), affix]);
  const lookAlikesBefore = countBy(head.map((affix) => lookAlikeKey(affix, affixSignature(affix, head))));
  const lookAlikesAfter = countBy(working.map((affix) => lookAlikeKey(affix, affixSignature(affix, working))));
  const lookAlikes = (key: string) => `look-alike rows ${s(lookAlikesBefore.get(key) ?? 0)} → ${s(lookAlikesAfter.get(key) ?? 0)}`;
  for (const old of head) {
    const sig = affixSignature(old, head);
    const key = lookAlikeKey(old, sig);
    const now = resolvePlannedAffix({ k: old.kind, id: old.id, name: old.name, sig }, working);
    const label = `${affixLabel(old)} (${sig})`;
    if (now === undefined) {
      // Its counterpart: the same content elsewhere, else the row at its id (renamed when only the name differs), else
      // the only row of its kind with its name
      const sameContent = (byContent.get(content(old)) ?? []).filter((affix) => affix.kind === old.kind);
      const atId = byKey.get(`${old.kind}${s(old.id)}`);
      const renamed = atId !== undefined && atId.name !== old.name && plainOf(affixSignature(atId, working)) === plainOf(sig);
      const named = working.filter((affix) => affix.kind === old.kind && affix.name === old.name);
      const counterpart =
        sameContent.length === 1 ? sameContent[0] : atId?.name === old.name ? atId : !renamed && named.length === 1 ? named[0] : undefined;
      let why: string;
      if (renamed && counterpart === undefined) {
        why = `renamed to "${atId.name}"`;
      } else if (counterpart !== undefined) {
        const where = `${counterpart.kind}${s(counterpart.id)}`;
        const changed: string[] = [];
        if (counterpart.lvl !== old.lvl) changed.push(`level ${s(old.lvl)} → ${s(counterpart.lvl)}`);
        if (modCodes(counterpart) !== modCodes(old)) changed.push(`mods ${modCodes(old)} → ${modCodes(counterpart)}`);
        const newFields = NEW_SIGNATURE_FIELDS.filter((field) => json(old[field]) !== json(counterpart[field]));
        for (const field of newFields) changed.push(`${NEW_FIELD_WORDS[field]} ${json(old[field])} → ${json(counterpart[field])}`);
        if (changed.length === 0) {
          why = `renumbered among look-alikes: the row (${where}) is now ${affixSignature(counterpart, working)} (${lookAlikes(key)})`;
        } else if (changed.length === newFields.length) {
          outdatedByNewField++;
          why = `${changed.join(', ')} on ${where} (a signature field: the stored affix no longer matches its row)`;
        } else {
          why = `${changed.join(', ')} on ${where}`;
        }
      } else {
        why =
          atId === undefined
            ? `gone (no ${old.kind} row named "${old.name}" with this signature)`
            : `gone (${old.kind}${s(old.id)} is now "${atId.name}" ${affixSignature(atId, working)})`;
      }
      outdated.push(`outdated ${label}: ${why}`);
      continue;
    }
    if (content(now) !== content(old)) {
      const elsewhere = (byContent.get(content(old)) ?? []).filter((affix) => affix !== now && affix.kind === old.kind);
      const renumbered = (lookAlikesBefore.get(key) ?? 0) !== (lookAlikesAfter.get(key) ?? 0);
      if (elsewhere.length > 0 || renumbered) {
        const target = `${now.kind}${s(now.id)} ${affixSignature(now, working)}`;
        otherRow.push(
          `another row ${label} → ${target}${
            elsewhere.length > 0 ? `, its own row is at ${elsewhere.map((affix) => affix.kind + s(affix.id)).join(', ')}` : ''
          } (${lookAlikes(key)}; ranges ${modRanges(old).join(', ')} → ${modRanges(now).join(', ')})`
        );
        continue;
      }
    }
    if (now.id !== old.id) moved.push(`moved ${affixLabel(old)} → ${now.kind}${s(now.id)}`);
    const before = modRanges(old).join(', ');
    const after = modRanges(now).join(', ');
    if (before !== after) ranges.push(`ranges ${affixLabel(old)}: ${before} → ${after}`);
    else if (json(old.mods.map((mod) => mod.stats ?? mod.text)) !== json(now.mods.map((mod) => mod.stats ?? mod.text)))
      stats.push(
        `saved stats ${affixLabel(old)}: ${json(old.mods.map((mod) => mod.stats ?? mod.text))} → ${json(now.mods.map((mod) => mod.stats ?? mod.text))}`
      );
    const changedRules = RULE_FIELDS.filter((field) => json(old[field]) !== json(now[field]));
    if (changedRules.length > 0) rules.push(`rules ${affixLabel(old)}: ${changedRules.join(', ')}`);
  }
  const headKeys = new Set(head.map((affix) => `${affix.kind}:${affix.name}:${affixSignature(affix, head)}`));
  const added = working.filter((affix) => !headKeys.has(`${affix.kind}:${affix.name}:${affixSignature(affix, working)}`)).length;
  const counts =
    `${s(head.length)} → ${s(working.length)} affixes; ${s(outdated.length)} outdated (${s(outdatedByNewField)} by item types, group, rare flag or class alone), ` +
    `${s(otherRow.length)} resolve to another row, ${s(moved.length)} moved, ${s(ranges.length)} with other roll ranges, ` +
    `${s(stats.length)} with other saved stats, ${s(rules.length)} with other rules, ${s(added)} new`;
  const details = [
    counts,
    ...capLines(otherRow, 15),
    ...capLines(outdated, 25),
    ...capLines(moved, 10),
    ...capLines(ranges, 10),
    ...capLines(stats, 5),
    ...capLines(rules, 10),
  ];
  if (outdated.length + otherRow.length > 0) {
    const newFieldNote =
      outdatedByNewField > 0
        ? ` (${s(outdatedByNewField)} of them only because their row's item types, group, rare flag or class changed: these are part of the signature, so such an edit turns a stored affix outdated where the old level + mods signature kept it)`
        : '';
    return finding(
      id,
      title,
      `${s(outdated.length)} affixes a planned item can store no longer resolve${newFieldNote} and ${s(otherRow.length)} silently resolve to another row (a look-alike row inserted, removed or reordered renumbered the #n)`,
      `planned items in ${STORED_WHERE} now show "Outdated affix: <name>" and leave its stats out (no migration, by design), or take another row's ranges without notice`,
      details
    );
  }
  if (moved.length + ranges.length + stats.length + rules.length + added > 0) {
    return info(
      id,
      title,
      `No stored affix turns outdated or resolves to another row. ${s(moved.length)} moved id (followed on load), ${s(ranges.length)} changed roll ranges ` +
        `(stored rolls outside them show "roll … is outside its range"), ${s(stats.length)} changed saved stats, ${s(rules.length)} changed rules (required level, max level, frequency, class requirement, excluded types).`,
      details
    );
  }
  return ok(id, title, `All ${s(head.length)} affixes resolve to the same row with the same ranges, stats and rules.`);
}

// ---------------------------------------------------------------------------------------------------------------------
// Runewords in magic items

const RUNE_CODE = /^r\d{2}$/;
/** plannerRuneword.ts `isGemRow`: an ingredient that is neither a rune nor a jewel (gemwords, rune + gem helms) */
const isGemRow = (row: { codes: readonly string[] }) => row.codes.some((code) => !isJewelCode(code) && !RUNE_CODE.test(code));
type RwRow = TxtRuneword['rows'][number];
const rowMods = (row: RwRow) =>
  (row.mods ?? []).map((mod) => `${mod.prop}${mod.param ? `=${mod.param}` : ''} ${s(mod.min)}-${s(mod.max)}`).join(', ');
const recipeOf = (row: RwRow) => `${rowRunes(row).join('+')}, ${s(row.sockets)} sockets`;

/**
 * Every recipe (runes + socket count) of a HEAD runeword without gems, as a stored magic runeword (key + name, the runes
 * in the sockets) resolved in the working data like the planner does: outdated, moved key, recipe gone (the item's
 * sockets and runes no longer match a row), or the same row with other mods (rolls realign by index) or item types.
 */
export function plannerRunewordCheck(head: readonly TxtRuneword[], working: readonly TxtRuneword[]): Check {
  const id = 'planner.runewords';
  const title = 'Item Planner: runewords in magic items';
  const outdated: string[] = [];
  const moved: string[] = [];
  const recipeGone: string[] = [];
  const mods: string[] = [];
  const types: string[] = [];
  let recipes = 0;
  for (const old of head) {
    const seen = new Set<string>();
    for (const row of old.rows) {
      if (isGemRow(row)) continue;
      const recipe = recipeOf(row);
      if (seen.has(recipe)) continue;
      seen.add(recipe);
      recipes++;
      const label = `${old.key} "${old.name}" (${recipe})`;
      const now = resolvePlannedRuneword({ key: old.key, name: old.name }, rowRunes(row), working);
      if (now === undefined) {
        const atKey = working.find((runeword) => runeword.key === old.key);
        outdated.push(
          `outdated ${label}: ${atKey === undefined ? 'key gone' : `key now "${atKey.name}"`}, no single runeword with this name and runes`
        );
        continue;
      }
      if (now.key !== old.key) moved.push(`moved ${old.key} "${old.name}" → ${now.key}`);
      const match = now.rows.find(
        (candidate) => !isGemRow(candidate) && candidate.sockets === row.sockets && sameRunes(rowRunes(candidate), rowRunes(row))
      );
      if (match === undefined) {
        recipeGone.push(
          `recipe gone ${label}: now ${
            now.rows
              .filter((r) => !isGemRow(r))
              .map(recipeOf)
              .join(' / ') || 'gem rows only'
          }`
        );
        continue;
      }
      if (rowMods(row) !== rowMods(match)) mods.push(`mods ${label}: ${rowMods(row)} → ${rowMods(match)}`);
      else if (json(row.mods?.map((mod) => mod.stats ?? mod.text)) !== json(match.mods?.map((mod) => mod.stats ?? mod.text)))
        mods.push(`saved stats ${label} changed`);
      if (json([row.itypes, row.etypes]) !== json([match.itypes, match.etypes]))
        types.push(`item types ${label}: ${json([row.itypes, row.etypes])} → ${json([match.itypes, match.etypes])}`);
    }
  }
  const gemRows = (list: readonly TxtRuneword[]) => list.flatMap((runeword) => runeword.rows).filter(isGemRow).length;
  const headNames = new Set(head.map((runeword) => runeword.name));
  const newNames = working.filter((runeword) => !headNames.has(runeword.name) && runeword.rows.some((row) => !isGemRow(row)));
  const counts =
    `${s(recipes)} recipes without gems at HEAD; ${s(outdated.length)} outdated, ${s(moved.length)} moved key, ${s(recipeGone.length)} recipe gone, ` +
    `${s(mods.length)} with other mods, ${s(types.length)} with other item types; gem rows (not plannable) ${s(gemRows(head))} → ${s(gemRows(working))}; ` +
    `${s(newNames.length)} new runewords${
      newNames.length > 0
        ? `: ${newNames
            .slice(0, 8)
            .map((runeword) => runeword.name)
            .join(', ')}`
        : ''
    }`;
  const details = [
    counts,
    ...capLines(outdated, 15),
    ...capLines(recipeGone, 15),
    ...capLines(moved, 10),
    ...capLines(mods, 10),
    ...capLines(types, 10),
  ];
  if (outdated.length + recipeGone.length > 0) {
    return finding(
      id,
      title,
      `${s(outdated.length)} magic runeword recipes no longer resolve and ${s(recipeGone.length)} lost their row (runes + socket count)`,
      `planned items with that runeword (\`item.rw\`) in ${STORED_WHERE} show "Outdated runeword" or "the item's sockets and runes do not match its recipe" and leave its stats out; a runeword ref's \`magicBase\` is unaffected (the ref is the runeword)`,
      details
    );
  }
  if (moved.length + mods.length + types.length + newNames.length > 0 || gemRows(head) !== gemRows(working)) {
    return info(
      id,
      title,
      `No stored magic runeword turns outdated; ${s(moved.length)} moved key (followed on load), ${s(mods.length)} changed mods (stored rolls realign by index, clamped).`,
      details
    );
  }
  return ok(id, title, `All ${s(recipes)} recipes without gems resolve to the same row, mods and item types.`);
}

// ---------------------------------------------------------------------------------------------------------------------
// Enhancement numbers (what the planner adds into an item; builds.crafts compares the shown lines)

const outcomeMods = (outcome: Doc) => {
  const variants = Array.isArray(outcome.variants) ? (outcome.variants as unknown[]).filter(isRecord) : [];
  const modsOf = (entry: Doc) =>
    (Array.isArray(entry.mods) ? (entry.mods as unknown[]).filter(isRecord) : []).map((mod) => [
      mod.code,
      mod.param ?? null,
      mod.min,
      mod.max,
      mod.chance ?? null,
      mod.stats ?? mod.text ?? null,
    ]);
  return json([modsOf(outcome), variants.map((variant) => [variant.qualities ?? null, modsOf(variant)])]);
};
const modCount = (outcome: Doc) => (Array.isArray(outcome.mods) ? outcome.mods.length : 0);

/** The saved numbers of every craft key: corruption / anointment / sanctification outcome mods, forging statsBySlot, stacking crafts applied without an item. */
export function enhancementNumbers(enhance: Doc | null, crafting: Doc | null): Map<string, { value: string; mods?: number }> {
  const map = new Map<string, { value: string; mods?: number }>();
  for (const outcome of rows(enhance, 'corruptionOutcomes'))
    map.set(`corruption ${String(outcome.slot)}:${String(outcome.roll)}`, { value: outcomeMods(outcome), mods: modCount(outcome) });
  for (const outcome of rows(enhance, 'anointmentOutcomes'))
    map.set(`anointment ${String(outcome.pool)}:${String(outcome.roll)}`, { value: outcomeMods(outcome), mods: modCount(outcome) });
  for (const outcome of rows(enhance, 'sanctificationOutcomes'))
    map.set(`sanctification ${String(outcome.roll)}`, { value: outcomeMods(outcome), mods: modCount(outcome) });
  for (const option of rows(crafting, 'forgings'))
    map.set(`forging ${String(option.kind)}:${String(option.key)}`, {
      value: json(
        option.subtypes === undefined ? [option.statsBySlot, option.textBySlot] : [option.statsBySlot, option.textBySlot, option.subtypes]
      ),
    });
  const stackingRows = (Array.isArray(crafting?.stackingRows) ? crafting.stackingRows : []) as StackingCraftRow[];
  for (const option of rows(crafting, 'stacking')) {
    const material = isRecord(option.material) ? String(option.material.code) : '';
    const switchItem = isRecord(option.switchItem) ? String(option.switchItem.code) : '';
    const bySlot = isRecord(option.bySlot) ? option.bySlot : {};
    for (const [slot, step] of Object.entries(bySlot)) {
      if (!isRecord(step)) continue;
      // a fresh item and no item filter: the untiered rows, what renderCraft's lines and cap describe
      const total = stackingCraftStats(step, stackingRows, 1000);
      const stats = [...total.stats]
        .sort((a, b) => a[0] - b[0] || a[1] - b[1])
        .map(([stat, param, value]) => `${s(stat)}${param ? `/${s(param)}` : ''}:${s(value)}`);
      map.set(`stacking ${String(option.kind)}:${material}:${switchItem} ${slot}`, {
        value: `${s(total.applied)} uses add ${stats.join(' ')}`,
      });
    }
  }
  return map;
}

export function plannerEnhancementCheck(
  head: { enhance: Doc | null; crafting: Doc | null },
  working: { enhance: Doc | null; crafting: Doc | null }
): Check {
  const id = 'planner.enhancements';
  const title = 'Item Planner: enhancement numbers (corruption, anointment, forging, D-stoning, melds)';
  const before = enhancementNumbers(head.enhance, head.crafting);
  const after = enhancementNumbers(working.enhance, working.crafting);
  const clip = (value: string) => (value.length > 160 ? `${value.slice(0, 159)}…` : value);
  const realigned: string[] = [];
  const changed: string[] = [];
  for (const [key, old] of before) {
    const now = after.get(key);
    if (now === undefined || now.value === old.value) continue;
    if (old.mods !== undefined && old.mods !== now.mods) realigned.push(`mod count ${key}: ${s(old.mods)} → ${s(now.mods ?? 0)}`);
    else changed.push(`~ ${key}: ${clip(old.value)} → ${clip(now.value)}`);
  }
  const details = capLines([...realigned, ...changed]);
  if (realigned.length > 0) {
    return finding(
      id,
      title,
      `${s(realigned.length)} corruption / anointment outcomes changed their number of mods and ${s(changed.length)} other keys changed their saved numbers`,
      'stored `rolls` (planned items and build slot crafts) are read by mod index, so they now apply to other mods; removed or re-keyed outcomes are builds.crafts and the user-data scan',
      details
    );
  }
  if (changed.length > 0) {
    return info(
      id,
      title,
      `${s(changed.length)} craft keys add other numbers (ranges, stats, steps or caps); stored rolls are clamped to the new ranges.`,
      details
    );
  }
  return ok(id, title, `The saved numbers of all ${s(after.size)} craft keys are unchanged.`);
}

// ---------------------------------------------------------------------------------------------------------------------
// Storage limits (stash.json save bits)

/** stash.json `stats[id]` = [save bits, save add, param bits]: one stat list holds −add … 2^bits − 1 − add. */
export function storageLimits(stash: Doc | null, itemtext: Doc | null): Map<string, string> {
  const map = new Map<string, string>();
  const stats = Array.isArray(stash?.stats) ? (stash.stats as unknown[]) : [];
  const names = Array.isArray(itemtext?.stats) ? (itemtext.stats as unknown[]) : [];
  stats.forEach((entry, index) => {
    if (!Array.isArray(entry)) return;
    const [bits, add] = entry as number[];
    const name = isRecord(names[index]) ? String(names[index].stat) : '';
    map.set(`${s(index)} ${name}`, `${s(-add)} to ${s(2 ** bits - 1 - add)}`);
  });
  return map;
}

export function plannerStorageCheck(
  head: { stash: Doc | null; itemtext: Doc | null },
  working: { stash: Doc | null; itemtext: Doc | null }
): Check {
  const id = 'planner.storage';
  const title = 'Item Planner: storage limits (save bits)';
  const before = storageLimits(head.stash, head.itemtext);
  const after = storageLimits(working.stash, working.itemtext);
  const lines: string[] = [];
  for (const [key, limit] of before) {
    const now = after.get(key);
    if (now !== undefined && now !== limit) lines.push(`${key}: ${limit} → ${now}`);
  }
  if (lines.length === 0) return ok(id, title, `The limits of all ${s(after.size)} stats are unchanged.`);
  return info(
    id,
    title,
    `${s(lines.length)} stats store another range: the planner holds summed stats at these limits (Enhanced Damage 500% at 3.3.04); re-pin plannerAddedUp.test.ts and the docs' numbers.`,
    capLines(lines)
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Bases and socket fillers

export interface PlannerBaseRules {
  /** plannerLegality.ts `isPlannerBase` */
  isPlannerBase: (base: Doc, types: readonly Doc[]) => boolean;
  /** plannerLegality.ts `baseQualities` */
  baseQualities: (base: Doc, types: readonly Doc[]) => readonly string[];
}

/** The counterparts an item of the base and quality turns into (bases.json `transforms` whose qualities hold it) */
function counterparts(base: Doc, quality: string): string[] {
  const transforms = Array.isArray(base.transforms) ? (base.transforms as unknown[]).filter(isRecord) : [];
  return transforms.filter((entry) => Array.isArray(entry.qualities) && entry.qualities.includes(quality)).map((entry) => String(entry.to));
}

/**
 * The transform qualities a review follows: a rare planned item stores its counterpart (`rolledAs`); a unique or set
 * glove, belt or boot in a build may be worn as another kind (the build shows a warning once its base lost that one)
 */
const TRANSFORM_QUALITIES = [
  { quality: 'rar', one: 'a rare one', effect: 'planned items rolled as it list a problem' },
  { quality: 'uni', one: 'a unique one', effect: 'unique items worn as that kind in builds show a warning' },
  { quality: 'set', one: 'a set one', effect: 'set items worn as that kind in builds show a warning' },
] as const;

/**
 * The planner bases at HEAD against the working data (with the planner's own rules): gone, no longer plannable, lost a
 * quality or a rare, unique or set counterpart (Ancient Scrolls 31-36), other socket caps or automod pool; socket fillers (itemtext.json
 * socketables) gone or with other stats.
 */
export function plannerBaseCheck(
  head: { bases: Doc | null; types: Doc | null; itemtext: Doc | null },
  working: { bases: Doc | null; types: Doc | null; itemtext: Doc | null },
  rules: PlannerBaseRules
): Check {
  const id = 'planner.bases';
  const title = 'Item Planner: bases and socket fillers';
  const plannable = (side: typeof head) => {
    const types = rows(side.types, 'types');
    const map = new Map<string, { base: Doc; qualities: string }>();
    for (const base of rows(side.bases, 'bases')) {
      if (!rules.isPlannerBase(base, types)) continue;
      map.set(String(base.code), { base, qualities: rules.baseQualities(base, types).join('+') });
    }
    return map;
  };
  const before = plannable(head);
  const after = plannable(working);
  const workingCodes = new Set(rows(working.bases, 'bases').map((base) => String(base.code)));
  const broken: string[] = [];
  const changed: string[] = [];
  for (const [code, { base, qualities }] of before) {
    const label = `${code} (${String(base.name)})`;
    const now = after.get(code);
    if (now === undefined) {
      broken.push(`${label}: ${workingCodes.has(code) ? 'no longer a planner base (kind or quality flags)' : 'gone from bases.json'}`);
      continue;
    }
    if (now.qualities !== qualities) broken.push(`${label}: qualities ${qualities} → ${now.qualities}`);
    // a transformed rare glove / belt / boot stores the counterpart its affixes rolled on (`rolledAs`); a unique or set
    // one in a build may be worn as another kind
    for (const { quality, one, effect } of TRANSFORM_QUALITIES) {
      const lost = counterparts(base, quality).filter((code) => !counterparts(now.base, quality).includes(code));
      const gained = counterparts(now.base, quality).filter((code) => !counterparts(base, quality).includes(code));
      if (lost.length > 0) broken.push(`${label}: ${one} no longer turns into ${lost.join(', ')} (Ancient Scrolls 31-36; ${effect})`);
      if (gained.length > 0) changed.push(`${label}: ${one} now also turns into ${gained.join(', ')}`);
    }
    for (const field of [
      'socketCaps',
      'gemSockets',
      'autoGroup',
      'automods',
      'type',
      'ancestors',
      'def',
      'dmg1',
      'dmg2',
      'reqLvl',
    ] as const) {
      if (json(base[field]) !== json(now.base[field])) changed.push(`${label}: ${field} ${json(base[field])} → ${json(now.base[field])}`);
    }
  }
  const added = [...after.keys()].filter((code) => !before.has(code));
  const fillers = (side: typeof head) => (isRecord(side.itemtext?.socketables) ? side.itemtext.socketables : {});
  const fillersBefore = fillers(head);
  const fillersAfter = fillers(working);
  for (const code of Object.keys(fillersBefore)) {
    if (!Object.hasOwn(fillersAfter, code))
      broken.push(`socket filler ${code}: gone (planned items show "No stats are known for the socket filler")`);
    else if (json(fillersBefore[code]) !== json(fillersAfter[code])) changed.push(`socket filler ${code}: other stats`);
  }
  const summary = `${s(before.size)} → ${s(after.size)} planner bases (${s(added.length)} new${added.length > 0 ? `: ${added.slice(0, 10).join(', ')}` : ''}); ${s(Object.keys(fillersBefore).length)} → ${s(Object.keys(fillersAfter).length)} socket fillers`;
  const details = [summary, ...capLines(broken, 25), ...capLines(changed, 25)];
  if (broken.length > 0) {
    return finding(
      id,
      title,
      `${s(broken.length)} planner bases or socket fillers are gone, no longer plannable or lost a quality`,
      `planned items on them in ${STORED_WHERE} render "not in the current game data", list a quality problem or lose the filler's stats; the scan reports gone base codes only`,
      details
    );
  }
  if (changed.length + added.length > 0) {
    return info(
      id,
      title,
      `No planner base or filler lost; ${s(changed.length)} changed (stored sockets above a new cap are listed as a problem, automod pools, numbers).`,
      details
    );
  }
  return ok(id, title, `Same ${s(after.size)} planner bases and ${s(Object.keys(fillersAfter).length)} socket fillers.`);
}

// ---------------------------------------------------------------------------------------------------------------------
// The perks the planner names (hard-coded rules)

/** Tree slug → perk slug → what the planner assumes (statName pinned in builds/utils/powerOverwhelming.ts for one). */
export const PLANNER_PERKS: readonly { tree: string; slug: string; statName?: string; rule: string }[] = [
  { tree: 'archaeologist', slug: 'power-overwhelming', statName: 'archaeology_13', rule: 'runewords in magic items' },
  { tree: 'blacksmith', slug: 'scribes-blessing', rule: 'one more affix on weapons and armour' },
  { tree: 'jeweler', slug: 'hidden-potential', rule: 'one more affix on rings and amulets' },
];

export function plannerPerksCheck(head: Doc | null, working: Doc | null): Check {
  const id = 'planner.perks';
  const title = 'Item Planner: Power Overwhelming and the extra-affix perks';
  const find = (doc: Doc | null, tree: string, slug: string): Doc | undefined => {
    const perks = rows(doc, 'trees').find((entry) => entry.slug === tree)?.perks;
    return (Array.isArray(perks) ? (perks as unknown[]).filter(isRecord) : []).find((entry) => entry.slug === slug);
  };
  const missing: string[] = [];
  const changed: string[] = [];
  for (const { tree, slug, statName, rule } of PLANNER_PERKS) {
    const now = find(working, tree, slug);
    const old = find(head, tree, slug);
    if (now === undefined) {
      missing.push(`${tree}/${slug}: gone (the planner assumes ${rule})`);
      continue;
    }
    if (statName !== undefined && now.statName !== statName)
      missing.push(`${tree}/${slug}: statName ${String(now.statName)}, the app pins ${statName}`);
    if (old !== undefined && (old.description !== now.description || old.title !== now.title))
      changed.push(`${tree}/${slug}: "${String(old.description)}" → "${String(now.description)}"`);
  }
  if (missing.length > 0) {
    return finding(
      id,
      title,
      `${s(missing.length)} perks the planner names are gone or moved`,
      'builds check Power Overwhelming by stat name (archaeology_13) and the crafter offers the extra affix by perk; a moved perk warns wrongly or offers a rule the game no longer has',
      [...missing, ...changed]
    );
  }
  if (changed.length > 0) {
    return info(
      id,
      title,
      `${s(changed.length)} perk texts changed: re-read them against the planner's rules (affix count, magic runewords).`,
      changed
    );
  }
  return ok(id, title, `The ${s(PLANNER_PERKS.length)} perks are where the planner expects them, texts unchanged.`);
}
