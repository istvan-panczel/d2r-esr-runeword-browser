import { useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { CRAFT_USES_MAX, CRAFTS_MAX_PER_SLOT, type CraftAnnotation } from '../buildData';
import type { CraftDataState } from '../hooks/useCraftData';
import { SecondAnointmentPerk } from './SecondAnointmentPerk';
import { SanctificationPerk } from './SanctificationPerk';
import {
  addCraft,
  craftIdentity,
  craftChipTitle,
  craftPickerGroups,
  filterPickerGroups,
  onlyCorruptionText,
  OTHER_TYPE_SECOND_ANOINTMENT,
  otherTypeSecondAnointment,
  removeCraft,
  renderCrafts,
  setCraftUses,
  type CraftLookups,
  type EnhancementTarget,
} from '../utils/crafts';

interface CraftsEditorProps {
  /**
   * What the slot's item takes with the slot's flags (`slotItemTarget(slot, item, craftData.lookups, flags)`): from its
   * base when known (a quiver in the off-hand slot only its corruptions), else the slot family's lists (the pools to
   * choose from)
   */
  readonly target: EnhancementTarget;
  /** The slot's name for accessible names ("Mercenary · Weapon") */
  readonly slotName: string;
  readonly crafts: readonly CraftAnnotation[];
  readonly craftData: CraftDataState;
  readonly onChange: (crafts: readonly CraftAnnotation[]) => void;
  readonly disabled?: boolean;
}

/** "Crafting": a chip per annotation (− / + uses on D-stoning and melds) and an "Add…" picker. */
export function CraftsEditor({ target, slotName, crafts, craftData, onChange, disabled }: CraftsEditorProps) {
  // In the slot's order: a D-stoning or meld starts from the caps / meld count the earlier ones left
  const renderedList = renderCrafts(crafts, target, craftData.lookups);
  // "Quivers can only be corrupted." (as the planner says); no "Add…" once nothing is left to add (a corrupted quiver)
  const only = onlyCorruptionText(target);
  const canAdd = craftData.status !== 'ready' || craftPickerGroups(target, craftData.lookups, crafts).length > 0;
  // a transformed item offered or holding a second anointment, maybe of another type's pool (as the planner says)
  const otherTypeSecond = craftData.status === 'ready' && otherTypeSecondAnointment(target, craftData.lookups, crafts);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">Crafting</span>
      {crafts.map((craft, index) => {
        const rendered = renderedList[index];
        const stacking = craft.kind === 'dstone' || craft.kind === 'meld';
        // a corruption's or sanctification's title is only its kind: the chip adds the outcome's first line
        const chipTitle = craftChipTitle(craft, rendered);
        // The reason an enhancement does not fit stays visible text under its chip (not only the tooltip)
        return (
          <span key={`${String(index)}:${craftIdentity(craft)}`} className="inline-flex max-w-full flex-col">
            <Badge
              variant="secondary"
              className={cn(
                'max-w-full gap-1 pr-1',
                ((rendered.stale && craftData.status === 'ready') || rendered.unfit !== undefined) && 'text-muted-foreground'
              )}
              title={
                [...rendered.lines, ...[rendered.note, rendered.unused, rendered.unfit].filter((text) => text !== undefined)].join('\n') ||
                undefined
              }
            >
              <span className="truncate">{chipTitle}</span>
              {stacking && (
                <>
                  <button
                    type="button"
                    disabled={disabled || craft.uses <= 1}
                    className="rounded-full p-0.5 hover:bg-muted-foreground/20 disabled:opacity-40"
                    aria-label={`Fewer uses of ${rendered.title}`}
                    onClick={() => {
                      onChange(setCraftUses(crafts, index, craft.uses - 1));
                    }}
                  >
                    <Minus className="size-3" />
                  </button>
                  <button
                    type="button"
                    disabled={disabled || craft.uses >= CRAFT_USES_MAX}
                    className="rounded-full p-0.5 hover:bg-muted-foreground/20 disabled:opacity-40"
                    aria-label={`More uses of ${rendered.title}`}
                    onClick={() => {
                      onChange(setCraftUses(crafts, index, craft.uses + 1));
                    }}
                  >
                    <Plus className="size-3" />
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={disabled}
                className="rounded-full p-0.5 hover:bg-muted-foreground/20"
                aria-label={`Remove ${chipTitle}`}
                onClick={() => {
                  onChange(removeCraft(crafts, index));
                }}
              >
                <X className="size-3" />
              </button>
            </Badge>
            {rendered.unfit !== undefined && <span className="px-1 text-[11px] text-muted-foreground italic">{rendered.unfit}</span>}
            {rendered.perk !== undefined && <SecondAnointmentPerk perk={rendered.perk} />}
            {rendered.sanctifyPerk !== undefined && <SanctificationPerk perk={rendered.sanctifyPerk} />}
          </span>
        );
      })}
      {only !== undefined && <span className="text-xs text-muted-foreground">{only}</span>}
      {otherTypeSecond && <span className="w-full text-[11px] text-muted-foreground">{OTHER_TYPE_SECOND_ANOINTMENT}</span>}
      {crafts.length < CRAFTS_MAX_PER_SLOT && canAdd && (
        <CraftPicker
          target={target}
          slotName={slotName}
          crafts={crafts}
          craftData={craftData}
          disabled={disabled}
          onSelect={(craft, second) => {
            onChange(addCraft(crafts, craft, { second, target }));
          }}
        />
      )}
    </div>
  );
}

interface CraftPickerProps {
  readonly target: EnhancementTarget;
  readonly slotName: string;
  readonly crafts: readonly CraftAnnotation[];
  readonly craftData: CraftDataState;
  readonly disabled?: boolean;
  /** `second`: picked as the item's second anointment (CraftPickerOption.second) */
  readonly onSelect: (craft: CraftAnnotation, second: boolean) => void;
}

function CraftPicker({ target, slotName, crafts, craftData, disabled, onSelect }: CraftPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  // The anointment pool picked first when the item's base is unknown (several item type pools)
  const [pool, setPool] = useState<string | undefined>(undefined);

  const select = (craft: CraftAnnotation, second: boolean) => {
    onSelect(craft, second);
    setOpen(false);
    setQuery('');
    setPool(undefined);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setQuery('');
          setPool(undefined);
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          className="h-6 gap-1 px-2 text-xs"
          aria-label={`Add crafting to ${slotName}`}
        >
          <Plus className="size-3" />
          Add…
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(26rem,calc(100vw-2rem))] p-0" align="start" aria-label={`Crafting: ${slotName}`}>
        <Command shouldFilter={false} label="Search crafting options">
          <CommandInput placeholder="Forging, D-stone, meld, corruption..." value={query} onValueChange={setQuery} />
          <CommandList>
            {craftData.status === 'ready' ? (
              <CraftOptions
                target={target}
                crafts={crafts}
                lookups={craftData.lookups}
                query={query}
                pool={pool}
                onSelect={select}
                onPool={(next) => {
                  setPool(next);
                  setQuery('');
                }}
              />
            ) : (
              <div className="py-6 text-center text-sm text-muted-foreground">
                {craftData.status === 'error' ? 'Game data unavailable.' : 'Loading…'}
              </div>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

interface CraftOptionsProps {
  readonly target: EnhancementTarget;
  readonly crafts: readonly CraftAnnotation[];
  readonly lookups: CraftLookups;
  readonly query: string;
  /** The anointment pool picked for an item with an unknown base */
  readonly pool: string | undefined;
  readonly onSelect: (craft: CraftAnnotation, second: boolean) => void;
  readonly onPool: (pool: string) => void;
}

function CraftOptions({ target, crafts, lookups, query, pool, onSelect, onPool }: CraftOptionsProps) {
  // Every option (the longest group, an anointment pool, has about 120 plain rows)
  const groups = filterPickerGroups(craftPickerGroups(target, lookups, crafts, pool), query);

  if (groups.length === 0) return <div className="py-6 text-center text-sm text-muted-foreground">No matching crafting option.</div>;
  return groups.map((group) => (
    <CommandGroup key={group.heading} heading={group.heading}>
      {/* a ring's or amulet's sanctification needs a perk: the note (or the variant's warning) before a pick */}
      {group.heading === 'Sanctification' && target.sanctification === 'perk' && lookups.sanctificationPerk !== undefined && (
        <div className="px-2 pb-1">
          <SanctificationPerk perk={lookups.sanctificationPerk.perk} />
        </div>
      )}
      {group.options.map((option) => (
        <CommandItem
          key={option.id}
          value={`${group.heading}:${option.id}`}
          onSelect={() => {
            if (option.craft !== null) onSelect(option.craft, option.second === true);
            else if (option.pool !== undefined) onPool(option.pool);
          }}
        >
          <span className="min-w-0">
            <span className="block truncate text-xs">{option.label}</span>
            {option.detail !== '' && <span className="block truncate text-[11px] text-muted-foreground">{option.detail}</span>}
          </span>
        </CommandItem>
      ))}
    </CommandGroup>
  ));
}
