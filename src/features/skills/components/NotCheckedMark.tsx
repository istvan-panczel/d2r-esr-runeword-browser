import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

/**
 * A calculator line whose semantics are not checked in game yet (skillcalc.json `check`; owner wording). A button
 * named "Not checked in game yet" (so the accessible name stays short, also in a table header) opens the reason in a
 * popover: reachable by mouse, keyboard and touch, read once.
 */
export function NotCheckedMark({ reason, className }: { readonly reason: string; readonly className?: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'cursor-help text-[0.6875rem] font-normal text-muted-foreground italic underline decoration-dotted underline-offset-2 hover:text-foreground',
            className
          )}
        >
          Not checked in game yet
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-3 text-xs" align="start">
        {reason}
      </PopoverContent>
    </Popover>
  );
}
