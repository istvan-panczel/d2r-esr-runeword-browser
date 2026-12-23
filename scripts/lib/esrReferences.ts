/**
 * ESR files outside the excel tables and the strings that the app reads or follows, and what depends on each: the
 * release diff marks them, the review lists the changed ones. Tables and strings need no entry (esr:diff marks the tables
 * the generators read; the bundle diffs show the effect).
 *
 * Kinds: `hand-kept` = the app keeps hand-written figures, rules or notes from the file that a change can make stale and
 * no bundle diff shows; `generated` = a generator reads it (the bundle diffs show the effect); `tested` = a test compares
 * the bundles with it; `runtime` = the app parses the live page (docs.lag watches those).
 */
import {
  CHAR_SHEET_FILES,
  SKILL_FACT_PLUGIN_FILES,
  ESR_ASCENDANCIES_FILE,
  ESR_BOSS_SET_UNIQUE_DROP_FILE,
  ESR_DESECRATED_ZONES_FILE,
  ESR_MODIFIER_CONFIGS,
  ESR_MODIFIER_PATCHES,
  ESR_SUPERIOR_AFFIXES_FILE,
  modifierConfigFile,
  modifierPatchFile,
  specializationConfigPath,
} from '../../src/features/game-data/build/esrSources.ts';
import { PERK_CONFIG_FILES, SPECIALIZATIONS_CONFIG_FILE } from '../../src/features/game-data/build/bundleSpecializations.ts';
import { MASTERY_PAGE_FILE } from '../../src/features/game-data/build/masteryPage.ts';
import { SKILL_INFO_PAGE_FILE } from '../../src/features/game-data/build/skillInfoPage.ts';
import { KILL_LEDGER_PAGE_FILE } from '../../src/features/game-data/build/killLedgerPage.ts';
import { SPECIAL_CRAFT_PAGE_FILE } from '../../src/features/game-data/build/specialCraftPage.ts';
import { VESSEL_PAGE_FILE } from '../../src/features/game-data/build/vesselPage.ts';
import { ITEM_NOTES_FILE } from '../../src/features/game-data/build/skillItemTexts.ts';
import { SPECIALIZATIONS_PAGE_FILE } from '../../src/features/game-data/build/specializationsPage.ts';

export type EsrReferenceKind = 'hand-kept' | 'generated' | 'tested' | 'runtime';

export interface EsrReference {
  /** Path in the clone (docs pages: the English copy at the docs/ root) */
  path: string;
  kind: EsrReferenceKind;
  /** What in the app follows the file */
  follows: string;
}

/** Sully's ESR Wiki Overlay as ESR ships it (since 3.3); its data files sit in d2rloader/plugins/esr-wiki-overlay/ */
export const ESR_WIKI_OVERLAY_DLL = 'd2rloader/plugins/d2rl-esr-wiki-overlay.dll';

const MODIFIER_PROSE = 'the prose and hard-coded numbers in content/modifiers/modifiers.md and open-questions.md that quote it';

/** What else a modifier config feeds, besides the modifiers.json facts */
const MODIFIER_CONFIG_ALSO: Readonly<Partial<Record<(typeof ESR_MODIFIER_CONFIGS)[number], string>>> = {
  'attack-rating':
    "; combat.json `curve` and `monsterCurve` (the Combat tab: `[curve]` for your attacks, `[defense_curve]` for monsters' attacks since ESR 3.4; build/bundleCombat.ts WORKED_EXAMPLES)",
  d2rloader:
    '; only `[d2rcore.game_rules]` is read (`running_block_percent` / `running_defense_percent` → `block.noRunPenalty`); its hit chance and dodge / avoid / evade limits repeat attack-rating.toml `[chance]` and dodge-avoid-evade-cap.toml and are compared by hand',
  'engine-improvements':
    '; charsheet.json `rules.resistFloor` (`resistance_floor`, the memory patch esr-resistance-floor-minus-1000.json before ESR 3.4; build/bundleCharSheet.ts stops when the key is missing)',
  'max-physical-resist':
    '; charsheet.json `rules.maxPhysicalResistStat` (the physical resist cap of My Character: 50 + the stat, at most 95)',
};

