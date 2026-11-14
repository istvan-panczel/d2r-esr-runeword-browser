import { cn } from '@/lib/utils';

/**
 * A calculator line whose semantics are not checked in game yet (skillcalc.json `check`; owner wording): the reason in
 * the tooltip and for screen readers
 */
export function NotCheckedMark({ reason, className }: { readonly reason: string; readonly className?: string }) {
  return (
    <span title={reason} className={cn('text-[0.6875rem] font-normal text-muted-foreground italic', className)}>
      Not checked in game yet<span className="sr-only">: {reason}</span>
    </span>
  );
}
