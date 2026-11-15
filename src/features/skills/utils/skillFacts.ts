/**
 * The "From the game files" facts as the Skills page writes them: field labels and values for skilldetails.json
 * `facts` (the About tab's list, the peek's facts line, the Items tab's proc target). Values only, no prose of ours
 * (owner 2026-11-14). See docs/features/SKILLS.md ("Facts from the game files").
 */
import type { SkillDetail, SkillFacts, SkillForms, SkillSpeed } from '@/features/game-data/engine/schema';

/** The speed stat as the About tab writes it */
export const SPEED_LABELS: Readonly<Record<SkillSpeed, string>> = {
  cast: 'Cast rate (FCR)',
  attack: 'Attack speed (IAS)',
  throw: 'Attack speed (IAS), throw',
  kick: 'Attack speed (IAS), kick',
  special: 'Special animation',
  'sequence-cast': 'Cast rate (FCR), sequence',
  'sequence-attack': 'Attack speed (IAS), sequence',
  sequence: 'Sequence',
};

/** The speed stat in the peek's facts line */
export const SPEED_SHORT: Readonly<Record<SkillSpeed, string>> = {
  cast: 'Cast (FCR)',
  attack: 'Attack (IAS)',
  throw: 'Throw (IAS)',
  kick: 'Kick (IAS)',
  special: 'Special animation',
  'sequence-cast': 'Sequence (FCR)',
  'sequence-attack': 'Sequence (IAS)',
  sequence: 'Sequence',
};

/** skills.txt ItemTarget as the Data Guide describes it (only the codes whose meaning is unambiguous are in the bundle) */
export const PROC_TARGETS: Readonly<Record<NonNullable<SkillFacts['procTarget']>, string>> = {
  1: 'You (the caster)',
  2: 'A random location within a radius of 20',
  3: 'A random nearby corpse',
};

/** skills.txt range as the Data Guide describes it: the weapon the skill needs */
const RANGE_LABELS: Readonly<Record<NonNullable<SkillFacts['range']>, string>> = {
  melee: 'A melee weapon',
  ranged: 'A ranged weapon',
  both: 'A melee or ranged weapon',
};

function formsText(forms: SkillForms, restricted: readonly string[]): string {
  if (forms === 'any') return 'Any form';
  if (forms === 'ends') return 'Ends the form';
  if (forms === 'human') return restricted.length === 0 ? 'Not in a restricted form' : `Not in ${restricted.join(', ')}`;
  if ('notWhile' in forms) return `Any form, not while ${forms.notWhile.join(', ')}`;
  return `Only in ${forms.only.join(', ')}`;
}

/** One row of the facts list; `speed` rows get the Frame Table link */
export interface FactRow {
  readonly label: string;
  readonly value: string;
  readonly speed?: true;
}

/** The fixed facts as label / value rows in a fixed order (empty when the skill has none) */
export function factRows(skill: Pick<SkillDetail, 'facts' | 'type'>, restrictedForms: readonly string[]): FactRow[] {
  const facts = skill.facts;
  if (facts === undefined) return [];
  const rows: FactRow[] = [];
  const yes = (value: boolean) => (value ? 'Yes' : 'No');
  if (facts.speed !== undefined) rows.push({ label: 'Speed', value: SPEED_LABELS[facts.speed], speed: true });
  if (facts.weapon !== undefined) {
    const { allowed, excluded, other } = facts.weapon;
    const parts = [allowed.join(' or '), ...(excluded === undefined ? [] : [`not ${excluded.join(', ')}`])].filter((part) => part !== '');
    rows.push({ label: 'Weapon', value: parts.join(' · ') });
    if (other !== undefined) rows.push({ label: 'Other hand', value: other.join(' or ') });
  }
  if (facts.range !== undefined) rows.push({ label: 'Attacks with', value: RANGE_LABELS[facts.range] });
  if (facts.inTown !== undefined)
    rows.push({ label: skill.type === 'aura' ? 'Active in town' : 'Usable in town', value: yes(facts.inTown) });
  if (facts.forms !== undefined) rows.push({ label: 'Forms', value: formsText(facts.forms, restrictedForms) });
  if (facts.button !== undefined) rows.push({ label: 'Mouse button', value: facts.button === 'right' ? 'Right only' : 'Left only' });
  if (facts.notInterruptible === true) rows.push({ label: 'Interrupted by hits', value: 'No' });
  if (facts.alwaysHits === true) rows.push({ label: 'Always hits', value: 'Yes' });
  if (facts.targets !== undefined)
    rows.push({ label: 'Can target', value: facts.targets.map((target) => (target === 'corpse' ? 'Corpses' : 'Allies')).join(', ') });
  if (facts.notAllSkills === true) rows.push({ label: '+All Skills', value: 'Not raised' });
  if (facts.summon !== undefined) rows.push({ label: 'Summons', value: facts.summon });
  return rows;
}

/** A mana cost: per cast, or per second (a channelled skill: "Mana Cost: 9 per second") */
export interface PeekMana {
  readonly value: number;
  readonly perSecond: boolean;
}

/** One decimal at most (14.5, 5) */
function oneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * The skill's mana cost at a level from skilldetails.json `mana` ([cost at level 1, per extra level]); null without a
 * cost. The calculator's "Mana Cost" line wins where it is shown (it also applies the calc-modified costs).
 */
export function manaAtLevel(mana: SkillDetail['mana'], level: number): PeekMana | null {
  if (mana === undefined) return null;
  const [base, perLevel] = mana;
  return { value: oneDecimal(base + (Math.max(1, level) - 1) * perLevel), perSecond: false };
}

/**
 * The peek's facts line: element · speed · mana at the level ("Fire · Cast (FCR) · Mana 14.5 at L20"). `proc`: the
 * line is an item proc (chance to cast), which spends no mana and plays no animation of the caster's
 */
export function peekFactsLine(
  skill: Pick<SkillDetail, 'element' | 'facts' | 'type'>,
  options: { readonly level: number; readonly mana: PeekMana | null; readonly proc: boolean }
): string {
  const speed = skill.facts?.speed;
  return [
    skill.element ?? null,
    skill.type === 'aura' ? 'Aura' : skill.type === 'passive' ? 'Passive' : null,
    speed === undefined || options.proc ? null : SPEED_SHORT[speed],
    options.mana === null || options.proc
      ? null
      : `Mana ${String(options.mana.value)}${options.mana.perSecond ? ' per second' : ''} at L${String(options.level)}`,
  ]
    .filter((part) => part !== null)
    .join(' · ');
}
