import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { factResults, factTable, indexSkillCalc, type SkillCalcOptions } from '@/features/game-data/engine/skillCalc';
import type { SkillCalcBundle, SkillDetail, SkillDetailsBundle } from '@/features/game-data/engine/schema';
import { factRows, manaAtLevel, peekFactsLine } from './skillFacts';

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
  it('every skill has a facts entry or is a passive whose tooltip shows everything', () => {
    for (const entry of details.skills) if (entry.facts === undefined) expect(entry.type, entry.id).toBe('passive');
    expect(restricted).toEqual(['Werewolf', 'Werebear', 'Elemental Form']);
  });

  it('Fire Ball: cast rate, not in town, not shapeshifted, procs target the attacker', () => {
    expect(rows('Fire Ball')).toEqual(['Speed: Cast rate (FCR)', 'Usable in town: No', 'Forms: Not in Werewolf, Werebear, Elemental Form']);
    expect(skill('Fire Ball').facts?.procTarget).toBe(4);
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
    ]);
  });

  it('Fanaticism: an aura active in town in any form, no speed', () => {
    expect(rows('Fanaticism')).toEqual(['Active in town: Yes', 'Forms: Any form']);
  });

  it('Fire Mastery: a passive without fixed facts', () => {
    expect(rows('Fire Mastery')).toEqual([]);
  });

  it('the new entries: basic, mercenary copy, set proc, ascendancy tier 5, item proc', () => {
    expect(rows('Kick')).toEqual([
      'Speed: Attack speed (IAS), kick',
      'Range: Melee',
      'Usable in town: No',
      'Forms: Any form',
      'Interrupted by hits: No',
      '+All Skills: Not raised',
    ]);
    expect(rows('Conduit Hireling')).toContain('Speed: Cast rate (FCR), sequence');
    // Only item procs cast these: no speed, town or button rules, and no forms (procs follow restrict only with
    // ItemUseRestrict 1: Data Guide, restrict-state-block.toml)
    expect(rows('Judgement Proc')).toEqual(['Weapon: Melee Weapon', 'Range: Melee']);
    expect(rows('Annihilation')).toEqual(['Weapon: Missile Weapon', 'Range: Ranged']);
    expect(rows('Fire Surge')).toEqual(['Range: Melee']);
    expect(rows('Maul')).toContain('Forms: Only in Werebear');
    expect(rows('Bind Demon')).toContain('Mouse button: Right only');
  });
});

describe("ESR's loader plugins", () => {
  it('weapon-block-rules decides the weapons of Weapon Block: no Hand to Hand weapon fact', () => {
    expect(skill('Weapon Block').facts?.weapon).toBeUndefined();
  });

  it('a srvstfunc 39 skill lasts calc2, an offensive aura (srvdofunc 66) sets its stats on the targets', () => {
    expect(facts('Zeal', [20])).toContainEqual(['Effect duration: 15 s']);
    const zeal = calc.record('Zeal');
    expect(zeal?.facts?.find((fact) => fact.kind === 'duration')?.from).toBe('calc2');
    expect(facts('Cold Pierce Aura', [20])).toContainEqual(['Target: Cold Resist -20%']);
  });
});

