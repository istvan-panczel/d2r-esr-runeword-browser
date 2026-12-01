import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { SpecializationTree } from '@/features/game-data/engine/schema';
import { PerkIcon } from '@/features/specializations/components/PerkIcon';
import type { BuildSpecialization } from '../buildData';
import { useSpecializations } from '../hooks/useSpecializations';
import { parseLevelText } from '../utils/skillTree';
import {
  pickSpecializationTree,
  resolveSpecialization,
  specializationLevelHint,
  specializationRows,
  toggleSpecializationPerk,
} from '../utils/specialization';

const NOTE_CLASS = 'rounded-md border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm';

interface SpecializationEditorProps {
  readonly value: BuildSpecialization | null;
  /** The variant's level input (raw text), for the points hint */
  readonly levelText: string;
  readonly disabled: boolean;
  readonly onChange: (next: BuildSpecialization | null) => void;
}

/**
 * The form's specialization picker: one tree, then one perk per row (a click on another perk of a row replaces the
 * pick, a click on the picked one removes it). The number of perks is never limited by the level; a line only says
 * when the variant's level gives fewer points.
 */
export function SpecializationEditor({ value, levelText, disabled, onChange }: SpecializationEditorProps) {
  const data = useSpecializations(true);

  if (data.status === 'error') return <p className="text-sm text-muted-foreground">Specializations unavailable</p>;
  if (data.status !== 'ready') return <Skeleton className="h-8 w-80 max-w-full" />;

  const { trees, rules } = data.bundle;
  const resolved = value === null ? null : resolveSpecialization(value, trees);
  const tree = resolved?.tree ?? null;
  const picked = new Set(resolved?.perks ?? []);
  const rows = tree === null ? [] : specializationRows(tree);
  const hint = specializationLevelHint(rules, picked.size, parseLevelText(levelText));

  const treeButton = (entry: SpecializationTree | null) => {
    const active = entry === tree && (entry !== null || value === null);
    return (
      <Button
        key={entry?.slug ?? 'none'}
        type="button"
        size="sm"
        variant={active ? 'default' : 'outline'}
        aria-pressed={active}
        disabled={disabled}
        onClick={() => {
          onChange(pickSpecializationTree(value, entry, trees));
        }}
      >
        {entry !== null && <PerkIcon icon={entry.perks.at(0)?.icon} size={20} />}
        {entry?.name ?? 'None'}
      </Button>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Specialization tree" className="flex flex-wrap gap-2">
        {treeButton(null)}
        {trees.map(treeButton)}
      </div>

      {value !== null && tree === null && (
        <p className={NOTE_CLASS}>
          The saved specialization is not in the current game data. Pick a tree to replace it, or None to remove it.
        </p>
      )}

      {tree !== null && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm">
              {tree.summary !== undefined && <span className="text-muted-foreground">{tree.summary} </span>}
              <span className="font-medium">
                {picked.size} of {rows.length} perks picked
              </span>
              <span className="text-muted-foreground">, one per row.</span>
            </p>
            {picked.size > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                onClick={() => {
                  onChange({ tree: tree.slug, perks: [] });
                }}
              >
                Clear perks
              </Button>
            )}
          </div>

          {resolved !== null && resolved.unknown > 0 && (
            <p className={NOTE_CLASS}>
              {resolved.unknown} saved {resolved.unknown === 1 ? 'perk is' : 'perks are'} not in the current game data; changing the perks
              drops
              {resolved.unknown === 1 ? ' it' : ' them'}.
            </p>
          )}
          {hint !== null && (
            <p role="status" className={NOTE_CLASS}>
              {hint}
            </p>
          )}

          {rows.map((row) => {
            const rowPerks = tree.perks.filter((perk) => perk.row === row);
            const rowHasPick = rowPerks.some((perk) => picked.has(perk));
            return (
              <div key={row} role="group" aria-label={`Row ${String(row)}`} className="flex flex-col gap-2">
                <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Row {row}</span>
                <div className="grid gap-3 md:grid-cols-3">
                  {rowPerks.map((perk) => {
                    const isPicked = picked.has(perk);
                    return (
                      <button
                        key={perk.statName}
                        type="button"
                        aria-pressed={isPicked}
                        disabled={disabled}
                        onClick={() => {
                          onChange(toggleSpecializationPerk(value, tree, perk));
                        }}
                        className={cn(
                          'flex h-full items-start gap-3 rounded-xl border bg-card p-3 text-left shadow-sm transition-[border-color,opacity]',
                          'hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                          'disabled:pointer-events-none disabled:opacity-50',
                          isPicked && 'border-primary bg-primary/10 ring-1 ring-primary',
                          !isPicked && rowHasPick && 'opacity-60 hover:opacity-100'
                        )}
                      >
                        <PerkIcon icon={perk.icon} size={40} />
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{perk.title}</span>
                          <span className="block text-sm text-muted-foreground">{perk.description}</span>
                        </span>
                        {isPicked && <Check className="size-4 shrink-0 text-primary" aria-hidden />}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
