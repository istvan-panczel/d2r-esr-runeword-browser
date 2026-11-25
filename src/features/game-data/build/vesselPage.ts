/**
 * ESR's official Vessel of Souls page (docs/vessel_of_souls.htm in the clone, the same file as
 * https://easternsunresurrected.com/vessel_of_souls.htm) → the page's side of enhance.json `pageDiffs`.
 *
 * The page has an intro table, then one table per tier and one for the completion. A tier table starts with a
 * one-cell row "Tier N / Each tier N recipe consumes 350 souls per use … maximum of two times"; each recipe row is
 * "Vessel of Souls / 2x Heart / Brain / …" | "Same Item / bonus lines / -700 Souls / (Only works once)". The completion
 * table starts with "Completion / … 1 out of 8 mythical weapon bases …"; its rows are "Vessel of Souls / three
 * Blemished gems" | "Mythical <weapon> / All Applied Bonuses / +(50 to 75) Tinkering Points". The generator only
 * compares these with the game files; nothing from the page is shown.
 */
import { cellParagraphs } from './skillInfoPage.ts';
import { pageTables } from './specialCraftPage.ts';

/** Path of the page inside the ESR clone */
export const VESSEL_PAGE_FILE = 'docs/vessel_of_souls.htm';

export interface VesselPageMaterial {
  name: string;
  qty: number;
}

export interface VesselPageRecipe {
  materials: VesselPageMaterial[];
  /** Bonus lines (without "Same Item", the soul line, "(Only works once)" and footnotes) */
  lines: string[];
  /** "-700 Souls" on the row; undefined: the tier's cost */
  soulCost?: number;
  /** "(Only works once)" */
  once: boolean;
  /** The tier 4 Orb of Anointment row ("Stores Weapon Anointment Bonus*") */
  storesAnointment: boolean;
}

export interface VesselPageTier {
  tier: number;
  /** "Each tier 1 recipe consumes 350 souls per use"; undefined when the header names no cost (tier 4) */
  soulCost?: number;
  /** "You can apply any specific recipe a maximum of two times"; undefined when the header names no cap */
  maxTimes?: number;
  recipes: VesselPageRecipe[];
}

export interface VesselPageTransform {
  materials: VesselPageMaterial[];
  /** "Mythical Razor Axe" */
  output: string;
  /** Bonus lines after "All Applied Bonuses" ("+(50 to 75) Tinkering Points") */
  lines: string[];
}

export interface VesselPage {
  /** "The vessel spawns with 2000 souls"; undefined when the sentence is missing */
  startSouls?: number;
  tiers: VesselPageTier[];
  /** "transform the amulet in 1 out of 8 mythical weapon bases"; undefined when the sentence is missing */
  completionBases?: number;
  transforms: VesselPageTransform[];
  /** Problems with the page itself (no tiers, a row that cannot be read) */
  warnings: string[];
}

const VESSEL_LINE = /^vessel of souls$/i;
const SOUL_LINE = /^-(\d+) souls?$/i;
const ONCE_LINE = /^\(only works once\)$/i;
const WORD_NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5 };

/** "2x Heart" → Heart ×2; a material listed twice ("Quill / Quill") is one entry with the summed count */
function materials(lines: readonly string[]): VesselPageMaterial[] {
  const byName = new Map<string, VesselPageMaterial>();
  for (const line of lines) {
    const match = /^(\d+)x\s+(.+)$/i.exec(line);
    const entry = match === null ? { name: line, qty: 1 } : { name: match[2], qty: Number(match[1]) };
    const known = byName.get(entry.name.toLowerCase());
    if (known === undefined) byName.set(entry.name.toLowerCase(), entry);
    else known.qty += entry.qty;
  }
  return [...byName.values()];
}

function readRecipe(left: readonly string[], right: readonly string[]): VesselPageRecipe {
  const inputs = materials(left.filter((line) => !VESSEL_LINE.test(line) && !/^\(with \d+ souls? remaining\)$/i.test(line)));
  let soulCost: number | undefined;
  let once = false;
  let storesAnointment = false;
  const lines: string[] = [];
  for (const line of right) {
    const soul = SOUL_LINE.exec(line);
    if (soul !== null) soulCost = Number(soul[1]);
    else if (ONCE_LINE.test(line)) once = true;
    else if (/^stores .*anointment/i.test(line)) storesAnointment = true;
    else if (line !== 'Same Item' && !line.startsWith('*')) lines.push(line);
  }
  return { materials: inputs, lines, ...(soulCost === undefined ? {} : { soulCost }), once, storesAnointment };
}

export function parseVesselPage(html: string): VesselPage {
  const warnings: string[] = [];
  const tiers: VesselPageTier[] = [];
  const transforms: VesselPageTransform[] = [];
  let completionBases: number | undefined;
  for (const rows of pageTables(html)) {
    const header = rows.at(0);
    const heading = header?.length === 1 ? (header[0] ?? []) : [];
    const headingText = heading.join(' ');
    const tierMatch = /^Tier (\d+)$/i.exec(heading.at(0) ?? '');
    const body = rows.slice(1).filter((cells) => cells.length === 2);
    if (tierMatch !== null) {
      const cost = /consumes (\d+) souls per use/i.exec(headingText);
      const cap = /maximum of (\w+) times/i.exec(headingText);
      const maxTimes = cap === null ? undefined : (WORD_NUMBERS[cap[1].toLowerCase()] ?? (Number(cap[1]) || undefined));
      tiers.push({
        tier: Number(tierMatch[1]),
        ...(cost === null ? {} : { soulCost: Number(cost[1]) }),
        ...(maxTimes === undefined ? {} : { maxTimes }),
        recipes: body.map(([left = [], right = []]) => readRecipe(left, right)),
      });
    } else if (/^Completion$/i.test(heading.at(0) ?? '')) {
      const bases = /\b1 out of (\d+) mythical weapon bases/i.exec(headingText);
      if (bases !== null) completionBases = Number(bases[1]);
      for (const [left = [], right = []] of body) {
        const [output = '', ...rest] = right;
        transforms.push({
          materials: materials(left.filter((line) => !VESSEL_LINE.test(line))),
          output,
          lines: rest.filter((line) => !/^all applied bonuses$/i.test(line)),
        });
      }
    }
  }
  if (tiers.length === 0) warnings.push(`${VESSEL_PAGE_FILE}: no tier tables found`);
  if (transforms.length === 0) warnings.push(`${VESSEL_PAGE_FILE}: no completion rows found`);
  const start = /spawns with (\d+) souls/i.exec(cellParagraphs(html).join(' '));
  return {
    ...(start === null ? {} : { startSouls: Number(start[1]) }),
    tiers,
    ...(completionBases === undefined ? {} : { completionBases }),
    transforms,
    warnings,
  };
}
