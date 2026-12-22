import { describe, it, expect } from 'vitest';
import { createHash } from 'crypto';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { EXTRA_FAMILIES } from './build/cube/cubeCatalog.ts';
import { CUBE_FAMILIES } from './build/cube/cubeFamilies.ts';
import { readEsrSources } from './build/esrSources.ts';
import { REMOVED_LEVELS } from './build/bundleAreas.ts';
import { generateBundles } from './build/generateBundles.ts';
import { COLORMAP_FILES, TINT_COLORS, untintedFile } from './build/itemTint.ts';
import { serializeBundle } from './build/writeBundle.ts';
import {
  defaultContext,
  evaluateSkill,
  indexSkillCalc,
  maxSynergyPoints,
  skillTable,
  synergyInputs,
  type SkillCalcOptions,
} from './engine/skillCalc/index.ts';
import { formulaSkillKey } from '../loot-filter/engine/formula.ts';
import { anointmentRowKey, vesselRecipeRowKey, vesselTransformRowKey } from './engine/enhanceRows.ts';
import { stackingCraftStats } from './engine/stackingCraft.ts';
import { decodeSkillLevelLayer, decodeTabLayer, MAX_STAT_PARAM, statLayerKind } from './engine/statLayers.ts';
import { readSuperiorAffixes, superiorRollsFor, superiorRollsForBase } from './engine/superiorAffixes.ts';
import {
  CLASS_CODES,
  GAME_DATA_SCHEMA,
  type AffixesBundle,
  type AreasBundle,
  type BaseItem,
  type BasesBundle,
  type CharSheetBundle,
  type CombatBundle,
  type CraftingBundle,
  type CraftingSlot,
  type SavedStatsOfMod,
  type StackingCraftStep,
  type CubeBundle,
  type EnhanceBundle,
  type GameDataManifest,
  type IconsBundle,
  type KillLedgerBundle,
  type ItemTextBundle,
  type LootFilterDataBundle,
  type MasteriesBundle,
  type MaterialsBundle,
  type MercenariesBundle,
  type ModifiersBundle,
  type SetsBundle,
  type SkillCalcBundle,
  type SkillDetailsBundle,
  type SkillNotesBundle,
  type SkillQuestionsBundle,
  type SkillsBundle,
  type SourcesBundle,
  type SpecializationsBundle,
  type StashBundle,
  type StashNamesBundle,
  type TerrorZonesBundle,
  type TiersBundle,
  type TxtRunewordsBundle,
  type TypesBundle,
} from './engine/schema.ts';
import { stripHtmlTags } from '@/lib/html';

const OUTPUT_DIR = resolve(__dirname, '../../../public/game-data');
const ESR_DIR = resolve(__dirname, '../../../', process.env.ESR_SOURCE_DIR ?? '../Eastern_Sun_Resurrected');

function readText(name: string): string {
  return readFileSync(resolve(OUTPUT_DIR, `${name}.json`), 'utf-8');
}

const manifest = JSON.parse(readText('manifest')) as GameDataManifest;
const typesText = readText('types');
const basesText = readText('bases');
const runewordsText = readText('runewords');
const affixesText = readText('affixes');
const sourcesText = readText('sources');
const lootfilterText = readText('lootfilter');
const enhanceText = readText('enhance');
const cubeText = readText('cube');
const materialsText = readText('materials');
const setsText = readText('sets');
const skillsText = readText('skills');
const skillDetailsText = readText('skilldetails');
const skillCalcText = readText('skillcalc');
const skillNotesText = readText('skillnotes');
const skillQuestionsText = readText('skillquestions');
const craftingText = readText('crafting');
const tiersText = readText('tiers');
const areasText = readText('areas');
const stashText = readText('stash');
const stashNamesText = readText('stashnames');
const itemTextText = readText('itemtext');
const terrorZonesText = readText('terrorzones');
const modifiersText = readText('modifiers');
const masteriesText = readText('masteries');
const specializationsText = readText('specializations');
const mercenariesText = readText('mercenaries');
const killLedgerText = readText('killledger');
const elixirsText = readText('elixirs');
const combatText = readText('combat');
const charSheetText = readText('charsheet');
const { types, classes: typeClasses } = JSON.parse(typesText) as TypesBundle;
const classCodes = typeClasses.map((cls) => cls.code);
const basesBundle = JSON.parse(basesText) as BasesBundle;
const { bases, automods: baseAutomods = [] } = basesBundle;
const { runewords } = JSON.parse(runewordsText) as TxtRunewordsBundle;
const { affixes } = JSON.parse(affixesText) as AffixesBundle;
const { items: sourceItems } = JSON.parse(sourcesText) as SourcesBundle;
const lootfilter = JSON.parse(lootfilterText) as LootFilterDataBundle;
const enhance = JSON.parse(enhanceText) as EnhanceBundle;
const cube = JSON.parse(cubeText) as CubeBundle;
const materials = JSON.parse(materialsText) as MaterialsBundle;
const { sets } = JSON.parse(setsText) as SetsBundle;
const skills = JSON.parse(skillsText) as SkillsBundle;
const skillDetails = JSON.parse(skillDetailsText) as SkillDetailsBundle;
const skillCalc = JSON.parse(skillCalcText) as SkillCalcBundle;
const skillNotes = JSON.parse(skillNotesText) as SkillNotesBundle;
const crafting = JSON.parse(craftingText) as CraftingBundle;
const { codes: tierCodes } = JSON.parse(tiersText) as TiersBundle;
const { areas } = JSON.parse(areasText) as AreasBundle;
const stash = JSON.parse(stashText) as StashBundle;
const stashNames = JSON.parse(stashNamesText) as StashNamesBundle;
const itemText = JSON.parse(itemTextText) as ItemTextBundle;
const terrorZones = JSON.parse(terrorZonesText) as TerrorZonesBundle;
const modifiers = JSON.parse(modifiersText) as ModifiersBundle;
const masteries = JSON.parse(masteriesText) as MasteriesBundle;
const specializations = JSON.parse(specializationsText) as SpecializationsBundle;
const mercenaries = JSON.parse(mercenariesText) as MercenariesBundle;
const killLedger = JSON.parse(killLedgerText) as KillLedgerBundle;

