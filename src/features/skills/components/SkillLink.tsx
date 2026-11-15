import { Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useSkillRefIndex } from '../hooks/useSkillRefIndex';
import {
  findSkillMentions,
  findSkillRefs,
  namedSkillRef,
  skillRefLevel,
  skillRefUrl,
  splitOutputDetails,
  type SkillRefIndex,
  type SkillRefSegment,
} from '../utils/skillRefs';
import { encodeSkillRef, SKILL_REF_ATTRIBUTE, type SkillRef } from '../utils/skillRefData';
import { SKILL_ID_PREFIX } from '../utils/skillTargets';

/** The skill name underline of item lines (dotted, solid on hover) */
export const SKILL_NAME_CLASS = 'underline decoration-current/50 decoration-dotted underline-offset-2 hover:decoration-solid';

interface SkillRefAnchorProps {
  readonly skillRef: SkillRef;
  /** The Skills page level of the link (`skillRefLevel(...).urlLevel`); null keeps the page default */
  readonly urlLevel: number | null;
  readonly className?: string;
  /**
   * A tab stop (focus opens the peek, Enter follows the link): for the few names of a page that has no other way to
   * them (docs/features/SKILLS.md "Keyboard"); off for item lines
   */
  readonly focusable?: boolean;
  readonly children: ReactNode;
}

/**
 * A skill name that links to the Skills page and opens the skill peek (`SkillPeekLayer` finds it by its
 * `data-skill-ref`). In item lines not a tab stop (owner decision 2026-11-06: a uniques page has ~1,500 names); still a
 * link for pointers, touch and screen readers' link lists. `focusable` keeps it a tab stop on low-count surfaces.
 */
export function SkillRefAnchor({ skillRef, urlLevel, className, focusable = false, children }: SkillRefAnchorProps) {
  return (
    <Link
      to={skillRefUrl({ id: skillRef.id }, urlLevel)}
      {...{ [SKILL_REF_ATTRIBUTE]: encodeSkillRef(skillRef) }}
      {...(focusable ? {} : { tabIndex: -1 })}
      aria-haspopup="dialog"
      className={className ?? SKILL_NAME_CLASS}
    >
      {children}
    </Link>
  );
}

interface SkillNameLinkProps {
  /** skilldetails.json id (skills.txt `skill`) */
  readonly id: string;
  /** The level the page shows (one, or the [min, max] of several such as a mercenary's bands); omit for none */
  readonly level?: number | readonly [number, number];
  /** The hard points behind that level (a character's own points, 0 for an item grant); omitted: the skill's default */
  readonly hardPoints?: number;
  /** Replaces the default dotted underline (a page's own link style) */
  readonly className?: string;
  /** A tab stop (low-count surfaces: Mercenaries, My Character's Skills tab, mastery names, `skill:` links) */
  readonly focusable?: boolean;
  /** The name as the page shows it */
  readonly children: ReactNode;
}

/**
 * A skill named by its exact id outside an item line (mercenary skills, a character's skills and sources, weapon
 * mastery effects, guide and modifiers `skill:` links): links to the Skills page at the level shown (the highest of a
 * range) and opens the skill peek there. Plain text once the skill names are loaded when the id is not a described
 * skill (no Skills page card to open).
 */
export function SkillNameLink({ id, level, hardPoints, className, focusable, children }: SkillNameLinkProps) {
  const index = useSkillRefIndex();
  const skill = index?.byId.get(id);
  if (index !== null && skill === undefined) return <span>{children}</span>;
  const skillRef = namedSkillRef(id, level, hardPoints);
  // A named skill's level does not depend on its class (`skillRefLevel`), so the link is right before the names load
  const { urlLevel } = skillRefLevel(skillRef, { cls: skill?.cls ?? null });
  return (
    <SkillRefAnchor skillRef={skillRef} urlLevel={urlLevel} className={className} focusable={focusable}>
      {children}
    </SkillRefAnchor>
  );
}

interface SkillInfoButtonProps {
  readonly id: string;
  /** The skill's name (the button's accessible name) */
  readonly name: string;
  readonly level?: number | readonly [number, number];
  /** The hard points behind that level (see SkillNameLink) */
  readonly hardPoints?: number;
  readonly className?: string;
}

