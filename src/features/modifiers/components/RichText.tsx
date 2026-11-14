import { Link } from 'react-router-dom';
import { ExternalLink } from '@/components/ExternalLink';
import type { RichLine } from '../utils/modifiersView';
import { SkillTargetLink } from '@/features/skills/components/SkillLink';
import { SKILL_LINK_SCHEME } from '@/features/skills/utils/skillTargets';
import { SourceBadge } from './SourceBadge';

const SKILL_HREF = `${SKILL_LINK_SCHEME}:`;

/**
 * One resolved content line: text, `code`, **bold**, links (an app path as a router link, a `skill:` link as a skill name with
 * the skill peek) and the source badges after each claim. `badgeDetails`:
 * a badge with a detail ("D2MOO SUnitDmg.cpp:…") opens it on click or tap; off inside a link (the list cards).
 */
export function RichText({ line, badgeDetails = true }: { readonly line: RichLine; readonly badgeDetails?: boolean }) {
  return (
    <>
      {line.map((token, index) => {
        // Tokens never reorder: the index is a stable key
        const key = String(index);
        switch (token.type) {
          case 'text':
            return <span key={key}>{token.text}</span>;
          case 'code':
            return (
              <code key={key} className="rounded bg-muted px-1 py-px font-mono text-[0.85em] break-words">
                {token.text}
              </code>
            );
          case 'strong':
            return (
              <strong key={key} className="font-semibold">
                {token.text}
              </strong>
            );
          case 'link':
            // A skill (`[Whirlwind](skill:Whirlwind)`): the skill name with the skill peek
            if (token.href.startsWith(SKILL_HREF))
              return (
                <SkillTargetLink key={key} target={token.href.slice(SKILL_HREF.length)}>
                  {token.text}
                </SkillTargetLink>
              );
            // An app path (`[Elixirs](/elixirs)`) stays in the app; anything else opens in a new tab
            if (token.href.startsWith('/'))
              return (
                <Link key={key} to={token.href} className="break-words text-primary hover:underline">
                  {token.text}
                </Link>
              );
            return (
              <ExternalLink key={key} href={token.href} className="break-words text-primary hover:underline" iconClassName="inline size-3">
                {token.text}
              </ExternalLink>
            );
          case 'tag':
            return <SourceBadge key={key} tag={token.tag} details={badgeDetails} />;
        }
      })}
    </>
  );
}