describe('committed game-data bundles', () => {
  it('match the app schema', () => {
    expect(manifest.schema).toBe(GAME_DATA_SCHEMA);
  });

  it('match the manifest hashes and sizes', () => {
    for (const [name, text] of [
      ['types', typesText],
      ['bases', basesText],
      ['runewords', runewordsText],
      ['affixes', affixesText],
      ['sources', sourcesText],
      ['lootfilter', lootfilterText],
      ['enhance', enhanceText],
      ['cube', cubeText],
      ['materials', materialsText],
      ['sets', setsText],
      ['skills', skillsText],
      ['skilldetails', skillDetailsText],
      ['skillcalc', skillCalcText],
      ['skillnotes', skillNotesText],
      ['skillquestions', skillQuestionsText],
      ['crafting', craftingText],
      ['tiers', tiersText],
      ['areas', areasText],
      ['stash', stashText],
      ['stashnames', stashNamesText],
      ['itemtext', itemTextText],
      ['terrorzones', terrorZonesText],
      ['modifiers', modifiersText],
      ['masteries', masteriesText],
      ['specializations', specializationsText],
      ['mercenaries', mercenariesText],
      ['killledger', killLedgerText],
      ['elixirs', elixirsText],
      ['combat', combatText],
      ['charsheet', charSheetText],
    ] as const) {
      expect(manifest.files[name]?.hash).toBe(createHash('sha256').update(text, 'utf8').digest('hex'));
      expect(manifest.files[name]?.bytes).toBe(Buffer.byteLength(text, 'utf8'));
    }
  });

  it('list icons.json in the manifest, keyed by known base codes, unique names and set item names, with every image file present', () => {
    const iconsText = readText('icons');
    expect(manifest.files.icons?.hash).toBe(createHash('sha256').update(iconsText, 'utf8').digest('hex'));
    const icons = JSON.parse(iconsText) as IconsBundle;
    expect(icons.esrVersion).toBe(manifest.esrVersion);
    expect(Object.keys(icons)).toEqual(['esrVersion', 'esrTag', 'vanilla', 'bases', 'uniques', 'sets', 'misc', 'quest', 'items', 'types']);
    expect(manifest.counts.itemIcons).toBe(Object.keys(icons.bases).length);
    expect(manifest.counts.uniqueIcons).toBe(Object.keys(icons.uniques).length);
    expect(manifest.counts.setIcons).toBe(Object.keys(icons.sets).length);
    expect(manifest.counts.miscIcons).toBe(Object.keys(icons.misc).length);
    expect(manifest.counts.questIcons).toBe(Object.keys(icons.quest).length);
    expect(manifest.counts.itemCodeIcons).toBe(Object.keys(icons.items).length);
    expect(manifest.counts.typeIcons).toBe(Object.keys(icons.types).length);
    // With the vanilla art as the second source almost every item has an icon (ESR 3.2.24: all of them)
    expect(Object.keys(icons.bases).length).toBeGreaterThan(640);
    expect(Object.keys(icons.uniques).length).toBeGreaterThan(1100);
    expect(Object.keys(icons.sets).length).toBeGreaterThan(260);
    // Socket fillers (gems, runes, crystals; ESR 3.2.24: 177 names, Ko Rune keyed per code)
    expect(Object.keys(icons.misc).length).toBeGreaterThan(170);
    // Quest items, portal keys, organs and map items by code (ESR 3.2.24: 77), every areas.json map item among them
    expect(Object.keys(icons.quest).length).toBeGreaterThan(70);
    for (const code of [
      'vip',
      'msf',
      'hst',
      'qf1',
      'qf2',
      'qey',
      'qhr',
      'qbr',
      'g33',
      'hfh',
      'hdm',
      'box',
      'bbb',
      'bks',
      'mss',
      'ice',
      'leg',
      'pk1',
    ])
      expect(icons.quest[code], code).toBeDefined();
    for (const area of areas) if (area.mapItem !== undefined) expect(icons.quest[area.mapItem], area.mapItem).toBeDefined();

    // Every other item by code (ESR 3.2.24: 1,472 of 1,579 codes), not repeating a base or quest code; the "(6 Pack)"
    // rows share the single item's file, and a gem / rune's code shares its name entry's file
    expect(Object.keys(icons.items).length).toBeGreaterThan(1400);
    for (const code of Object.keys(icons.items))
      expect(Object.hasOwn(icons.bases, code) || Object.hasOwn(icons.quest, code), code).toBe(false);
    expect(icons.items['6hrt']?.file).toBe(icons.items.hrt?.file);
    expect(icons.items['6ppp']?.file).toBe(icons.items.ppp?.file);
    expect(icons.items.gsw?.file).toBe(icons.misc.Diamond?.file);
    // Item types: shared art or a representative (Ring, Perfect Gem); none for the broad equipment types
    expect(icons.types.ring?.file).toBe(icons.bases.rin?.file);
    expect(icons.types.gem5?.file).toBe(icons.misc['Perfect Diamond']?.file);
    expect(icons.types.weap).toBeUndefined();
    expect(icons.types.armo).toBeUndefined();

    // Vanilla provenance: the Steam build's root hash, the extraction date and the files made from vanilla sprites
    const vanilla = icons.vanilla;
    expect(vanilla?.rootHash).toMatch(/^[0-9a-f]{32}$/);
    expect(vanilla?.extractedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const vanillaFiles = vanilla?.files ?? [];
    expect(vanillaFiles.length).toBeGreaterThan(100);
    expect(vanillaFiles).toEqual([...new Set(vanillaFiles)].sort());
    for (const file of vanillaFiles) expect(existsSync(resolve(OUTPUT_DIR, 'icons', file)), file).toBe(true);
    expect(manifest.counts.vanillaIconFiles).toBe(vanillaFiles.length);
    const entries = [icons.bases, icons.uniques, icons.sets, icons.misc, icons.quest, icons.items, icons.types].flatMap((section) =>
      Object.values(section)
    );
    // A vanilla file is used directly or through a recoloured variant made from it
    const usedFiles = new Set(entries.map((icon) => untintedFile(icon.file)));
    for (const file of vanillaFiles) expect(usedFiles.has(file), file).toBe(true);
    expect(manifest.counts.vanillaIcons).toBe(entries.filter((icon) => vanillaFiles.includes(untintedFile(icon.file))).length);

    // Inventory colour transforms: only unique / set entries, file named after the untinted file, map and colour
    expect(
      [icons.bases, icons.misc, icons.quest, icons.items, icons.types]
        .flatMap((section) => Object.values(section))
        .some((icon) => icon.tint !== undefined)
    ).toBe(false);
    const tinted = [icons.uniques, icons.sets].flatMap((section) => Object.values(section)).filter((icon) => icon.tint !== undefined);
    for (const icon of tinted) {
      const tint = icon.tint ?? { map: '', color: '' };
      // A variant byte-identical to another colour's shares that file (lgrn / dgrn on the Large Charm art)
      expect(icon.file).toMatch(new RegExp(`^${untintedFile(icon.file).replace(/\.webp$/, '')}__${tint.map}-[a-z]{4}\\.webp$`));
      expect(COLORMAP_FILES as readonly string[]).toContain(tint.map);
      expect(TINT_COLORS as readonly string[]).toContain(tint.color);
      expect(existsSync(resolve(OUTPUT_DIR, 'icons', untintedFile(icon.file))), icon.file).toBe(true);
    }
    // ESR 3.2.24: 869 recoloured entries (668 uniques, 201 set items), 692 files
    expect(tinted.length).toBeGreaterThan(800);
    expect(manifest.counts.tintedIcons).toBe(tinted.length);
    expect(manifest.counts.tintedIconFiles).toBe(new Set(tinted.map((icon) => icon.file)).size);
    expect(icons.sets["Alaziel's Grip"]?.tint).toEqual({ map: 'invgreybrown', color: 'cred' });
    expect(icons.sets["Alaziel's Protector"]?.tint).toBeUndefined();

    // No duplicate art: byte-identical images share one file (duplicateImageAliases)
    const iconFiles = readdirSync(resolve(OUTPUT_DIR, 'icons')).filter((name) => name.endsWith('.webp'));
    const byHash = new Map<string, string>();
    for (const name of iconFiles) {
      const hash = createHash('sha256')
        .update(readFileSync(resolve(OUTPUT_DIR, 'icons', name)))
        .digest('hex');
      expect(byHash.get(hash), `${name} has the same bytes as ${byHash.get(hash) ?? ''}`).toBeUndefined();
      byHash.set(hash, name);
    }

    const itemCodes = new Set(lootfilter.items.map((item) => item.code));
    for (const [section, known] of [
      ['items', itemCodes],
      ['types', new Set(types.map((type) => type.code))],
    ] as const) {
      for (const [key, icon] of Object.entries(icons[section])) {
        expect(known.has(key), `${section}: ${key}`).toBe(true);
        expect(existsSync(resolve(OUTPUT_DIR, 'icons', icon.file)), icon.file).toBe(true);
      }
    }

    const codes = new Set(bases.map((base) => base.code));
    const uniqueNames = new Set(lootfilter.uniques.map((unique) => unique.name));
    const setItemNames = new Set(lootfilter.sets.map((item) => item.name));
    // Misc keys: a misc item name, or `name#code` with a code of that name
    const miscNames = new Set(lootfilter.items.filter((item) => item.kind === 'misc').map((item) => item.name));
    const miscKeys = new Set([
      ...miscNames,
      ...lootfilter.items.filter((item) => item.kind === 'misc').map((item) => `${item.name}#${item.code}`),
    ]);
    for (const name of ['El Rune', 'Chipped Amethyst', 'Perfect Skull', 'Chipped Shadow Quartz', 'Moon Rune', 'Fu Rune']) {
      expect(Object.hasOwn(icons.misc, name), name).toBe(true);
    }
    expect(Object.hasOwn(icons.misc, 'Ko Rune')).toBe(false);
    expect(icons.misc['Ko Rune#r19']?.file).not.toBe(icons.misc['Ko Rune#r68']?.file);
    for (const [section, known] of [
      ['bases', codes],
      ['uniques', uniqueNames],
      ['sets', setItemNames],
      ['misc', miscKeys],
    ] as const) {
      for (const [key, icon] of Object.entries(icons[section])) {
        expect(known.has(key), `${section}: ${key}`).toBe(true);
        expect(icon.file).toMatch(/^[a-z0-9_-]+\.webp$/);
        expect(Math.max(icon.w, icon.h)).toBeLessThanOrEqual(128);
        expect(Math.min(icon.w, icon.h)).toBeGreaterThan(0);
        expect(existsSync(resolve(OUTPUT_DIR, 'icons', icon.file)), icon.file).toBe(true);
      }
    }
    // Every set item the Sets page shows is a setitems.txt row, so it can be looked up by its name
    for (const item of sets.flatMap((set) => set.items)) expect(setItemNames.has(item.name), item.name).toBe(true);
  });

  it('contain the player-facing weapons and armors', () => {
    expect(bases.filter((base) => base.kind === 'weapon')).toHaveLength(369);
    expect(bases.filter((base) => base.kind === 'armor')).toHaveLength(255);
    expect(bases.filter((base) => base.kind === 'misc')).toHaveLength(31);
    expect(manifest.counts.bases).toBe(bases.length);
  });

  it('drop exact duplicate bases (cx2 copies cm2; cx1 and cx3 differ since ESR 3.3.02)', () => {
    expect(manifest.counts.duplicateBases).toBe(1);
    expect(bases.some((base) => base.code === 'cx2')).toBe(false);
    for (const code of ['cx1', 'cx3']) expect(bases.some((base) => base.code === code)).toBe(true);
    // ESR 3.3.02 gave the charm bases of unique charms a gem socket, for the Perfect Form perk
    expect(bases.find((base) => base.code === 'cm1')?.gemSockets).toBe(1);
    expect(bases.some((base) => base.code === 'c11')).toBe(true);
  });

  it('name mythical accessories after the name column and keep string conflicts out of the manifest', () => {
    for (const code of ['mam', 'mrn', 'mjw']) expect(bases.find((base) => base.code === code)?.name).toMatch(/^Mythical /);
    expect(manifest.warnings.some((warning) => warning.startsWith('string '))).toBe(false);
    expect(manifest.counts.stringConflicts).toBeGreaterThan(0);
  });

  it('have unique base and type codes', () => {
    expect(new Set(bases.map((base) => base.code)).size).toBe(bases.length);
    expect(new Set(types.map((type) => type.code)).size).toBe(types.length);
  });

  it('only reference existing item types', () => {
    const codes = new Set(types.map((type) => type.code));
    for (const type of types) {
      for (const code of [...type.parents, ...type.ancestors]) expect(codes, `${type.code} → ${code}`).toContain(code);
    }
    for (const base of bases) {
      for (const code of [base.type, base.type2, ...base.ancestors]) {
        if (code !== null) expect(codes, `${base.code} → ${code}`).toContain(code);
      }
    }
  });

  it('carry automod lines that match affixes.json and staffmods on class items', () => {
    const automagicText = new Map(affixes.filter((affix) => affix.kind === 'a').map((affix) => [affix.id, affix.text]));
    const automodIds = new Set(baseAutomods.map((automod) => automod.id));
    for (const automod of baseAutomods) expect(automod.text, `automod ${String(automod.id)}`).toEqual(automagicText.get(automod.id));
    for (const base of bases) {
      for (const id of base.automods ?? []) expect(automodIds, `${base.code} → automod ${String(id)}`).toContain(id);
      if (base.automods !== undefined) expect(base.autoGroup, base.code).not.toBeNull();
    }
    expect(manifest.counts.baseAutomods).toBe(baseAutomods.length);
    const eagleOrb = bases.find((base) => base.code === 'ob1');
    expect(eagleOrb?.staffMods).toBe('sor');
    expect(eagleOrb?.automods?.length).toBeGreaterThan(1);
    expect(bases.find((base) => base.code === 'hax')?.range).toBeGreaterThan(0);
  });

  it('carry the superior affix rows, weights and pools (ESR 3.3)', () => {
    const superior = readSuperiorAffixes(basesBundle);
    expect(superior).not.toBeNull();
    if (superior === null) return;
    expect(superior.enabled).toBe(true);
    // ESR 3.3 moved the weights into the qualityitems.txt frequency column (the toml's weights table is gone)
    expect(superior.weightSource).toBe('frequency');
    expect(superior.defaultWeight).toBe(0);
    expect(superior.firstFourRowBases).toBeUndefined();
    expect(superior.rows.map((row) => row.row)).toEqual(superior.rows.map((_, index) => index));
    // ESR 3.3: 83 → 150 rows ("added more quality affixes")
    expect(superior.rows).toHaveLength(150);
    expect(manifest.counts.superiorRows).toBe(150);
    expect(superior.rows.every((row) => row.weight > 0)).toBe(true);
    // Every ESR row uses itype / etype; the stock item-class columns are blank
    expect(superior.rows.every((row) => row.itypes.length > 0 && row.columns.length === 0)).toBe(true);
    expect(superior.pools.map((pool) => [pool.label, pool.rows.length, pool.total])).toEqual([
      ['Weapon (other types)', 37, 5362],
      ['Wand', 39, 5005],
      ['Staff', 40, 5010],
      ['Bow', 40, 5517],
      ['Crossbow', 43, 5520],
      ['Claw', 38, 5367],
      ['Orb', 34, 4785],
      ['Druid Club', 34, 4930],
      ['Necromancer Dagger', 35, 4945],
      ['Helm', 52, 7242],
      ['Armor', 53, 7075],
      ['Any Shield', 53, 6576],
      ['Gloves', 55, 6922],
      ['Boots', 50, 6721],
      ['Belt', 49, 6716],
    ]);
    for (const pool of superior.pools) {
      expect(pool.total, pool.label).toBe(pool.rows.reduce((sum, row) => sum + (superior.rows[row]?.weight ?? 0), 0));
    }
    // Every weapon and armor base is in exactly one pool, and its own rows are the pool's (Arrows / Bolts roll nothing)
    const gear = bases.filter((base) => base.kind !== 'misc');
    expect(superior.pools.reduce((sum, pool) => sum + pool.bases, 0)).toBe(gear.length - 2);
    const poolRows = new Map(superior.pools.flatMap((pool) => pool.types.map((code) => [code, pool.rows.join(',')])));
    for (const base of gear) {
      const rows = superiorRollsForBase(superior, base).rolls.map((roll) => roll.row.row);
      expect(rows.join(','), base.code).toBe(poolRows.get(base.type) ?? '');
    }
    // The rare rows players chase (qualityitems.txt frequency): +1 to All Skills (row 29, 5), max resists (28, 5),
    // -enemy resists (37, 125); the Stag Bow (am1) rolls the Bow pool since 3.3
    const chance = (code: string, row: number) => {
      const base = bases.find((entry) => entry.code === code);
      return base === undefined ? undefined : superiorRollsForBase(superior, base).rolls.find((roll) => roll.row.row === row)?.chance;
    };
    expect(superior.rows[29]?.text).toEqual(['+1 to All Skills']);
    expect(chance('9ss', 29)).toBeCloseTo(5 / 5362);
    expect(chance('xui', 29)).toBeCloseTo(5 / 7075);
    expect(chance('xui', 28)).toBeCloseTo(5 / 7075);
    expect(chance('9ss', 37)).toBeCloseTo(125 / 5362);
    expect(chance('am1', 29)).toBeCloseTo(5 / 5517);
    expect(chance('ob1', 29)).toBeCloseTo(5 / 4785);
    expect(chance('ci0', 28)).toBeUndefined();
  });

  it('list mutual glove / belt / boot counterparts of one tier and level (Ancient Scrolls 31-36)', () => {
    const byCode = new Map(bases.map((base) => [base.code, base]));
    const kind = (code: string) => ['glov', 'belt', 'boot'].find((type) => byCode.get(code)?.ancestors.includes(type));
    const withTransforms = bases.filter((base) => base.transforms !== undefined);
    // 18 tiers of gloves, belts and boots (5 normal, 5 exceptional, 5 elite, and the Guards / Crystal Boots / Wraps)
    expect(withTransforms).toHaveLength(54);
    for (const base of withTransforms) {
      const counterparts = base.transforms ?? [];
      expect(counterparts.map((entry) => kind(entry.to)).sort(), base.code).toEqual(
        ['glov', 'belt', 'boot'].filter((type) => type !== kind(base.code)).sort()
      );
      for (const { to, qualities } of counterparts) {
        const other = byCode.get(to);
        expect(other?.transforms?.find((entry) => entry.to === base.code)?.qualities, `${base.code} ${to}`).toEqual(qualities);
        expect([other?.qlvl, other?.tier, other?.magicLvl], `${base.code} ${to}`).toEqual([base.qlvl, base.tier, base.magicLvl]);
        // rare, set, crafted and unique items; no magic or white rows
        expect(qualities, `${base.code} ${to}`).toEqual(['uni', 'set', 'rar', 'crf']);
      }
    }
    expect(byCode.get('msb')?.transforms?.map((entry) => entry.to)).toEqual(['irg', 'dbt']);
  });

  it('only reference family codes that exist among the bases or are reported as warnings', () => {
    const codes = new Set(bases.map((base) => base.code));
    const missing = bases.flatMap((base) => base.family.filter((code) => code !== '' && !codes.has(code)));
    for (const code of missing)
      expect(
        manifest.warnings.some((warning) => warning.includes(`"${code}"`)),
        code
      ).toBe(true);
  });

  // ESR 3.3: runes.txt +72 rows (Gold Scarab, Shinigami, Moonlight, Tourbillion, Dragon Master, Storm Earth and Fire:
  // "kanji runewords could not be made with certain jewels")
  it('contain every runes.txt Runeword* key with its rows (391 keys / 521 rows in ESR 3.3)', () => {
    expect(runewords).toHaveLength(391);
    expect(runewords.flatMap((runeword) => runeword.rows)).toHaveLength(521);
    expect(manifest.counts.runewords).toBe(runewords.length);
    expect(manifest.counts.runewordRows).toBe(521);
    const codes = new Set(types.map((type) => type.code));
    for (const runeword of runewords) {
      for (const row of runeword.rows) {
        for (const code of [...row.itypes, ...row.etypes]) expect(codes, `${runeword.key} → ${code}`).toContain(code);
        expect(row.sockets).toBe(row.ingredients.length + row.jewels);
      }
    }
  });

  it('contain the spawnable affixes with rendered text and known item types', () => {
    expect(manifest.counts.affixes).toBe(affixes.length);
    expect(affixes.length).toBeGreaterThan(2000);
    expect(new Set(affixes.map((affix) => `${affix.kind}${String(affix.id)}`)).size).toBe(affixes.length);
    // ESR 3.2.22 added magicprefix rows p910/p911/p918 (+Warlock Skills on grimoires and knives) that also list the item type
    // "voib", which itemtypes.txt does not define (the Voidblade type is "wswd"). The generator warns about it; the bundle
    // keeps the row as written so the typo shows up here once upstream fixes it.
    const codes = new Set([...types.map((type) => type.code), 'voib']);
    for (const affix of affixes) {
      for (const code of [...affix.itypes, ...affix.etypes]) expect(codes, `${affix.kind}${String(affix.id)} → ${code}`).toContain(code);
    }
    expect(affixes.filter((affix) => affix.text.length > 0).length / affixes.length).toBeGreaterThan(0.95);
    expect(affixes.flatMap((affix) => affix.text).some((line) => /%[+di0-9s]|undefined|NaN/.test(line))).toBe(false);
    expect(runewords.flatMap((rw) => rw.rows).filter((row) => row.text.length > 0).length).toBeGreaterThan(400);
  });

  it('give every affix text, every mod saved-stat ranges or text, and the names itemtext.json stores at id + 1', () => {
    // rows without text (ESR's nameless `randomize` suffix s1466, the empty dummy prefix p9) are left out
    expect(affixes.filter((affix) => affix.text.length === 0)).toEqual([]);
    // Pinned at 2 (ESR 3.3.04: s1466, p9). When it changes, check the generator log for the new rows
    // (bundleAffixes.ts `droppedNoText`): a row that renders no text because a property is new or unmapped is a
    // renderer gap (fix the mod rendering, the affix would be missing from the planner and the Affixes page); only a
    // genuinely empty ESR row (no mods, or only `randomize`) is fine to drop, then update the count.
    expect(
      manifest.counts.affixesNoTextDropped,
      'affix rows dropped for rendering no text changed: check that each is an empty ESR row, not an unmapped property'
    ).toBe(2);
    const mods = affixes.flatMap((affix) => affix.mods.map((mod) => ({ at: `${affix.kind}${String(affix.id)} ${mod.prop}`, mod })));
    expect(mods.filter(({ mod }) => (mod.stats === undefined) === (mod.text === undefined)).map(({ at }) => at)).toEqual([]);
    // a ranged entry rolls the mod's own range; every saved stat is one a save can hold (itemtext.json has its display)
    expect(
      mods
        .filter(({ mod }) => (mod.stats ?? []).some(([, , min, max]) => min < max && (min !== mod.min || max !== mod.max)))
        .map(({ at }) => at)
    ).toEqual([]);
    expect(mods.filter(({ mod }) => (mod.stats ?? []).some(([id]) => itemText.stats[id] == null)).map(({ at }) => at)).toEqual([]);
    expect(mods.filter(({ mod }) => mod.text !== undefined).map(({ mod }) => mod.prop)).toEqual(
      expect.arrayContaining(['sock', 'skill-rand', 'ethereal'])
    );
    // the save ids: affix id + 1 names the same affix in the stash name tables (nameless automods are null there)
    const tables = { p: itemText.magicPrefixes, s: itemText.magicSuffixes, a: itemText.autoAffixes };
    expect(
      affixes
        .filter((affix) => tables[affix.kind][affix.id + 1] !== (affix.name === '' ? null : affix.name))
        .map((affix) => affix.kind + String(affix.id))
    ).toEqual([]);
  });

  // The Item Planner sums these sources into an item (docs/features/GAME-DATA.md "Saved-stat ranges per mod"). After an
  // ESR update, a failure here means a property the generator cannot turn into saved stats: check the generator log for
  // `runewords:` / `enhance:` / `crafting:` warnings (unknown property, stat or skill; a range that does not follow its
  // mod) and fix the property in build/savedStatMods.ts or itemTextBases.ts `savedStatRanges`, not the test
  const savedProblems = (mods: readonly { at: string; mod: SavedStatsOfMod & { min: number; max: number } }[]) => ({
    neitherOrBoth: mods.filter(({ mod }) => (mod.stats === undefined) === (mod.text === undefined)).map(({ at }) => at),
    rangeNotTheMods: mods
      .filter(({ mod }) => (mod.stats ?? []).some(([, , min, max]) => min < max && (min !== mod.min || max !== mod.max)))
      .map(({ at }) => at),
    unknownStat: mods.filter(({ mod }) => (mod.stats ?? []).some(([id]) => itemText.stats[id] == null)).map(({ at }) => at),
  });
  const noSavedProblems = { neitherOrBoth: [], rangeNotTheMods: [], unknownStat: [] };

  it('give every runeword mod saved-stat ranges or text (ESR 3.3.04: no runeword mod is text-only)', () => {
    const mods = runewords.flatMap((runeword) =>
      runeword.rows.flatMap((row, i) => (row.mods ?? []).map((mod) => ({ at: `${runeword.key} row ${String(i)} ${mod.prop}`, mod })))
    );
    expect(runewords.flatMap((runeword) => runeword.rows).filter((row) => row.mods === undefined || row.mods.length === 0)).toEqual([]);
    expect(savedProblems(mods), 'runewords.json mods without saved stats: see the generator log').toEqual(noSavedProblems);
    expect(mods.filter(({ mod }) => mod.text !== undefined).map(({ mod }) => mod.prop)).toEqual([]);
  });

  it('give every corruption (and quality variant) and anointment outcome mod saved-stat ranges or text, its chance kept', () => {
    const mods = [
      ...enhance.corruptionOutcomes.flatMap((outcome) =>
        [outcome, ...(outcome.variants ?? [])].flatMap((bonus) =>
          bonus.mods.map((mod) => ({ at: `corruption ${outcome.slot} ${String(outcome.roll)} ${mod.code}`, mod }))
        )
      ),
      ...enhance.anointmentOutcomes.flatMap((outcome) =>
        outcome.mods.map((mod) => ({ at: `anointment ${outcome.pool} ${String(outcome.roll)} ${mod.code}`, mod }))
      ),
    ];
    expect(savedProblems(mods), 'enhance.json outcome mods without saved stats: see the generator log').toEqual(noSavedProblems);
    // ESR 3.3.04: only the anointments' "(Sockets)" outcomes (`sock`) are no saved stat
    expect([...new Set(mods.filter(({ mod }) => mod.text !== undefined).map(({ mod }) => mod.code))]).toEqual(['sock']);
    expect(mods.filter(({ mod }) => mod.chance !== undefined && mod.stats === undefined).map(({ at }) => at)).toEqual([]);
    expect(mods.filter(({ mod }) => mod.chance !== undefined).length).toBeGreaterThan(0);
  });

  it('give every sanctification outcome mod saved-stat ranges (ESR 3.3.04: 217 outcomes of 3 mods, no chance, no text)', () => {
    const mods = enhance.sanctificationOutcomes.flatMap((outcome) =>
      outcome.mods.map((mod) => ({ at: `sanctification ${String(outcome.roll)} ${mod.code}`, mod }))
    );
    expect(savedProblems(mods), 'enhance.json sanctification mods without saved stats: see the generator log').toEqual(noSavedProblems);
    expect(mods).toHaveLength(217 * 3);
    expect(mods.filter(({ mod }) => mod.stats === undefined || mod.chance !== undefined).map(({ at }) => at)).toEqual([]);
  });

  it('give every forging slot its saved stats and every stacking craft slot rows that reach its cap', () => {
    const forgingProblems = crafting.forgings.flatMap((option) =>
      Object.keys(option.bySlot).flatMap((slot) => {
        const stats = option.statsBySlot?.[slot as CraftingSlot];
        const text = option.textBySlot?.[slot as CraftingSlot];
        const bad =
          stats === undefined || (stats.length === 0) === (text === undefined) || stats.some(([id]) => itemText.stats[id] == null);
        return bad ? [`${option.kind} ${option.key} ${slot}`] : [];
      })
    );
    expect(forgingProblems, 'crafting.json forgings without saved stats: see the `crafting:` warnings of the generator log').toEqual([]);

    const rows = crafting.stackingRows ?? [];
    expect(
      rows.flatMap((row, i) => {
        const unknown = (row.stats ?? []).some(([id]) => itemText.stats[id] == null);
        const empty = row.stop !== true && (row.stats ?? []).length === 0 && row.text === undefined;
        return unknown || empty ? [i] : [];
      }),
      'stackingRows with an unknown stat or nothing to add'
    ).toEqual([]);
    const LEVEL_REQ_STAT = 92;
    expect(itemText.stats[LEVEL_REQ_STAT]?.stat).toBe('item_levelreq');
    const stepProblems = crafting.stacking.flatMap((option) =>
      (Object.entries(option.bySlot) as [CraftingSlot, StackingCraftStep][]).flatMap(([slot, step]) => {
        const at = `${option.kind} ${option.material.code}${option.switchItem === undefined ? '' : `+${option.switchItem.code}`} ${slot}`;
        if (step.rows === undefined || step.rows.length === 0 || step.rows.some((index) => rows[index] === undefined))
          return [`${at}: rows`];
        // one use adds the step's level requirement; a capped D-stoning stops at its cap (the first bonus stat)
        const one = stackingCraftStats(step, rows, 1);
        if (one.stats.find(([id]) => id === LEVEL_REQ_STAT)?.[2] !== step.levelReq) return [`${at}: level requirement`];
        if (step.cap === undefined) return [];
        const all = stackingCraftStats(step, rows, 1000);
        return all.applied < 1000 && all.stats.find(([id]) => id !== LEVEL_REQ_STAT)?.[2] === step.cap ? [] : [`${at}: cap`];
      })
    );
    expect(stepProblems, 'crafting.json stacking rows disagree with the step: see the `crafting:` warnings').toEqual([]);
    // the tier and narrower-type variants the steps' lines leave out are in the rows (ESR 3.3.04)
    expect(new Set(rows.flatMap((row) => row.type ?? []))).toEqual(new Set(['2hsw', 'wand', 'staf', 'orb']));
    expect(new Set(rows.flatMap((row) => row.tier ?? []))).toEqual(new Set(['exceptional', 'elite']));
  });

  it('contain a source label for every unique, set and misc entry', () => {
    expect(manifest.counts.sourcesUnique).toBe(sourceItems.filter((item) => item.item === 'unique').length);
    expect(manifest.counts.sourcesSet).toBe(sourceItems.filter((item) => item.item === 'set').length);
    expect(manifest.counts.sourcesMisc).toBe(sourceItems.filter((item) => item.item === 'misc').length);
    expect(sourceItems.filter((item) => item.item === 'unique').length).toBeGreaterThan(1000);
    expect(new Set(sourceItems.map((item) => `${item.item}:${item.name}`)).size).toBe(sourceItems.length);
    expect(sourceItems.every((item) => item.labels.length > 0 && item.name !== '')).toBe(true);
    // "Unknown" stays rare (Voidforge, a few internal ore/charm rows, …)
    expect(manifest.counts.sourcesUnknown).toBeLessThan(50);
  });

  it('contain the loot-filter reference data with known item types and base codes', () => {
    expect(manifest.counts.lootFilterItems).toBe(lootfilter.items.length);
    expect(manifest.counts.lootFilterStats).toBe(lootfilter.stats.length);
    expect(manifest.counts.lootFilterAreas).toBe(lootfilter.areas.length);
    expect(manifest.counts.lootFilterSounds).toBe(lootfilter.sounds.length);
    expect(manifest.counts.lootFilterUniques).toBe(lootfilter.uniques.length);
    expect(manifest.counts.lootFilterSets).toBe(lootfilter.sets.length);
    // Coupon uniques: hundreds of cube-only rows (ESR 3.2.24: 382), never a disabled row
    const coupons = lootfilter.uniques.filter((unique) => unique.coupon === true);
    expect(manifest.counts.lootFilterCouponUniques).toBe(coupons.length);
    expect(coupons.length).toBeGreaterThan(300);
    expect(coupons.some((unique) => unique.disabled === true)).toBe(false);
    expect(lootfilter.stats.length).toBeGreaterThan(0);
    expect(lootfilter.areas.length).toBeGreaterThan(0);
    expect(lootfilter.sounds.length).toBeGreaterThan(0);
    expect(lootfilter.uniques.length).toBeGreaterThan(1000);
    expect(lootfilter.sets.length).toBeGreaterThan(0);

    const itemCodes = new Set(lootfilter.items.map((item) => item.code));
    expect(itemCodes.size).toBe(lootfilter.items.length);
    // Every player-facing base is a loot-filter item; non-spawnable shadow bases are too
    for (const base of bases) expect(itemCodes, base.code).toContain(base.code);
    expect(lootfilter.items.some((item) => !item.spawnable)).toBe(true);
    // Non-spawnable items a treasure class names drop (Ancient Scrolls, Ore through "Uni Ore N"); Vessel of Souls bases do not
    const dropsOf = (code: string) => lootfilter.items.find((item) => item.code === code)?.drops;
    expect([dropsOf('01b'), dropsOf('ore'), dropsOf('m44'), dropsOf('r48'), dropsOf('r32')]).toEqual([true, true, false, false, true]);
    // A spawnable item drops, except the unused rune row r48 (no gems.txt row)
    expect(lootfilter.items.filter((item) => item.spawnable && !item.drops).map((item) => item.code)).toEqual(['r48']);

    const typeCodes = new Set(types.map((type) => type.code));
    for (const item of lootfilter.items) expect(typeCodes, `${item.code} → ${item.type}`).toContain(item.type);
    for (const entry of [...lootfilter.uniques, ...lootfilter.sets])
      expect(itemCodes, `${entry.name} → ${entry.code}`).toContain(entry.code);

    // Ids are row numbers: increasing and unique per table
    for (const list of [lootfilter.stats, lootfilter.uniques, lootfilter.sets]) {
      expect(list.every((entry, i) => i === 0 || entry.id > (list[i - 1]?.id ?? -1))).toBe(true);
    }
    expect(lootfilter.stats.every((stat, i) => stat.id === i)).toBe(true);
    expect(new Set(lootfilter.areas.map((area) => area.id)).size).toBe(lootfilter.areas.length);

    // The unique and set browser's fields: a required level on every row, a set name on every set item, and the
    // disabled rows (ESR 3.2.24: The Perfect Cello and the six Rupture charms; no disabled set item)
    for (const entry of [...lootfilter.uniques, ...lootfilter.sets]) expect(entry.reqLvl, entry.name).toBeGreaterThan(0);
    for (const entry of lootfilter.sets) expect(entry.set, entry.name).toBeTruthy();
    expect(lootfilter.uniques.some((entry) => entry.set !== undefined)).toBe(false);
    expect(lootfilter.uniques.filter((entry) => entry.disabled === true).map((entry) => entry.id)).toEqual([
      0, 690, 691, 692, 693, 694, 695,
    ]);
    expect(lootfilter.sets.some((entry) => entry.disabled === true)).toBe(false);
  });

  it('contain the loot-filter skills and known layers, which decode to listed skills (ESR 3.2.24)', () => {
    const { skills: filterSkills = [], knownLayers = [] } = lootfilter;
    expect(manifest.counts.lootFilterSkills).toBe(filterSkills.length);
    expect(manifest.counts.lootFilterKnownLayers).toBe(knownLayers.reduce((sum, entry) => sum + entry.layers.length, 0));
    const skillById = new Map(filterSkills.map((skill) => [skill.id, skill]));
    expect(skillById.size).toBe(filterSkills.length);
    expect(filterSkills.every((skill, i) => i === 0 || skill.id > (filterSkills[i - 1]?.id ?? -1))).toBe(true);
    // Every class tree skill of skills.json is listed, with its class
    const treeSkills = skills.classes.flatMap((cls) => cls.tabs.flatMap((tab) => tab.skills.map((skill) => [cls.code, skill.name])));
    expect(
      filterSkills
        .filter((skill) => skill.cls !== undefined)
        .map((skill) => [skill.cls, skill.name])
        .sort()
    ).toEqual(treeSkills.sort());
    expect(skillById.get(472)).toEqual({ id: 472, name: 'Orb of Winter', cls: 'sor' });

    // skills.txt names (formula skill names): every row, unique, and every listed skill has one
    const { skillNames = [] } = lootfilter;
    expect(manifest.counts.lootFilterSkillNames).toBe(skillNames.filter((name) => name !== '').length);
    // Unique as formulas look them up (case-insensitive, formulaSkillKey) over the non-blank names
    const named = skillNames.filter((name) => name !== '');
    expect(new Set(named.map(formulaSkillKey)).size).toBe(named.length);
    expect(filterSkills.every((skill) => (skillNames[skill.id] ?? '') !== '')).toBe(true);
    expect(skillNames.indexOf('Teleport')).toBe(479);
    expect(skillById.get(666)?.name).toBe('Hex: Bane');
    expect(skillNames[666]).toBe('Hex Bane');

    // Tab layer 50 = Assassin Martial Arts (properties.txt tab 20); class layers are the types.json class order
    const tab = decodeTabLayer(50);
    expect(tab).toEqual({ cls: 6, tab: 2 });
    expect([typeClasses[tab?.cls ?? -1]?.code, typeClasses[tab?.cls ?? -1]?.tabs[tab?.tab ?? -1]]).toEqual(['ass', 'Martial Arts']);
    expect(classCodes).toEqual([...CLASS_CODES]);

    const statName = (id: number) => lootfilter.stats[id]?.name ?? '';
    for (const { stat, layers } of knownLayers) {
      const kind = statLayerKind(statName(stat));
      expect(['skill', 'event', 'charged'], statName(stat)).toContain(kind);
      expect(layers.every((layer, i) => i === 0 || layer > (layers[i - 1] ?? -1))).toBe(true);
      for (const layer of layers) {
        expect(layer, statName(stat)).toBeLessThanOrEqual(MAX_STAT_PARAM);
        const skill = kind === 'skill' ? layer : decodeSkillLevelLayer(layer)?.skill;
        expect(skillById.has(skill ?? -1), `${statName(stat)} ${String(layer)}`).toBe(true);
      }
    }
    // Level 60 Orb of Winter on hit (skill 472 << 6 | 60) is on items; so are charges and auras
    const known = (name: string) => knownLayers.find((entry) => statName(entry.stat) === name)?.layers ?? [];
    expect(decodeSkillLevelLayer(30268)).toEqual({ skill: 472, level: 60 });
    expect(known('item_skillonhit')).toContain(30268);
    expect(known('item_charged_skill').length).toBeGreaterThan(0);
    // sets.txt set bonuses count too: Waves of Ascension's Bone Wave level 30 on hit (496 << 6 | 30)
    expect(known('item_skillonhit')).toContain(31774);
    expect(known('item_aura').length).toBeGreaterThan(0);

    // affixes.json layers: only of the affix's stats, sorted, decodable
    const knownSet = new Map(knownLayers.map((entry) => [entry.stat, new Set(entry.layers)]));
    const affixLayers = affixes.flatMap((affix) => (affix.layers ?? []).map((layer) => ({ affix, ...layer })));
    expect(affixLayers.length).toBeGreaterThan(0);
    for (const { affix, stat, param } of affixLayers) {
      const label = `${affix.kind}${String(affix.id)} ${statName(stat)} ${String(param)}`;
      expect(affix.stats, label).toContain(stat);
      const kind = statLayerKind(statName(stat));
      if (kind === 'tab') expect(decodeTabLayer(param), label).toBeDefined();
      else if (kind === 'class') expect(param, label).toBeLessThan(CLASS_CODES.length);
      else expect(knownSet.get(stat)?.has(param), label).toBe(true);
    }
    // ESR's Warlock tab prefixes reuse the Necromancer names: "Apprentice's" p892 = +1-2 to Demon Skills (layer 56)
    expect(affixes.find((affix) => affix.kind === 'p' && affix.id === 892)?.layers).toContainEqual({ stat: 188, param: 56 });
  });

  it('contain the corruption outcomes per slot with the computed rates (ESR 3.3.03)', () => {
    const { corruptionSlots, corruptionOutcomes } = enhance;
    expect(corruptionSlots.map((slot) => slot.slot)).toEqual([
      'weapon',
      'shield',
      'body',
      'helm',
      'gloves',
      'belt',
      'boots',
      'ring',
      'amulet',
      'quiver',
      'charm',
    ]);
    expect(corruptionOutcomes).toHaveLength(272);
    expect(manifest.counts.enhanceCorruptionOutcomes).toBe(272);
    for (const slot of corruptionSlots) {
      expect(
        corruptionOutcomes.filter((outcome) => outcome.slot === slot.slot),
        slot.slot
      ).toHaveLength(slot.outcomes);
      expect(slot.outcomes + slot.brick.rolls, slot.slot).toBe(slot.rollRange);
      expect(slot.successRate, slot.slot).toBeCloseTo(slot.slot === 'charm' ? 2 / 3 : 0.75);
    }
    // ESR 3.3.03: one shared pool per slot for every quality, magic included (unique charms stay unique-only)
    for (const slot of corruptionSlots.filter((entry) => entry.slot !== 'charm'))
      expect(slot.qualities, slot.slot).toEqual(['uni', 'set', 'rar', 'crf', 'mag', 'hiq', 'nor', 'low']);
    expect(corruptionSlots.find((slot) => slot.slot === 'weapon')).toMatchObject({ outcomes: 30, rollRange: 40 });
    expect(corruptionSlots.find((slot) => slot.slot === 'quiver')).toMatchObject({ outcomes: 30, rollRange: 40 });
    expect(corruptionSlots.find((slot) => slot.slot === 'charm')).toMatchObject({ outcomes: 20, qualities: ['uni'] });
    for (const outcome of corruptionOutcomes) {
      expect(outcome.lines.length, `${outcome.slot} ${String(outcome.roll)}`).toBeGreaterThan(0);
      for (const mod of outcome.mods) expect(['corrupted', 'corrupted_dummy']).not.toContain(mod.code);
    }
    expect(enhance.corruption.notes).toHaveLength(3);
  });

  it('contain the anointment pools and rules (ESR 3.3: one pool per item type)', () => {
    const pool = (name: string) => enhance.anointmentOutcomes.filter((outcome) => outcome.pool === name);
    expect(pool('charm')).toHaveLength(30);
    // ESR 3.3.03: no Vessel pool; the anointment is stored and rolled on the mythical weapon
    expect(pool('vessel')).toHaveLength(0);
    // cubemain 3.3: 63 "Add Anointment Dummy Stat - <type>" rows, 4,793 outcomes ("Orb of Anointment now respects the
    // item type it anoints"); 3.2.24 had one pool per slot (weapon 179, shield 58, helm 96 …)
    expect(enhance.anointmentSlots).toHaveLength(63);
    expect(manifest.counts.enhanceAnointmentOutcomes).toBe(4793);
    const groups = new Map<string, number>();
    for (const slot of enhance.anointmentSlots) groups.set(slot.group, (groups.get(slot.group) ?? 0) + 1);
    expect(Object.fromEntries(groups)).toEqual({
      weapon: 33,
      body: 1,
      helm: 4,
      shield: 4,
      gloves: 1,
      belt: 1,
      boots: 1,
      ring: 9,
      amulet: 9,
    });
    expect(
      Object.fromEntries(
        ['axe', 'ajav', 'orb', 'tors', 'helm', 'circ', 'shie', 'glov', 'ring', 'amul'].map((code) => [code, pool(code).length])
      )
    ).toEqual({
      axe: 63,
      ajav: 79,
      orb: 34,
      tors: 85,
      helm: 74,
      circ: 96,
      shie: 58,
      glov: 59,
      ring: 101,
      amul: 116,
    });
    // Class types come before their generic types (the game takes the first pool an item matches)
    const order = enhance.anointmentSlots.map((slot) => slot.slot);
    expect(order.indexOf('ajav')).toBeLessThan(order.indexOf('jave'));
    expect(order.indexOf('zrin')).toBeLessThan(order.indexOf('ring'));
    for (const slot of enhance.anointmentSlots) {
      expect(pool(slot.slot), slot.slot).toHaveLength(slot.rollRange);
      if (slot.socketedRollRange !== null) expect(slot.socketedRollRange, slot.slot).toBe(slot.rollRange - 1);
      // Weapons and armor: the last roll adds sockets; the Blacksmith perk Sanctimonious allows a second anointment
      if (!['ring', 'amulet'].includes(slot.group)) {
        expect(pool(slot.slot).at(-1), slot.slot).toMatchObject({ roll: slot.rollRange, label: 'Sockets' });
        expect(slot.secondPerk, slot.slot).toEqual({ title: 'Sanctimonious', tree: 'Blacksmith' });
      }
    }
    expect(enhance.anointment).toMatchObject({ blockedQualities: ['uni'], noRunewords: true });
    expect(enhance.vesselRecipes.find((recipe) => recipe.storesAnointment === true)).toMatchObject({ tier: 4, soulCost: 5 });
    expect(enhance.vesselRecipes.some((recipe) => recipe.anointmentRolls !== undefined)).toBe(false);
  });

  it('contain the Standard of Heroes upgrades, one per unique charm (ESR 3.3: 12)', () => {
    const { standardOfHeroes, standardOfHeroesOutcomes } = enhance;
    expect(standardOfHeroes).toEqual({ reagent: { code: 'std', name: 'Standard of Heroes' }, once: true });
    expect(standardOfHeroesOutcomes).toHaveLength(12);
    expect(manifest.counts.enhanceStandardOfHeroesOutcomes).toBe(12);
    expect(standardOfHeroesOutcomes.find((outcome) => outcome.charm.name === 'Annihilus')?.lines).toEqual([
      'Increase Maximum Life +(6 to 9)%',
      'Increase Maximum Mana +(6 to 9)%',
    ]);
    // Tyrael's Might sets the same marker but is not a charm upgrade, and the marker itself never shows
    expect(standardOfHeroesOutcomes.map((outcome) => outcome.charm.name)).not.toContain("Tyrael's Might");
    for (const outcome of standardOfHeroesOutcomes) {
      expect(outcome.lines.length).toBeGreaterThan(0);
      expect(outcome.mods.map((mod) => mod.code)).not.toContain('item-upgraded');
    }
    const row = cube.rows.find((entry) => entry.enhanceTab === 'standard');
    expect(row?.variants).toBe(12);
    expect(row?.inputs.join(' + ')).not.toContain('(upgraded)');
    expect(materials.items.find((item) => item.code === 'std')?.enhance?.map((role) => role.tab)).toEqual(['standard']);
  });

  it('contain the jewel sanctification outcomes, one per roll of the Relic (ESR 3.3: 217)', () => {
    const { sanctification, sanctificationOutcomes, sanctificationBonuses } = enhance;
    // ESR 3.3 added amulet and ring rows (same 217 outcomes) behind the Jeweler perk, listed before the jewel's
    expect(sanctification).toEqual({
      reagent: { code: 'u18', name: "Lucion's Relic of Sanctification" },
      item: { code: 'jewl', name: 'Jewel' },
      perkItems: {
        items: [
          { code: 'amul', name: 'Amulet' },
          { code: 'ring', name: 'Ring' },
        ],
        perk: { title: 'Hallowed Accessories', tree: 'Jeweler' },
      },
      rollRange: 217,
      once: true,
    });
    expect(sanctificationOutcomes).toHaveLength(217);
    expect(manifest.counts.enhanceSanctificationOutcomes).toBe(217);
    expect(sanctificationOutcomes.map((outcome) => outcome.roll)).toEqual(Array.from({ length: 217 }, (_, i) => i + 1));
    for (const outcome of sanctificationOutcomes) {
      expect(outcome.mods, String(outcome.roll)).toHaveLength(3);
      expect(outcome.lines.length, String(outcome.roll)).toBeGreaterThanOrEqual(3);
      for (const mod of outcome.mods) expect(['sanctified', 'sanctified-dummy']).not.toContain(mod.code);
    }
    // Every outcome has one bonus of each of the three columns
    expect(sanctificationBonuses.reduce((sum, bonus) => sum + bonus.outcomes, 0)).toBe(3 * 217);
    expect(sanctificationBonuses.find((bonus) => bonus.line === '+1 to All Skills')?.outcomes).toBe(7);
    expect(sanctificationBonuses.find((bonus) => bonus.line === '+1% to Maximum Fire Resist')?.outcomes).toBe(36);
    // The cube page folds each item's pool into one row that links here (amulet, ring, jewel)
    expect(cube.rows.filter((row) => row.enhanceTab === 'sanctification').map((row) => row.variants)).toEqual([217, 217, 217]);
  });

  it('contain the Vessel of Souls tiers, recipes and transforms', () => {
    const tier = (n: number) => enhance.vesselRecipes.filter((recipe) => recipe.tier === n);
    const costs = (n: number) =>
      Object.fromEntries(
        [...new Set(tier(n).map((recipe) => recipe.soulCost))].map((cost) => [
          cost,
          tier(n).filter((recipe) => recipe.soulCost === cost).length,
        ])
      );
    expect(enhance.vessel).toEqual({ item: 'Vessel of Souls', startSouls: 2000 });
    expect(enhance.vesselTiers.map((entry) => [entry.tier, entry.startSouls, entry.endSouls])).toEqual([
      [1, 2000, 250],
      [2, 250, 40],
      [3, 40, 5],
      [4, 5, 0],
    ]);
    // ESR 3.3: +2 Tier 1 recipes (cubemain hit-skill Poison Enhanced Axe, kill-skill Spike Nova Poison; vessel_of_souls.htm)
    expect(costs(1)).toEqual({ 350: 202, 700: 17 });
    expect(costs(2)).toEqual({ 42: 36 });
    expect(costs(3)).toEqual({ 7: 23 });
    expect(costs(4)).toEqual({ 1: 6, 2: 74, 3: 4, 5: 20 });
    // The disabled "oskill axe swarm" pair is skipped; the "oskill shuriken trap" recipe is real. cubemain names the
    // skills since ESR 3.4 (the skill-name-params plugin; rows 561 and 643 before)
    expect(tier(4).some((recipe) => recipe.mods.some((mod) => mod.code === 'oskill' && mod.param === 'Axe Swarm'))).toBe(false);
    expect(tier(4).some((recipe) => recipe.mods.some((mod) => mod.code === 'oskill' && mod.param === 'Shuriken Trap'))).toBe(true);
    // No numeric skill param is left, and every skill param has its id for the skill peek (enhance.json `skills`)
    const skillParams = [...enhance.anointmentOutcomes, ...enhance.vesselRecipes, ...enhance.corruptionOutcomes]
      .flatMap((bonus) => bonus.mods)
      .filter((mod) => ['oskill', 'skill', 'aura', 'hit-skill', 'att-skill', 'gethit-skill', 'kill-skill', 'cast-skill'].includes(mod.code))
      .map((mod) => mod.param ?? '');
    expect(skillParams.length).toBeGreaterThan(3000);
    expect(skillParams.filter((param) => /^\d+$/.test(param))).toEqual([]);
    expect(skillParams.filter((param) => !Object.hasOwn(enhance.skills ?? {}, param))).toEqual([]);
    expect(enhance.vesselRecipes.filter((recipe) => recipe.maxTimes !== undefined)).toHaveLength(63);
    // A material listed twice in cubemain (eyz on the two tier 1 Cold Blast rows) is one entry: "2× Eye"
    for (const recipe of enhance.vesselRecipes) {
      const codes = recipe.materials.map((material) => material.code);
      expect(new Set(codes).size, codes.join(' + ')).toBe(codes.length);
    }
    // 30 since ESR 3.4: cubemain "Vessel of Souls Transform to Mythical Matriarchal Javelin" (m31), also on the page
    expect(enhance.vesselTransforms).toHaveLength(30);
    expect(enhance.vesselTransforms.every((transform) => transform.keepsMods && transform.output.name.startsWith('Mythical '))).toBe(true);
    // cubemain tinkerflag2 50–75 on every transform (Marksman Crossbow and the two throwing weapons inside a property
    // group); vessel_of_souls.htm "+(50 to 75) Tinkering Points"
    expect(enhance.vesselTransforms.map((transform) => transform.tinkering)).toEqual(
      enhance.vesselTransforms.map(() => ({ min: 50, max: 75 }))
    );
  });

  it('list the known differences from the official Special Crafting and Vessel of Souls pages (ESR 3.4)', () => {
    // The corruption thorns row is not compared (the page prints the raw thorns/lvl parameter, 80 for 10 per level)
    expect(enhance.pageDiffs.map(({ subject, files, page }) => [subject, files, page])).toEqual([
      ['Unique Charm anointment roll 3', '+(5 to 6)% Bonus to All Attributes', '+(8 to 10)% Bonus to All Attributes'],
      ['Amulet and Ring sanctification', 'needs the Jeweler perk Hallowed Accessories', 'names no perk'],
      // cubemain has no "max 2 trap" row for the magic damage recipe; every other tier 3 recipe has one
      ['Vessel tier 3: 2× Heart + Brain + Soul + Spleen limit', 'no limit row', 'max 2× (every tier 3 recipe)'],
      ['Vessel tier 4: 2× Heart + Jawbone + Soul + Scalp soul cost', '2', '1'],
      // Gone at ESR 3.4, the page caught up: "1 out of 30 mythical weapon bases" (8 before; cubemain has 30 transforms),
      // and the Mythical Balanced Dagger row lists Ruby + Obsidian + Emerald like cubemain (gpr gpk gpg)
    ]);
    expect(manifest.counts.enhancePageDiffs).toBe(enhance.pageDiffs.length);
    // Every row a difference names exists on the page
    const rows = new Set([
      ...enhance.anointmentOutcomes.map((outcome) => anointmentRowKey(outcome.pool, outcome.roll)),
      ...enhance.vesselRecipes.map(vesselRecipeRowKey),
      ...enhance.vesselTransforms.map((transform) => vesselTransformRowKey(transform.output.code)),
    ]);
    for (const diff of enhance.pageDiffs) if (diff.row !== undefined) expect(rows.has(diff.row), diff.subject).toBe(true);
  });

  it('list every cube family with rows, few fallback rows and the enhance rows hidden', () => {
    const counts = new Map(cube.families.map((family) => [family.id, family.rowCount]));
    // Every guide and cube-only family keeps at least one row after the hidden rows and the earlier families
    // Except maple-leaf: since ESR 3.3 (Orbs of Anointment recycle into Dragon Stones instead) every row it lists for the
    // guide is claimed first by the unique charm upgrades and the secret recipes
    for (const family of [...CUBE_FAMILIES, ...EXTRA_FAMILIES].filter((entry) => entry.id !== 'maple-leaf'))
      expect(counts.get(family.id) ?? 0, family.id).toBeGreaterThan(0);
    // ESR 3.2.24: 41 rows in 9 fallback families, which have their own families since the 3.3 update (0 fallback rows);
    // a release that adds new recipe shapes shows up here
    const fallback = cube.families.filter((family) => family.id.startsWith('other:'));
    expect(fallback.reduce((sum, family) => sum + family.rowCount, 0)).toBeLessThanOrEqual(60);
    expect(fallback.length).toBeLessThanOrEqual(12);
    // Each anointment outcome, Vessel recipe and corruption outcome is at least one hidden enhance row
    const enhanceRows = enhance.anointmentOutcomes.length + enhance.vesselRecipes.length + enhance.corruptionOutcomes.length;
    expect(cube.hidden.enhance).toBeGreaterThanOrEqual(enhanceRows);
    expect(cube.hidden.enhance).toBeLessThan(enhanceRows * 3);
    expect(manifest.counts.cubeHiddenEnhance).toBe(cube.hidden.enhance);
    // Every merged row and raw recipe points at its family and group; raw recipes only for small families
    const groups = new Map(cube.groups.map((group) => [group.id, group]));
    const raw = new Set(cube.families.filter((family) => family.raw).map((family) => family.id));
    expect(cube.rows.every((row) => groups.get(row.group)?.family === row.family)).toBe(true);
    expect(cube.recipes.every((recipe) => groups.get(recipe.group)?.family === recipe.family && raw.has(recipe.family))).toBe(true);
    for (const family of cube.families) {
      const merged = cube.rows.filter((row) => row.family === family.id).reduce((sum, row) => sum + row.variants, 0);
      expect(merged, family.id).toBe(family.rowCount);
      if (family.raw)
        expect(
          cube.recipes.filter((recipe) => recipe.family === family.id),
          family.id
        ).toHaveLength(family.rowCount);
    }
    expect(cube.sections.map((section) => section.id)).toEqual([...new Set(cube.families.map((family) => family.section))]);
  });

  it('pin the cube page fixes of the official-page audit (ESR 3.2.24)', () => {
    const groups = new Map(cube.groups.map((group) => [group.id, group]));
    const rowsOf = (family: string) => cube.rows.filter((row) => row.family === family);
    const find = (family: string, pick: (text: string) => boolean) =>
      rowsOf(family).find((row) => pick(`${row.inputs.join(' + ')} => ${row.output}`));
    // The Trap Assassin starter weapon (cubemain L8918) is listed, with its 1-2 sockets
    const trap = find('magic-rare-reroll', (text) => text.includes('Throwing Knife') && text.includes('Assassin Skill Levels'));
    expect(trap?.output).toContain('1-2 sockets');
    expect(rowsOf('magic-rare-reroll').some((row) => /\(2 sockets, \+\(1 to 2\) to Bow/.test(row.output))).toBe(false);
    // Removals read as removals: Astrogha's Petrified Heart, Secret Recipe 38 and 8
    expect(find('legendary-consumables', (text) => text.includes("Astrogha's"))?.output).toBe(
      'The same item (Removes the corruption status, so the item can be corrupted again)'
    );
    const secret = rowsOf('secret').map((row) => row.output);
    expect(secret).toContain('The same item (Removes Slain Monsters Rest in Peace)');
    expect(secret).toContain('The same item (Removes Knockback)');
    // ESR 3.3: the SR8 remove row (cubemain "[SECRET08] Remove Forging Exp +25%") no longer returns the scroll
    expect(secret).toContain('The same item (Removes +25% to Experience Gained)');
    // Durability repair as the game writes it (Secret Recipe 37: rep-dur 5), app-wide
    expect(secret).toContain('The same item (Repairs 1 durability in 20 seconds)');
    for (const [name, text] of [
      ['cube', cubeText],
      ['affixes', affixesText],
      ['enhance', enhanceText],
      ['crafting', craftingText],
      ['sets', setsText],
    ] as const) {
      expect(text, name).not.toMatch(/Repairs \d+ durability per second/);
    }
    expect(setsText).toContain('Repairs 1 durability in 1 seconds');
    // Class crafts: one group per class, each slot with its stats (L9914: the Amazon helm)
    expect(rowsOf('class-craft')).toHaveLength(80);
    expect(new Set(rowsOf('class-craft').map((row) => groups.get(row.group)?.label)).size).toBe(8);
    expect(find('class-craft', (text) => text.startsWith('Any Magic Helm') && text.includes('Amazon'))?.output).toBe(
      'Crafted item of the same type (+(1 to 2) to Amazon Skill Levels, +(80 to 100)% Enhanced Defense, +(30 to 45) to Energy, All Resists +(15 to 25))'
    );
    // Per-row conditions: the Rerolling Orb point requirements and Tyrael's boon
    expect(rowsOf('ring-amulet').filter((row) => row.conditions?.includes('Stored Magic Ring Points ≥ 7') === true).length).toBeGreaterThan(
      0
    );
    // ESR 3.3.02: all 12 rows check it, so the condition moved to the group
    expect(cube.groups.find((group) => group.family === 'tyrael-boon')).toMatchObject({ rowCount: 12, conditions: ['Not upgraded yet'] });
    expect(rowsOf('tyrael-boon').every((row) => row.conditions === undefined)).toBe(true);
    // Returned ingredients: Any Endgame Map + Key gives the Key back (itemtypes.txt mmap "Mythical Map", renamed)
    expect(find('map-portals', (text) => text.startsWith('Any Endgame Map + Key'))?.returned).toBe('Key');
    // Readable stocker and roll conditions, no raw labels
    const conditionTexts = [...cube.groups.flatMap((group) => group.conditions), ...cube.rows.flatMap((row) => row.conditions ?? [])];
    expect(conditionTexts.filter((text) => /Stocker count|Randomize counter|junk_|item_\d/.test(text))).toEqual([]);
    expect(rowsOf('secret').some((row) => row.conditions?.includes("Stored Devil's Food Points ≥ 25") === true)).toBe(true);
    // Item types read as types
    expect(find('quest-items', (text) => text.includes('Cow Portal'))?.inputs).toEqual(['Any Club', 'Tome of Town Portal']);
    expect(find('dstoning', (text) => text.startsWith('Gloves, Belt or Boots'))).toBeDefined();
    // The player-facing stocker rows: Rune Stocker upgrades, Multi Stocker, Rerolling Orb, Gem Can
    expect(find('stocker-upgrades', (text) => text.startsWith('Rune Stocker'))?.output).toBe(
      'The same Rune Stocker (2 points of that rune → 1 point of the next rune)'
    );
    for (const family of ['multi-stocker', 'rerolling-orb', 'gem-can-rerolls', 'crystal-can'])
      expect(rowsOf(family).length, family).toBeGreaterThan(0);
    expect(cube.hidden.stockers).toBeLessThan(3700);
    // D-stoning notes: fail-safe limits and the 500% ceiling; Secret Recipe 25's odds
    const notes = (id: string) => cube.families.find((family) => family.id === id)?.notes ?? [];
    expect(notes('dstoning')).toContain(
      "Fail-safe: does nothing once the item's added level requirement is at least 58 (elite), 79 (exceptional) or 99 (normal tier, rings, amulets)."
    );
    expect(notes('dstoning').some((note) => note.includes('500%'))).toBe(true);
    expect(notes('gem-meld').some((note) => note.includes('55 (elite), 78 (exceptional) or 99 (normal tier)'))).toBe(true);
    expect(find('secret', (text) => text.startsWith('Ore + Ancient Scroll 25'))?.odds?.map((line) => line.split(':')[0])).toEqual([
      '50%',
      '30%',
      '20%',
    ]);
    // Section notes and guide links; Secret Recipes 26, 27, 28 and 40 in the secret family
    expect(cube.sections.find((section) => section.id === 'legendary')?.notes?.some((note) => note.includes('engine bug'))).toBe(true);
    const secretGroups = cube.groups.filter((group) => group.family === 'secret').map((group) => group.label);
    for (const n of [26, 27, 28, 40]) expect(secretGroups, String(n)).toContain(`Secret Recipe ${String(n)}`);
    // Group labels from the ingredients where the description names another (Caster craft takes a Perfect Sapphire)
    expect(cube.groups.filter((group) => group.family === 'legacy-craft').map((group) => group.label)).toEqual([
      'Hit Power craft',
      'Blood craft',
      'Caster craft',
      'Safety craft',
    ]);
    expect(cube.groups.some((group) => group.label === 'Belt Upgrade: Sash + Thawing Potion')).toBe(false);
  });

  it('link the cube sections to guide notes that exist', () => {
    const slugs = new Set(readdirSync(resolve(__dirname, '../../../content/guide/notes')).map((file) => file.replace(/\.md$/, '')));
    for (const section of cube.sections)
      for (const slug of section.guide ?? []) expect(slugs.has(slug), `${section.id} → ${slug}`).toBe(true);
  });

  it('list the materials with known families, enhance roles and groups, without equipment bases', () => {
    const families = new Set(cube.families.map((family) => family.id));
    const listed = new Set(materials.families.map((family) => family.id));
    const groups = new Map(materials.groups.map((group) => [group.code, new Set(group.blocks.map((block) => block.code))]));
    const baseCodes = new Set(bases.map((base) => base.code));
    const reagents = new Set([
      enhance.corruption.reagent.code,
      enhance.anointment.reagent.code,
      enhance.sanctification.reagent.code,
      enhance.standardOfHeroes.reagent.code,
      ...enhance.anointment.charmReagents.map((reagent) => reagent.code),
      ...enhance.vesselRecipes.flatMap((recipe) => recipe.materials.map((material) => material.code)),
      ...enhance.vesselTransforms.flatMap((transform) => transform.materials.map((material) => material.code)),
    ]);
    // ESR 3.2.24: 395 rows (1,049 misc rows before collapsing) in 16 groups
    expect(materials.items.length).toBeGreaterThan(300);
    expect(materials.items.length).toBeLessThan(600);
    expect(materials.groups.length).toBeGreaterThanOrEqual(10);
    expect(manifest.counts.materialsItems).toBe(materials.items.length);
    expect(new Set(materials.items.map((item) => item.code)).size).toBe(materials.items.length);
    for (const item of materials.items) {
      expect(baseCodes.has(item.code), item.code).toBe(false);
      expect(groups.get(item.group)?.has(item.block), `${item.code} ${item.group}/${item.block}`).toBe(true);
      expect(item.sources.length, item.code).toBeGreaterThan(0);
      for (const use of [...item.usedIn, ...item.madeBy]) {
        expect(families.has(use.family), `${item.code} → ${use.family}`).toBe(true);
        expect(listed.has(use.family), `${item.code} → ${use.family}`).toBe(true);
        expect(use.recipes, `${item.code} → ${use.family}`).toBeGreaterThan(0);
        expect(use.recipes).toBeLessThanOrEqual(cube.families.find((family) => family.id === use.family)?.rowCount ?? 0);
      }
      for (const role of item.enhance ?? []) expect(reagents.has(item.code), `${item.code} ${role.label}`).toBe(true);
    }
    // Every enhance reagent that is a misc item shows up with its role
    const roles = new Set(materials.items.filter((item) => item.enhance !== undefined).map((item) => item.code));
    expect(roles.has(enhance.corruption.reagent.code)).toBe(true);
    expect(roles.has(enhance.anointment.reagent.code)).toBe(true);
    expect(roles.has(enhance.sanctification.reagent.code)).toBe(true);
    // Spot checks: a rune, a gem, an organ, a Dragon Stone, the coupon tiers
    const byCode = new Map(materials.items.map((item) => [item.code, item]));
    expect(byCode.get('r01')?.usedIn.map((use) => use.family)).toContain('rune-forging');
    expect(byCode.get('gvb')?.madeBy.map((use) => use.family)).toContain('gem-upgrade');
    expect(byCode.get('hrt')?.enhance?.map((role) => role.tab)).toContain('vessel');
    expect(byCode.get('ppp')?.madeBy.map((use) => use.family)).toContain('dstone-cycle');
    const coupons = materials.items.filter((item) => item.group === 'coup');
    expect(coupons.length).toBeLessThanOrEqual(6);
    expect(coupons.reduce((sum, item) => sum + (item.variants ?? 1), 0)).toBeGreaterThan(300);
  });

  it('list every set with its items, bonuses and class (ESR 3.2.24: 76 sets, 266 items; _old sets hidden)', () => {
    expect(sets).toHaveLength(76);
    expect(manifest.counts.sets).toBe(sets.length);
    expect(manifest.counts.setItems).toBe(sets.reduce((sum, set) => sum + set.items.length, 0));
    expect(new Set(sets.map((set) => set.id)).size).toBe(sets.length);
    const classes = new Set(types.flatMap((type) => (type.cls === null ? [] : [type.cls])));
    const setSources = new Set(sourceItems.filter((source) => source.item === 'set').map((source) => source.name));
    for (const set of sets) {
      expect(set.id.endsWith('_old'), set.id).toBe(false);
      expect(set.items.length, set.id).toBeGreaterThanOrEqual(2);
      expect(set.full.length, set.id).toBeGreaterThan(0);
      if (set.classCode !== null) expect(classes.has(set.classCode), set.id).toBe(true);
      expect(set.reqLevel.min).toBe(Math.min(...set.items.map((item) => item.reqLevel)));
      expect(set.reqLevel.max).toBe(Math.max(...set.items.map((item) => item.reqLevel)));
      for (const group of set.partial) expect(group.pieces).toBeLessThanOrEqual(set.items.length);
      for (const item of set.items) {
        expect(setSources.has(item.name), item.name).toBe(true);
        expect(item.lines.length, item.name).toBeGreaterThan(0);
        expect(item.category, item.name).not.toBe('');
        for (const group of item.partial) expect(group.pieces, item.name).toBeLessThanOrEqual(set.items.length);
      }
    }
    // Checked against docs/sets.htm
    const arcanna = sets.find((set) => set.id === "Arcanna's Tricks-Sor");
    expect(arcanna?.className).toBe('Sorceress');
    expect(arcanna?.items[0]?.partial).toEqual([
      { pieces: 2, lines: ['+1 to All Skills', '+50% Better Chance of Getting Magic Items'] },
      { pieces: 3, lines: ['+2.5 to Mana (Based on Character Level)'] },
    ]);
    expect(arcanna?.partial).toEqual([{ pieces: 2, lines: ['Increase Maximum Life +10%', 'Increase Maximum Mana +10%'] }]);
    // A mythical description past the monstats Expansion marker row reads its own text
    expect(sets.find((set) => set.id === 'Harbinger of Ruin')?.full[0]).toMatch(/^Flame Wave deals 100% more total damage/);
  });

  it('list the class skill trees (ESR 3.2.24: 8 classes, 35 skills each, level cap 110)', () => {
    expect(skills.maxLevel).toBe(110);
    expect(skills.classes.map((cls) => cls.code)).toEqual(classCodes);
    const all = skills.classes.flatMap((cls) => cls.tabs.flatMap((tab) => tab.skills));
    expect(all).toHaveLength(280);
    expect(manifest.counts.skills).toBe(all.length);
    expect(manifest.counts.skillClasses).toBe(8);
    for (const cls of skills.classes) {
      expect(
        cls.tabs.map((tab) => tab.page),
        cls.code
      ).toEqual([1, 2, 3]);
      const ids = new Set(cls.tabs.flatMap((tab) => tab.skills.map((skill) => skill.id)));
      expect(ids.size, cls.code).toBe(35);
      for (const tab of cls.tabs) {
        expect(tab.name, cls.code).not.toBe('');
        expect(new Set(tab.skills.map((skill) => `${String(skill.row)}/${String(skill.col)}`)).size, tab.name).toBe(tab.skills.length);
        for (const skill of tab.skills) {
          expect(skill.row).toBeGreaterThanOrEqual(1);
          expect(skill.col).toBeGreaterThanOrEqual(1);
          expect(skill.maxLevel).toBe(20);
          for (const req of skill.reqSkills) expect(ids.has(req), `${skill.id} → ${req}`).toBe(true);
        }
      }
    }
    const warlock = skills.classes.find((cls) => cls.code === 'war');
    expect(warlock?.name).toBe('Warlock');
    expect(warlock?.tabs.map((tab) => tab.name)).toEqual(['Demon', 'Eldritch', 'Chaos']);
    const tainted = warlock?.tabs.flatMap((tab) => tab.skills).find((skill) => skill.id === 'Summon Tainted');
    expect(tainted).toMatchObject({ name: 'Summon Tainted', reqLevel: 12, reqSkills: ['Summon Goatman'] });
  });

  it('detail every class skill and the item skills items grant, with an icon file per key (ESR 3.2.24)', () => {
    const { items, skills: details } = skillDetails;
    const treeIds = skills.classes.flatMap((cls) => cls.tabs.flatMap((tab) => tab.skills.map((skill) => `${cls.code}/${skill.id}`)));
    const classDetails = details.filter((skill) => skill.cls !== null);
    // Same skills, same order (class, tab, row, column) as the trees of skills.json
    expect(classDetails.map((skill) => `${skill.cls ?? ''}/${skill.id}`)).toEqual(treeIds);
    const itemSkills = details.filter((skill) => skill.cls === null);
    expect(itemSkills.length).toBeGreaterThan(150);
    expect(manifest.counts.skillDetails).toBe(details.length);
    expect(manifest.counts.skillDetailsItemSkills).toBe(itemSkills.filter((skill) => skill.origin === undefined).length);
    expect(manifest.counts.skillGrantItems).toBe(items.length);
    const grants = details.flatMap((skill) => skill.grantedBy ?? []);
    expect(manifest.counts.skillGrants).toBe(grants.length);
    expect(grants.length).toBeGreaterThan(2500);
    for (const grant of grants) expect(items[grant.item]).toBeDefined();
    for (const skill of itemSkills) expect(skill.grantedBy?.length, skill.id).toBeGreaterThan(0);

    const fireBolt = details.find((skill) => skill.id === 'Fire Bolt');
    expect(fireBolt).toMatchObject({ cls: 'sor', page: 1, element: 'Fire', mana: [2, 0.5], icon: 'so-0' });
    expect(fireBolt?.description[0]).toBe('Create a magical flaming missile to scorch your target');
    expect(fireBolt?.synergies?.map((synergy) => synergy.name)).toEqual(['Fire Ball', 'Rain of Fire', 'Molten Focus']);
    expect(fireBolt?.synergies?.[2]?.text).toBe('+12% Fire Damage per Level');
    // The old synergy layouts (dsc3 63 / 67 / 25) are synergies, not notes
    expect(details.find((skill) => skill.id === 'Phoenix Strike')?.synergies).toEqual(
      ['Fists of Fire', 'Claws of Thunder', 'Blades of Ice', 'Blade Nova'].map((name) => ({ name, text: '+6% All Damage per Level' }))
    );
    expect(details.find((skill) => skill.id === 'Feral Rage')?.synergies?.[0]).toEqual({
      name: 'Lycanthropy',
      text: '+1 Second per Level',
    });
    expect(details.find((skill) => skill.id === 'Petrify')?.synergies?.[0]).toEqual({
      name: 'Inner Sight',
      text: '+0.20 Seconds per Level',
    });

    // Combo bonuses: "If both A and B have 20 levels:" (ESR 3.3: 63 on 56 skills, 2 of them item skills); no other dsc3 notes left
    const combos = details.flatMap((skill) => (skill.comboBonuses ?? []).map((combo) => ({ skill, combo })));
    expect(manifest.counts.skillComboBonuses).toBe(combos.length);
    expect(combos.length).toBeGreaterThan(50);
    expect(details.filter((skill) => skill.notes !== undefined).map((skill) => skill.id)).toEqual([]);
    expect(details.find((skill) => skill.id === 'Splintering Javelin')?.comboBonuses).toEqual([
      {
        condition: 'If both Splintering Javelin and Eagle Eye have 20 levels',
        skills: [
          { name: 'Splintering Javelin', id: 'Splintering Javelin' },
          { name: 'Eagle Eye', id: 'Eagle Eye' },
        ],
        level: 20,
        text: ['Splintering Javelin has a 50% chance to release twice more splinters'],
      },
    ]);
    const unresolved: string[] = [];
    for (const { skill, combo } of combos) {
      expect(combo.level, skill.id).toBe(20);
      expect(combo.text.length, skill.id).toBeGreaterThan(0);
      for (const entry of combo.skills) {
        if (entry.id === undefined) unresolved.push(entry.name);
        // A class skill's combo names skills of its own class
        else if (skill.cls !== null)
          expect(details.find((other) => other.id === entry.id)?.cls, `${skill.id} → ${entry.id}`).toBe(skill.cls);
      }
    }
    // Blade Nova's "Any Finishing Move" is not one skill; Fanatic Swing's "All Elemental Armors" are the three armors
    expect(unresolved).toEqual(['Any Finishing Move']);
    expect(details.find((skill) => skill.id === 'Fanatic Swing')?.comboBonuses?.[1]?.skills.map((entry) => entry.id)).toEqual([
      'Fire Armor',
      'Shiver Armor',
      'Shock Armor',
    ]);
    const grantOf = (skill: string, item: string) =>
      details.find((entry) => entry.id === skill)?.grantedBy?.filter((grant) => items[grant.item]?.name === item);
    expect(grantOf('Teleport', 'Cactus Petal')).toEqual([expect.objectContaining({ how: 'charged', charges: 7, level: 1 })]);
    expect(grantOf('Rift Shot', 'Enigma')).toEqual([expect.objectContaining({ how: 'oskill', level: [10, 20] })]);
    // The unique Enigma (a mythical) grants Rift Shot; the Enigma runeword is a separate item
    expect(items[grantOf('Rift Shot', 'Enigma')?.[0]?.item ?? -1]?.kind).toBe('unique');
    expect(items.filter((item) => item.name === 'Enigma').map((item) => item.kind)).toEqual(['unique', 'runeword']);

    const iconKeys = new Set(details.flatMap((skill) => (skill.icon === undefined ? [] : [skill.icon])));
    expect(manifest.counts.skillIcons).toBe(iconKeys.size);
    for (const key of iconKeys) expect(existsSync(resolve(OUTPUT_DIR, 'icons/skills', `${key}.webp`)), key).toBe(true);
  });

  it('carry the ESR skill information page: oskill texts and mercenary skills (ESR 3.2.24)', () => {
    const details = skillDetails.skills;
    const byId = (id: string) => details.find((skill) => skill.id === id);
    const withInfo = details.filter((skill) => skill.infoPage !== undefined);
    const withMercs = details.filter((skill) => skill.mercenaries !== undefined);
    // 39 since ESR 3.4: the page's Oskills table has a "Barrage" row (38 before)
    expect(manifest.counts.skillInfoEntries).toBe(39);
    expect(byId('Barrage')?.infoPage?.text.join(' ')).toContain('Fire an arrow at 5 enemies within 10 yards');
    expect(manifest.counts.skillInfoSkills).toBe(withInfo.length);
    expect(manifest.counts.skillInfoMercenarySkills).toBe(withMercs.length);
    expect(manifest.counts.skillInfoUnmatched).toBe(0);
    expect(manifest.warnings.filter((warning) => warning.includes('skill_information.htm'))).toEqual([]);

    expect(byId('Warm Up')?.description).toEqual([]);
    expect(byId('Warm Up')?.infoPage?.text.join(' ')).toContain('2% attack speed');
    expect(byId('Fire Surge')?.infoPage?.heading).toBe('Fire/Cold/Lightning/Poison/Magic/Wind Surge');
    expect(byId('Fire Surge')?.infoPage?.text[0]).toMatch(/^A small area of effect instant spell damage skill\./);
    // Grouped headings with a multi-word member, an alias and same-name lookups by skills.txt id
    expect(byId('Fists of Fire Discharge')?.infoPage).toBeDefined();
    expect(byId('Axe Proc')?.infoPage?.heading).toBe('Axe Throw, Fire/Cold/Lightning/Magic Enhanced Axe');
    expect(byId('Super Nova')?.infoPage).toBeDefined();

    expect(byId('Fanaticism')?.mercenaries).toContainEqual({ hireling: 'Desert Mercenary', subtype: 'Comb - Nightmare' });
    expect(byId('Shout of the Ancients')?.mercenaries).toEqual([{ hireling: 'Barbarian', subtype: 'Offensive' }]);
    // The page's "Conduit" for a hireling is hireling.txt's "Conduit Hireling" (its own formulas), never the Sorceress
    // skill or the item skill of the same name
    expect(byId('Conduit Hireling')?.mercenaries).toEqual([{ hireling: 'Eastern Sorcerer', subtype: 'Lightning' }]);
    expect(byId('Whirlpool Hireling')?.mercenaries).toEqual([{ hireling: 'Eastern Sorcerer', subtype: 'Cold' }]);
    expect(byId('Conduit')?.mercenaries).toBeUndefined();
    expect(byId('Conduit Proc')?.mercenaries).toBeUndefined();
  });

  it('list the forging, D-stoning and gem meld options per slot family (ESR 3.2.24)', () => {
    const { forgings, stacking } = crafting;
    const ofKind = (kind: string) => forgings.filter((option) => option.kind === kind);
    expect(manifest.counts.craftingForgings).toBe(forgings.length);
    expect(manifest.counts.craftingStacking).toBe(stacking.length);
    const everySlot: CraftingSlot[] = ['weapon', 'shield', 'helmet', 'armor', 'gloves', 'boots', 'belt', 'amulet', 'ring'];

    expect(ofKind('skill').map((option) => option.key)).toEqual(classCodes);
    for (const option of ofKind('skill')) {
      expect(Object.keys(option.bySlot), option.key).toEqual(everySlot);
      expect(option.bySlot.ring?.[0], option.key).toMatch(new RegExp(`^\\+1 to ${option.label} Skill`));
    }
    expect(ofKind('all')).toHaveLength(1);
    expect(Object.keys(ofKind('all')[0]?.bySlot ?? {})).toEqual(everySlot);

    expect(ofKind('stat')).toHaveLength(7);
    const amethyst = ofKind('stat').find((option) => option.label === 'Chipped Amethyst');
    expect(amethyst?.bySlot.weapon).toEqual(['+48% Enhanced Damage']);
    expect(amethyst?.bySlot.armor).toEqual(['+48% Enhanced Defense']);
    expect(amethyst?.bySlot.gloves).toEqual(['+48% Enhanced Defense']);
    expect(amethyst?.bySlot.amulet).toEqual(['+12% Chance of Crushing Blow']);
    expect(amethyst?.bySlot.ring).toEqual(['+12% Chance of Crushing Blow']);

    // ES runes (I … Nul, r01–r45) and Kanji runes (Moon … God, r84–r97); ESR has no rune forging rows for the LoD runes.
    // ESR 3.4 took the Wo rows (r46) out of cubemain: "Indestructibility can no longer be forged (2x Wo)" (60 / 46 before)
    const runes = ofKind('rune');
    expect(runes).toHaveLength(59);
    expect(runes.filter((option) => option.key <= 'r46')).toHaveLength(45);
    expect(runes.some((option) => option.key === 'r46')).toBe(false);
    expect(runes.filter((option) => option.key >= 'r84')).toHaveLength(14);
    expect(runes.find((option) => option.key === 'r84')?.label).toBe('Moon Rune');
    // The glove row (the weapon bonus) overrides the armo row on gloves
    const runeI = runes.find((option) => option.key === 'r01');
    expect(runeI?.bySlot.gloves).toEqual(['+15% Enhanced Damage']);
    expect(runeI?.bySlot.boots).toEqual(['+30 Defense']);

    expect(ofKind('aura')).toHaveLength(8);
    for (const option of ofKind('aura')) expect(Object.keys(option.bySlot), option.key).toEqual(['amulet']);
    expect(ofKind('aura')[0]?.bySlot.amulet).toEqual(['Level 10 Blessed Aim Aura When Equipped']);

    for (const option of forgings) {
      for (const lines of Object.values(option.bySlot)) expect(lines.length, `${option.kind} ${option.key}`).toBeGreaterThan(0);
    }

    const dragonStone = stacking.find(
      (option) => option.kind === 'dstone' && option.material.code === 'ppp' && option.switchItem === undefined
    );
    expect(dragonStone?.material.label).toBe('Dragon Stone');
    expect(dragonStone?.bySlot.weapon).toMatchObject({
      lines: ['+5% Increased Attack Speed'],
      steps: [5, 4, 3, 2, 1],
      levelReq: 2,
      cap: 120,
      capLines: ['+120% Increased Attack Speed'],
    });
    const melds = stacking.filter((option) => option.kind === 'meld');
    expect(melds).toHaveLength(8);
    for (const option of melds) {
      expect(option.material.label, option.material.code).toMatch(/^Perfect /);
      expect(Object.keys(option.bySlot), option.material.code).toEqual(['weapon', 'shield', 'helmet', 'armor', 'gloves', 'boots', 'belt']);
      for (const step of Object.values(option.bySlot)) expect(step.steps).toBeUndefined();
    }
    for (const option of stacking.filter((entry) => entry.kind === 'dstone')) {
      for (const step of Object.values(option.bySlot)) {
        expect(step.lines.length, option.material.code).toBeGreaterThan(0);
        expect(step.levelReq).toBeGreaterThan(0);
        expect(step.steps?.length).toBeGreaterThan(0);
        expect(step.capLines?.length, option.material.code).toBe(step.cap === undefined ? undefined : step.lines.length);
      }
    }
  });

  it('cap every D-stoning but Forging Hammer on a weapon, counting only what D-stoning adds (ESR 3.3.03)', () => {
    const dstone = (material: string, switchItem?: string) =>
      crafting.stacking.find(
        (entry) => entry.kind === 'dstone' && entry.material.code === material && entry.switchItem?.code === switchItem
      );
    // ≤ 115 +5 … ≤ 119 +1: 120 → stops at 120
    expect(dstone('ppp')?.bySlot.weapon).toMatchObject({ cap: 120, capLines: ['+120% Increased Attack Speed'] });
    expect(dstone('ppp')?.bySlot.armor).toMatchObject({ cap: 120 });
    // +12 while < 500, +8 at 492: 500
    expect(dstone('sss')?.bySlot.weapon).toMatchObject({ cap: 500, capLines: ['+500% Bonus to Attack Rating'] });
    expect(dstone('hly')?.bySlot.armor).toMatchObject({ cap: 100, capLines: ['All Resists +100'] });
    expect(dstone('ttt', 'key')?.bySlot.helmet).toMatchObject({ cap: 256, capLines: ['+256 to Life'] });
    // The str-dex-enr-cap-group property group raises the shared cap stat
    expect(dstone('eee', 'key')?.bySlot.armor?.cap).toBe(200);
    // Light radius reduction: op 15, at least -4
    expect(dstone('eee', 'vps')?.bySlot.armor?.cap).toBe(-6);
    // The weapon Forging Hammer row has no cap condition
    expect(dstone('hh2')?.bySlot.weapon?.cap).toBeUndefined();
    const uncapped = crafting.stacking
      .filter((entry) => entry.kind === 'dstone')
      .flatMap((entry) =>
        Object.entries(entry.bySlot).flatMap(([slot, step]) => (step.cap === undefined ? [`${entry.material.code} ${slot}`] : []))
      );
    expect(uncapped).toEqual(['hh2 weapon']);
    // The cube page's D-stoning rows carry the same caps
    const weaponDragonStone = cube.rows.find((row) => row.family === 'dstoning' && row.inputs.join(' + ') === 'Weapon + Dragon Stone');
    expect(weaponDragonStone?.dstoneCaps).toEqual(['+120% Increased Attack Speed']);
  });

  it('list the tier of every weapon and armor row, non-spawnable unique bases and mythicals included (ESR 3.2.24)', () => {
    const values = Object.values(tierCodes);
    expect(manifest.counts.tierCodes).toBe(values.length);
    for (const tier of ['normal', 'exceptional', 'elite', 'mythical'] as const) {
      const key = `tierCodes${tier.charAt(0).toUpperCase()}${tier.slice(1)}`;
      expect(manifest.counts[key], key).toBe(values.filter((value) => value === tier).length);
    }
    expect(values.length).toBe(1067);
    // Non-spawnable unique bases (not in bases.json), a mythical, and rows without a tier
    expect(tierCodes).toMatchObject({ hax: 'normal', p01: 'normal', q00: 'exceptional', '7ha': 'elite', '2ap': 'normal', m01: 'mythical' });
    for (const code of ['rin', 'amu', 'jew', 'cm1', 'aq2', 'hst', 'q86']) expect(tierCodes[code], code).toBeUndefined();

    // Agrees with the Bases page (where those have a real family or are mythical) and the loot filter item tiers
    const tierOf = new Map(Object.entries(tierCodes));
    for (const base of bases) {
      if (base.kind === 'misc' || !tierOf.has(base.code)) continue;
      expect(tierOf.get(base.code), base.code).toBe(base.tier);
    }
    expect(bases.filter((base) => base.kind !== 'misc' && !tierOf.has(base.code)).map((base) => base.code)).toEqual([
      'gps',
      'ops',
      'gpm',
      'opm',
      'gpl',
      'opl',
      'aq2',
      'cq2',
      'q86',
      'qdf',
    ]);
    for (const item of lootfilter.items) if (item.tier !== undefined) expect(tierOf.get(item.code), item.code).toBe(item.tier);

    // Every set item and unique base has one except misc bases (rings, amulets, charms, jewels, stones) and quivers
    const setCodes = sets.flatMap((set) => set.items.map((item) => item.code));
    expect(setCodes.filter((code) => tierOf.has(code))).toHaveLength(246);
    const uniqueCodes = new Set(lootfilter.uniques.map((unique) => unique.code));
    expect([...uniqueCodes].filter((code) => tierOf.has(code))).toHaveLength(963);
  });

  it('name every stash item code, unique, set item and runeword by the ids a save stores (ESR 3.2.24)', () => {
    expect(stashNames.bases.map((base) => base.code)).toEqual(stash.items.map(([code]) => code));
    expect(manifest.counts.stashItemCodes).toBe(stashNames.bases.length);
    const typeCodes = new Set(types.map((type) => type.code));
    expect(stashNames.bases.filter((base) => !typeCodes.has(base.type)).map((base) => base.code)).toEqual([]);
    // Same rows and names as the loot filter data, except the coupon-named Azurewrath_old
    const lootUniques = new Map(lootfilter.uniques.map((unique) => [unique.id, unique]));
    expect(stashNames.uniques).toHaveLength(manifest.counts.stashUniques ?? -1);
    expect(stashNames.uniques.filter((unique) => lootUniques.get(unique.id)?.name !== unique.name && unique.unnamed !== true)).toEqual([]);
    expect(stashNames.uniques.filter((unique) => unique.coupon !== undefined)).toHaveLength(manifest.counts.stashCouponRecipes ?? -1);
    const lootSets = new Map(lootfilter.sets.map((item) => [item.id, item]));
    expect(stashNames.setItems.filter((item) => lootSets.get(item.id)?.name !== item.name)).toEqual([]);
    const setIds = new Set(stashNames.sets.map((set) => set.id));
    // Only items of retired sets name a set sets.txt lacks
    expect(stashNames.setItems.filter((item) => !setIds.has(item.set) && !item.set.endsWith('_old'))).toEqual([]);
    // Every runewords.json runeword has its name under the string id; the ids are distinct
    const runewordNames = new Map(stashNames.runewords.map((entry) => [entry.key, entry.name]));
    expect(runewords.filter((runeword) => runewordNames.get(runeword.key) !== runeword.name).map((runeword) => runeword.key)).toEqual([]);
    expect(new Set(stashNames.runewords.map((entry) => entry.id)).size).toBe(stashNames.runewords.length);
    expect(stashNames.runewords.find((entry) => entry.id === 63086)).toMatchObject({ key: 'Runeword584', name: 'Cow' });
    expect(stashNames.runewords.filter((entry) => entry.gemword === true)).toHaveLength(9);
    expect(stash.gemwords).toEqual(stashNames.runewords.filter((entry) => entry.gemword === true).map((entry) => entry.id));
    // the coupons and home pages load stash.json only: no names in it
    expect(Object.keys(stash)).toEqual([
      'grid',
      'stats',
      'items',
      'coupons',
      'couponTiers',
      'gemwords',
      'characterStats',
      'characterClasses',
    ]);
  });

  it('give the stash item text every saved stat, its strings and the name tables by the ids a save stores (ESR 3.2.24)', () => {
    // every stat a save can hold (stash.json: Save Bits > 0) has its display columns, and only those
    expect(itemText.stats.map((def) => def !== null)).toEqual(stash.stats.map((entry) => entry !== null));
    // the strings closure: every description key is there, except the ESR keys no string table has
    const missing = new Set(['MaxMagDmgPerLvl', 'ModStr3kSum', 'ModStr3u2', 'ModStrMagMastery']);
    const keys = itemText.stats.flatMap((def) =>
      def === null ? [] : [def.descstrpos, def.descstrneg, def.descstr2, def.dgrpstrpos, def.dgrpstrneg, def.dgrpstr2]
    );
    expect(keys.filter((key) => key !== undefined && key !== '' && !(key in itemText.strings) && !missing.has(key))).toEqual([]);
    for (const key of missing) expect(itemText.strings[key]).toBeUndefined();
    // magic names: 1-based (affixes.json ids are 0-based rows), the same text as affixes.json where it has one
    const tables = { p: itemText.magicPrefixes, s: itemText.magicSuffixes, a: itemText.autoAffixes };
    expect(affixes.filter((affix) => affix.name !== '' && tables[affix.kind][affix.id + 1] !== affix.name)).toEqual([]);
    expect(tables.p[0]).toBeNull();
    // the vanilla rare name table: suffixes 1-155, prefixes 156-201, all resolved
    expect(itemText.rareNames).toHaveLength(202);
    expect(itemText.rareNames.slice(1).filter((name) => name === null)).toEqual([]);
    expect([itemText.rareNames[1], itemText.rareNames[155], itemText.rareNames[156], itemText.rareNames[201]]).toEqual([
      'Bite',
      'Flange',
      'Beast',
      'Corruption',
    ]);
    expect(itemText.lowQuality).toEqual(['Crude', 'Cracked', 'Damaged', 'Low Quality']);
    expect(itemText.superior).toBe('Superior');
    // skills: every loot-filter skill (class trees and every skill a property names) with the class index, plus the
    // skill ids above 1023 the loot filter leaves out (Long Shot 1555, Delirium Proc 1557)
    const textSkills = new Map(itemText.skills.map((skill) => [skill.id, skill]));
    expect((lootfilter.skills ?? []).filter((skill) => textSkills.get(skill.id)?.name !== skill.name)).toEqual([]);
    expect(itemText.skills.map((skill) => skill.id)).toEqual([...textSkills.keys()].sort((a, b) => a - b));
    expect([textSkills.get(1555)?.name, textSkills.get(1557)?.name]).toEqual(['Long Shot', 'Delirium Proc']);
    expect(itemText.classes.map((cls) => cls.name.slice(0, 3).toLowerCase())).toEqual([...CLASS_CODES]);
    expect(itemText.monsters.filter((name) => name !== null)).toHaveLength(manifest.counts.itemTextMonsters ?? -1);
    // lazy and small: fetched only by /stash/items
    // base data, socket fillers and required levels (ESR 3.2.24): gloves take the weapon column of the N Rune
    expect(itemText.bases.tgl).toMatchObject({ str: 45 });
    expect(itemText.bases.tgl?.gem).toBeUndefined();
    expect(itemText.bases.gsd).toMatchObject({ d1: [12, 20], d2: [25, 42], str: 100, dex: 60 });
    // throw damage only on throwable types (ESR fills maxmisdam on wands, orbs, claws …)
    expect(
      ['7gi', '7ma', '7cr', '6l7', '6sw', 'ob1', 'ob2', '0yw', 'm23'].filter((code) => itemText.bases[code]?.dt !== undefined)
    ).toEqual([]);
    expect(itemText.bases.jav?.dt).toBeDefined();
    expect(Object.keys(itemText.socketables).length).toBeGreaterThan(170);
    expect(Object.values(itemText.socketables).filter((columns) => columns.every((column) => column.length === 0))).toEqual([]);
    expect(itemText.levels.uniques.length).toBeGreaterThan(1000);
    expect(manifest.files.itemtext?.bytes).toBeLessThan(520_000);
  });

  it('resolve the merc/helm name collision and class-only bases', () => {
    expect(types.find((type) => type.code === 'merc')?.name).toBe('Helm (merc)');
    expect(types.find((type) => type.code === 'helm')?.name).toBe('Helm');
    expect(bases.filter((base) => base.cls !== null).length).toBeGreaterThan(0);
    expect(manifest.counts.classes).toBe(8);
  });
});

const CODE = /^[a-z0-9]{2,4}$/;

/**
 * Base names keyed by code from the ESR docs pages (the grid layout since ESR 3.4): a `.dg-r` row whose first cell is
 * the name; armors.htm has the code in its `Code` cell, weapons.htm in a `<span class="code">` inside the name cell.
 */
function readHtmBaseNames(file: string): Map<string, string> {
  const doc = new DOMParser().parseFromString(readFileSync(file, 'utf-8'), 'text/html');
  const names = new Map<string, string>();
  for (const row of doc.querySelectorAll('.dg-r')) {
    const first = row.querySelector(':scope > .dg-c');
    if (first === null) continue;
    const codeSpan = first.querySelector('span.code');
    const code = (codeSpan ?? row.querySelector(':scope > [data-label="Code"]'))?.textContent.trim() ?? '';
    const name = [...first.childNodes]
      .filter((node) => node !== codeSpan)
      .map((node) => node.textContent ?? '')
      .join('')
      .trim();
    if (name !== '' && CODE.test(code) && !names.has(code)) names.set(code, name);
  }
  return names;
}

interface QualityAffixRow {
  weight: number;
  lines: string[];
  /** Grouped view only: the "Item Type" cell (itypes) and its "Excluded:" list (etypes) */
  itypes?: string[];
  etypes?: string[];
}

/** One Stats cell of docs/quality_affixes.htm as lines (`<br>`-separated, tags stripped, blank lines dropped) */
function htmLines(cell: Element): string[] {
  return cell.innerHTML
    .split(/<br\s*\/?>/)
    .map((part) => stripHtmlTags(part).replace(/\s+/g, ' ').trim())
    .filter((line) => line !== '');
}

/**
 * docs/quality_affixes.htm: the "Grouped" view (every qualityitems.txt row in file order with its rarity, item types and
 * exclusions) and the "Expanded" view (one table per item type with the rarity of every row it can roll).
 */
function readQualityAffixesPage(file: string): {
  grouped: QualityAffixRow[];
  sections: Map<string, QualityAffixRow[]>;
  /** Section name → item type code, from the expanded view's "[Name]" jump links (`#code`) */
  sectionTypes: Map<string, string>;
} {
  const doc = new DOMParser().parseFromString(readFileSync(file, 'utf-8'), 'text/html');
  // A data row: `.dg-r` with a Rarity, a Stats and (grouped view) an Item Type cell
  const cell = (row: Element, label: string) => row.querySelector(`:scope > [data-label="${label}"]`);
  const dataRows = (view: Element | null) =>
    [...(view?.querySelectorAll('.dg-r') ?? [])].filter((row) => /^\d+$/.test(cell(row, 'Rarity')?.textContent.trim() ?? ''));
  const statLines = (row: Element) => {
    const stats = cell(row, 'Stats');
    return stats === null ? [] : htmLines(stats);
  };
  const grouped = dataRows(doc.getElementById('affix-view-grouped')).map((row) => {
    const [types = '', excluded = ''] = (cell(row, 'Item Type')?.textContent ?? '').split('Excluded:');
    const codes = (text: string) =>
      text
        .split(',')
        .map((code) => code.trim())
        .filter((code) => code !== '');
    return {
      weight: Number(cell(row, 'Rarity')?.textContent.trim()),
      lines: statLines(row),
      itypes: codes(types),
      etypes: codes(excluded),
    };
  });
  const expanded = doc.getElementById('affix-view-expanded');
  const sectionTypes = new Map(
    [...(expanded?.querySelectorAll('.esr-chips a[href^="#"]') ?? [])].map((link) => [
      link.textContent.trim().replace(/^\[|\]$/g, ''),
      link.getAttribute('href')?.slice(1) ?? '',
    ])
  );
  const sections = new Map<string, QualityAffixRow[]>();
  for (const grid of expanded?.querySelectorAll('.dg') ?? []) {
    // The title row without its "back to top" link
    const title = grid.querySelector(':scope > .dg-t');
    const name = [...(title?.childNodes ?? [])]
      .filter((node) => !(node instanceof Element && node.classList.contains('esr-top-link')))
      .map((node) => node.textContent ?? '')
      .join('')
      .trim();
    if (name === '') continue;
    sections.set(
      name,
      dataRows(grid).map((row) => ({ weight: Number(cell(row, 'Rarity')?.textContent.trim()), lines: statLines(row) }))
    );
  }
  return { grouped, sections, sectionTypes };
}

/** The official D-Stoning section's sections and the builds slot families they cover */
const DSTONE_DOC_SLOTS: Readonly<Record<string, readonly CraftingSlot[]>> = {
  Weapon: ['weapon'],
  'Torso/Helm/Shield': ['armor', 'helmet', 'shield'],
  'Gloves/Belt/Boots': ['gloves', 'belt', 'boots'],
  'Ring/Amulet': ['ring', 'amulet'],
};

interface DstoneDocCap {
  section: string;
  material: string;
  switchItem: string | undefined;
  cap: number;
}

/**
 * The "(Capped at N)" of every D-stoning row of the Cube Recipes page, with its section and ingredients. Since ESR 3.4
 * a section is a title row (`.dg-t` "D-Stoning Weapon") inside a grid, followed by that grid's `.dg-r` rows up to the
 * next title row
 */
function readDstoneDocCaps(file: string): DstoneDocCap[] {
  const doc = new DOMParser().parseFromString(readFileSync(file, 'utf-8'), 'text/html');
  const caps: DstoneDocCap[] = [];
  // The section title row and the grid it sits in (the Tinkering grid follows the Ring/Amulet rows)
  let section: { name: string; grid: Element | null } | null = null;
  for (const row of doc.querySelectorAll('.dg-t, .dg-r')) {
    if (row.classList.contains('dg-t')) {
      const header = /^D-Stoning (.+)$/.exec(row.textContent.replace(/\s+/g, ' ').trim())?.[1];
      section = header !== undefined && header in DSTONE_DOC_SLOTS ? { name: header, grid: row.closest('.dg') } : null;
      continue;
    }
    if (section === null || row.closest('.dg') !== section.grid) continue;
    const cells = [...row.querySelectorAll(':scope > .dg-c')];
    const [inputCell, outputCell] = cells;
    if (cells.length !== 2 || inputCell === undefined || outputCell === undefined) continue;
    // A row that holds a whole nested grid is layout, not a recipe
    if (row.querySelector('.dg') !== null) continue;
    const cap = /Capped at (-?\d+)/.exec(outputCell.textContent)?.[1];
    if (cap === undefined) continue;
    const [, material = '', switchItem] = inputCell.innerHTML
      .split(/<br\s*\/?>/)
      .map((part) => stripHtmlTags(part).replace(/\s+/g, ' ').trim());
    caps.push({ section: section.name, material, switchItem: switchItem === '' ? undefined : switchItem, cap: Number(cap) });
  }
  return caps;
}

describe.skipIf(!existsSync(ESR_DIR))('game data generated from the ESR clone', () => {
  const generated = generateBundles(readEsrSources(ESR_DIR));
  const htm = new Map([
    ...readHtmBaseNames(resolve(ESR_DIR, 'docs/weapons.htm')),
    ...readHtmBaseNames(resolve(ESR_DIR, 'docs/armors.htm')),
  ]);
  const gear: BaseItem[] = generated.bases.bases.filter((base) => base.kind !== 'misc');

  it('produces the committed bundles (run npm run game-data:generate if this fails)', () => {
    expect(serializeBundle(generated.types)).toBe(typesText);
    expect(serializeBundle(generated.bases)).toBe(basesText);
    expect(serializeBundle(generated.runewords)).toBe(runewordsText);
    expect(serializeBundle(generated.affixes)).toBe(affixesText);
    expect(serializeBundle(generated.sources)).toBe(sourcesText);
    expect(serializeBundle(generated.lootfilter)).toBe(lootfilterText);
    expect(serializeBundle(generated.enhance)).toBe(enhanceText);
    expect(serializeBundle(generated.cube)).toBe(cubeText);
    expect(serializeBundle(generated.materials)).toBe(materialsText);
    expect(serializeBundle(generated.sets)).toBe(setsText);
    expect(serializeBundle(generated.skills)).toBe(skillsText);
    expect(serializeBundle(generated.skilldetails)).toBe(skillDetailsText);
    expect(serializeBundle(generated.skillcalc)).toBe(skillCalcText);
    expect(serializeBundle(generated.skillnotes)).toBe(skillNotesText);
    expect(serializeBundle(generated.skillquestions)).toBe(skillQuestionsText);
    expect(serializeBundle(generated.crafting)).toBe(craftingText);
    expect(serializeBundle(generated.tiers)).toBe(tiersText);
    expect(serializeBundle(generated.areas)).toBe(areasText);
    expect(serializeBundle(generated.stash)).toBe(stashText);
    expect(serializeBundle(generated.stashnames)).toBe(stashNamesText);
    expect(serializeBundle(generated.itemtext)).toBe(itemTextText);
    expect(serializeBundle(generated.terrorzones)).toBe(terrorZonesText);
    expect(serializeBundle(generated.modifiers)).toBe(modifiersText);
    expect(serializeBundle(generated.masteries)).toBe(masteriesText);
    expect(serializeBundle(generated.specializations)).toBe(specializationsText);
    expect(serializeBundle(generated.mercenaries)).toBe(mercenariesText);
    expect(serializeBundle(generated.killledger)).toBe(killLedgerText);
    expect(serializeBundle(generated.combat)).toBe(combatText);
  });

  // ESR 3.3: the page's Rarity column is stale. It still prints the 3.2.24 superior-affixes.toml weights by row
  // number (0 mismatches against the old table), while 3.3 inserted rows mid-file and moved the weights into the
  // qualityitems.txt frequency column (e.g. +1 to All Skills, row 29: page 100, frequency 5). An upstream page issue
  // (question for the mod author), so the rows, their text, itypes / etypes and every item type section's row set are
  // still checked against the page, the weights are not.
  it('rolls the superior rows of docs/quality_affixes.htm, per row and per item type (ESR 3.4; weights not compared)', () => {
    const superior = readSuperiorAffixes(generated.bases);
    expect(superior).not.toBeNull();
    if (superior === null) return;
    const page = readQualityAffixesPage(resolve(ESR_DIR, 'docs/quality_affixes.htm'));
    // The page shows Enhanced Defense rows with their max only ("+40%" for ac% 20-40); since ESR 3.3 it prints the bleed
    // string's "over %.2f seconds" unformatted (upstream docs generator), so the duration is not compared
    const lines = (row: QualityAffixRow | { text: string[] }) =>
      ('text' in row ? row.text : row.lines)
        .map((line) => line.replace(/^\+\(\d+ to (\d+)\)% Enhanced Defense$/, '+$1% Enhanced Defense'))
        .map((line) => line.replace(/ Bleed Damage over (?:%\.2f|[\d.]+) seconds$/, ' Bleed Damage over # seconds'))
        .sort();

    expect(page.grouped).toHaveLength(superior.rows.length);
    superior.rows.forEach((row, index) => {
      const doc = page.grouped[index];
      expect(doc?.itypes, `row ${String(index)} itypes`).toEqual(row.itypes);
      expect(doc?.etypes, `row ${String(index)} etypes`).toEqual(row.etypes);
      expect(doc === undefined ? [] : lines(doc), `row ${String(index)} text`).toEqual(lines(row));
    });

    // Every item type section: the rows a base of exactly that type rolls, in row order
    const typeByCode = new Map(generated.types.types.map((type) => [type.code, type]));
    // 51 since ESR 3.4 (52 before): the page shows the two claw types (itemtypes.txt h2h1 "Hand to Hand 1" and h2h2
    // "Hand to Hand 2", both unchanged) as one section "Claws" (#h2h1); the h2h2 rolls are compared with it below
    expect(page.sections.size).toBe(51);
    expect(page.grouped.length).toBeGreaterThan(100);
    const rollsOf = (code: string) => {
      const type = typeByCode.get(code);
      if (type === undefined) return undefined;
      const kind = type.ancestors.includes('weap') ? 'weapon' : 'armor';
      return superiorRollsFor(superior.rows, { kind, type: type.code, ancestors: type.ancestors }).rolls.map((roll) => lines(roll.row));
    };
    for (const [name, docRows] of page.sections) {
      const rolls = rollsOf(page.sectionTypes.get(name) ?? '');
      expect(rolls, name).toBeDefined();
      expect(docRows.length, name).toBeGreaterThan(0);
      expect(rolls, name).toEqual(docRows.map((row) => lines(row)));
    }
    expect(page.sectionTypes.get('Claws')).toBe('h2h1');
    expect(rollsOf('h2h2')).toEqual(page.sections.get('Claws')?.map((row) => lines(row)));
  });

  it('caps the D-stonings like the official D-Stoning Caps, within one step (ESR 3.4)', () => {
    const docCaps = readDstoneDocCaps(resolve(ESR_DIR, 'docs/Eastern Sun Resurrected Cube Recipes.html'));
    // 22 weapon, 16 torso / helm / shield, 16 gloves / belt / boots and 21 ring / amulet rows
    expect(docCaps).toHaveLength(75);
    const mismatches: string[] = [];
    for (const entry of docCaps) {
      const option = crafting.stacking.find(
        (candidate) =>
          candidate.kind === 'dstone' && candidate.material.label === entry.material && candidate.switchItem?.label === entry.switchItem
      );
      const name = `${entry.section}: ${[entry.material, entry.switchItem].filter((part) => part !== undefined).join(' + ')}`;
      for (const slot of DSTONE_DOC_SLOTS[entry.section] ?? []) {
        const step = option?.bySlot[slot];
        if (step === undefined) {
          mismatches.push(`${name} on ${slot}: no option`);
          continue;
        }
        // The page rounds: the D-stoning stops once its total passes the condition value, up to one step past it
        const largest = Math.max(...(step.steps ?? []).map(Math.abs));
        if (step.cap === undefined || Math.abs(step.cap - entry.cap) > largest)
          mismatches.push(`${name} on ${slot}: ${step.cap === undefined ? 'no cap' : String(step.cap)}, page ${String(entry.cap)}`);
      }
    }
    // Where the rows disagree with the page (ESR 3.3.03); the bundle follows the rows
    expect(mismatches).toEqual([
      'Weapon: Forging Hammer on weapon: no cap, page 500',
      'Torso/Helm/Shield: Holy Symbol on armor: 100, page 150',
      'Torso/Helm/Shield: Holy Symbol on helmet: 100, page 150',
      'Torso/Helm/Shield: Holy Symbol on shield: 100, page 150',
    ]);
  });

  it('numbers uniques, sets, stats and sounds like the *ID / *Index comment columns where those are consistent', () => {
    const commentIds = (file: string, column: string) => {
      const [header = '', ...lines] = readFileSync(resolve(ESR_DIR, 'Eastern_Sun_Resurrected.mpq/data/global/excel', file), 'utf-8')
        .split(/\r?\n/)
        .filter((line) => line.trim() !== '');
      const i = header.split('\t').indexOf(column);
      return lines.map((line) => line.split('\t')[i]?.trim() ?? '');
    };
    const byId = (entries: { id: number }[], ids: string[]) => entries.every((entry) => ids[entry.id] === String(entry.id));
    expect(byId(generated.lootfilter.uniques, commentIds('uniqueitems.txt', '*ID'))).toBe(true);
    expect(byId(generated.lootfilter.sets, commentIds('setitems.txt', '*ID'))).toBe(true);
    expect(byId(generated.lootfilter.stats, commentIds('itemstatcost.txt', '*ID'))).toBe(true);
    // sounds.txt *Index is hand-maintained and repeats 11949 for the Leoric taunt rows (ESR 3.2.12); the game uses the row
    expect(commentIds('sounds.txt', '*Index')).toHaveLength(generated.lootfilter.sounds.length);
  });

  it('labels the verified source examples', () => {
    const kinds = (name: string) => generated.sources.items.find((item) => item.name === name)?.labels.map((label) => label.kind);
    const labelTexts = (name: string) => generated.sources.items.find((item) => item.name === name)?.labels.map((label) => label.text);
    expect(labelTexts('Pelta Lunata')).toEqual(['Cube: Ancient Coupon']);
    expect(kinds("Krok's Basher")).toEqual(['drop', 'gamble']);
    expect(kinds("Mephisto's Will")).toEqual(['maps']);
    expect(labelTexts('Frostmourne')).toEqual(['Drops from The Lich King']);
    expect(labelTexts('Annihilus')).toEqual(['Drops from Diablo Clone']);
    expect(kinds('Hellfire Torch')).toEqual(['plugin']);
    expect(kinds('Kill Ledger')).toEqual(['cube']);
    expect(kinds('Orb of Anointment')).toEqual(['maps']);
    expect(labelTexts('Forging Hammer')).toEqual(['Cube', "Drops from Bloodwitch the Wild, Uldyssian's Hound"]);
  });

  it('names spawnable bases like the ESR docs pages (≥ 95 % overlap)', () => {
    // The pages are read at all: 660 weapons.htm rows and 414 armors.htm rows with a name and a code (ESR 3.4)
    expect(htm.size).toBe(660 + 414);
    const htmNames = new Set(htm.values());
    const missing = gear.filter((base) => !htmNames.has(base.name));
    const differing = gear.filter((base) => htm.has(base.code) && htm.get(base.code) !== base.name);
    console.log(
      `Docs oracle: ${String(gear.length - missing.length)}/${String(gear.length)} base names found, ${String(differing.length)} differ by code`
    );
    if (missing.length > 0) console.log(`Base names not in the docs: ${missing.map((b) => `${b.code}=${b.name}`).join(', ')}`);
    if (differing.length > 0) {
      console.log(`Names differing by code: ${differing.map((b) => `${b.code}: "${b.name}" vs "${htm.get(b.code) ?? ''}"`).join(', ')}`);
    }
    expect((gear.length - missing.length) / gear.length).toBeGreaterThanOrEqual(0.95);
  });
});

// --- areas.json ---------------------------------------------------------------------------------------------------

describe('committed areas bundle', () => {
  const byId = new Map(areas.map((area) => [area.id, area]));

  it('lists unique ids whose connections resolve, with the manifest counts', () => {
    expect(byId.size).toBe(areas.length);
    expect(manifest.counts.areas).toBe(areas.length);
    for (const area of areas) {
      expect(area.name).not.toBe('');
      for (const id of area.connections) expect(byId.has(id), `${area.name} → ${String(id)}`).toBe(true);
    }
  });

  it('has the five map tiers of four zones each on the fixed level ladder, plus the unique map', () => {
    for (const tier of [1, 2, 3, 4, 5]) {
      const maps = areas.filter((area) => area.tier === tier);
      expect(new Set(maps.map((area) => area.group)).size).toBe(4);
      for (const area of maps) if (area.level !== null) expect(area.level).toEqual(Array(3).fill(100 + 2 * (tier - 1)));
    }
    expect(areas.filter((area) => area.uniqueMap === true).map((area) => area.name)).toEqual(['The Hidden Vault']);
  });

  it('keeps the towns (waypoint, no level) and no map entrance or removed level', () => {
    const towns = ['Rogue Encampment', 'Lut Gholein', 'Kurast Docks', 'The Pandemonium Fortress', 'Harrogath'];
    for (const name of towns)
      expect(areas.find((area) => area.name === name)).toMatchObject({ waypoint: true, level: null, terrain: 'town' });
    expect(areas.filter((area) => area.terrain === 'town')).toHaveLength(towns.length);
    expect(byId.has(0)).toBe(false);
    expect(byId.get(2)?.name).toBe('Blood Moor');
    for (const id of REMOVED_LEVELS) expect(byId.has(id), String(id)).toBe(false);
    expect(manifest.counts.areasHiddenRemoved).toBe(REMOVED_LEVELS.length);
    // The rows that took over the removed levels' names are the only ones left with them
    for (const name of ['Jail Level 2', 'Catacombs Level 3'])
      expect(
        areas.filter((area) => area.name === name),
        name
      ).toHaveLength(1);
  });

  it('links two areas only both ways, and enters every map zone through one map item, without a waypoint', () => {
    for (const area of areas)
      for (const id of area.connections) expect(byId.get(id)?.connections, `${area.name} → ${String(id)}`).toContain(area.id);
    const maps = areas.filter((area) => area.tier !== undefined || area.uniqueMap === true);
    expect(maps.some((area) => area.waypoint)).toBe(false);
    const zones = new Set(maps.map((area) => area.group));
    const entries = maps.filter((area) => area.mapItem !== undefined);
    expect(new Set(entries.map((area) => area.group))).toEqual(zones);
    expect(entries).toHaveLength(zones.size);
    expect(new Set(entries.map((area) => area.mapItem)).size).toBe(entries.length);
    expect(manifest.counts.areasWithMapItem).toBe(entries.length);
  });
});

// --- skillquestions.json (the Help with the app page) ------------------------------------------------------------

describe('committed skillquestions bundle (Help with the app)', () => {
  const questions = JSON.parse(skillQuestionsText) as SkillQuestionsBundle;
  const ids = new Set(skillDetails.skills.map((skill) => skill.id));

  it('holds every question a note uses, the question-only notes and the hidden lines of the manifest counts', () => {
    expect(manifest.files.skillquestions?.bytes).toBeLessThan(120_000);
    const used = new Set(
      [...Object.values(skillNotes.skills).flat(), ...questions.questionOnly.map((entry) => entry.note)].map((note) => note.question)
    );
    expect(Object.keys(questions.questions).sort()).toEqual([...used].sort());
    expect(questions.questionOnly).toHaveLength(manifest.counts.skillNotesQuestionOnly ?? -1);
    expect(questions.hiddenLines).toHaveLength(manifest.counts.skillCalcHiddenUncertain ?? -1);
    for (const { skill } of [...questions.questionOnly, ...questions.hiddenLines]) expect(ids.has(skill), skill).toBe(true);
    for (const line of questions.hiddenLines) expect(line.reason.length, `${line.skill} ${line.key}`).toBeGreaterThan(0);
  });
});

// --- skillnotes.json ----------------------------------------------------------------------------------------------

describe('committed skillnotes bundle (tooltip vs game files)', () => {
  const notesOf = (id: string) => skillNotes.skills[id] ?? [];
  const all = Object.values(skillNotes.skills).flat();

  it('is small, keyed by skilldetails.json skills in their order, and every note has a question and cells', () => {
    expect(manifest.files.skillnotes?.bytes).toBeLessThan(150_000);
    const order = skillDetails.skills.map((skill) => skill.id);
    const keys = Object.keys(skillNotes.skills);
    expect(keys.every((id) => order.includes(id))).toBe(true);
    expect(keys).toEqual([...keys].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
    for (const note of all) {
      expect(note.question, note.says).toMatch(/^Q\d\d$/);
      expect(note.says.length).toBeGreaterThan(0);
      expect(note.gives.length).toBeGreaterThan(0);
    }
    expect(all.filter((note) => note.source === 'curated').every((note) => note.evidence.length > 0)).toBe(true);
    expect(manifest.counts.skillNotes).toBe(all.length);
    expect(manifest.counts.skillNotesAuto).toBe(all.filter((note) => note.source === 'auto').length);
    expect(manifest.counts.skillNotesCurated).toBe(all.filter((note) => note.source === 'curated').length);
    // The questions also cover the question-only items (not on the card)
    expect(manifest.counts.skillNoteQuestions).toBeGreaterThanOrEqual(new Set(all.map((note) => note.question)).size);
  });

  it('has no skillnotes warnings (a curated note whose cells or quote changed is re-checked, then updated)', () => {
    expect(manifest.warnings.filter((warning) => warning.startsWith('skillnotes:'))).toEqual([]);
  });

  it('finds the exact disagreements of ESR 3.3.04 (automatic)', () => {
    const auto = (id: string, kind: string) => notesOf(id).filter((note) => note.source === 'auto' && note.kind === kind);
    expect(auto('Mirrored Blades', 'dead-synergy').map((note) => note.gives)).toEqual([
      "+0, since Mirrored Blades calc3 multiplies Blade Warp's hard points by Param9, which is blank",
    ]);
    expect(auto('Fist of the Heavens', 'dead-synergy').map((note) => note.question)).toEqual(['Q02']);
    expect(auto('Spearstorm', 'dead-synergy')).toHaveLength(2);
    expect(auto('Dragon Fury', 'combo-chance').map((note) => note.gives)).toEqual([
      'a 15% chance (calc4 rolls randomgenerator > 850 of 0–1000)',
    ]);
    expect(auto('Blizzard', 'synergy-value').map((note) => note.says)).toEqual(['Orb of Winter: +6% Cold and Freeze Length per Level']);
    expect(auto('Hailstorm', 'no-op').map((note) => note.question)).toEqual(['Q06']);
    expect(auto('Abyss', 'no-op')).toHaveLength(1);
    expect(auto('Cyclone Armor', 'display-formula').map((note) => note.gives)).toEqual([
      '0 seconds as the cooldown without Rain Passive (localdelay)',
    ]);
    // Hard to tell = not on the card (owner rule 2026-11-15): the unit notes and a state a missile may apply with its own
    // length stay on the question list
    expect(all.filter((note) => note.kind === 'unit')).toEqual([]);
    expect(notesOf('Undead Frenzy')).toEqual([]);
    // srvstfunc 39 skills last calc2 frames, as their tooltips say (Dragon Talon 125 = 5 s); the Valkyrie gets its
    // passives through sumskill columns; Fire Swarm's 150% may be a total over its bolts (a question only)
    expect(notesOf('Dragon Talon')).toEqual([]);
    expect(notesOf('Valkyrie').filter((note) => note.kind === 'dead-synergy')).toEqual([]);
    expect(notesOf('Fire Swarm')).toEqual([]);
    expect(manifest.counts.skillNotesQuestionOnly).toBeGreaterThan(0);
    // Reviewed as not a disagreement (the bone nova missiles read Pierce Flesh and Bone)
    expect(notesOf('Soul Reaper Mastery').filter((note) => note.source === 'auto')).toEqual([]);
  });
});

// --- skillcalc.json -----------------------------------------------------------------------------------------------

describe('committed skillcalc bundle', () => {
  const index = indexSkillCalc(skillCalc);
  /** The value spans of a line at levels 1 / 20 / 30 / 50 (synergies: every listed one at 20, or none) */
  const spans = (id: string, key: string, synergies = false, levels = [1, 20, 30, 50]) => {
    const skill = index.record(id);
    if (skill === undefined) throw new Error(`no skillcalc record for ${id}`);
    const synergyPoints = synergies ? maxSynergyPoints(skill, index) : {};
    const row = skillTable(skill, index, levels, { synergyPoints }).find((entry) => entry.key === key);
    return row?.cells.map((cell) => (cell.unavailable === true ? null : cell.span));
  };
  const lineKey = (id: string, label: string) => {
    const skill = index.record(id);
    const row = skill === undefined ? undefined : skillTable(skill, index, [20]).find((entry) => entry.label === label);
    if (row === undefined) throw new Error(`no "${label}" line on ${id}`);
    return row.key;
  };

  it('covers every skilldetails skill in the same order, with rows for every referenced skill (ESR 3.2.24)', () => {
    expect(skillCalc.skills.map((skill) => skill.id)).toEqual(skillDetails.skills.map((skill) => skill.id));
    expect(manifest.counts.skillCalcSkills).toBe(skillCalc.skills.length);
    expect(manifest.counts.skillCalcLines).toBe(skillCalc.skills.reduce((sum, skill) => sum + skill.lines.length, 0));
    expect(manifest.counts.skillCalcRows).toBe(skillCalc.rows.length);
    expect(manifest.counts.skillCalcMissiles).toBe(skillCalc.missiles.length);
    for (const skill of skillCalc.skills) {
      expect(index.skill(skill.id), skill.id).toBeDefined();
      for (const id of skill.synergies ?? []) expect(index.skill(id)?.maxlvl, `${skill.id} → ${id}`).toBeGreaterThan(0);
      for (const line of skill.lines)
        for (const text of [line.a, line.b]) if (text !== undefined) expect(skillCalc.texts[text], `${skill.id} ${line.key}`).toBeDefined();
    }
    // Every class skill has per-level lines; most item skills too
    const classIds = new Set(skillDetails.skills.filter((skill) => skill.cls !== null).map((skill) => skill.id));
    const withLevelLines = skillCalc.skills.filter((skill) => skill.lines.some((line) => line.key.startsWith('desc')));
    expect(withLevelLines.filter((skill) => classIds.has(skill.id))).toHaveLength(classIds.size);
    expect(manifest.counts.skillCalcSkillsWithLevelLines).toBe(withLevelLines.length);
    expect(manifest.counts.skillCalcLines).toBeGreaterThan(2500);
    expect(manifest.files.skillcalc?.bytes).toBeLessThan(450_000);
  });

  it('reproduces the reference values of Fire Ball, with and without synergies', () => {
    const damage = lineKey('Fire Ball', 'Fire Damage: …');
    expect(spans('Fire Ball', damage)).toEqual(['10-20', '80-128', '160-228', '360-468']);
    expect(spans('Fire Ball', damage, false, [110])).toEqual(['960-1188']);
    expect(index.record('Fire Ball')?.synergies).toEqual(['Fire Bolt', 'Rain of Fire', 'Molten Focus']);
    expect(spans('Fire Ball', damage, true)).toEqual(['58-116', '464-742', '928-1322', '2088-2714']);
    expect(spans('Fire Ball', lineKey('Fire Ball', 'Mana Cost: …'))).toEqual(['5', '14.5', '19.5', '29.5']);
    expect(spans('Fire Ball', lineKey('Fire Ball', 'Radius: … yards'))).toEqual(['4', '5.3', '6', '7.3']);
    expect(spans('Fire Ball', lineKey('Fire Ball', 'Enemy Fire Resist: …%'))).toEqual(['-10', '-20', '-25', '-35']);
  });

  it('reproduces the reference values of other class and item skills', () => {
    expect(spans('Blizzard', lineKey('Blizzard', 'Cold Damage: …'))).toEqual(['6-12', '76-120', '156-220', '356-460']);
    expect(spans('Fanaticism', lineKey('Fanaticism', 'Physical Damage: …%'))).toEqual(['+50', '+240', '+340', '+540']);
    expect(spans('Fanaticism', lineKey('Fanaticism', '…% Base Attack Speed'))).toEqual(['+15', '+28', '+35', '+48']);
    expect(spans('Might', lineKey('Might', 'Physical Damage: …%'))).toEqual(['+50', '+392', '+572', '+932']);
    expect(spans('Raise Skeleton', lineKey('Raise Skeleton', 'Defense: …'))).toEqual(['22', '828', '1716', '4452']);
    expect(spans('Whirlwind', lineKey('Whirlwind', 'Attack Rating: …%'))).toEqual(['+15', '+300', '+450', '+750']);
    expect(spans('Hellfire Lance', lineKey('Hellfire Lance', 'Fire Damage: …'))).toEqual(['8-10', '256-296', '516-576', '1156-1256']);
    expect(spans('Rift Shot', lineKey('Rift Shot', 'Mana Cost: …'))).toEqual(['20', '58', '78', '118']);
  });

  it('compiles formulas like the game (ternary and minus rules) and keeps lines unlisted synergies switch on', () => {
    // Cloak of Shadows aurastatcalc3 -(cond)?0:(10+lvl/2) negates the whole ternary
    expect(spans('Cloak of Shadows', lineKey('Cloak of Shadows', 'Enemy Physical Resist: …%'), false, [1, 20])).toEqual(['-10', '-20']);
    // Sharpened Focus ((lvl>0)?5:0+lvl/5)…: (cond ? 5 : 0) + lvl/5
    expect(spans('Sharpened Focus', lineKey('Sharpened Focus', 'Enemy Physical Resist: …%'), false, [1, 20])).toEqual(['-5', '-14']);
    expect(spans('Sharpened Focus', lineKey('Sharpened Focus', 'Enemy Elemental and Poison Resists: …%'), false, [20])).toEqual(['-24']);
    // Weaken reads every curse's hard points through Attack's calc1 without listing them
    expect(index.record('Weaken')?.unlistedSynergies).toContain('Amplify Damage');
    expect(spans('Weaken', lineKey('Weaken', 'Enemy Elemental Resist: …%'), true, [20])).toEqual(['-115']);
    // lines that are 0 without points in another class skill are shown
    expect(spans('Werewolf', lineKey('Werewolf', 'Max Life: …%'), true, [20])).toEqual(['+96']);
    for (const [id, keys] of [
      ['Fire Claws', ['desc4']],
      ['Poison Weapon', ['desc4', 'desc5']],
      ['Bone Armor', ['desc4', 'desc5']],
      ['Werebear', ['desc5']],
    ] as const)
      for (const key of keys)
        expect(
          index.record(id)?.lines.some((line) => line.key === key),
          `${id} ${key}`
        ).toBe(true);
    // ESR 3.4 took two lines out of this group. Fury's "Enemy Physical Resist" (desc4 → desc5, ast1*clc6): calc6 gained
    // *(stat('randomgenerator'.accr)>850), the combo's 15% roll, so it has no value to show. Reap Souls' "Up to -N%
    // Enemy Poison Resist" (dsc2-1) prints ast6 (ast5 before), and the row has no aurastat6: it always reads 0
    expect(index.record('Fury')?.lines.some((line) => line.ca === 'ast1*clc6')).toBe(false);
    expect(index.record('Reap Souls')?.lines.some((line) => line.key === 'dsc2-1')).toBe(false);
    expect(index.record('Fury')?.hiddenOtherLines).toBe(1);
    expect(index.record('Reap Souls')?.hiddenOtherLines).toBe(1);
    for (const skill of skillCalc.skills)
      for (const id of skill.unlistedSynergies ?? []) expect(index.skill(id)?.maxlvl, id).toBeGreaterThan(0);
  });

  it('lists only unlisted synergies whose points can change a value, one input per skill', () => {
    // Fire Ball reads Zap, Conduit, Storm Nexus and Static Focus only behind an ascendancy gate that is always 0 here
    expect(index.record('Fire Ball')?.unlistedSynergies).toBeUndefined();
    expect(index.record('Werewolf')?.unlistedSynergies).toEqual(['Lycanthropy']);
    const counts = skillCalc.skills.reduce(
      (sum, skill) => ({
        skills: sum.skills + (skill.unlistedSynergies === undefined ? 0 : 1),
        inputs: sum.inputs + (skill.unlistedSynergies?.length ?? 0),
      }),
      { skills: 0, inputs: 0 }
    );
    // ESR 3.3: Shuriken Trap's unlisted "Shuriken" synergy became a listed one (patch: added synergy for damage bonus).
    // The old synergy layouts (dsc3 line functions 63 / 67 / 25) and Dance of Death's written-out Spearstorm line are
    // listed synergies since they are read as such (Maul's Lycanthropy, Dance of Death's Spearstorm, …)
    // The summon life lines (shown since the calculator computes line function 13) add Blood Oath (the Warlock summons),
    // Bone Mastery (Bone Prison) and Call of the Wild (Spirit of Nature); Legendary Arrow's Weapon Damage line (clc0) Pierce
    // Corpse Explosion's and Sanctuary's "A, B, C: bonus" dsc3 lists are listed synergies since 2026-11 (5 + 6 inputs)
    // The summon life lines are hidden as uncertain since 2026-11-15 (owner rule), and their inputs with them
    // ESR 3.4: Reap Souls (Bone Armor) and Fury (Werewolf) left the list with the two lines above (64 / 214 before)
    expect(counts).toEqual({ skills: 62, inputs: 212 });
    // Blizzard's tooltip lists Orb of Winter twice: one input
    const blizzard = index.record('Blizzard');
    expect(blizzard === undefined ? [] : synergyInputs(blizzard, index).map((input) => input.id)).toEqual([
      'Raging Gale',
      'Orb of Winter',
      'Glacial Focus',
    ]);
  });

  it('keeps the skilldetails.json fixed lines in the order the calculator shows them', () => {
    let compared = 0;
    for (const detail of skillDetails.skills) {
      const record = index.record(detail.id);
      if (detail.lines === undefined || record === undefined) continue;
      const texts = evaluateSkill(record, index, defaultContext(record, { level: 20 })).map((result) => result.text);
      const positions = detail.lines.map((line) => texts.indexOf(line)).filter((position) => position >= 0);
      if (positions.length < 2) continue;
      compared++;
      expect(positions, detail.id).toEqual([...positions].sort((a, b) => a - b));
    }
    expect(compared).toBeGreaterThan(10);
  });

  /** A line's text at one level (synergy points by id, or none) */
  const textAt = (id: string, key: string, level: number, options: Omit<SkillCalcOptions, 'level'> = {}) => {
    const skill = index.record(id);
    if (skill === undefined) throw new Error(`no skillcalc record for ${id}`);
    const line = evaluateSkill(skill, index, defaultContext(skill, { ...options, level })).find((entry) => entry.key === key);
    return line === undefined || line.unavailable === true ? null : line.text;
  };

  it('reads the D2R code table: clc0, ps10-14, the Param13-20 pairs, m1nm, missile rad, mael (ESR 3.3.04)', () => {
    // clc0 = calc10 (Weapon Damage lines `clc0*100/128`)
    expect(textAt('Frenzy', 'dsc2-1', 1)).toBe('125% Weapon Damage');
    expect(textAt('Frenzy', 'dsc2-1', 20, { synergyPoints: { Warpath: 20 } })).toBe('150% Weapon Damage');
    expect(textAt('Tornado Shot', 'dsc2-1', 1)).toBe('20% Weapon Damage');
    expect(textAt('Legendary Arrow', 'dsc2-1', 1)).toBe('40% Weapon Damage');
    expect(textAt('Legendary Arrow', 'dsc2-1', 20, { synergyPoints: { Pierce: 20 } })).toBe('45% Weapon Damage');
    expect(textAt('Mirrored Blades', 'dsc2-1', 1)).toBe('100% Weapon Damage');
    expect(textAt('Mirrored Blades', 'dsc2-1', 20, { synergyPoints: { 'Eldritch Mastery': 20 } })).toBe('150% Weapon Damage');
    // ln43 = Param13 + (lvl-1) × Param14 through passivecalc9-11 (ps10, ps11)
    expect(spans('Bind Demon', 'desc5', false, [1, 2, 10, 20, 30])).toEqual(['11-15', '14-19', '54-72', '140-187', '266-355']);
    expect(spans('Bind Demon', 'desc6', false, [1, 10, 20, 30])).toEqual(['+3', '+14', '+37', '+71']);
    // m1nm / m1xm (descmissile1 with the caster's mastery, 0 here) and the missile Radius formula
    expect(spans('Miasma Chains', 'desc2', false, [1, 10, 20, 30])).toEqual(['0-1', '3-5', '11-14', '26-30']);
    expect(textAt('Miasma Chains', 'dsc2-3', 1)).toBe('Miasma Radius: 2 Yards');
    expect(textAt('Miasma Chains', 'dsc2-3', 1, { synergyPoints: { 'Enhanced Entropy': 20 } })).toBe('Miasma Radius: 7 Yards');
    expect(spans('Abyss', 'desc5', false, [1, 10, 20])).toEqual(['50-75', '300-350', '625-750']);
    // mael: the caster's elemental mastery, 0 for a bare character
    expect(spans('Meteor Sentry', 'desc3', false, [1, 10, 20])).toEqual(['4-9', '56-103', '168-262']);
  });

  it('shows an ambiguous descmissile code only when both candidate missiles agree (Overseer Volley)', () => {
    // m2eo: descmissile1 (D2MOO) or 2 (Data Guide), firebolt and coldbolt have the same damage
    expect(textAt('Overseer Volley', 'desc3', 10)).toBe('Average Cold Damage: 225-375');
    expect(spans('Overseer Volley', 'desc3', false, [1, 10, 20, 30])).toEqual(['18-37', '225-375', '600-825', '1275-1575']);
    // me3o: coldbolt (D2MOO) or lightbolt (Data Guide) differ: hidden until checked in game
    expect(index.record('Overseer Volley')?.lines.some((line) => line.key === 'desc2')).toBe(false);
    expect(manifest.counts.skillCalcHiddenUnsupported).toBe(2);
  });

  it('hides the lines whose value is uncertain (owner rule 2026-11-15)', () => {
    // StrSkillManaCostPerSecond is only in strings-legacy; summon life (line function 13: the tooltip may show monstats
    // minHP or maxHP). ESR 3.4 fixed Hatchet Flurry's axes line: calc1 reads stat('hatchetflurryaxebonus') where 3.3 read
    // skill('Lumberjack Passive'.lvl), no skills.txt row, so the line is shown again (25 hidden lines before)
    expect(textAt('Hatchet Flurry', 'desc4', 20)).toBe('4 Axes');
    expect(index.record('Bind Demon')?.lines.some((line) => line.key === 'desc1')).toBe(false);
    expect(skillCalc.skills.flatMap((skill) => skill.lines).some((line) => line.type === 13)).toBe(false);
    expect(manifest.counts.skillCalcHiddenUncertain).toBe(24);
    expect(manifest.counts.skillCalcSummonLifeLines).toBe(0);
    expect(manifest.counts.skillCalcLegacyStrings).toBe(0);
    // No shown line carries an in-game check reason: what stays is well-founded
    expect(manifest.counts.skillCalcChecks).toBe(0);
    expect(skillCalc.skills.flatMap((skill) => skill.lines).some((line) => line.check !== undefined)).toBe(false);
    expect(manifest.counts.skillCalcHiddenEngine).toBe(0);
  });

  it("evaluates with the bare character's base speed stats and prints printf flags", () => {
    // Attack calc5 reads attackrate - 100: 0 for the base 100, so Maelstrom Cascade keeps 1 javelin per second
    // (desc4 since ESR 3.4: skilldesc.txt gained a "Damage" line at descline2)
    expect([1, 40, 110].map((level) => textAt('Maelstrom Cascade', 'desc4', level))).toEqual([
      '1 Javelins per Second',
      '1 Javelins per Second',
      '1 Javelins per Second',
    ]);
    // Conviction's synergy strings use %-d
    expect(textAt('Conviction', 'dsc3-2', 1)).toBe('Holy Fire: -1% Fire resist per level');
  });

  it('hides engine-computed, character-stat and always-zero lines', () => {
    // Hellfire Lance's cooldown is 0 without its item effect
    expect(index.record('Hellfire Lance')?.lines.some((line) => line.key === 'dsc2-1')).toBe(false);
    // Righteous Fire's damage scales with maximum life
    expect(index.record('Righteous Fire')?.hiddenStatLines).toBeGreaterThan(0);
    expect(manifest.counts.skillCalcHiddenStat).toBe(skillCalc.skills.reduce((sum, skill) => sum + (skill.hiddenStatLines ?? 0), 0));
  });
});

// --- terrorzones.json ----------------------------------------------------------------------------------------------

describe('committed terrorzones bundle', () => {
  const areaIds = new Map(areas.map((area) => [area.id, area.name]));

  it('carries the manifest version, an exact 64-bit seed and a usable config', () => {
    expect(Object.keys(terrorZones)).toEqual(['esrVersion', 'config', 'boosts', 'zones']);
    expect(terrorZones.esrVersion).toBe(manifest.esrVersion);
    expect(terrorZones.config.seed).toMatch(/^\d+$/);
    expect(BigInt(terrorZones.config.seed) < 2n ** 64n).toBe(true);
    expect(terrorZones.config.zoneMinutes).toBeGreaterThan(0);
    expect(terrorZones.config.breakMinutes).toBeGreaterThanOrEqual(0);
    expect(manifest.files.terrorzones?.bytes).toBeLessThan(20_000);
  });

  it('has a boost per game version and difficulty, inside the monster level bounds', () => {
    expect(terrorZones.boosts.map((boost) => `${boost.version}:${String(boost.difficulty)}`)).toEqual([
      'expansion:0',
      'expansion:1',
      'expansion:2',
      'rotw:0',
      'rotw:1',
      'rotw:2',
    ]);
    for (const boost of terrorZones.boosts) expect(boost.minLevel).toBeLessThan(boost.maxLevel);
    expect(manifest.counts.terrorZoneBoosts).toBe(terrorZones.boosts.length);
  });

  it('names every zone group, with unique ids and areas as areas.json names them', () => {
    expect(new Set(terrorZones.zones.map((zone) => zone.id)).size).toBe(terrorZones.zones.length);
    expect(manifest.counts.terrorZoneGroups).toBe(terrorZones.zones.length);
    // ESR 3.2.24: 22 groups ESR-Zone01 … ESR-Zone22 in file order
    expect(terrorZones.zones.length).toBeGreaterThanOrEqual(2);
    for (const zone of terrorZones.zones) {
      expect(zone.labels.length, zone.id).toBeGreaterThan(0);
      expect(zone.areas.length, zone.id).toBeGreaterThan(0);
      for (const area of zone.areas) expect(areaIds.get(area.id), `${zone.id} ${String(area.id)}`).toBe(area.name);
    }
    expect(manifest.counts.terrorZoneAreas).toBe(terrorZones.zones.reduce((sum, zone) => sum + zone.areas.length, 0));
  });
});

// --- modifiers.json -----------------------------------------------------------------------------------------------

describe('committed modifiers bundle (ESR 3.2.24)', () => {
  const stat = (name: string) => modifiers.stats.find((entry) => entry.stat === name);
  const kind = (key: string) => modifiers.kinds.find((entry) => entry.key === key);
  const fact = (key: string) => modifiers.facts.find((entry) => entry.key === key);

  it('lists about 480 used stats, each in one kind, with unique kind keys', () => {
    const used = modifiers.stats.filter((entry) => entry.items > 0);
    expect(used.length).toBeGreaterThan(450);
    expect(used.length).toBeLessThan(560);
    expect(manifest.counts.modifierStatsUsed).toBe(used.length);
    expect(manifest.counts.modifierStats).toBe(modifiers.stats.length);
    expect(manifest.counts.modifierKinds).toBe(modifiers.kinds.length);
    expect(new Set(modifiers.kinds.map((entry) => entry.key)).size).toBe(modifiers.kinds.length);
    const kindKeys = new Set(modifiers.kinds.map((entry) => entry.key));
    const ids = new Set(modifiers.stats.map((entry) => entry.id));
    for (const entry of modifiers.stats) {
      expect(kindKeys.has(entry.kind), entry.stat).toBe(true);
      expect(entry.examples.length, entry.stat).toBeLessThanOrEqual(12);
      // every item is in one list, so the per-list counts add up to the item count
      expect(entry.items, entry.stat).toBe(Object.values(entry.usage).reduce((sum, count) => sum + count, 0));
    }
    const inKinds = modifiers.kinds.flatMap((entry) => entry.stats);
    expect(new Set(inKinds).size).toBe(inKinds.length);
    for (const id of inKinds) expect(ids.has(id)).toBe(true);
    expect(manifest.files.modifiers?.bytes).toBeLessThan(400_000);
  });

  it('pins the key modifier stats', () => {
    expect(kind('deadly-strike')?.items).toBeGreaterThan(0);
    expect(stat('item_deadlystrike')).toMatchObject({ id: 141, kind: 'deadly-strike' });
    expect(stat('item_deadlystrike')?.items).toBeGreaterThan(100);
    expect(stat('criticaldamage')).toMatchObject({ id: 434, kind: 'critical-damage', vanilla: 'esr' });
    expect(stat('item_crushingblow')?.events?.map((event) => event.func)).toEqual([16, 16]);
    // Open Wounds: only non-spawnable "of Wounding" suffixes have it, and ESR removed its item events (bleed replaces it)
    expect(stat('item_openwounds')).toMatchObject({ id: 135, items: 0, vanilla: 'changed' });
    expect(stat('item_openwounds')?.events).toBeUndefined();
    expect(kind('open-wounds')?.items).toBe(0);
    expect(stat('bleedmindam')?.items).toBeGreaterThan(0);
    // ESR fires thorns on missile hits too, and on-kill casts through the on-death function
    expect(stat('item_attackertakesdamage')?.changed).toEqual(expect.arrayContaining(['itemevent2']));
    expect(stat('item_skillonkill')?.events?.[0]?.func).toBe(30);
    expect(stat('item_hp_perlevel')?.op?.formula).toBe('maxhp += value × character level / 8');
    expect(stat('lifedrainmindam')?.text).toBe('%+d%% Physical Damage Leeched as Life');
  });

  it('pins the difficulty and plugin facts', () => {
    expect(fact('difficulty.LifeStealDivisor')).toMatchObject({ value: [1, 25, 150], vanilla: [1, 2, 3] });
    expect(fact('difficulty.ManaStealDivisor')?.value).toEqual([1, 15, 75]);
    expect(fact('difficulty.ResistPenalty')?.value).toEqual([0, -80, -150]);
    expect(fact('difficulty.PlayerDamagePercentVSPrimeEvil')?.value).toEqual([100, 50, 25]);
    expect(fact('crushingBlow.share')?.value).toEqual({
      monster: 12.5,
      champion: 12.5,
      unique: 6.25,
      super_unique: 2,
      act_boss: 2,
      minion: 12.5,
      mercenary: 5,
      player: 5,
    });
    // ESR 3.3 corrected the config comment of `unique = 25` ("25 -> 6.25 % of current life"; 3.2.24 said 12.5 %), so the
    // comment/value mismatch note and warning are gone
    expect(manifest.warnings.filter((warning) => warning.startsWith('modifiers:'))).toEqual([]);
    expect(fact('crushingBlow.ranged')?.value).toBe(100);
    // ESR 3.3: crushing-blow.toml [effectiveness] reads "+x% Crushing Blow Damage" (itemstatcost.txt crushingblow_damage)
    expect(fact('crushingBlow.effectivenessStat')?.value).toBe(1045);
    expect(fact('criticalDamage.stat')?.value).toBe(434);
    expect(fact('criticalDamage.basePercent')?.value).toBe(200);
    expect(fact('dodge.cap')?.value).toEqual({ dodge: 75, avoid: 75, evade: 75 });
    expect(fact('castRate.cap')?.value).toBe(500);
    expect(fact('castRate.maxRate')?.value).toBe(196);
    expect(fact('magicFind.tail')?.value).toEqual({ unique: 10, set: 10, rare: 10 });
    expect(fact('attackRating.curve')?.value).toMatchObject({
      pivotRatio: 5,
      steepness: 5,
      tail: 3,
      lateTail: 1,
      minChance: 0,
      maxChance: 100,
    });
    expect(fact('bleed.stats')?.value).toEqual({ min: 435, max: 436, length: 437, state: 62 });
    expect(fact('resist.floor')?.value).toBe(-1000);
    expect(fact('charstats.BlockFactor')?.value).toMatchObject({ Amazon: 5, Paladin: 6, Sorceress: 4 });
    for (const entry of modifiers.facts) expect(entry.source.file, entry.key).not.toBe('');
  });
});

// --- masteries.json ------------------------------------------------------------------------------------------------

describe('committed masteries bundle (ESR 3.3)', () => {
  const baseByCode = new Map(bases.map((base) => [base.code, base]));
  const skillById = new Map(skillDetails.skills.map((skill) => [skill.id, skill]));

  // ESR 3.3: one weapon-mastery-<weapon> property per specialisation (was the weaponmastery value 1 … 60); the page
  // now lists the Warlock Void Blade too
  it('has the 20 specialisations of docs/weapon_mastery.html, each with effects', () => {
    expect(masteries.masteries.map((mastery) => `${mastery.property.replace('weapon-mastery-', '')} ${mastery.label}`)).toEqual([
      'stag-bow Stag Bow',
      'reflex-bow Reflex Bow',
      'precision-bow Precision Bow',
      'maiden-spear Maiden Spear',
      'maiden-pike Maiden Pike',
      'maiden-javelin Maiden Javelin',
      'ninja-to Ninja To',
      'tribal-hatchet Tribal Hatchet',
      'oak-branch Oak Branch',
      'soul-hunter Soul Hunter',
      'ritualistic-dagger Ritualistic Dagger',
      'wretched-scythe Wretched Scythe',
      'blessed-edge Blessed Edge',
      'mana-blade Mana Blade',
      'orb-1 Orb',
      'orb-2 Orb',
      'claws-1 Claw',
      'claws-2 Claw',
      'void-blade-1 Void Blade',
      'void-blade-2 Void Blade',
    ]);
    // ESR 3.3: the Blacksmith perk True Master lets any weapon take any specialisation
    expect(masteries.anyWeaponPerk).toEqual({ title: 'True Master', tree: 'Blacksmith' });
    // Orb + Chipped Ruby: the skills whose formulas read weapon_mastery_orb_1 (the cooldown ×3)
    expect(
      masteries.masteries
        .find((mastery) => mastery.property === 'weapon-mastery-orb-1')
        ?.effects.map((effect) => [effect.heading, effect.skills])
    ).toEqual([
      ['Spells', ['Conflagrate', 'Rain of Fire', 'Lightning Hydra', 'Storm Nexus', 'Time Stop', 'Blizzard', 'Orb of Winter', 'Permafrost']],
    ]);
    for (const mastery of masteries.masteries) {
      expect(mastery.effects.length, mastery.label).toBeGreaterThan(0);
      // The Anvil Stone in every apply recipe, three Thawing Potions in every remove recipe
      expect(
        mastery.inputs.some((input) => input.code === 'qqq'),
        mastery.label
      ).toBe(true);
      expect(
        mastery.remove.some((input) => input.code === 'wms' && input.qty === 3),
        mastery.label
      ).toBe(true);
    }
    // baseNames (111 codes) lets the Weapon Masteries page avoid the 364 KB bases.json
    expect(manifest.files.masteries?.bytes).toBeLessThan(24_000);
  });

  it('names known bases of the class, known items and class skills only', () => {
    for (const mastery of masteries.masteries) {
      for (const code of mastery.bases) expect(baseByCode.get(code)?.cls, `${mastery.label} ${code}`).toBe(mastery.cls);
      for (const input of [...mastery.inputs, ...mastery.remove]) expect(masteries.names[input.code], input.code).toBeDefined();
      expect(masteries.names[mastery.token]).toBe('Awakened Weapon Mastery Token');
      for (const effect of mastery.effects) {
        expect(effect.skills.length, `${mastery.label}: ${effect.heading}`).toBeGreaterThan(0);
        for (const id of effect.skills) {
          expect(skillById.get(id)?.cls, id).toBe(mastery.cls);
          expect(masteries.skillNames[id]).toBe(skillById.get(id)?.name);
        }
      }
    }
    expect(masteries.names[masteries.token]).toBe('Weapon Mastery Token');
  });

  it('records the known string and row slips as warnings', () => {
    // ESR 3.3 fixed the 3.2.24 Celestial Blade remove row (0be) and u28desc (Maiden Pike), ESR 3.3.03 the awaken row (0bs → 0be)
    expect(manifest.warnings.filter((warning) => warning.startsWith('masteries:'))).toEqual([
      'masteries: Wretched Scythe (weapon-mastery-wretched-scythe): mod total-magic-resist -100 has no item text; shown as "-100% Magic Resist (no item line; why your magic resist is always 0)"',
      'masteries: u39desc (Claw, weapon-mastery-claws-2) names Crushed Gem, Chipped Skull, Anvil Stone; the rows take Dragon Stone, Anvil Stone, Chipped Skull',
      // The text and the skills.txt formulas disagree; the page keeps to the text, these go to esr:review
      'masteries: Oak Branch (weapon-mastery-oak-branch): the formulas of Twin Fangs, Ferocious Bite, Thunderclaws read weapon_mastery_oak_branch, the text does not name them',
      'masteries: Oak Branch (weapon-mastery-oak-branch): the text names Contagion, whose formulas do not read weapon_mastery_oak_branch',
      'masteries: Ritualistic Dagger (weapon-mastery-ritualistic-dagger): the text names Terror, Confuse, whose formulas do not read weapon_mastery_ritualistic_dagger',
      'masteries: Blessed Edge (weapon-mastery-blessed-edge): the formulas of Crucify, Vengeance, Judgement read weapon_mastery_blessed_edge, the text does not name them',
    ]);
  });

  it('has 17 weapon families with unique slugs, and the known gaps of the rows', () => {
    const slugs = masteries.masteries.map((mastery) => mastery.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(new Set(masteries.masteries.map((mastery) => mastery.token)).size).toBe(17);
    // Orb, Claw and Void Blade: one token, two options that differ by the gem
    for (const label of ['Orb', 'Claw', 'Void Blade']) {
      expect(masteries.masteries.filter((mastery) => mastery.label === label).length, label).toBe(2);
    }
    // The official page says "any class weapon", but no apply row takes the knuckles
    expect(masteries.noMasteryBases).toEqual(['kkl', '9kl', '0kl', 'arm', '9rm', '0rm'].map((code) => ({ code, cls: 'ass' })));
    for (const { code } of masteries.noMasteryBases) expect(masteries.baseNames[code], code).toBeDefined();
    const others = masteries.masteries.flatMap((mastery) => mastery.otherBases ?? []);
    expect(others.filter((entry) => entry.kind === 'lod').map((entry) => entry.code)).toEqual(['q80', 'q77', 'q81', 'q78', 'q79', 'q82']);
    expect(others.filter((entry) => entry.kind === 'mythical').map((entry) => entry.code)).toEqual([
      'm53',
      'm54',
      'm55',
      'm56',
      'm57',
      'm59',
    ]);
    expect(others.filter((entry) => entry.kind === 'other')).toEqual([]);
    for (const mastery of masteries.masteries) {
      for (const code of [...mastery.bases, ...(mastery.otherBases ?? []).map((entry) => entry.code)]) {
        expect(masteries.baseNames[code], code).toBeDefined();
      }
    }
    expect(masteries.noRunewords).toBe(true);
    expect(masteries.pageRules).toEqual({ mapBossChance: 25, zakarumChance: 75 });
  });

  it('notes where the official page reads differently', () => {
    expect(masteries.pageDiffs.map((diff) => [diff.mastery, diff.subject])).toEqual([
      ['stag-bow', 'Stag Bow › Poison, Immolation, Freezing, Lightning Arrow'],
      ['maiden-spear', 'Maiden Spear › Fend'],
      ['orb-1', 'Orb › skills line 1'],
    ]);
    expect(masteries.masteries.find((mastery) => mastery.slug === 'claws-2')?.pageNotes).toEqual([
      'this damage bonus does not apply for discharge procs',
    ]);
  });
});

// --- killledger.json -----------------------------------------------------------------------------------------------

describe('committed killledger bundle (ESR 3.3)', () => {
  const iconIndex = JSON.parse(readText('icons')) as IconsBundle;
  const iconExists = (token: string) => {
    const key = token.slice(2);
    if (token.startsWith('i:')) return [iconIndex.items, iconIndex.bases, iconIndex.quest].some((section) => Object.hasOwn(section, key));
    if (token.startsWith('t:')) return Object.hasOwn(iconIndex.types, key);
    if (token.startsWith('u:')) return Object.hasOwn(iconIndex.uniques, key);
    return false;
  };
  const allIngredients = [
    ...killLedger.tiers.flatMap((tier) => tier.ingredients),
    ...killLedger.bosses.flatMap((boss) => boss.ingredients),
  ];

  it('has the 7 kill bonuses in ascending order', () => {
    expect(killLedger.tiers.map((tier) => tier.kills)).toEqual([500, 5000, 10_000, 50_000, 100_000, 1_000_000, 10_000_000]);
    expect(killLedger.tiers.map((tier) => tier.tier)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const tier of killLedger.tiers) expect(tier.bonus.length, String(tier.tier)).toBeGreaterThan(0);
  });

  it('has 17 bosses, each with a monster, an area, a map tier and a bonus', () => {
    expect(killLedger.bosses).toHaveLength(17);
    for (const boss of killLedger.bosses) {
      expect(boss.monsters.length, boss.name).toBeGreaterThan(0);
      expect(boss.areas.length, boss.name).toBeGreaterThan(0);
      expect(boss.tier, boss.name).toBeGreaterThan(0);
      expect(boss.bonus.length, boss.name).toBeGreaterThan(0);
      expect(boss.ingredients.length, boss.name).toBeGreaterThan(0);
    }
    expect(killLedger.bosses.find((boss) => boss.id === 'eternal-ancients')?.monsters).toHaveLength(3);
    expect(killLedger.bosses.find((boss) => boss.id === 'the-lich-king')?.killValues).toEqual([40, 48]);
    expect(killLedger.bosses.find((boss) => boss.id === 'rathma')?.killValues).toEqual([208, 210, 99, 100]);
  });

  it('resolves every ingredient and the book to an icon', () => {
    for (const ingredient of allIngredients) {
      expect(ingredient.icon, ingredient.name).not.toBeNull();
      expect(iconExists(ingredient.icon ?? ''), `${ingredient.name}: ${ingredient.icon ?? ''}`).toBe(true);
    }
    expect(iconExists(killLedger.item.icon ?? ''), killLedger.item.icon ?? '').toBe(true);
    expect(iconExists(killLedger.item.source.pack.icon ?? ''), 'Starter Pack').toBe(true);
  });

  it('reads the 60 second window, the source and the tooltip from the files', () => {
    expect(killLedger.windowSeconds).toBe(60);
    expect(killLedger.item.source.classes).toBe(8);
    expect(killLedger.item.source.pack.name).toBe('Starter Pack');
    expect(killLedger.item.tooltip).toContain('+1% to Summon Damage per 50 Energy Points');
  });

  it('lists the known differences from the official page', () => {
    expect(killLedger.pageDiffs).toEqual([
      { subject: "Lucion's Whisper name", files: "Lucion's Whisper", page: 'Lucion Whisper' },
      { subject: 'Ancient Fallen Angel name', files: 'Ancient Fallen Angel', page: 'Fallen Ancient Angel' },
      { subject: 'Eternal Ancients ingredients', files: 'Maple Leaf + Flawed Tainted Tourmaline', page: 'Maple Leaf + Flawed Tourmaline' },
    ]);
  });
});

// --- specializations.json ------------------------------------------------------------------------------------------

describe('committed specializations bundle (ESR 3.3)', () => {
  const perks = specializations.trees.flatMap((tree) => tree.perks.map((perk) => ({ tree, perk })));
  const familyIds = new Set(cube.families.map((family) => family.id));

  it('has the 4 trees of docs/specializations.htm with 15 perks each, 3 per row, and the plugin rules', () => {
    expect(specializations.trees.map((tree) => [tree.slug, tree.perks.length])).toEqual([
      ['alchemist', 15],
      ['blacksmith', 15],
      ['jeweler', 15],
      ['archaeologist', 15],
    ]);
    expect(specializations.rules).toMatchObject({
      pointLevels: [45, 60, 75, 90],
      unlockPoints: 1,
      maxPoints: 5,
      perksPerRow: 3,
      unlearnCost: 5,
      respecToken: { code: 'toa', recipe: { code: 'ppp', qty: 4 } },
      shard: { code: 'u42', name: 'Mystical Shard' },
      token: { code: 'u43', name: 'Mystical Tesseract', shards: 10, family: 'specializations', levels: [45, 60, 75, 90] },
      shardsOnlyBeforeUnlock: true,
    });
    for (const tree of specializations.trees) {
      expect(tree.summary, tree.name).toBeDefined();
      for (const [i, perk] of tree.perks.entries()) {
        expect([perk.row, perk.column], perk.title).toEqual([Math.floor(i / 3) + 1, (i % 3) + 1]);
        expect(perk.description, perk.title).not.toBe('');
      }
    }
    expect(manifest.files.specializations?.bytes).toBeLessThan(40_000);
  });

  it('keeps unique slugs (the ?tree= / ?perk= links) and an icon for every perk', () => {
    expect(new Set(specializations.trees.map((tree) => tree.slug)).size).toBe(4);
    for (const tree of specializations.trees) expect(new Set(tree.perks.map((perk) => perk.slug)).size, tree.name).toBe(15);
    expect(perks.find(({ perk }) => perk.title === 'Hidden Elixirs')?.perk.slug).toBe('hidden-elixirs');
    for (const { perk } of perks) {
      expect(perk.icon, perk.title).toBeDefined();
      expect(existsSync(resolve(OUTPUT_DIR, 'icons/specializations', `${String(perk.icon)}.webp`)), perk.title).toBe(true);
    }
    expect(manifest.counts.specializationIcons).toBe(60);
    expect(readdirSync(resolve(OUTPUT_DIR, 'icons/specializations')).length).toBe(60);
  });

  it('links the perks the cube checks to known cube families, and agrees with the official page', () => {
    const cubePerks = perks.filter(({ perk }) => perk.cube !== undefined).map(({ perk }) => perk.title);
    expect(cubePerks).toEqual([
      'Gem Infusion',
      'Alchemical Excellence',
      'Elixir of Reincarnation',
      'True Master',
      'The Secret Crucible',
      'Hallowed Accessories',
      'Perfect Form',
      'Steady Pliers',
      'Power Overwhelming',
    ]);
    for (const { perk } of perks) for (const link of perk.cube ?? []) expect(familyIds.has(link.family), link.family).toBe(true);
    // ESR 3.3.03 regenerated docs/specializations.htm (Transmutation 25%, Unstable Mixtures 10%): the page agrees with the files
    expect(specializations.pageDiffs.map((diff) => diff.subject)).toEqual([]);
  });

  it('records the perks the files do not back as warnings', () => {
    // ESR 3.3.02 fixed the two 3.3 warnings (Elixir of Reincarnation recipe, Alien Artefacts perk gate); Deep Pockets
    // (archaeology_4) is no warning: nothing in the files reads it, but the mod author says the plugin grants it directly
    expect(manifest.warnings.filter((warning) => warning.startsWith('specializations:'))).toEqual([]);
  });
});

// --- mercenaries.json -----------------------------------------------------------------------------------------------

describe('committed mercenaries bundle (ESR 3.3.02)', () => {
  const variants = mercenaries.hirelings.flatMap((hireling) =>
    hireling.types.flatMap((type) => type.variants.map((variant) => ({ hireling, type, variant })))
  );
  const skillIds = new Set(skillDetails.skills.map((skill) => skill.id));

  it('has the 16 rows of the official page: four hirelings, their acts and types', () => {
    expect(
      mercenaries.hirelings.map((hireling) => [hireling.slug, hireling.name, hireling.act, hireling.types.map((type) => type.slug)])
    ).toEqual([
      ['rogue-scout', 'Rogue Scout', 1, ['elemental', 'physical']],
      ['desert-mercenary', 'Desert Mercenary', 2, ['combat', 'defensive', 'offensive']],
      ['eastern-sorcerer', 'Eastern Sorcerer', 3, ['fire', 'cold', 'lightning']],
      ['barbarian', 'Barbarian', 5, ['defensive', 'offensive']],
    ]);
    expect(variants).toHaveLength(16);
    expect(variants.filter(({ variant }) => variant.difficulty !== null)).toHaveLength(9);
  });

  it('gives every variant skills, ascending bands, offers on real bands and aligned skill levels', () => {
    for (const { hireling, variant } of variants) {
      const label = `${hireling.name} ${variant.subtype}`;
      expect(variant.skills.length, label).toBeGreaterThanOrEqual(4);
      const levels = variant.bands.map((band) => band.level);
      expect(levels.length, label).toBeGreaterThan(0);
      expect(levels, label).toEqual([...new Set(levels)].sort((a, b) => a - b));
      expect(variant.offers.length, label).toBe(variant.difficulty === null ? 3 : 1);
      for (const offer of variant.offers) {
        expect(offer.gold, label).toBeGreaterThan(0);
        for (const level of offer.levels) expect(levels, label).toContain(level);
      }
      for (const skill of variant.skills) {
        expect(skillIds.has(skill.id), `${label} ${skill.name}`).toBe(true);
        expect(skill.levels, `${label} ${skill.name}`).toHaveLength(levels.length);
      }
    }
  });

  it('reads the file values through the join (Desert Hell Combat, Barbarian level 85, Sorcerer Lightning)', () => {
    const find = (slug: string, type: string, difficulty: string | null) =>
      variants.find((entry) => entry.hireling.slug === slug && entry.type.slug === type && entry.variant.difficulty === difficulty)
        ?.variant;
    const combatHell = find('desert-mercenary', 'combat', 'hell');
    expect(combatHell?.offers).toEqual([{ difficulty: 'hell', gold: 3500, levels: [85] }]);
    expect(combatHell?.skills.map((skill) => [skill.name, skill.levels])).toEqual([
      ['Conviction', [10]],
      ['Zeal', [24]],
      ['Vengeance', [14]],
      ['Judgement', [27]],
    ]);
    expect(find('barbarian', 'offensive', null)?.bands.map((band) => band.level)).toEqual([30, 65, 85]);
    expect(find('barbarian', 'offensive', null)?.offers.map((offer) => offer.gold)).toEqual([37, 4500, 8500]);
    expect(find('eastern-sorcerer', 'lightning', null)?.skills.map((skill) => skill.name)).toContain('Conduit');
  });

  it('flags only the Desert Offensive Nightmare dexterity and has no warnings', () => {
    const flagged = variants.flatMap(({ hireling, variant }) =>
      variant.bands
        .filter((band) => band.dexterityTypo === true)
        .map((band) => `${hireling.name} ${variant.subtype} ${String(band.level)} ${String(band.dexterity)}`)
    );
    expect(flagged).toEqual(['Desert Mercenary Off - Nightmare 50 98', 'Desert Mercenary Off - Nightmare 85 97']);
    expect(manifest.warnings.filter((warning) => warning.startsWith('mercenaries:'))).toEqual([]);
    expect(manifest.files.mercenaries?.bytes).toBeLessThan(40_000);
  });
});

// --- combat.json --------------------------------------------------------------------------------------------------

describe('committed combat bundle (ESR 3.3.03)', () => {
  const combat = JSON.parse(combatText) as CombatBundle;

  it('reproduces the worked examples (no combat: worked example warning in the manifest)', () => {
    expect(manifest.warnings.filter((warning) => warning.startsWith('combat:'))).toEqual([]);
  });

  it('copies the hit curve fact of modifiers.json and covers monster levels 0..110', () => {
    expect(combat.curve).toEqual(modifiers.facts.find((fact) => fact.key === 'attackRating.curve'));
    expect(combat.levelRatios).toHaveLength(111);
  });

  it('has every areas.json map boss once, plus the five act bosses and six Pandemonium bosses', () => {
    const { mapBosses } = JSON.parse(areasText) as AreasBundle;
    expect(combat.bosses.filter((boss) => boss.group === 'map').map((boss) => boss.id)).toEqual(mapBosses.map((boss) => boss.id));
    expect(combat.bosses.filter((boss) => boss.group === 'act')).toHaveLength(5);
    expect(combat.bosses.filter((boss) => boss.group === 'uber')).toHaveLength(6);
  });

  it('lists every areas.json map zone but the goblin-only Goblin Realm, and every campaign area with monsters', () => {
    const zones = new Set(areas.flatMap((area) => (area.tier === undefined ? [] : [area.group])));
    expect(new Set(combat.areas.filter((area) => area.tier !== undefined).map((area) => area.name))).toEqual(zones);
    expect(combat.areas.filter((area) => area.tier === undefined)).toHaveLength(manifest.counts.combatAreas ?? -1);
  });
});

// --- charsheet.json ascendancies ----------------------------------------------------------------------------------

describe('committed charsheet bundle: ascendancies (ESR 3.3.04, celestialrayone.ascendancies.toml)', () => {
  const { ascendancies, ascendancyRules: rules, skills: sheetSkills, statNames } = JSON.parse(charSheetText) as CharSheetBundle;

  it('reads 15 ascendancies with 5 tiers each, in window order (the saved index), with no charsheet warning', () => {
    expect(manifest.warnings.filter((warning) => warning.startsWith('charsheet:'))).toEqual([]);
    expect(ascendancies.map((entry) => [entry.index, entry.name, entry.legacyUnique])).toEqual([
      [1, 'Battlemage', 1100],
      [2, 'Blademaster', 1102],
      [3, 'Arcanist', 1105],
      [4, 'Bloodmage', 1109],
      [5, 'Awakened', 1101],
      [6, 'Ironbolt', 1104],
      [7, 'Starborn', 1108],
      [8, 'Lifebreaker', 1110],
      [9, 'Worldshaper', 1111],
      [10, 'Soul Warden', 1106],
      [11, 'Stance Dancer', 1112],
      [12, 'Nomad', 1103],
      [13, 'Sharpshooter', 1107],
      [14, 'Mana Warden', 1113],
      [15, 'Berserker', 1114],
    ]);
    for (const entry of ascendancies) {
      expect(entry.tiers).toHaveLength(5);
      // class-skills: +1 at tiers 1 and 2, +3 at tier 5
      expect(entry.tiers.map((tier) => tier.classSkills)).toEqual([1, 1, 0, 0, 3]);
    }
    expect(rules?.stats).toEqual({ ascendancy: 1064, progress: 1065, soulstones: 1066, orb: 1067 });
    expect([rules?.soulstoneCap, rules?.soulstoneTier]).toEqual([10, 4]);
    expect(rules?.classSkills.map(([id, cls]) => [statNames[id], cls])).toEqual(
      [0, 1, 2, 3, 4, 5, 6, 7].map((cls) => ['item_addclassskills', cls])
    );
    expect(rules?.lichKing.map(([id, param, value]) => [statNames[id], param, value])).toEqual([['lichkingbonus', 0, 1]]);
    expect(rules?.legacy).toEqual({ item: 'ast', tierStats: [676, 677, 678, 680], soulstoneStat: 919, lichKingStat: 826 });
  });

  it('expands Blademaster to the stats its old stone carried (tier 4: 40-50 damage and the life leech aura 1510)', () => {
    const named = (index: number) => ascendancies[1]?.tiers[index]?.stats.map(([id, param, value]) => [statNames[id], param, value]) ?? [];
    expect(named(0)).toEqual([
      ['strength', 0, 60],
      ['dexterity', 0, 60],
    ]);
    expect(named(2)).toEqual([
      ['item_aura', 789, 1],
      ['damageresist', 0, 20],
      ['ascendancy_tier_3', 0, 1],
    ]);
    expect(named(3)).toEqual([
      ['ascendancy_tier_4', 0, 1],
      ['mindamage', 0, 40],
      ['maxdamage', 0, 50],
      ['item_aura', 1510, 1],
    ]);
  });

  it('keeps the tier 3 and 4 auras the tiers name (787–801, 1508–1522 but Stance Dancer’s 1520, which no tier lists)', () => {
    const kept = new Set(sheetSkills.map((skill) => skill.n));
    const auras = [...Array.from({ length: 15 }, (_, i) => 787 + i), ...Array.from({ length: 15 }, (_, i) => 1508 + i)];
    expect(auras.filter((id) => !kept.has(id))).toEqual([1520]);
    const named = new Set(
      ascendancies.flatMap((entry) =>
        entry.tiers.flatMap((tier) => tier.stats.filter(([id]) => statNames[id] === 'item_aura').map(([, skill]) => skill))
      )
    );
    expect([...named].sort((a, b) => a - b)).toEqual(auras.filter((id) => id !== 1520));
  });
});

// --- charsheet.json element skills ----------------------------------------------------------------------------------

describe('committed charsheet bundle: element ids (item_elemskill params)', () => {
  const { skills: sheetSkills } = JSON.parse(charSheetText) as CharSheetBundle;
  /** properties.txt fireskill / lightningskill / magicskill / coldskill / poisonskill: item_elemskill val 1..5 */
  const ELEMENT_IDS: Readonly<Partial<Record<string, number>>> = { Fire: 1, Lightning: 2, Magic: 3, Cold: 4, Poison: 5 };

  it('gives every sheet skill the element id of its skilldetails.json element (none for Stun or no element)', () => {
    const elementOf = new Map(skillDetails.skills.map((skill) => [skill.id, skill.element]));
    const checked = sheetSkills.filter((skill) => elementOf.has(skill.row.id));
    expect(checked.length).toBeGreaterThan(200);
    for (const skill of checked) {
      const element = elementOf.get(skill.row.id);
      expect(skill.elem, `${skill.row.id} (${element ?? 'no element'})`).toBe(element === undefined ? undefined : ELEMENT_IDS[element]);
    }
    expect(sheetSkills.find((skill) => skill.row.id === 'Fire Ball')?.elem).toBe(1);
  });
});
