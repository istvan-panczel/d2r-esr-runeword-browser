import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ESR_HD_SPECIALIZATION_SPRITES_DIR,
  PERK_CONFIG_FILES,
  SPECIALIZATIONS_CONFIG_FILE,
  type SpecializationsSources,
} from './bundleSpecializations.ts';
import { MASTERY_PAGE_FILE } from './masteryPage.ts';
import { SKILL_INFO_PAGE_FILE } from './skillInfoPage.ts';
import { ITEM_NOTES_FILE } from './skillItemTexts.ts';
import { KILL_LEDGER_PAGE_FILE } from './killLedgerPage.ts';
import { SPECIAL_CRAFT_PAGE_FILE } from './specialCraftPage.ts';
import { VESSEL_PAGE_FILE } from './vesselPage.ts';
import { SPECIALIZATIONS_PAGE_FILE } from './specializationsPage.ts';
import type { StringsFile } from './strings.ts';

/** Paths inside an Eastern_Sun_Resurrected clone. `excel/base/` is a byte-identical duplicate and is ignored. */
export const ESR_EXCEL_DIR = 'Eastern_Sun_Resurrected.mpq/data/global/excel';
export const ESR_STRINGS_DIR = 'Eastern_Sun_Resurrected.mpq/data/local/lng/strings';
/** The legacy-graphics string tables: skillcalc.json's fallback for a skill text missing from ESR_STRINGS_DIR */
export const ESR_LEGACY_STRINGS_DIR = 'Eastern_Sun_Resurrected.mpq/data/local/lng/strings-legacy';
export const ESR_METADATA_FILE = 'd2rloader/metadata.json';
/** D2RLoader plugin config naming uniques dropped by boss sets (Hellfire Torch, …); optional */
export const ESR_BOSS_SET_UNIQUE_DROP_FILE = 'd2rloader/config/celestialrayone.boss-set-unique-drop.toml';
/** D2RLoader plugin config with the superior affix weights and rules (bases.json `superior`); optional */
export const ESR_SUPERIOR_AFFIXES_FILE = 'd2rloader/config/celestialrayone.superior-affixes.toml';
/** D2RLoader plugin config of the Alchemist perks that need engine code (elixirs.json); optional */
export const ESR_ALCHEMY_FILE = 'd2rloader/config/celestialrayone.alchemy.toml';
/** D2RLoader plugin config of the ascendancy panel and the boss kill credit (killledger.json, charsheet.json); optional */
export const ESR_ASCENDANCIES_FILE = 'd2rloader/config/celestialrayone.ascendancies.toml';
/** The offline terror zone rotation (terrorzones.json) */
export const ESR_DESECRATED_ZONES_FILE = 'Eastern_Sun_Resurrected.mpq/data/hd/global/excel/desecratedzones.json';
/**
 * D2RLoader configs the modifiers bundle reads its ESR facts from (crushing blow per target, caps, curves …): the
 * `celestialrayone.<name>.toml` plugin configs, and `d2rloader` for the loader's own d2rloader.toml (its
 * `[d2rcore.game_rules]`: the running penalties since ESR 3.4)
 */
export const ESR_MODIFIER_CONFIGS = [
  'attack-rating',
  'bleed',
  'cast-rate-cap',
  'critical-strike-damage',
  'crossbow-charges',
  'crushing-blow',
  'd2rloader',
  'dodge-avoid-evade-cap',
  // resistance_floor (a memory patch before ESR 3.4)
  'engine-improvements',
  'enhanced-damage-fix',
  'extra-curses',
  'item-quantity',
  'jeweler',
  'magic-find-soft-tail',
  'max-physical-resist',
  'poison-immunity',
  'soft-hit-removal',
  'summon-resist-cap',
  'weapon-block-rules',
] as const;
export type EsrModifierConfig = (typeof ESR_MODIFIER_CONFIGS)[number];
/** D2RLoader memory patches the modifiers bundle reads (pet damage vs prime evils) */
export const ESR_MODIFIER_PATCHES = ['pet-damage-vs-prime-evil'] as const;
export type EsrModifierPatch = (typeof ESR_MODIFIER_PATCHES)[number];
/**
 * Loader configs / patches charsheet.json reads (besides the modifier ones: dodge-avoid-evade-cap, engine-improvements
 * for the resistance floor, max-physical-resist)
 */
export const CHAR_SHEET_FILES = {
  archaeology: 'd2rloader/config/celestialrayone.archaeology.toml',
  charmDedup: 'd2rloader/config/celestialrayone.charm-dedup.toml',
  charmInventory: 'd2rloader/config/charm-inv.toml',
  resistFloorDisplay: 'd2rloader/patches/esr-resistance-floor-minus-1000-player-display.json',
} as const;
/**
 * Loader configs that change what skills.txt columns mean, read by the skill facts (build/skillFacts.ts): restrict 4
 * and the item procs' ItemUseRestrict, the weapons of weapon block, which casts fire "on Casting a Skill" procs
 */
