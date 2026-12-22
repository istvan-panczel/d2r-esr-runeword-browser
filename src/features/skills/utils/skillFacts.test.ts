import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { factTable, indexSkillCalc, skillTable, type SkillCalcOptions } from '@/features/game-data/engine/skillCalc';
import type { SkillCalcBundle, SkillDetail, SkillDetailsBundle } from '@/features/game-data/engine/schema';
import { isProcOnly } from '@/features/game-data/build/skillFacts';
import { factRows, manaAtLevel, peekFactsLine, weakerWithoutHardPointsLabels } from './skillFacts';

const bundle = <T>(name: string): T =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, `../../../../public/game-data/${name}.json`), 'utf8')) as T;
const details = bundle<SkillDetailsBundle>('skilldetails');
const calc = indexSkillCalc(bundle<SkillCalcBundle>('skillcalc'));
const restricted = details.restrictedForms ?? [];

function skill(id: string): SkillDetail {
  const found = details.skills.find((entry) => entry.id === id);
  if (found === undefined) throw new Error(`no skill ${id}`);
  return found;
}

/** The About tab's rows as "Label: value" */
function rows(id: string): string[] {
  return factRows(skill(id), restricted).map((row) => `${row.label}: ${row.value}`);
}

/** The per-level facts' texts at each level (rows left out when unavailable or 0 everywhere) */
function facts(id: string, levels: readonly number[], options: Omit<SkillCalcOptions, 'level'> = {}): string[][] {
  const record = calc.record(id);
  if (record === undefined) throw new Error(`no calc record for ${id}`);
  return factTable(record, calc, levels, options).map((row) => row.cells.map((cell) => cell.text));
}

