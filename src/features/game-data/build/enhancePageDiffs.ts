/**
 * enhance.json `pageDiffs`: the official Special Crafting Outcomes and Vessel of Souls pages compared with the bundle
 * built from the files (the files win). Only what the parsers can pin down is compared:
 *
 * - Bonus rows by their numbers (wording differs between the page and our stat renderer, the numbers count). The
 *   corruption "Attacker Takes Damage … (Based on Character Level)" line is left out: the page prints the raw
 *   cubemain parameter, our renderer the per-level value.
 * - Corruption, anointment and sanctification lists are compared as sets per slot / pool / item: rows match on their
 *   numbers, and the rows left over are the differences. One leftover on each side is the same row read differently
 *   (the diff names it); more leftovers are listed together, without a row.
 * - Standard of Heroes by charm name, Vessel recipes by tier and materials, transforms by the weapon's name (Blemished
 *   gem names with a page typo, "Amethist", are matched to the one file name at most two letters away).
 * - The corruption rates and the Vessel's start souls, tier costs and limits, the number of completion bases, and
 *   whether the page names the sanctification perk at all.
 *
 * A page row that matches nothing is a warning, never a difference.
 */
import type { EnhanceBundle, EnhancePageDiff, MaterialEnhanceTab } from '../engine/schema.ts';
import {
  anointmentRowKey,
  corruptionRowKey,
  sanctificationRowKey,
  standardRowKey,
  vesselRecipeRowKey,
  vesselTransformRowKey,
} from '../engine/enhanceRows.ts';
import type { SpecialCraftPage, SpecialCraftPageRow } from './specialCraftPage.ts';
import type { VesselPage, VesselPageMaterial } from './vesselPage.ts';

type Warn = (message: string) => void;

/** The page prints the raw thorns/lvl parameter (80), our renderer the per-level value (10): not compared */
const PER_LEVEL_THORNS = /attacker takes damage .*based on character level/i;

/**
 * The distinct numbers of some lines, sorted: what a row is compared on. Distinct, because the page and our renderer
 * split lines differently ("+1% to All Maximum Resists" is one line here, five on the page, each with the 1).
 */
export function numberKey(lines: readonly string[]): string {
  const numbers = lines
    .filter((line) => !PER_LEVEL_THORNS.test(line))
    .flatMap((line) => [...line.matchAll(/\d+(?:\.\d+)?/g)].map((match) => Number(match[0])));
  return [...new Set(numbers)].sort((a, b) => a - b).join(',');
}

const normalise = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();
const shown = (lines: readonly string[]) => lines.filter((line) => !PER_LEVEL_THORNS.test(line)).join(', ');
const materialText = (material: { name: string; qty: number }) =>
  material.qty > 1 ? `${String(material.qty)}× ${material.name}` : material.name;
const materialsText = (materials: readonly { name: string; qty: number }[]) => materials.map(materialText).join(' + ');

interface FileRow {
  lines: string[];
  /** Other line sets the row also matches (corruption quality variants) */
  alternatives?: string[][];
  row: string;
  label: string;
}

/**
 * Rows of one list matched on their numbers. Leftovers are differences: one on each side is the same row read
 * differently; otherwise each side's leftovers are listed together.
 */
function compareRowSets(
  subject: string,
  tab: MaterialEnhanceTab,
  files: readonly FileRow[],
  page: readonly SpecialCraftPageRow[],
  add: (diff: EnhancePageDiff) => void
) {
  const left = [...files];
  const pageLeft: SpecialCraftPageRow[] = [];
  for (const row of page) {
    const key = numberKey(row.lines);
    const index = left.findIndex((file) => [file.lines, ...(file.alternatives ?? [])].some((lines) => numberKey(lines) === key));
    if (index === -1) pageLeft.push(row);
    else left.splice(index, 1);
  }
  const onlyFile = left.length === 1 ? left.at(0) : undefined;
  const onlyPage = pageLeft.length === 1 ? pageLeft.at(0) : undefined;
  if (onlyFile !== undefined && onlyPage !== undefined) {
    add({ subject: `${subject} ${onlyFile.label}`, files: shown(onlyFile.lines), page: shown(onlyPage.lines), tab, row: onlyFile.row });
  } else if (left.length > 0 || pageLeft.length > 0) {
    const list = (rows: readonly { lines: readonly string[] }[]) =>
      rows.length === 0 ? 'none' : rows.map((row) => shown(row.lines)).join('; ');
    add({ subject: `${subject} not on both`, files: list(left), page: list(pageLeft), tab });
  }
}

