import type { ReactNode } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

/**
 * A small label whose explanation opens in a popover: a button, so touch and keyboard reach it too (a `title` alone
 * does not). As NotCheckedMark.
 */
export function InfoMark({
  label,
  children,
  className,
}: {
  readonly label: ReactNode;
  /** The explanation */
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            'cursor-help font-normal text-muted-foreground underline decoration-dotted underline-offset-2 hover:text-foreground',
            className
          )}
        >
          {label}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-3 text-xs" align="start">
        {children}
      </PopoverContent>
    </Popover>
  );
}
