import { Link } from 'react-router-dom';
import { useSkillCalc } from '../hooks/useSkillCalc';
import { useSkillRefIndex } from '../hooks/useSkillRefIndex';
import { peekFactsLine } from '../utils/skillFacts';
import { peekHeadlines, peekMana, peekSentence } from '../utils/skillPeekValues';
import { disambiguation } from '../utils/skills';
import { CLASS_NAMES, skillRefHardPoints, skillRefLevel, skillRefText, skillRefUrl, type SkillRef } from '../utils/skillRefs';
import { NotCheckedMark } from './NotCheckedMark';
import { SkillIcon } from './SkillIcon';

/**
 * The skill peek of an item line: icon, name, class, what the line gives, a facts line (element · speed · mana at the
 * level; no speed or mana for an item proc), the first sentence of the description (else of ESR's skill information
 * page, else of the granting item's text), up to four headline values at its level (the calculator, or the per-level
 * facts of a skill without tooltip lines; skillcalc.json loads with the first peek) and a link to the Skills page at
 * that level (`newTab`: in a new tab, for names inside a form whose edits would be lost). No combo bonus (owner).
 */
export function SkillPeekCard({ skillRef, newTab = false }: { readonly skillRef: SkillRef; readonly newTab?: boolean }) {
  const index = useSkillRefIndex();
  const calc = useSkillCalc();
  const skill = index?.byId.get(skillRef.id);
  if (index === null || skill === undefined) return <p className="text-muted-foreground">Loading the skill…</p>;

  const suffix = disambiguation(skill, index.duplicates);
  const at = skillRefLevel(skillRef, skill);
  const record = calc.index?.record(skill.id);
  // Item grants give levels, never hard points; a named skill's level its own hard points; +levels / mentions: maxed
  const hardPoints = skillRefHardPoints(skillRef);
  const values = calc.index === undefined || record === undefined ? [] : peekHeadlines(record, calc.index, at.level, hardPoints);
  const sentence = peekSentence(skill);
  // The calculator's Mana Cost line only: a channelled skill's line ("per second") may be hidden, and skilldetails.json's
  // cost per level would then read as a cost per cast
  const mana = calc.index === undefined || record === undefined ? null : peekMana(record, calc.index, at.level, hardPoints);
  const factsLine = peekFactsLine(skill, { level: at.level, mana, proc: skillRef.kind === 'chance' });

  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2.5">
        <SkillIcon icon={skill.icon} size={36} />
        <div className="min-w-0">
          <p className="font-semibold leading-tight">
            {skill.name}
            {suffix !== null && <span className="font-normal text-muted-foreground"> · {suffix}</span>}
          </p>
          <p className="text-xs text-muted-foreground">{skill.cls === null ? 'Item skill' : CLASS_NAMES[skill.cls]}</p>
        </div>
      </div>
      {factsLine !== '' && <p className="text-xs text-muted-foreground">{factsLine}</p>}
      {skillRef.kind !== 'mention' && <p className="text-xs">{skillRefText(skillRef)}</p>}
      {sentence !== null && <p className="text-xs text-muted-foreground">{sentence}</p>}
      {calc.status === 'loading' && <p className="text-xs text-muted-foreground">Loading the values…</p>}
      {values.length > 0 && (
        <div className="text-xs">
          <p className="text-muted-foreground">{at.label}:</p>
          <ul className="text-blue-700 dark:text-blue-400">
            {values.map((value, i) => (
              <li key={`${String(i)}:${value.text}`}>
                {value.text}
                {value.check !== undefined && <NotCheckedMark reason={value.check} className="ml-1.5" />}
              </li>
            ))}
          </ul>
        </div>
      )}
      <Link
        to={skillRefUrl(skill, at.urlLevel)}
        {...(newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        className="inline-block text-xs font-medium text-primary underline-offset-2 hover:underline"
      >
        Open in Skills {newTab ? '(new tab) ' : ''}→
      </Link>
    </div>
  );
}