/** "Unique/Set/Crafted/Rare/Magic/Normal Weapon" → "weapon"; "Unique Charm" stays */
const pageSlotName = (item: string) => normalise(item.replace(/^[A-Za-z]+(?:\/[A-Za-z]+)+\s+/, ''));

/** Group page rows by their first input */
function byItem(rows: readonly SpecialCraftPageRow[], nameOf: (item: string) => string): Map<string, SpecialCraftPageRow[]> {
  const groups = new Map<string, SpecialCraftPageRow[]>();
  for (const row of rows) {
    const name = nameOf(row.inputs.at(0) ?? '');
    groups.set(name, [...(groups.get(name) ?? []), row]);
  }
  return groups;
}

export function compareSpecialCraftPage(page: SpecialCraftPage, bundle: EnhanceBundle, warn: Warn): EnhancePageDiff[] {
  const diffs: EnhancePageDiff[] = [];
  const add = (diff: EnhancePageDiff) => diffs.push(diff);
  const percent = (rate: number) => `${String(Math.round(rate * 1000) / 10)}%`;

  // --- corruption: rates, then the outcomes per slot ---
  for (const slot of bundle.corruptionSlots) {
    const charm = slot.slot === 'charm';
    const success = charm ? page.charmSuccessPercent : page.successPercent;
    // The page rounds (66% for 2/3): a difference is a whole point or more
    if (success !== undefined && Math.abs(slot.successRate * 100 - success) >= 1)
      add({
        subject: `${slot.label} corruption success rate`,
        files: percent(slot.successRate),
        page: `${String(success)}%`,
        tab: 'corruption',
      });
    if (!charm && page.brickPercent !== undefined && Math.abs(slot.brick.rate * 100 - page.brickPercent) >= 1)
      add({
        subject: `${slot.label} corruption brick rate`,
        files: percent(slot.brick.rate),
        page: `${String(page.brickPercent)}%`,
        tab: 'corruption',
      });
  }
  const corruption = byItem(page.sections.corruption, pageSlotName);
  for (const slot of bundle.corruptionSlots) {
    const rows = corruption.get(normalise(slot.label));
    if (rows === undefined) {
      warn(`docs/special_crafting_outcomes.htm: no corruption rows for ${slot.label}`);
      continue;
    }
    corruption.delete(normalise(slot.label));
    const files = bundle.corruptionOutcomes
      .filter((outcome) => outcome.slot === slot.slot)
      .map((outcome) => ({
        lines: outcome.lines,
        // The page writes a quality variant into the row ("(+(25 to 35)% on Low Quality/Normal/Superior items)") or not
        alternatives: [
          ...(outcome.variants ?? []).map((variant) => variant.lines),
          ...(outcome.variants === undefined ? [] : [[...outcome.lines, ...outcome.variants.flatMap((variant) => variant.lines)]]),
        ],
        row: corruptionRowKey(slot.slot, outcome.roll),
        label: `roll ${String(outcome.roll)}`,
      }));
    compareRowSets(`${slot.label} corruption`, 'corruption', files, rows, add);
  }
  for (const name of corruption.keys()) warn(`docs/special_crafting_outcomes.htm: corruption rows for "${name}" match no slot`);

  // --- anointment: the unique charm pool (the equipment row only says "Random highest tier suffix") ---
  const charmRows = page.sections.anointment.filter((row) => normalise(row.inputs.at(0) ?? '') === 'unique charm');
  const charmOutcomes = bundle.anointmentOutcomes.filter((outcome) => outcome.pool === 'charm');
  if (charmRows.length === 0) warn('docs/special_crafting_outcomes.htm: no unique charm anointment rows');
  else
    compareRowSets(
      'Unique Charm anointment',
      'anointment',
      charmOutcomes.map((outcome) => ({
        lines: outcome.lines,
        row: anointmentRowKey('charm', outcome.roll),
        label: `roll ${String(outcome.roll)}`,
      })),
      charmRows,
      add
    );

  // --- sanctification: one block per item ("Any Amulet"), each the same outcomes as the files' pool ---
  const { sanctification } = bundle;
  const items = [sanctification.item, ...(sanctification.perkItems?.items ?? [])];
  const blocks = byItem(page.sections.sanctification, (item) => normalise(item.replace(/^Any\s+/i, '')));
  for (const item of items) {
    const rows = blocks.get(normalise(item.name));
    if (rows === undefined) {
      warn(`docs/special_crafting_outcomes.htm: no sanctification rows for ${item.name}`);
      continue;
    }
    blocks.delete(normalise(item.name));
    const files = bundle.sanctificationOutcomes.map((outcome) => ({
      lines: outcome.lines,
      row: sanctificationRowKey(outcome.roll),
      label: `roll ${String(outcome.roll)}`,
    }));
    compareRowSets(`${item.name} sanctification`, 'sanctification', files, rows, add);
  }
  for (const name of blocks.keys()) warn(`docs/special_crafting_outcomes.htm: sanctification rows for "${name}" match no item`);
  const perkItems = sanctification.perkItems;
  if (perkItems !== undefined && !normalise(page.text).includes(normalise(perkItems.perk.title))) {
    add({
      subject: `${perkItems.items.map((item) => item.name).join(' and ')} sanctification`,
      files: `needs the ${perkItems.perk.tree} perk ${perkItems.perk.title}`,
      page: 'names no perk',
      tab: 'sanctification',
    });
  }

  // --- Standard of Heroes: by charm name ---
  const outcomes = new Map(bundle.standardOfHeroesOutcomes.map((outcome) => [normalise(outcome.charm.name), outcome]));
  for (const row of page.sections.standardOfHeroes) {
    const name = row.inputs.at(0) ?? '';
    const outcome = outcomes.get(normalise(name));
    if (outcome === undefined) {
      warn(`docs/special_crafting_outcomes.htm: Standard of Heroes row "${name}" matches no charm`);
      continue;
    }
    outcomes.delete(normalise(name));
    if (numberKey(outcome.lines) !== numberKey(row.lines))
      add({
        subject: `Standard of Heroes on ${outcome.charm.name}`,
        files: shown(outcome.lines),
        page: shown(row.lines),
        tab: 'standard',
        row: standardRowKey(outcome.charm.code),
      });
  }
  for (const outcome of outcomes.values()) warn(`docs/special_crafting_outcomes.htm: no Standard of Heroes row for ${outcome.charm.name}`);
  return diffs;
}

