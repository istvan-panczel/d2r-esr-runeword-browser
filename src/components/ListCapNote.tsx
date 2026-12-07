import { listCapText } from '@/lib/listCap';
import { cn } from '@/lib/utils';

interface ListCapNoteProps {
  /** How many options the list renders */
  readonly shown: number;
  /** How many options match */
  readonly total: number;
  readonly className?: string;
  /**
   * A polite live region (`role="status"`, default): off for the notes of a picker with several cut groups, which has
   * one status line of its own (groupsCapText) so a screen reader does not hear every group's note on each keystroke
   */
  readonly live?: boolean;
}

/**
 * The last row of a cut picker list (or of a cut group): "Showing 100 of 638: type to narrow." Plain text, not a cmdk
 * item, so keyboard navigation and Enter skip it. Focus stays in cmdk's input, so the row is a polite live region
 * (`role="status"`): screen readers announce its text when it changes as the user types (`live` false: a plain row, for
 * a picker with one status line of its own). Renders nothing when the list is whole.
 */
export function ListCapNote({ shown, total, className, live = true }: ListCapNoteProps) {
  const text = listCapText(shown, total);
  if (text === null) return null;
  return (
    <p role={live ? 'status' : undefined} className={cn('px-3 py-2 text-xs text-muted-foreground', className)}>
      {text}
    </p>
  );
}
