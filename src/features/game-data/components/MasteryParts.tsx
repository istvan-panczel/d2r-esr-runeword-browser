import { cn } from '@/lib/utils';
import { SkillMentionText, SkillNameLink } from '@/features/skills/components/SkillLink';
import type { MasteryEffect, WeaponMastery } from '../engine/schema';
import { effectSkills, masteryRecipe, namesOneSkill } from '../utils/masteries';
import { IconList } from './CellIcon';

/** "Awakened Weapon Mastery Token + Spider's Silk + Anvil Stone", each with its icon */
export function MasteryRecipe({
  mastery,
  names,
  className,
}: {
  readonly mastery: WeaponMastery;
  readonly names: Readonly<Record<string, string>>;
  readonly className?: string;
}) {
  return <IconList items={masteryRecipe(mastery, names)} className={cn('text-xs', className)} />;
}

/**
 * One effect of a mastery: its skills line (the skill names linked; a group line such as "Curses" with the skills it
 * covers after it) and the effect sentences (the names of the effect's skills linked, nothing else).
 */
export function MasteryEffectText({
  effect,
  skillNames,
}: {
  readonly effect: MasteryEffect;
  readonly skillNames: Readonly<Record<string, string>>;
}) {
  const single = namesOneSkill(effect, skillNames);
  return (
    <div className="space-y-0.5">
      <p className="font-medium">
        {single ? (
          <SkillNameLink id={effect.skills[0]} focusable>
            {effect.heading}
          </SkillNameLink>
        ) : (
          <>
            {effect.heading}
            {effect.skills.length > 0 && (
              <span className="font-normal text-muted-foreground">
                {' ('}
                {effect.skills.map((id, i) => (
                  <span key={id}>
                    {i > 0 && ', '}
                    <SkillNameLink id={id} focusable>
                      {skillNames[id] ?? id}
                    </SkillNameLink>
                  </span>
                ))}
                {')'}
              </span>
            )}
          </>
        )}
      </p>
      {effect.text.map((sentence) => (
        <p key={sentence}>
          <SkillMentionText text={sentence} skills={effectSkills(effect, skillNames)} />
        </p>
      ))}
    </div>
  );
}