// --- Vessel of Souls ------------------------------------------------------------------------------------------------

const materialKey = (materials: readonly { name: string; qty: number }[]) =>
  materials
    .map((material) => `${normalise(material.name)}*${String(material.qty)}`)
    .sort()
    .join('+');

/** Letters to change, add or drop to turn `a` into `b` */
function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current.push(Math.min((previous[j] ?? 0) + 1, (current[j - 1] ?? 0) + 1, (previous[j - 1] ?? 0) + cost));
    }
    previous = current;
  }
  return previous[b.length] ?? 0;
}

/** A page name → the file name it is (the same, or the one name at most two letters away); null when unsure */
export function resolveName(name: string, candidates: readonly string[]): string | null {
  const exact = candidates.find((candidate) => normalise(candidate) === normalise(name));
  if (exact !== undefined) return exact;
  const near = candidates.filter((candidate) => editDistance(normalise(candidate), normalise(name)) <= 2);
  return near.length === 1 ? (near[0] ?? null) : null;
}

export function compareVesselPage(page: VesselPage, bundle: EnhanceBundle, warn: Warn): EnhancePageDiff[] {
  const diffs: EnhancePageDiff[] = [];
  const add = (subject: string, files: string, pageValue: string, row?: string) =>
    diffs.push({ subject, files, page: pageValue, tab: 'vessel', ...(row === undefined ? {} : { row }) });
  const { vessel } = bundle;
  if (page.startSouls !== undefined && page.startSouls !== vessel.startSouls)
    add('Vessel start souls', String(vessel.startSouls), String(page.startSouls));

  for (const pageTier of page.tiers) {
    const recipes = bundle.vesselRecipes.filter((recipe) => recipe.tier === pageTier.tier);
    if (recipes.length === 0) {
      warn(`docs/vessel_of_souls.htm: tier ${String(pageTier.tier)} matches no tier in the files`);
      continue;
    }
    const byMaterials = new Map(recipes.map((recipe) => [materialKey(recipe.materials), recipe]));
    for (const pageRecipe of pageTier.recipes) {
      const key = materialKey(pageRecipe.materials);
      const recipe = byMaterials.get(key);
      if (recipe === undefined) {
        warn(`docs/vessel_of_souls.htm: tier ${String(pageTier.tier)} row "${materialsText(pageRecipe.materials)}" matches no recipe`);
        continue;
      }
      byMaterials.delete(key);
      const where = `Vessel tier ${String(recipe.tier)}: ${materialsText(recipe.materials)}`;
      const row = vesselRecipeRowKey(recipe);
      const cost = pageRecipe.soulCost ?? pageTier.soulCost;
      if (cost !== undefined && cost !== recipe.soulCost) add(`${where} soul cost`, String(recipe.soulCost), String(cost), row);
      if (pageRecipe.storesAnointment !== (recipe.storesAnointment === true))
        add(
          `${where} anointment`,
          recipe.storesAnointment === true ? 'stores an anointment' : 'no',
          pageRecipe.storesAnointment ? 'stores an anointment' : 'no',
          row
        );
      else if (!pageRecipe.storesAnointment && numberKey(recipe.lines) !== numberKey(pageRecipe.lines))
        add(`${where} bonus`, shown(recipe.lines), shown(pageRecipe.lines), row);
      // A limit the page states and the files do not have (the files' limits are their `void` cap rows)
      const limit = pageRecipe.once ? 1 : pageTier.maxTimes;
      if (limit !== undefined && limit !== recipe.maxTimes)
        add(
          `${where} limit`,
          recipe.maxTimes === undefined ? 'no limit row' : `max ${String(recipe.maxTimes)}×`,
          `max ${String(limit)}×${pageRecipe.once ? '' : ` (every tier ${String(pageTier.tier)} recipe)`}`,
          row
        );
    }
    for (const recipe of byMaterials.values())
      warn(`docs/vessel_of_souls.htm: no tier ${String(recipe.tier)} row for "${materialsText(recipe.materials)}"`);
  }

  // --- completion ---
  const transforms = bundle.vesselTransforms;
  if (page.completionBases !== undefined && page.completionBases !== transforms.length)
    add('Vessel completion: number of mythical weapon bases', String(transforms.length), String(page.completionBases));
  const gemNames = [...new Set(transforms.flatMap((transform) => transform.materials.map((material) => material.name)))];
  const byOutput = new Map(transforms.map((transform) => [normalise(transform.output.name), transform]));
  for (const pageTransform of page.transforms) {
    const transform = byOutput.get(normalise(pageTransform.output));
    if (transform === undefined) {
      warn(`docs/vessel_of_souls.htm: completion row "${pageTransform.output}" matches no transform`);
      continue;
    }
    byOutput.delete(normalise(pageTransform.output));
    const where = `Vessel completion: ${transform.output.name}`;
    const row = vesselTransformRowKey(transform.output.code);
    const resolved = pageTransform.materials.map((material): VesselPageMaterial | null => {
      const name = resolveName(material.name, gemNames);
      return name === null ? null : { name, qty: material.qty };
    });
    if (resolved.some((material) => material === null))
      warn(`${where}: page materials "${materialsText(pageTransform.materials)}" not all known gems, not compared`);
    else if (materialKey(resolved.flatMap((material) => material ?? [])) !== materialKey(transform.materials))
      add(`${where} materials`, materialsText(transform.materials), materialsText(pageTransform.materials), row);
    const tinkering =
      transform.tinkering === undefined
        ? []
        : [`+(${String(transform.tinkering.min)} to ${String(transform.tinkering.max)}) tinkering points`];
    if (numberKey(tinkering) !== numberKey(pageTransform.lines))
      add(`${where} bonus`, tinkering.join(', ') || 'none', shown(pageTransform.lines) || 'none', row);
  }
  for (const transform of byOutput.values()) warn(`docs/vessel_of_souls.htm: no completion row for ${transform.output.name}`);
  return diffs;
}