describe('the per-level facts (skillcalc.json `facts`)', () => {
  const levels = [1, 20, 110];

  it('Fire Ball: the state duration, not the radius or resist the tooltip shows', () => {
    expect(facts('Fire Ball', levels)).toEqual([['Effect duration: 2 s', 'Effect duration: 2.2 s', 'Effect duration: 2.9 s']]);
    const record = calc.record('Fire Ball');
    if (record === undefined) throw new Error('no Fire Ball');
    expect(factResults(record, calc, { level: 20 })[0]?.check).toMatch(/auralencalc/);
  });

  it('Whirlwind: no control stats and nothing the tooltip shows', () => {
    expect(facts('Whirlwind', levels)).toEqual([]);
  });

  it("Raise Skeleton: the summon's skills follow the synergy points, 0 is left out", () => {
    expect(facts('Raise Skeleton', levels)).toEqual([]);
    expect(facts('Raise Skeleton', [20], { synergyPoints: { 'Raise Skeletal Mage': 5 } })).toEqual([
      ['Summon skill: Raise Skeletal Mage, level 5'],
    ]);
  });

  it("Valkyrie: its skills' levels; the limit is in the tooltip", () => {
    expect(facts('Valkyrie', [20])).toEqual([
      ['Summon skill: Dodge, level 4'],
      ['Summon skill: Sway, level 4'],
      ['Summon skill: Critical Strike, level 4'],
      ['Summon skill: Spearstorm, level 4'],
      ['Summon skill: Penetrate, level 4'],
    ]);
  });

  it('Fanaticism: the pulse; radius and aura stats are in the tooltip', () => {
    expect(facts('Fanaticism', levels)).toEqual([['Pulse interval: 0.4 s', 'Pulse interval: 0.4 s', 'Pulse interval: 0.4 s']]);
  });

  it('Fire Mastery: its stat with the official text', () => {
    expect(facts('Fire Mastery', [1, 20, 30, 110])).toEqual([
      ['+3% to Fire Spell Damage', '+60% to Fire Spell Damage', '+90% to Fire Spell Damage', '+330% to Fire Spell Damage'],
    ]);
  });

  it('the cooldowns the tooltip does not show', () => {
    expect(facts('Werewolf', [20])).toEqual([['Cooldown: 1 s']]);
    expect(facts('Hurricane', [20])).toEqual([['Cooldown: 3 s']]);
    expect(facts('Travel to the Underworld', [20])).toContainEqual(['Cooldown: 15 s']);
  });

  it('the damage of a tooltip-less proc is approximate', () => {
    expect(facts('Fire Surge', levels)).toEqual([['Fire Damage: 20-30', 'Fire Damage: 440-640', 'Fire Damage: 3140-4240']]);
    const record = calc.record('Fire Surge');
    if (record === undefined) throw new Error('no Fire Surge');
    expect(factResults(record, calc, { level: 20 })[0]?.check).toMatch(/^Approximate/);
  });

  it("the new entries' stats: set proc, ascendancy tier 5 (on the target)", () => {
    expect(facts('Judgement Proc', [20]).slice(0, 3)).toEqual([
      ['Target: Fire Resist -30%'],
      ['Target: Cold Resist -30%'],
      ['Target: Lightning Resist -30%'],
    ]);
    expect(facts('Annihilation', [20])).toContainEqual(['Target: Physical Resist: -25%']);
    expect(facts('Iaigiri', [20])).toEqual([['Weapon Damage: 125%']]);
  });

  it('stores each stat it renders once, with its resolved strings', () => {
    const stats = calc.bundle.factStats ?? [];
    expect(new Set(stats.map((stat) => stat.stat)).size).toBe(stats.length);
    expect(stats.find((stat) => stat.stat === 'passive_fire_mastery')?.pos).toBe('%+d%% to Fire Spell Damage');
    // Control stats borrow other stats' strings: never a fact
    expect(stats.some((stat) => /control/i.test(stat.stat))).toBe(false);
  });
});

describe("the peek's facts line", () => {
  it('element · speed · mana at the level', () => {
    expect(peekFactsLine(skill('Fire Ball'), { level: 20, mana: 14.5, proc: false })).toBe('Fire · Cast (FCR) · Mana 14.5 at L20');
    expect(peekFactsLine(skill('Fanaticism'), { level: 20, mana: null, proc: false })).toBe('Aura');
  });

  it('an item proc spends no mana and shows no speed', () => {
    expect(peekFactsLine(skill('Fire Ball'), { level: 20, mana: 14.5, proc: true })).toBe('Fire');
  });

  it("skilldetails.json's mana per level", () => {
    expect(manaAtLevel(skill('Fire Ball').mana, 20)).toBe(14.5);
    expect(manaAtLevel(undefined, 20)).toBeNull();
  });
});