export const ESR_REFERENCES: readonly EsrReference[] = [
  // Hand-kept
  {
    path: 'docs/endgame_maps.htm',
    kind: 'hand-kept',
    follows:
      'src/features/campaign-map/data/mapBosses.ts: the `page` reward figures, the fight / damage / uber notes and the `abilities` names (with `minions`; two page typos fixed) of the All map bosses list (mapbosses.page compares the figures with the files)',
  },
  {
    path: MASTERY_PAGE_FILE,
    kind: 'hand-kept',
    follows:
      'build/bundleMasteries.ts GROUP_RULES, LOWER_CASE_MENTIONS and HIDDEN_MOD_LABELS, the specialisation list in bundleIntegrity.test.ts, and the masteries.json parts built/compared by build/masteryPage.ts (pageDiffs, pageRules, pageNotes; a changed page shows there). The rest of masteries.json comes from cubemain and the u24desc…u41desc strings',
  },
  {
    path: 'docs/Eastern Sun Resurrected Cube Recipes.html',
    kind: 'hand-kept',
    follows:
      'build/cube/cubeCatalog.ts CUBE_SECTIONS (section anchors; `notes` rewritten from the page footnotes) and FAMILY_NOTES on the Cube page',
  },
  {
    path: 'docs/Eastern Sun Resurrected Maps.html',
    kind: 'hand-kept',
    follows:
      "src/features/campaign-map/data/areas.ts and links.ts: the notes and links sourced 'official' and the special areas' `place` size / location lines (the page's words, typos fixed); build/bundleAreas.ts SUPERUNIQUE_LEVELS (the superunique standing alone in a level: Pindleskin in Dimensional Gate 121; `areas:` warnings when it stops fitting the tables)",
  },
  {
    path: 'docs/ascendancies.htm',
    kind: 'hand-kept',
    follows: 'parsed at runtime (Ascendancies page) and src/features/ascendancies/data/orbLocations.ts (hand-kept orb spots)',
  },
  ...ESR_MODIFIER_CONFIGS.map((name): EsrReference => ({
    path: modifierConfigFile(name),
    kind: 'hand-kept',
    follows: `modifiers.json facts (generated) and ${MODIFIER_PROSE}${MODIFIER_CONFIG_ALSO[name] ?? ''}`,
  })),
  {
    path: 'd2rloader/patches/no-run-penalties.json',
    kind: 'hand-kept',
    follows:
      'modifiers.json `block.noRunPenalty`: since ESR 3.4 the patch only keeps defense on the character screen and the fact is read from d2rloader.toml `[d2rcore.game_rules]` (`running_block_percent`, `running_defense_percent`); a patch that takes the penalties back means build/bundleModifiers.ts reads the wrong file',
  },
  ...ESR_MODIFIER_PATCHES.map((name): EsrReference => ({
    path: modifierPatchFile(name),
    kind: 'hand-kept',
    follows: `modifiers.json facts (generated) and ${MODIFIER_PROSE}`,
  })),
  {
    path: 'd2rloader/config/celestialrayone.op1-item-fix.toml',
    kind: 'hand-kept',
    follows: 'content/modifiers/modifiers.md summon-stats: the fact line on passive_summ_mastery_total (303, op 1 on 486)',
  },
  ...Object.values(SKILL_FACT_PLUGIN_FILES).map((path): EsrReference => ({
    path,
    kind: 'hand-kept',
    follows:
      'skilldetails.json facts (build/skillFacts.ts reads only the switches: `enabled`, cast-on-cast also `cast_trigger`). The rules are hand-coded there from the header comments (restrict 4, the weapons of weapon block, the casts that trigger "on Casting a Skill" procs: cast animation, not an aura, pays its cost) and quoted in docs/features/SKILLS.md "ESR\'s loader plugins": a reworded rule or a new key is a generator change for the owner',
  })),
  {
    path: ESR_WIKI_OVERLAY_DLL,
    kind: 'hand-kept',
    follows:
      "Sully's in-game ESR Wiki Overlay bundled with ESR (with d2rloader/plugins/esr-wiki-overlay/): the community tools card `wiki-overlay` (COMMUNITY_TOOLS in src/core/navigation/navConfig.ts). Report only: players get a newer in-game wiki; the card text is the owner's call",
  },
  {
    path: 'd2rloader/patches/umon-all-difficulties.json',
    kind: 'hand-kept',
    follows:
      'combat.json monster pools (build/bundleCombat.ts `members`: levels.txt `mon` in Normal, `nmon` in Nightmare and Hell, also for the Champion / Unique rows). The patch decides where champions and uniques come from: since ESR 3.4.01 the `mon` slot in Normal and the `umon` slot (= `nmon` in every slot) in Nightmare and Hell; at 3.4 `umon` in Normal too. A changed rule changes which monsters the Normal Champion / Unique rows should read (docs/features/CHARACTER-SAVE.md "Combat tab", Monster numbers 1): the pool rule is the owner\'s call',
  },
  // Generated
  {
    path: SKILL_INFO_PAGE_FILE,
    kind: 'generated',
    follows:
      'skilldetails.json infoPage / infoPageOrder / mercenaries (build/skillInfoPage.ts; NAME_ALIASES for renamed skills) and mercenaries.json (build/bundleMercenaries.ts, the Mercenaries table joined to hireling.txt)',
  },
  {
    path: ITEM_NOTES_FILE,
    kind: 'generated',
    follows: 'skilldetails.json itemText (build/skillItemTexts.ts ITEM_TEXT_NOTES: the notes column of the listed mythicals)',
  },
  {
    path: SPECIALIZATIONS_PAGE_FILE,
    kind: 'generated',
    follows:
      'specializations.json pageDiffs (the page compared with the files) and the tree summaries (build/specializationsPage.ts); the Specializations page shows both',
  },
  {
    path: SPECIAL_CRAFT_PAGE_FILE,
    kind: 'generated',
    follows:
      'enhance.json pageDiffs (the page compared with the files; build/specialCraftPage.ts, build/enhancePageDiffs.ts); the Enhance page lists (corruption, anointment, sanctification, Standard of Heroes) come from cubemain and show the differences',
  },
  {
    path: VESSEL_PAGE_FILE,
    kind: 'generated',
    follows:
      'enhance.json pageDiffs (the page compared with the files; build/vesselPage.ts, build/enhancePageDiffs.ts); the Enhance page Vessel of Souls tab comes from cubemain and shows the differences',
  },
  {
    path: KILL_LEDGER_PAGE_FILE,
    kind: 'generated',
    follows: 'killledger.json pageDiffs (the page compared with the files; build/killLedgerPage.ts); the Kill Ledger page shows them',
  },
  ...[SPECIALIZATIONS_CONFIG_FILE, ...PERK_CONFIG_FILES].map((file): EsrReference => ({
    path: specializationConfigPath(file),
    kind: 'generated',
    follows: 'specializations.json rules / perk order / perk `plugin` settings (build/bundleSpecializations.ts); the Specializations page',
  })),
  {
    path: ESR_SUPERIOR_AFFIXES_FILE,
    kind: 'generated',
    follows: 'bases.json superior / superiorRows / superiorPools (weights by qualityitems.txt row number)',
  },
  {
    path: ESR_BOSS_SET_UNIQUE_DROP_FILE,
    kind: 'generated',
    follows: 'sources.json and areas.json mapBosses `setDrop` (the unique the last boss of a set drops)',
  },
  {
    path: ESR_DESECRATED_ZONES_FILE,
    kind: 'generated',
    follows: 'terrorzones.json (every slot of the schedule; schedule.test.ts holds dated in-game slots)',
  },
  ...Object.values(CHAR_SHEET_FILES).map((path): EsrReference => ({
    path,
    kind: 'generated',
    follows:
      'charsheet.json rules (build/bundleCharSheet.ts: Runic Insight, charm dedup, inventory charms, the resist cap formula, asserted at generation) and the computed character sheet',
  })),
  {
    path: ESR_ASCENDANCIES_FILE,
    kind: 'generated',
    follows:
      'charsheet.json ascendancies (build/bundleCharSheet.ts: the saved stats, the window order the save indexes, each tier as saved stats, class skill properties, the Lich King bonus, the old stone conversion keys; asserted at generation) and the skills it keeps (the tier 3 / 4 auras); My Character applies the unlocked tiers. Also killledger.json bosses and window (`[[kill_credit]]` / `kill_credit_frames`, build/bundleKillLedger.ts): the Kill Ledger page and the map boss panel',
  },
  // Tested
  {
    path: 'docs/quality_affixes.htm',
    kind: 'tested',
    follows: 'bundleIntegrity.test.ts checks every superior row (weight, item types, text) against it',
  },
  { path: 'docs/sets.htm', kind: 'tested', follows: 'bundleIntegrity.test.ts checks sets.json against it' },
  { path: 'docs/weapons.htm', kind: 'tested', follows: 'bundleIntegrity.test.ts checks the base names against it' },
  { path: 'docs/armors.htm', kind: 'tested', follows: 'bundleIntegrity.test.ts checks the base names against it' },
  // Parsed at runtime
  ...[
    'runewords.htm',
    'gemwords.htm',
    'gems.htm',
    'unique_weapons.htm',
    'unique_armors.htm',
    'unique_others.htm',
    'unique_mythicals.htm',
  ].map((page): EsrReference => ({ path: `docs/${page}`, kind: 'runtime', follows: 'parsed at runtime by the app (data-sync)' })),
];

const BY_PATH = new Map(ESR_REFERENCES.map((reference) => [reference.path, reference]));

/** The reference for a clone path; locale copies of a docs page (`docs/deDE/…`) have none. */
export function esrReferenceFor(path: string): EsrReference | undefined {
  return BY_PATH.get(path);
}

/** The file name a document citing the file would use (`celestialrayone.bleed.toml`, `endgame_maps.htm`). */
export function citedName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}
