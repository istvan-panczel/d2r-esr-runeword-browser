/**
 * The skill peek's line matching against the real item lines of every surface: the HTM fixtures (npm run test:fixtures)
 * parsed as the app parses them, and the game-data bundles' lines with the item context or exact skills the renderers
 * pass. Pins the linked-line counts (ESR 3.4 data; an ESR update that moves them is reviewed, then re-pinned) and
 * checks the safety rules: exact skill hints never change a line that already links, and never link a skill the line's
 * properties do not name. See docs/features/SKILLS.md ("Skill peek on item lines").
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseAscendancies } from '@/features/data-sync/parsers/ascendanciesParser';
import { parseGemwordsHtml } from '@/features/data-sync/parsers/gemwordsParser';
import { parseHtmUniqueItems } from '@/features/data-sync/parsers/htmUniqueItemsParser';
import { parseMythicalUniques } from '@/features/data-sync/parsers/mythicalUniquesParser';
import { parseRunewordsHtml } from '@/features/data-sync/parsers/runewordsParser';
import type {
  AffixesBundle,
  CharSheetBundle,
  CubeBundle,
  EnhanceBundle,
  MasteriesBundle,
  MercenariesBundle,
  SetsBundle,
  SkillDetailsBundle,
  SkillHint,
  TxtRunewordsBundle,
} from '@/features/game-data/engine/schema';
import { affixSkillHints, enhanceSkillHints } from '@/features/game-data/utils/skillHints';
import { effectSkills } from '@/features/game-data/utils/masteries';
import { buildSkillRefIndex, findSkillMentions, findSkillRefs, splitOutputDetails, type SkillRefItem } from './skillRefs';

const root = resolve(__dirname, '../../../..');
const fixture = (name: string) => readFileSync(resolve(root, 'test-fixtures', name), 'utf-8');
const bundle = <T>(name: string) => JSON.parse(readFileSync(resolve(root, 'public/game-data', `${name}.json`), 'utf-8')) as T;

const index = buildSkillRefIndex(bundle<SkillDetailsBundle>('skilldetails'));

/** The skill id a line links, null for none */
function linkedId(line: string, item?: SkillRefItem, hints?: readonly SkillHint[]): string | null {
  return findSkillRefs(line, index, item, hints)?.find((segment) => segment.ref !== undefined)?.ref?.id ?? null;
}

interface Line {
  readonly line: string;
  readonly item?: SkillRefItem;
  readonly hints?: readonly SkillHint[];
}

const count = (lines: readonly Line[]) => lines.filter(({ line, item, hints }) => linkedId(line, item, hints) !== null).length;

/** Every `rawText` of a parsed HTM object (runewords and gemwords keep their lines in nested affix lists) */
function rawTexts(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(rawTexts);
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, entry]) => (key === 'rawText' && typeof entry === 'string' ? [entry] : rawTexts(entry)));
}

