import { listCapText } from '@/lib/listCap';
import { cn } from '@/lib/utils';

interface ListCapNoteProps {
  /** How many options the list renders */
  readonly shown: number;
  /** How many options match */
  readonly total: number;
  readonly className?: string;
}

/**
 * The last row of a cut picker list (or of a cut group): "Showing 100 of 638: type to narrow." Plain text, not a cmdk
 * item, so keyboard navigation and Enter skip it while screen readers still read it. Renders nothing when the list is whole.
 */
export function ListCapNote({ shown, total, className }: ListCapNoteProps) {
  const text = listCapText(shown, total);
  if (text === null) return null;
  return <p className={cn('px-3 py-2 text-xs text-muted-foreground', className)}>{text}</p>;
}