export const SKILL_FACT_PLUGIN_FILES = {
  restrictStateBlock: 'd2rloader/config/celestialrayone.restrict-state-block.toml',
  weaponBlockRules: 'd2rloader/config/celestialrayone.weapon-block-rules.toml',
  castOnCast: 'd2rloader/config/celestialrayone.cast-on-cast.toml',
} as const;
export type SkillFactPlugin = keyof typeof SKILL_FACT_PLUGIN_FILES;
export const modifierConfigFile = (name: EsrModifierConfig) =>
  name === 'd2rloader' ? 'd2rloader/config/d2rloader.toml' : `d2rloader/config/celestialrayone.${name}.toml`;
export const modifierPatchFile = (name: EsrModifierPatch) => `d2rloader/patches/${name}.json`;

export const TABLES = [
  'itemtypes',
  'weapons',
  'armor',
  'misc',
  'charstats',
  'runes',
  // Phase 3: affixes + stat renderer
  'magicprefix',
  'magicsuffix',
  'automagic',
  'properties',
  'itemstatcost',
  'propertygroups',
  'skills',
  'skilldesc',
  'monstats',
  'montype',
  // sources.json
  'uniqueitems',
  'setitems',
  'cubemain',
  'treasureclassex',
  'superuniques',
  'gamble',
  // mercenaries.json
  'hireling',
  // sets.json
  'sets',
  // lootfilter.json (levels: also areas.json and the cube's level names)
  'levels',
  'sounds',
  'gems',
  // skills.json
  'experience',
  // skillcalc.json (skill formulas reading missiles: descmissile, miss('m'.rang))
  'missiles',
  // stash.json (the stash page grid)
  'inventory',
  // terrorzones.json (the names the game's terror zone display uses)
  'levelgroups',
  // modifiers.json (difficulty penalties, leech divisors; superior affixes); bases.json superior
  'difficultylevels',
  'qualityitems',
  // elixirs.json (the shrine names of the Serendipity perk)
  'shrines',
  // killledger.json (the death skills that record a boss kill)
  'monprop',
  // combat.json (monster defense / attack rating by level, champion and unique bonuses)
  'monlvl',
  'monumod',
  // charsheet.json (states.txt `transform`: the shape-shift skills)
  'states',
] as const;
export type EsrTableName = (typeof TABLES)[number];

/** Raw text of everything the generator reads from the clone. */
export interface EsrSources {
  esrVersion: string;
  tables: Record<EsrTableName, string>;
  strings: StringsFile[];
  /** strings-legacy/*.json (empty when the folder is missing) */
  legacyStrings: StringsFile[];
  /** Launcher plugin configs (raw text; null when the file is missing) */
  plugins: { bossSetUniqueDrop: string | null; superiorAffixes: string | null; alchemy: string | null; ascendancies: string | null };
  /** SKILL_FACT_PLUGIN_FILES (raw text; null when the file is missing) */
  skillFactPlugins: Record<SkillFactPlugin, string | null>;
  /** Plugin configs and memory patches of modifiers.json by name (raw text; null when the file is missing) */
  modifierConfigs: Record<EsrModifierConfig, string | null>;
  modifierPatches: Record<EsrModifierPatch, string | null>;
  /** Raw desecratedzones.json (the terror zone rotation) */
  desecratedZones: string;
  /** Raw docs/skill_information.htm (the official mercenary and oskill page); null when the file is missing */
  skillInfoPage: string | null;
  /** Raw docs/weapon_mastery.html (the official weapon mastery page); null when the file is missing */
  masteryPage: string | null;
  /** Raw docs/unique_mythicals.htm (the item notes skilldetails.json `itemText` quotes); null when the file is missing */
  itemNotesPage: string | null;
  /** specializations.json: the plugin configs, the official page and the icon sheet names */
  specializations: SpecializationsSources;
  /** Raw docs/kill_ledger.htm (killledger.json `pageDiffs`); null when the file is missing */
  killLedgerPage: string | null;
  /** Raw docs/special_crafting_outcomes.htm and docs/vessel_of_souls.htm (enhance.json `pageDiffs`); null when missing */
  specialCraftPage: string | null;
  vesselPage: string | null;
  /** charsheet.json: the loader plugin configs / patches it reads (raw text; null when the file is missing) */
  charSheet: { archaeology: string | null; charmDedup: string | null; charmInventory: string | null; resistFloorDisplay: string | null };
}

/** Launcher config path of a specialisation plugin config file name */
export const specializationConfigPath = (file: string) => `d2rloader/config/${file}`;