describe('the fixed facts (skilldetails.json `facts`)', () => {
  it('lists the forms a human skill is not usable in', () => {
    expect(restricted).toEqual(['Werewolf', 'Werebear', 'Elemental Form']);
  });

  it('Fire Ball: cast rate, not in town, not shapeshifted; no ambiguous proc target', () => {
    expect(rows('Fire Ball')).toEqual([
      'Speed: Cast rate (FCR)',
      'Usable in town: No',
      'Forms: Not in Werewolf, Werebear, Elemental Form',
      'Triggers “on Casting a Skill”: Yes (cast animation, pays a mana cost; cast-on-cast.toml)',
    ]);
    // ItemTarget 4 ("the attacker") reads as yourself for an on-striking proc: left out
    expect(skill('Fire Ball').facts?.procTarget).toBeUndefined();
    expect(skill('Teleport').facts?.procTarget).toBe(2);
  });

  it('Whirlwind: an attack speed sequence with a melee weapon that hits do not interrupt', () => {
    expect(rows('Whirlwind')).toEqual([
      'Speed: Attack speed (IAS), sequence',
      'Weapon: Melee Weapon',
      'Usable in town: No',
      'Forms: Not in Werewolf, Werebear, Elemental Form',
      'Interrupted by hits: No',
    ]);
  });

  it('Raise Skeleton: any form, needs a corpse, summons a Skeleton', () => {
    expect(rows('Raise Skeleton')).toEqual([
      'Speed: Cast rate (FCR)',
      'Usable in town: No',
      'Forms: Any form',
      'Can target: Corpses',
      'Summons: Skeleton',
      'Triggers “on Casting a Skill”: Yes (cast animation, pays a mana cost; cast-on-cast.toml)',
    ]);
  });

  it('auras: active in town, no forms (restrict-state-block.toml: auras and passives are never blocked)', () => {
    expect(rows('Fanaticism')).toEqual(['Active in town: Yes', 'Triggers “on Casting a Skill”: No (auras never do; cast-on-cast.toml)']);
    expect(rows('Holy Shock')).toEqual(['Active in town: Yes', 'Triggers “on Casting a Skill”: No (auras never do; cast-on-cast.toml)']);
  });

  it('cast-on-cast.toml: yes for a cast in the cast animation that costs mana, no for an aura, else not said', () => {
    const castOnCast = (id: string) => skill(id).facts?.castOnCast;
    // anim SC, mana > 0 at every level (class skills and oskills)
    expect(['Fire Ball', 'Battle Orders', 'Blizzard', 'Starfall', 'Rift Shot'].map(castOnCast)).toEqual([true, true, true, true, true]);
    // "the skill is not an aura": class and item auras
    expect(['Fanaticism', 'Conviction', 'Fire Damage Aura'].map(castOnCast)).toEqual([false, false, false]);
    // Not settled by the files: a 0-mana cast (Unsummon, Omnipotence, the skill scrolls), a cost that reaches 0
    // (Teleport: lvlmana −1), an attack (Zeal), a sequence (Whirlwind, Conduit: seqtrans SC), a passive, a skill only procs cast
    for (const id of ['Unsummon', 'Omnipotence', 'Alien Artefact 1', 'Teleport', 'Zeal', 'Whirlwind', 'Conduit', 'Fire Mastery'])
      expect(castOnCast(id), id).toBeUndefined();
    expect(details.skills.filter((entry) => entry.facts?.castOnCast === true)).toHaveLength(166);
    // 41 since ESR 3.4: no item grants Cold Damage Aura any more (it is a hireling copy now, left out); 42 before
    expect(details.skills.filter((entry) => entry.facts?.castOnCast === false)).toHaveLength(41);
    // ESR 3.4's item aura copies of class skills (the Treachery runeword) have no `aura` 1 and a cast animation with a
    // mana cost, but the item keeps them on and nothing casts them: no cast facts
    for (const id of ['Burst of Speed Aura', 'Fade Aura', 'Shade Armor Aura', 'Venom Aura']) {
      expect(
        skill(id).grantedBy?.map((grant) => grant.how),
        id
      ).toEqual(['aura']);
      expect(castOnCast(id), id).toBeUndefined();
      expect(skill(id).facts?.speed, id).toBeUndefined();
      expect(skill(id).facts?.forms, id).toBeUndefined();
    }
    // A skill only item procs cast never gets it (item procs never trigger it)
    const procOnly = details.skills.filter(isProcOnly);
    expect(procOnly.length).toBeGreaterThan(0);
    expect(procOnly.filter((entry) => entry.facts?.castOnCast !== undefined)).toEqual([]);
  });

  it('Fire Mastery: a passive without fixed facts', () => {
    expect(rows('Fire Mastery')).toEqual([]);
  });

  it('the new entries: basic, mercenary copy, set proc, ascendancy tier 5, item proc', () => {
    expect(rows('Kick')).toEqual([
      'Speed: Attack speed (IAS), kick',
      'Usable in town: No',
      'Forms: Any form',
      'Interrupted by hits: No',
      '+All Skills: Not raised',
    ]);
    // A hireling plays monanim, and town / shapeshift rules are the player's
    expect(rows('Conduit Hireling')).toEqual([]);
    // skills.txt range (h2h / rng) is not "needs a melee / ranged weapon" in game (traps, Conduit, Kick): never shown
    expect(details.skills.some((entry) => entry.facts !== undefined && 'range' in entry.facts)).toBe(false);
    // Only item procs cast these: whether such a cast checks the weapon, the town or the forms is not known
    expect(rows('Judgement Proc')).toEqual([]);
    expect(rows('Annihilation')).toEqual([]);
    expect(rows('Fire Surge')).toEqual([]);
    expect(rows('Maul')).toContain('Forms: Only in Werebear');
    expect(rows('Bind Demon')).toContain('Mouse button: Right only');
    // Bone Wall's pettype none "an evil force" is a placeholder, no summon
    expect(skill('Bone Wall').facts?.summon).toBeUndefined();
  });
});

describe("ESR's loader plugins", () => {
  it('weapon-block-rules decides the weapons of Weapon Block: no Hand to Hand weapon fact', () => {
    expect(skill('Weapon Block').facts?.weapon).toBeUndefined();
  });
});