describe('skill names on the HTM item pages (ESR 3.4 fixtures)', () => {
  const uniques = (
    [
      ['unique_weapons.htm', 'weapons'],
      ['unique_armors.htm', 'armors'],
      ['unique_others.htm', 'other'],
    ] as const
  ).flatMap(([file, page]) =>
    parseHtmUniqueItems(fixture(file), page).flatMap((item) =>
      item.properties.map((line): Line => ({ line, item: { kind: 'unique', name: item.name } }))
    )
  );
  const mythicals = parseMythicalUniques(fixture('unique_mythicals.htm')).flatMap((item) =>
    [...item.specialProperties, ...item.properties].map((line): Line => ({ line, item: { kind: 'unique', name: item.name } }))
  );
  const runewords = parseRunewordsHtml(fixture('runewords.htm')).flatMap((runeword) =>
    rawTexts(runeword).map((line): Line => ({ line, item: { kind: 'runeword', name: runeword.name } }))
  );
  const ascendancies = parseAscendancies(fixture('ascendancies.htm')).flatMap((ascendancy) =>
    ascendancy.tiers.flatMap((tier) => tier.bonuses.map((line): Line => ({ line })))
  );

  it('links the skill lines of every page', () => {
    expect({
      uniques: count(uniques),
      mythicals: count(mythicals),
      runewords: count(runewords),
      ascendancies: count(ascendancies),
      // ESR 3.4, compared line by line with the 3.3.04 pages: uniques 1617 → 1634 (uniqueitems.txt: 192 linked lines
      // new, 175 gone, on 47 items); runewords 1664 → 1536: runewords.htm no longer has a row per jewel count
      // (Shinigami −36, Tourbillion −30, Storm, Earth and Fire −27, Dragon Master −12, Work of God −12, Might of the
      // Earth −6, Moonlight −6, Gold Scarab −4, Sunlight −4), the rest is runes.txt (Treachery +6, Passion −3, …)
    }).toEqual({ uniques: 1634, mythicals: 83, runewords: 1536, ascendancies: 20 });
  });

  it('links the curated skill-specific stat lines (as mentions)', () => {
    const mentions = [...uniques, ...mythicals, ...runewords].filter(
      ({ line, item }) => findSkillRefs(line, index, item)?.some((segment) => segment.ref?.kind === 'mention') === true
    );
    expect(new Set(mentions.map(({ line }) => linkedId(line)))).toEqual(
      new Set([
        'Twister',
        'Blade Nova',
        'Hatchet Flurry',
        'Smite',
        'Raise Skeletal Mage',
        'Cataclysm',
        'Strafe',
        'Bone Armor',
        'Shout of the Ancients',
      ])
    );
    // 75 at ESR 3.3.04: the 24 fewer are on the runeword rows per jewel count the 3.4 page no longer has
    expect(mentions.length).toBe(51);
  });

  it('links the gemword lines', () => {
    const gemwords = parseGemwordsHtml(fixture('gemwords.htm')).flatMap((gemword) =>
      rawTexts(gemword).map((line): Line => ({ line, item: { kind: 'gemword', name: gemword.name } }))
    );
    expect(count(gemwords)).toBe(1508);
  }, 30_000); // The gemwords parser is the suite's slowest (a known flake under load)
});