/** `metadata.modVersion` of the clone's d2rloader metadata (the ESR version). */
export function readModVersion(esrDir: string): string {
  const parsed: unknown = JSON.parse(readFileSync(join(esrDir, ESR_METADATA_FILE), 'utf8').replace(/^\uFEFF/, ''));
  const metadata = typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>).metadata : undefined;
  const version = typeof metadata === 'object' && metadata !== null ? (metadata as Record<string, unknown>).modVersion : undefined;
  if (typeof version !== 'string' || version === '') throw new Error(`${ESR_METADATA_FILE}: metadata.modVersion missing`);
  return version;
}

/** The clone's string table files (`*.json` under ESR_STRINGS_DIR, or another folder), sorted by name. */
export function readStringFiles(esrDir: string, dir: string = ESR_STRINGS_DIR): StringsFile[] {
  const stringsDir = join(esrDir, dir);
  return readdirSync(stringsDir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => ({ name, text: readFileSync(join(stringsDir, name), 'utf8') }));
}

export function readEsrSources(esrDir: string): EsrSources {
  const excelDir = join(esrDir, ESR_EXCEL_DIR);
  const tables = {} as Record<EsrTableName, string>;
  for (const name of TABLES) tables[name] = readFileSync(join(excelDir, `${name}.txt`), 'utf8');

  const strings = readStringFiles(esrDir);
  const legacyStrings = existsSync(join(esrDir, ESR_LEGACY_STRINGS_DIR)) ? readStringFiles(esrDir, ESR_LEGACY_STRINGS_DIR) : [];

  const pluginFile = join(esrDir, ESR_BOSS_SET_UNIQUE_DROP_FILE);
  const bossSetUniqueDrop = existsSync(pluginFile) ? readFileSync(pluginFile, 'utf8') : null;

  const desecratedZones = readFileSync(join(esrDir, ESR_DESECRATED_ZONES_FILE), 'utf8');

  const optional = (path: string) => (existsSync(join(esrDir, path)) ? readFileSync(join(esrDir, path), 'utf8') : null);
  const modifierConfigs = Object.fromEntries(ESR_MODIFIER_CONFIGS.map((name) => [name, optional(modifierConfigFile(name))])) as Record<
    EsrModifierConfig,
    string | null
  >;
  const modifierPatches = Object.fromEntries(ESR_MODIFIER_PATCHES.map((name) => [name, optional(modifierPatchFile(name))])) as Record<
    EsrModifierPatch,
    string | null
  >;

  const skillInfoFile = join(esrDir, SKILL_INFO_PAGE_FILE);
  const skillInfoPage = existsSync(skillInfoFile) ? readFileSync(skillInfoFile, 'utf8') : null;

  const spritesDir = join(esrDir, ESR_HD_SPECIALIZATION_SPRITES_DIR);
  const specializations: SpecializationsSources = {
    config: optional(specializationConfigPath(SPECIALIZATIONS_CONFIG_FILE)),
    perkConfigs: PERK_CONFIG_FILES.map((file) => ({ file, text: optional(specializationConfigPath(file)) })),
    page: optional(SPECIALIZATIONS_PAGE_FILE),
    sheets: existsSync(spritesDir) ? readdirSync(spritesDir).sort() : [],
  };

  return {
    esrVersion: readModVersion(esrDir),
    tables,
    strings,
    legacyStrings,
    plugins: {
      bossSetUniqueDrop,
      superiorAffixes: optional(ESR_SUPERIOR_AFFIXES_FILE),
      alchemy: optional(ESR_ALCHEMY_FILE),
      ascendancies: optional(ESR_ASCENDANCIES_FILE),
    },
    skillFactPlugins: {
      restrictStateBlock: optional(SKILL_FACT_PLUGIN_FILES.restrictStateBlock),
      weaponBlockRules: optional(SKILL_FACT_PLUGIN_FILES.weaponBlockRules),
      castOnCast: optional(SKILL_FACT_PLUGIN_FILES.castOnCast),
    },
    modifierConfigs,
    modifierPatches,
    desecratedZones,
    skillInfoPage,
    masteryPage: optional(MASTERY_PAGE_FILE),
    itemNotesPage: optional(ITEM_NOTES_FILE),
    specializations,
    killLedgerPage: optional(KILL_LEDGER_PAGE_FILE),
    specialCraftPage: optional(SPECIAL_CRAFT_PAGE_FILE),
    vesselPage: optional(VESSEL_PAGE_FILE),
    charSheet: {
      archaeology: optional(CHAR_SHEET_FILES.archaeology),
      charmDedup: optional(CHAR_SHEET_FILES.charmDedup),
      charmInventory: optional(CHAR_SHEET_FILES.charmInventory),
      resistFloorDisplay: optional(CHAR_SHEET_FILES.resistFloorDisplay),
    },
  };
}