describe('the per-level facts (skillcalc.json `facts`)', () => {
  const levels = [1, 20, 110];

  it('only the certain kinds are left', () => {
    const kinds = new Set(calc.bundle.skills.flatMap((record) => (record.facts ?? []).map((fact) => fact.kind)));
    expect([...kinds].sort()).toEqual(['cooldown', 'pulse', 'stat', 'summons', 'sumskill']);
  });

  it('Fire Ball and Whirlwind: nothing the tooltip does not show', () => {
    expect(facts('Fire Ball', levels)).toEqual([]);
    expect(facts('Whirlwind', levels)).toEqual([]);
  });

  it("Raise Skeleton: the summon's skills follow the synergy points, 0 is left out", () => {
    expect(facts('Raise Skeleton', levels)).toEqual([]);
    expect(facts('Raise Skeleton', [20], { synergyPoints: { 'Raise Skeletal Mage': 5 } })).toEqual([
      ['Summon skill: Raise Skeletal Mage, level 5'],
    ]);
  });

  // ESR 3.4: sumsk1..5calc lvl/5 → lvl/3 (+ Valkyrie Mastery / 3), so level 20 gives 6 (4 before)
  it("Valkyrie: its skills' levels; the limit is in the tooltip", () => {
    expect(facts('Valkyrie', [20])).toEqual([
      ['Summon skill: Dodge, level 6'],
      ['Summon skill: Sway, level 6'],
      ['Summon skill: Critical Strike, level 6'],
      ['Summon skill: Spearstorm, level 6'],
      ['Summon skill: Penetrate, level 6'],
    ]);
  });

  it('Fanaticism: the pulse; the pulses the tooltip shows ("Ticks every") are left out', () => {
    expect(facts('Fanaticism', levels)).toEqual([['Pulse interval: 0.4 s', 'Pulse interval: 0.4 s', 'Pulse interval: 0.4 s']]);
    expect(facts('Holy Fire', levels)).toEqual([]);
    expect(facts('Righteous Fire', levels)).toEqual([]);
  });

  it('Fire Mastery: its stat with the official text', () => {
    expect(facts('Fire Mastery', [1, 20, 30, 110])).toEqual([
      ['+3% to Fire Spell Damage', '+60% to Fire Spell Damage', '+90% to Fire Spell Damage', '+330% to Fire Spell Damage'],
    ]);
  });

  it('the cooldowns the tooltip does not show (a bare character: item cooldown stats at 0)', () => {
    expect(facts('Werewolf', [20])).toEqual([['Cooldown: 1 s']]);
    expect(facts('Hurricane', [20])).toEqual([['Cooldown: 3 s']]);
    expect(facts('Travel to the Underworld', [20])).toEqual([['Cooldown: 15 s']]);
  });

  it('leaves out what is wrong or uncertain (review 2026-11-15)', () => {
    // Summons: the hydras read no petmax; the traps' limit is the tooltip's "Traps: N"
    expect(facts('Lightning Hydra', levels)).toEqual([]);
    expect(facts('Death Sentry', levels)).toEqual([]);
    // Subskills of skills that summon nothing; another class skill the page has no input for (Thunderclaws)
    expect(
      facts('Consume', levels)
        .flat()
        .some((text) => text.startsWith('Summon skill'))
    ).toBe(false);
    expect(facts('Raven', [20])).toEqual([['Summon skill: Raven, level 20']]);
    // Bind Demon's passivestats are the bound demon's (bound-demon-scaling.toml); Maul's are per charge
    expect(facts('Bind Demon', [20])).toEqual([['Summon limit: 1']]);
    expect(facts('Maul', levels)).toEqual([]);
    // Target-side stats, durations, radii, weapon damage and the approximate damage are gone
    expect(facts('Judgement Proc', levels)).toEqual([]);
    expect(facts('Fire Surge', levels)).toEqual([]);
    expect(facts('Iaigiri', levels)).toEqual([]);
    expect(facts('Cleansing', [20])).toEqual([['Pulse interval: 0.4 s']]);
    // Round 2: a stand-in value and two Warlock functions the Data Guide does not describe
    expect(facts('Cyclone Armor', levels)).toEqual([]);
    expect(facts('Consume', levels)).toEqual([]);
    expect(facts('Eldritch Blast', levels)).toEqual([]);
  });

  it('stores each stat it renders once, with its resolved strings', () => {
    const stats = calc.bundle.factStats ?? [];
    expect(new Set(stats.map((stat) => stat.stat)).size).toBe(stats.length);
    expect(stats.find((stat) => stat.stat === 'passive_fire_mastery')?.pos).toBe('%+d%% to Fire Spell Damage');
    // Control stats borrow other stats' strings: never a fact
    expect(stats.some((stat) => /control/i.test(stat.stat))).toBe(false);
  });

  it('names a summon skill by its display name only', () => {
    const names = calc.bundle.skills.flatMap((record) =>
      (record.facts ?? []).flatMap((fact) => (fact.name === undefined ? [] : [fact.name]))
    );
    expect(names).not.toContain('sentry lightning');
    expect(names).not.toContain('HydraMissile');
  });
});

