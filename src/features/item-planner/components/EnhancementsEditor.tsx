import { useState } from 'react';
import { Minus, Plus, RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { CRAFT_USES_MAX, CRAFTS_MAX_PER_SLOT, type CraftAnnotation, type CraftAnnotationKind } from '@/features/builds/buildData';
import type { CraftDataState } from '@/features/builds/hooks/useCraftData';
import {
  addCraft,
  filterPickerGroups,
  isFittingAnointment,
  onlyCorruptionText,
  removeCraft,
  renderCrafts,
  replaceCraft,
  SECOND_ANOINTMENT,
  setCraftUses,
  type CraftLookups,
  type CraftPickerGroup,
  type EnhancementTarget,
} from '@/features/builds/utils/crafts';
import { SkillRefText } from '@/features/skills/components/SkillRefText';
import type { EnhanceMod, ItemTextBundle } from '@/features/game-data/engine/schema';
import type { PlannedQuality } from '../model/plannedItem';
import { chanceRolled, outcomeMods } from '../engine/plannerEnhancementStats';
import {
  anointmentReplacePicker,
  enhancementBlocks,
  entryTitle,
  isStackingKind,
  setOutcomeChance,
  setOutcomeRoll,
  type EnhancementBlock,
  type EnhancementEntry,
} from '../engine/plannerEnhancements';
import { isRollableMod } from '../engine/plannerStats';
import { RollRow } from './AffixRollInputs';
import { SecondAnointmentNote } from './SecondAnointmentNote';
import { SanctificationPerkNote } from './SanctificationPerkNote';

/** The item the enhancements are on: its quality picks a corruption's variant, the text data renders the rolls */
export interface EnhancementsItem {
  readonly quality: PlannedQuality;
  readonly itemText: ItemTextBundle;
  /** The prefix of the roll inputs' element ids (the crafter's `idPrefix`, so a nested crafter has its own) */
  readonly idPrefix?: string;
}

interface EnhancementsEditorProps {
  /** What the base takes (builds `baseEnhancementTarget`; build it from the loaded craft data) */
  readonly target: EnhancementTarget;
  /** Without it, corruption and anointment rolls are not editable (their lines show the ranges) */
  readonly item?: EnhancementsItem;
  readonly crafts: readonly CraftAnnotation[];
  readonly craftData: CraftDataState;
  readonly onChange: (crafts: readonly CraftAnnotation[]) => void;
}

/**
 * The planner's enhancements: one block per kind in a fixed order (Corruption, Anointment, Forging, D-stoning, Gem
 * melding; plannerEnhancements.ts), each with its current choices and their bonus lines and a picker of that kind only.
 * One-choice kinds offer Replace / Remove, D-stoning and gem melds − / + uses. Anointment holds one or two (the second
 * with the Blacksmith perk Sanctimonious): Pick, then "Add second" while a second can be added, and Replace / Remove on
 * each entry. With the `item`, a corruption or
 * anointment shows its mods at their rolls: a ranged one with a roll input (the affix roll row), a chance one with a
 * "this bonus rolled" checkbox. Self-contained (props only).
 */
export function EnhancementsEditor({ target, item, crafts, craftData, onChange }: EnhancementsEditorProps) {
  // The anointment item type picked first when the base's type has several pools
  const [pool, setPool] = useState<string | undefined>(undefined);
  if (craftData.status !== 'ready') {
    return (
      <p className="text-sm text-muted-foreground">
        {craftData.status === 'error' ? 'The enhancement data could not be loaded.' : 'Loading the enhancements…'}
      </p>
    );
  }
  const blocks = enhancementBlocks(target, craftData.lookups, crafts, pool);
  if (blocks.length === 0) return <p className="text-sm text-muted-foreground">The planner has no enhancements for this base.</p>;
  const full = crafts.length >= CRAFTS_MAX_PER_SLOT;
  const only = onlyCorruptionText(target);
  return (
    <div className="space-y-3">
      {only !== undefined && <p className="text-xs text-muted-foreground">{only}</p>}
      {blocks.map((block) => (
        <KindBlock
          key={block.kind}
          block={block}
          target={target}
          item={item}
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
  readonly target: EnhancementTarget;
  readonly item: EnhancementsItem | undefined;
  readonly crafts: readonly CraftAnnotation[];
  readonly lookups: CraftLookups;
  readonly full: boolean;
  readonly onChange: (crafts: readonly CraftAnnotation[]) => void;
  readonly onPool: (pool: string | undefined) => void;
}

function KindBlock({ block, target, item, crafts, lookups, full, onChange, onPool }: KindBlockProps) {
  const stacking = isStackingKind(block.kind);
  const hasEntry = block.entries.length > 0;
  // anointments are replaced per entry (there can be two), the block only picks the first and adds the second
  const anointment = block.kind === 'anointment';
  // A one-choice kind replaces its entry (no new entry); a stacking kind or an empty block adds one
  // an anointment that does not fit the item is no first one: the first can still be picked (it stays listed as unfit)
  const hasFirstAnointment = block.entries.some((entry) => isFittingAnointment(entry.craft, target));
  const canPick = block.picker.length > 0 && (anointment ? !hasFirstAnointment && !full : !full || (!stacking && hasEntry));
  const pickLabel = anointment ? 'Pick' : stacking ? 'Add' : hasEntry ? 'Replace' : 'Pick';
  const canAddSecond = anointment && !full && block.second.length > 0;
  // a transformed item may take its second anointment from another type's pool: offered, not verified
  const otherTypeSecond = anointment && target.transformed && (canAddSecond || block.entries.length > 1);
  return (
    <section aria-label={block.label} className="space-y-1.5 rounded-md border px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-medium text-muted-foreground">{block.label}</h3>
        <span className="flex flex-wrap items-center gap-1">
          {canPick && (
            <KindPicker
              kind={block.kind}
              label={pickLabel}
              title={block.label}
              groups={block.picker}
              onPool={onPool}
              onSelect={(craft) => {
                onChange(addCraft(crafts, craft, { target }));
                onPool(undefined);
              }}
            />
          )}
          {canAddSecond && (
            <KindPicker
              kind={block.kind}
              label="Add second"
              title={SECOND_ANOINTMENT}
              groups={block.second}
              onPool={onPool}
              onSelect={(craft) => {
                onChange(addCraft(crafts, craft, { second: true, target }));
              }}
            />
          )}
        </span>
      </div>
      {hasEntry ? (
        <ul className="space-y-1.5">
          {block.entries.map((entry) => (
            <EntryRow
              key={entry.index}
              entry={entry}
              target={target}
              item={item}
              crafts={crafts}
              lookups={lookups}
              onChange={onChange}
              replace={anointment ? anointmentReplacePicker(block, target, lookups, crafts, entry.index) : []}
              onPool={onPool}
            />
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">None</p>
      )}
      {/* a ring's or amulet's sanctification needs a perk: said up front, as the Runeword section says its own */}
      {block.kind === 'sanctification' && !hasEntry && target.sanctification === 'perk' && lookups.sanctificationPerk !== undefined && (
        <SanctificationPerkNote perk={lookups.sanctificationPerk.perk} />
      )}
      {otherTypeSecond && (
        <p className="text-[11px] text-muted-foreground">
          Whether a transformed item can take its second anointment from another type's pool than its first is not verified.
        </p>
      )}
    </section>
  );
}

interface EntryRowProps {
  readonly entry: EnhancementEntry;
  readonly target: EnhancementTarget;
  readonly item: EnhancementsItem | undefined;
  readonly crafts: readonly CraftAnnotation[];
  readonly lookups: CraftLookups;
  readonly onChange: (crafts: readonly CraftAnnotation[]) => void;
  /** An anointment's own Replace picker (anointmentReplacePicker); [] for none */
  readonly replace: readonly CraftPickerGroup[];
  readonly onPool: (pool: string | undefined) => void;
}

function EntryRow({ entry, target, item, crafts, lookups, onChange, replace, onPool }: EntryRowProps) {
  const { craft, index } = entry;
  // the whole list in order: a D-stoning or meld starts from the caps / meld count the earlier ones left
  const rendered = renderCrafts(crafts, target, lookups)[index];
  const uses = craft.kind === 'dstone' || craft.kind === 'meld' ? craft.uses : null;
  const title = entryTitle(rendered.title);
  // a corruption / anointment with a range or a chance: its mods at their rolls instead of the outcome's range lines
  const mods = item === undefined || rendered.stale || rendered.unfit !== undefined ? [] : outcomeMods(craft, item.quality, lookups);
  const rollable = item !== undefined && mods.some((mod) => mod.chance !== undefined || isRollableMod(mod));
  return (
    <li className="flex items-start justify-between gap-2 text-sm">
      <span className="min-w-0 flex-1">
        {title !== null && (
          <span className={cn('block', (rendered.stale || rendered.unfit !== undefined) && 'text-muted-foreground')}>{title}</span>
        )}
        {rendered.stale && <span className="block text-xs text-muted-foreground italic">Not in the current game data</span>}
        {rendered.unfit !== undefined && <span className="block text-xs text-muted-foreground italic">{rendered.unfit}</span>}
        {rollable ? (
          <OutcomeRolls craft={craft} index={index} mods={mods} item={item} crafts={crafts} onChange={onChange} />
        ) : (
          rendered.lines.map((line, lineIndex) => (
            <span key={`${String(lineIndex)}:${line}`} className="block text-xs text-muted-foreground">
              <SkillRefText line={line} hints={rendered.hints} />
            </span>
          ))
        )}
        {rendered.perk !== undefined ? (
          <SecondAnointmentNote perk={rendered.perk} />
        ) : rendered.sanctifyPerk !== undefined ? (
          <SanctificationPerkNote perk={rendered.sanctifyPerk} />
        ) : (
          rendered.note !== undefined && <span className="block text-[11px] text-muted-foreground/80">{rendered.note}</span>
        )}
        {rendered.unused !== undefined && <span className="block text-[11px] text-muted-foreground italic">{rendered.unused}</span>}
      </span>
      <span className="flex shrink-0 items-center gap-0.5">
        {replace.length > 0 && (
          <KindPicker
            kind={craft.kind}
            label="Replace"
            title={rendered.title.startsWith(SECOND_ANOINTMENT) ? SECOND_ANOINTMENT : 'Anointment'}
            groups={replace}
            onPool={onPool}
            onSelect={(next) => {
              onChange(replaceCraft(crafts, index, next));
              onPool(undefined);
            }}
          />
        )}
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

interface OutcomeRollsProps {
  readonly craft: CraftAnnotation;
  readonly index: number;
  readonly mods: readonly EnhanceMod[];
  readonly item: EnhancementsItem;
  readonly crafts: readonly CraftAnnotation[];
  readonly onChange: (crafts: readonly CraftAnnotation[]) => void;
}

/**
 * A corruption / anointment's mods at their rolls (the annotation's `rolls`, absent: a ranged mod at its best roll, a
 * chance mod not rolled): a ranged mod with the affix roll row, a chance mod with a checkbox (and its roll row once it
 * rolled), a fixed mod as its line.
 */
function OutcomeRolls({ craft, index, mods, item, crafts, onChange }: OutcomeRollsProps) {
  const rolls =
    craft.kind === 'corruption' || craft.kind === 'sanctification' || (craft.kind === 'anointment' && 'itemType' in craft)
      ? craft.rolls
      : undefined;
  const idPrefix = `${item.idPrefix ?? 'planner'}-enhancement-${String(index)}`;
  return (
    <ul className="mt-1 space-y-1.5 text-xs">
      {mods.map((mod, modIndex) => {
        const entry = rolls?.at(modIndex);
        const roll = entry === undefined || entry === 0 ? mod.max : entry;
        const setRoll = (value: number) => {
          onChange(setOutcomeRoll(crafts, index, mods, modIndex, value));
        };
        const id = `${idPrefix}-roll-${String(modIndex)}`;
        if (mod.chance === undefined)
          return (
            <RollRow key={`${String(modIndex)}:${mod.code}`} mod={mod} roll={roll} itemText={item.itemText} id={id} onRoll={setRoll} />
          );
        const rolled = chanceRolled(mod, entry);
        const checkId = `${idPrefix}-chance-${String(modIndex)}`;
        return (
          <li key={`${String(modIndex)}:${mod.code}`} className="space-y-1">
            <span className="flex items-center gap-2">
              <Checkbox
                id={checkId}
                checked={rolled}
                onCheckedChange={(checked) => {
                  onChange(setOutcomeChance(crafts, index, mods, modIndex, checked === true));
                }}
              />
              <label htmlFor={checkId} className="text-muted-foreground">
                This bonus rolled ({mod.chance}% chance)
              </label>
            </span>
            <ul className={cn('pl-6', !rolled && 'opacity-60')}>
              <RollRow mod={mod} roll={roll} itemText={item.itemText} id={id} onRoll={setRoll} disabled={!rolled} />
            </ul>
          </li>
        );
      })}
    </ul>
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
  // Every option (the longest group, an anointment pool, has about 120 plain rows)
  const shown = filterPickerGroups(groups, query);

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
                <CommandGroup key={group.heading} heading={group.heading}>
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