/**
 * A small (i) button that opens a skill's peek, for a skill name that cannot be a link itself (the label of a switch: a
 * click on it toggles the switch). Hover, focus, a click, Enter or a tap opens the peek; a tab stop (it has no link to
 * fall back on). Nothing once the skill names are loaded when the id is not a described skill.
 */
export function SkillInfoButton({ id, name, level, hardPoints, className }: SkillInfoButtonProps) {
  const index = useSkillRefIndex();
  if (index?.byId.has(id) !== true) return null;
  return (
    <button
      type="button"
      {...{ [SKILL_REF_ATTRIBUTE]: encodeSkillRef(namedSkillRef(id, level, hardPoints)) }}
      aria-haspopup="dialog"
      aria-label={`${name}: skill details`}
      className={cn(
        'inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
        className
      )}
    >
      <Info aria-hidden className="size-3.5" />
    </button>
  );
}

/** Line segments (`findSkillRefs`, `findSkillMentions`) with the named skills linked; `focusable`: the links are tab stops */
export function SkillSegments({
  segments,
  index,
  focusable = false,
}: {
  readonly segments: readonly SkillRefSegment[];
  readonly index: SkillRefIndex;
  readonly focusable?: boolean;
}) {
  return segments.map((segment, i) => {
    const key = `${String(i)}:${segment.text}`;
    const skill = segment.ref === undefined ? undefined : index.byId.get(segment.ref.id);
    if (segment.ref === undefined || skill === undefined) return <span key={key}>{segment.text}</span>;
    return (
      <SkillRefAnchor key={key} skillRef={segment.ref} urlLevel={skillRefLevel(segment.ref, skill).urlLevel} focusable={focusable}>
        {segment.text}
      </SkillRefAnchor>
    );
  });
}

interface SkillMentionTextProps {
  readonly text: string;
  /** The only skills to link (a mastery effect's skills), with the names as the text writes them */
  readonly skills: readonly { readonly id: string; readonly name: string }[];
  /** The links are tab stops (where nothing else on the surface links the same skills) */
  readonly focusable?: boolean;
}

/** Text with the given skills' names linked (`findSkillMentions`: those names only, never other prose); plain text until the skill names load */
export function SkillMentionText({ text, skills, focusable = false }: SkillMentionTextProps) {
  const index = useSkillRefIndex();
  if (index === null) return text;
  return <SkillSegments segments={findSkillMentions(text, skills)} index={index} focusable={focusable} />;
}

/**
 * A recipe output whose parenthesised details may be item lines ("The same item (Level 10 Blessed Aim Aura When
 * Equipped)", the guide's recipe blocks): each detail that is a skill line (`findSkillRefs`) links its skill; the rest
 * stays plain text, and so does the whole text until the skill names load
 */
export function OutputDetailsText({ text }: { readonly text: string }) {
  const index = useSkillRefIndex();
  const parts = splitOutputDetails(text);
  if (index === null || parts === null) return text;
  const linked = parts.details.map((detail) => findSkillRefs(detail, index));
  if (linked.every((segments) => segments === null)) return text;
  return (
    <>
      {parts.head} (
      {parts.details.map((detail, i) => {
        const segments = linked[i];
        return (
          <span key={`${String(i)}:${detail}`}>
            {i > 0 && ', '}
            {segments === null ? detail : <SkillSegments segments={segments} index={index} />}
          </span>
        );
      })}
      )
    </>
  );
}

/**
 * A hand-written `skill:` link (content/modifiers/*.md; skillTargets.ts): the target is a skill id or a name one skill
 * carries. Plain text until the skill names load and when the target names no skill (the content test checks them).
 */
export function SkillTargetLink({
  target,
  className,
  children,
}: {
  readonly target: string;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const index = useSkillRefIndex();
  if (index === null) return children;
  const explicit = target.startsWith(SKILL_ID_PREFIX) ? target.slice(SKILL_ID_PREFIX.length).trim() : null;
  const named = index.byName.get(target.toLowerCase());
  const id =
    explicit !== null
      ? index.byId.has(explicit)
        ? explicit
        : undefined
      : index.byId.has(target)
        ? target
        : named?.length === 1
          ? named[0]?.id
          : undefined;
  if (id === undefined) return children;
  // A tab stop like the text's other links
  return (
    <SkillNameLink id={id} className={className} focusable>
      {children}
    </SkillNameLink>
  );
}