describe("the peek's facts line", () => {
  it('element · speed · mana at the level', () => {
    expect(peekFactsLine(skill('Fire Ball'), { level: 20, mana: { value: 14.5, perSecond: false }, proc: false })).toBe(
      'Fire · Cast (FCR) · Mana 14.5 at L20'
    );
    expect(peekFactsLine(skill('Bind Demon'), { level: 20, mana: { value: 9, perSecond: true }, proc: false })).toBe(
      'Sequence · Mana 9 per second at L20'
    );
    expect(peekFactsLine(skill('Fanaticism'), { level: 20, mana: null, proc: false })).toBe('Aura');
  });

  it('an item proc spends no mana and shows no speed', () => {
    expect(peekFactsLine(skill('Fire Ball'), { level: 20, mana: { value: 14.5, perSecond: false }, proc: true })).toBe('Fire');
  });

  it("skilldetails.json's mana per level", () => {
    expect(manaAtLevel(skill('Fire Ball').mana, 20)).toEqual({ value: 14.5, perSecond: false });
    expect(manaAtLevel(undefined, 20)).toBeNull();
  });
});

describe('"Weaker without hard points" (skillcalc.json `noHardPoints`)', () => {
  const calcBundle = bundle<SkillCalcBundle>('skillcalc');

  it('tags the skills whose formulas step at the first hard point, never an item skill', () => {
    const tagged = calcBundle.skills.filter((record) => record.weakerWithoutHardPoints === true).map((record) => record.id);
    expect(tagged).toEqual([
      'Fire Armor',
      'Enchant',
      'Meteor Shower',
      'Shock Armor',
      // Energy Shield left the list at ESR 3.4: the rework emptied auralencalc (a permanent toggle, no (blvl<1) step)
      'Shiver Armor',
      'Soul Reaper Mastery',
      'Holy Armor',
      'Shout',
      'Battle Orders',
      'Battle Command',
      'Burst of Speed',
      'Fade',
      'Shade Armor',
      'Venom',
    ]);
    expect(calcBundle.skills.some((record) => record.maxHardPoints === 0 && record.weakerWithoutHardPoints === true)).toBe(false);
  });

  it('names the lines that differ', () => {
    const labels = (id: string) => {
      const record = calc.record(id);
      if (record === undefined) throw new Error(`no calc record for ${id}`);
      return weakerWithoutHardPointsLabels(record, skillTable(record, calc, [1, 20]));
    };
    expect(labels('Battle Orders')).toEqual(['Duration']);
    expect(labels('Soul Reaper Mastery')).toEqual(['Bone Nova Chance']);
    expect(labels('Fire Ball')).toEqual([]);
    // Battle Orders' duration: (blvl<1)?(750+500*lvl):(3000+500*lvl) frames, 50 s vs 140 s at level 1
    const record = calc.record('Battle Orders');
    if (record === undefined) throw new Error('no calc record for Battle Orders');
    const duration = (hardPoints: number) =>
      skillTable(record, calc, [1], { hardPoints }).find((row) => row.label.startsWith('Duration'))?.cells[0]?.text;
    expect([duration(0), duration(1)]).toEqual(['Duration: 50 seconds', 'Duration: 140 seconds']);
  });
});
