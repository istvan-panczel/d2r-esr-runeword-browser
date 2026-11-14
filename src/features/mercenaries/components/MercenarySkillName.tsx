import { LINK_CLASS } from '@/features/ascendancies/components/styles';
import type { MercenarySkill } from '@/features/game-data/engine/schema';
import { SkillIcon } from '@/features/skills/components/SkillIcon';
import { SkillNameLink } from '@/features/skills/components/SkillLink';

/** [lowest, highest] of the levels at the bands shown (the peek and the Skills page link use the highest) */
function bandLevels(levels: readonly number[]): readonly [number, number] | undefined {
  if (levels.length === 0) return undefined;
  return [Math.min(...levels), Math.max(...levels)];
}

/**
 * A skill's icon and name, linked to its card on the Skills page at the highest band level with the skill peek, with
 * an aura / passive badge
 */
export function MercenarySkillName({ skill }: { readonly skill: MercenarySkill }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <SkillIcon icon={skill.icon} size={20} />
      <SkillNameLink id={skill.id} level={bandLevels(skill.levels)} className={LINK_CLASS}>
        {skill.name}
      </SkillNameLink>
      {skill.type !== undefined && (
        <span className="rounded-sm border px-1 text-[0.65rem] leading-4 text-muted-foreground capitalize">{skill.type}</span>
      )}
    </span>
  );
}
