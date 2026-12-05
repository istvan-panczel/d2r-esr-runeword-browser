import { useState } from 'react';
import { Minus, Plus, RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { CRAFT_USES_MAX, CRAFTS_MAX_PER_SLOT, type CraftAnnotation, type CraftAnnotationKind } from '@/features/builds/buildData';
import type { CraftDataState } from '@/features/builds/hooks/useCraftData';
import { addCraft, removeCraft, renderCraft, setCraftUses, type CraftLookups, type CraftPickerGroup } from '@/features/builds/utils/crafts';
import { slotGroup, type PickerSlot } from '@/features/builds/utils/slotFit';
import { SkillRefText } from '@/features/skills/components/SkillRefText';
import type { BaseItem } from '@/features/game-data/engine/schema';
import { enhancementBlocks, entryTitle, isStackingKind, type EnhancementBlock, type EnhancementEntry } from '../engine/plannerEnhancements';

const MAX_OPTIONS = 60;

interface EnhancementsEditorProps {
  readonly slot: PickerSlot;
  readonly base: BaseItem;
  readonly crafts: readonly CraftAnnotation[];
  readonly craftData: CraftDataState;
  readonly onChange: (crafts: readonly CraftAnnotation[]) => void;
}

/**
 * The planner's enhancements: one block per kind in a fixed order (Corruption, Anointment, Forging, D-stoning, Gem
 * melding; plannerEnhancements.ts), each with its current choices and their bonus lines and a picker of that kind only.
 * One-choice kinds offer Replace / Remove, D-stoning and gem melds − / + uses. Self-contained (props only).
 */
export function EnhancementsEditor({ slot, base, crafts, craftData, onChange }: EnhancementsEditorProps) {
  // The anointment item type picked first when the base's type has several pools
  const [pool, setPool] = useState<string | undefined>(undefined);
  if (craftData.status !== 'ready') {
    return (
      <p className="text-sm text-muted-foreground">
        {craftData.status === 'error' ? 'The enhancement data could not be loaded.' : 'Loading the enhancements…'}
      </p>
    );
  }
  const blocks = enhancementBlocks(slot, craftData.lookups, crafts, base, pool);
  if (blocks.length === 0) return <p className="text-sm text-muted-foreground">The planner has no enhancements for this base.</p>;
  const full = crafts.length >= CRAFTS_MAX_PER_SLOT;
  return (
    <div className="space-y-3">
      {blocks.map((block) => (
        <KindBlock
          key={block.kind}
          block={block}
          slot={slot}
          base={base}
          crafts={crafts}
          lookups={craftData.lookups}
          full={full}
          onChange={onChange}
          onPool={setPool}
        />
      ))}
      {full && <p className="text-xs text-muted-foreground">At most {CRAFTS_MAX_PER_SLOT} enhancements per item.</p>}
    </div>
  );
}

interface KindBlockProps {
  readonly block: EnhancementBlock;
  readonly slot: PickerSlot;
  readonly base: BaseItem;
  readonly crafts: readonly CraftAnnotation[];
  readonly lookups: CraftLookups;
  readonly full: boolean;
  readonly onChange: (crafts: readonly CraftAnnotation[]) => void;
  readonly onPool: (pool: string | undefined) => void;
}

function KindBlock({ block, slot, base, crafts, lookups, full, onChange, onPool }: KindBlockProps) {
  const stacking = isStackingKind(block.kind);
  const hasEntry = block.entries.length > 0;
  // A one-choice kind replaces its entry (no new entry); a stacking kind or an empty block adds one
  const canPick = block.picker.length > 0 && (!full || (!stacking && hasEntry));
  const pickLabel = stacking ? 'Add' : hasEntry ? 'Replace' : 'Pick';
  return (
    <section aria-label={block.label} className="space-y-1.5 rounded-md border px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-medium text-muted-foreground">{block.label}</h3>
        {canPick && (
          <KindPicker
            kind={block.kind}
            label={pickLabel}
            title={block.label}
            groups={block.picker}
            onPool={onPool}
            onSelect={(craft) => {
              onChange(addCraft(crafts, craft));
              onPool(undefined);
            }}
          />
        )}
      </div>
      {hasEntry ? (
        <ul className="space-y-1.5">
          {block.entries.map((entry) => (
            <EntryRow key={entry.index} entry={entry} slot={slot} base={base} crafts={crafts} lookups={lookups} onChange={onChange} />
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">None</p>
      )}
    </section>
  );
}

interface EntryRowProps {
  readonly entry: EnhancementEntry;
  readonly slot: PickerSlot;
  readonly base: BaseItem;
  readonly crafts: readonly CraftAnnotation[];
  readonly lookups: CraftLookups;
  readonly onChange: (crafts: readonly CraftAnnotation[]) => void;
}

function EntryRow({ entry, slot, base, crafts, lookups, onChange }: EntryRowProps) {
  const { craft, index } = entry;
  const rendered = renderCraft(craft, slotGroup(slot), lookups, { base });
  const uses = craft.kind === 'dstone' || craft.kind === 'meld' ? craft.uses : null;
  const title = entryTitle(rendered.title);
  return (
    <li className="flex items-start justify-between gap-2 text-sm">
      <span className="min-w-0">
        {title !== null && <span className={cn('block', rendered.stale && 'text-muted-foreground')}>{title}</span>}
        {rendered.stale && <span className="block text-xs text-muted-foreground italic">Not in the current game data</span>}
        {rendered.lines.map((line, lineIndex) => (
          <span key={`${String(lineIndex)}:${line}`} className="block text-xs text-muted-foreground">
            <SkillRefText line={line} hints={rendered.hints} />
          </span>
        ))}
        {rendered.note !== undefined && <span className="block text-[11px] text-muted-foreground/80">{rendered.note}</span>}
      </span>
      <span className="flex shrink-0 items-center gap-0.5">
        {uses !== null && (
          <>
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              disabled={uses <= 1}
              aria-label={`Fewer uses of ${rendered.title}`}
              onClick={() => {
                onChange(setCraftUses(crafts, index, uses - 1));
              }}
            >
              <Minus className="size-3.5" />
            </Button>
            <span className="w-6 text-center text-xs tabular-nums" aria-label={`${String(uses)} uses`}>
              {uses}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              disabled={uses >= CRAFT_USES_MAX}
              aria-label={`More uses of ${rendered.title}`}
              onClick={() => {
                onChange(setCraftUses(crafts, index, uses + 1));
              }}
            >
              <Plus className="size-3.5" />
            </Button>
          </>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label={`Remove ${rendered.title}`}
          onClick={() => {
            onChange(removeCraft(crafts, index));
          }}
        >
          <X className="size-3.5" />
        </Button>
      </span>
    </li>
  );
}

interface KindPickerProps {
  readonly kind: CraftAnnotationKind;
  readonly label: string;
  readonly title: string;
  readonly groups: readonly CraftPickerGroup[];
  readonly onSelect: (craft: CraftAnnotation) => void;
  readonly onPool: (pool: string | undefined) => void;
}

/** A searchable list of one kind's options (`craftPickerGroups` filtered to the kind) in a popover. */
function KindPicker({ kind, label, title, groups, onSelect, onPool }: KindPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const shown = groups
    .map((group) => {
      const matches = group.options.filter((option) => q === '' || option.search.includes(q));
      return { ...group, total: matches.length, options: matches.slice(0, MAX_OPTIONS) };
    })
    .filter((group) => group.options.length > 0);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setQuery('');
          if (kind === 'anointment') onPool(undefined);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-7 gap-1 px-2 text-xs" aria-label={`${label}: ${title}`}>
          {label === 'Replace' ? <RefreshCw className="size-3.5" /> : <Plus className="size-3.5" />}
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(28rem,calc(100vw-2rem))] p-0" align="end">
        <Command shouldFilter={false}>
          <CommandInput placeholder={`Search ${title.toLowerCase()}…`} value={query} onValueChange={setQuery} />
          <CommandList>
            {shown.length === 0 ? (
              <div className="py-6 text-center text-sm text-muted-foreground">No matching option.</div>
            ) : (
              shown.map((group) => (
                <CommandGroup
                  key={group.heading}
                  heading={
                    group.total > group.options.length
                      ? `${group.heading} (${String(group.options.length)} of ${String(group.total)}; search to narrow)`
                      : group.heading
                  }
                >
                  {group.options.map((option) => (
                    <CommandItem
                      key={option.id}
                      value={`${group.heading}:${option.id}`}
                      onSelect={() => {
                        if (option.craft !== null) {
                          onSelect(option.craft);
                          setOpen(false);
                          setQuery('');
                        } else if (option.pool !== undefined) {
                          onPool(option.pool);
                          setQuery('');
                        }
                      }}
                    >
                      <span className="min-w-0">
                        <span className="block text-xs">{option.label}</span>
                        {option.detail !== '' && <span className="block text-[11px] text-muted-foreground">{option.detail}</span>}
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