describe('skill names in the game-data bundles', () => {
  const affixes = bundle<AffixesBundle>('affixes').affixes.flatMap((affix) =>
    affix.text.map((line): Line => ({ line, hints: affixSkillHints(affix.mods) }))
  );
  const enhance = bundle<EnhanceBundle>('enhance');
  const enhanceLines = (bonuses: readonly { lines: string[]; mods: EnhanceBundle['vesselRecipes'][number]['mods'] }[]) =>
    bonuses.flatMap((bonus) => bonus.lines.map((line): Line => ({ line, hints: enhanceSkillHints(bonus.mods, enhance.skills) })));
  const anointments = enhanceLines(enhance.anointmentOutcomes);
  const vessels = enhanceLines(enhance.vesselRecipes);
  const corruptions = enhanceLines(enhance.corruptionOutcomes);
  const sets = bundle<SetsBundle>('sets').sets;
  const setWide = sets.flatMap((set) =>
    [...set.partial.flatMap((group) => group.lines), ...set.full].map((line): Line => ({ line, hints: set.skills }))
  );
  const setItems = sets.flatMap((set) =>
    set.items.flatMap((item) =>
      [...item.lines, ...item.partial.flatMap((group) => group.lines)].map((line): Line => ({
        line,
        item: { kind: 'set', name: item.name },
      }))
    )
  );
  const cube = bundle<CubeBundle>('cube');
  const cubeLines = [
    ...cube.rows.flatMap((row) => (row.outputSkillLines ?? []).map((line): Line => ({ line, hints: row.outputSkills }))),
    ...cube.recipes.flatMap((recipe) => recipe.outputs.flatMap((output) => output.bonus)).map((line): Line => ({ line })),
  ];
  const bestBase = bundle<TxtRunewordsBundle>('runewords').runewords.flatMap((runeword) =>
    runeword.rows.flatMap((row) => row.text.map((line): Line => ({ line, item: { kind: 'runeword', name: runeword.name } })))
  );
  const charsheetAscendancies = bundle<CharSheetBundle>('charsheet').ascendancies.flatMap((ascendancy) =>
    ascendancy.tiers.flatMap((tier) => tier.lines.map((line): Line => ({ line })))
  );

  it('links the lines of every surface; exact skills link the same-name lines', () => {
    const withoutHints = (lines: readonly Line[]) =>
      count(lines.map(({ line, item }) => ({ line, ...(item === undefined ? {} : { item }) })));
    expect({
      affixes: [withoutHints(affixes), count(affixes)],
      anointments: [withoutHints(anointments), count(anointments)],
      vessels: [withoutHints(vessels), count(vessels)],
      corruptions: [withoutHints(corruptions), count(corruptions)],
      setWide: [withoutHints(setWide), count(setWide)],
      setItems: count(setItems),
      cube: [withoutHints(cubeLines), count(cubeLines)],
      bestBase: count(bestBase),
      charsheetAscendancies: count(charsheetAscendancies),
    }).toEqual({
      // 2026-11-14 (every obtainable skill listed): the new entries link; 9 hint-less affix lines of Judgement / Freezing
      // Claws no longer link without hints (Judgement Proc / Freezing Claws Proc share the names), the hinted ones do.
      // 2026-11-25: anointment grants per level (`slots`) instead of one range per skill let 3 affix and 9 anointment
      // lines of same-name skills link without hints too (the grant fits the line's level and chance; the hints agree)
      // ESR 3.4: skills.txt has new same-name copies that items grant (Shade Armor Aura is named "Shade Armor", Lower
      // Resist Aura "Lower Resist"), so 10 affix lines (Shade Armor ×8, Lower Resist ×2) and Cow King's Steels' Judgement
      // line need their hints to link (702 → 692, 91 → 90 without; all link with); the best-base lines follow runes.txt
      // (911 → 917: Treachery +3, Hand of Justice renamed, Harmony, Lionheart, Venom, Breath of the Dying, Unbending Will)
      affixes: [692, 725],
      anointments: [3524, 3524],
      vessels: [306, 306],
      corruptions: [1, 1],
      setWide: [90, 91],
      setItems: 202,
      cube: [44, 44],
      bestBase: 917,
      charsheetAscendancies: 20,
    });
  });

  it('never lets an exact skill change a linked line or link a skill the properties do not name', () => {
    for (const { line, item, hints } of [...affixes, ...anointments, ...vessels, ...corruptions, ...setWide, ...cubeLines]) {
      if (hints === undefined) continue;
      const plain = linkedId(line, item);
      const hinted = linkedId(line, item, hints);
      if (plain !== null) expect(hinted, line).toBe(plain);
      else if (hinted !== null)
        expect(
          hints.map((hint) => hint.id),
          line
        ).toContain(hinted);
    }
  });

  it('splits the cube outputs with skill lines (outputSkillLines) and links them', () => {
    const split = cube.rows.filter((row) => row.outputSkillLines !== undefined);
    expect(split.length).toBe(19);
    // Every split line links; Raise Kor'nac too since skilldetails.json lists it (the Rathma's Eternal Skull upgrade
    // grants it, 2026-11-14)
    const plain = split.flatMap((row) =>
      (row.outputSkillLines ?? []).filter((line) => linkedId(line, undefined, row.outputSkills) === null)
    );
    expect(plain).toEqual([]);
  });

  it('links the mercenary skills and the weapon mastery effect sentences by exact id', () => {
    const mercenaries = bundle<MercenariesBundle>('mercenaries').hirelings.flatMap((hireling) =>
      hireling.types.flatMap((type) => type.variants.flatMap((variant) => variant.skills))
    );
    expect(mercenaries.length).toBe(70);
    expect(mercenaries.filter((skill) => !index.byId.has(skill.id))).toEqual([]);

    const masteries = bundle<MasteriesBundle>('masteries');
    const mentions = masteries.masteries.flatMap((mastery) =>
      mastery.effects.flatMap((effect) =>
        effect.text.flatMap((sentence) =>
          findSkillMentions(sentence, effectSkills(effect, masteries.skillNames)).flatMap((segment) => segment.ref ?? [])
        )
      )
    );
    expect(mentions.length).toBe(10);
    expect(mentions.every((ref) => index.byId.has(ref.id))).toBe(true);
  });

  it('links the skill lines of the guide recipe outputs (OutputDetailsText)', () => {
    const guide = JSON.parse(readFileSync(resolve(root, 'public/guide/guide.json'), 'utf-8')) as unknown;
    const outputs: string[] = [];
    const walk = (value: unknown): void => {
      if (Array.isArray(value)) value.forEach(walk);
      else if (typeof value === 'object' && value !== null) {
        const record = value as Record<string, unknown>;
        if (record.kind === 'recipes' && Array.isArray(record.rows))
          for (const row of record.rows as { output: string }[]) outputs.push(row.output);
        Object.values(record).forEach(walk);
      }
    };
    walk(guide);
    const details = outputs.flatMap((output) => splitOutputDetails(output)?.details ?? []);
    expect(details.filter((detail) => linkedId(detail) !== null).length).toBe(12);
  });
});
