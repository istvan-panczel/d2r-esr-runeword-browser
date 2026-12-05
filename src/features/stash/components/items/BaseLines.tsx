import { cn } from '@/lib/utils';
import { STAT_LINE_CLASS } from './itemClasses';

/**
 * One base line ("One-Hand Damage: 454 to 779"): when the item's stats changed its number, the label up to ": " stays
 * as it is and the rest is drawn in the stat colour, as the game draws modified damage and defense.
 */
export function BaseLineText({ line, modified }: { readonly line: string; readonly modified: boolean }) {
  const cut = line.indexOf(': ');
  if (!modified || cut === -1) return line;
  return (
    <>
      {line.slice(0, cut + 2)}
      <span className={STAT_LINE_CLASS}>{line.slice(cut + 2)}</span>
    </>
  );
}

/** An item's base lines, the modified ones (indexes into `lines`) with their numbers in the stat colour; nothing when empty */
export function BaseLines({
  lines,
  modified,
  className,
}: {
  readonly lines: readonly string[];
  readonly modified: readonly number[];
  readonly className?: string;
}) {
  if (lines.length === 0) return null;
  return (
    <ul className={cn('space-y-0.5', className)}>
      {lines.map((line, index) => (
        // Lines can repeat, so the index is part of the key
        <li key={`${String(index)}:${line}`}>
          <BaseLineText line={line} modified={modified.includes(index)} />
        </li>
      ))}
    </ul>
  );
}
