import { AlertTriangle, X } from 'lucide-react';
import { useDispatch, useSelector } from 'react-redux';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ItemIcon } from '@/features/game-data/components/ItemIcon';
import { SegmentedControl } from '@/features/loot-filter/components/rules/conditions/SegmentedControl';
import { ITEM_STATS_VIEW_OPTIONS, selectItemStatsView, setItemStatsView, type ItemStatsViewMode } from '@/features/settings';
import { SkillRefText } from '@/features/skills/components/SkillRefText';
import { BaseLines } from '@/features/stash/components/items/BaseLines';
import { KIND_NAME_CLASS, STAT_LINE_CLASS } from '@/features/stash/components/items/itemClasses';
import type { PlannedItem } from '../model/plannedItem';
import { isMeldBeforeTransformHint, itemProblems } from '../engine/plannerLegality';
import { ENHANCEMENT_KINDS, ENHANCEMENT_LABELS, entryTitle } from '../engine/plannerEnhancements';
import { renderPlannedItem, type PlannedEnhancementPerk, type PlannedItemView, type PlannerTextData } from '../engine/plannerItemText';
import { outdatedAffixes } from '../engine/plannerPreview';
import { POWER_OVERWHELMING, PERK_LEADS } from '@/features/builds/utils/crafts';
import { PerkNote } from './PerkNote';

const VIEW_TITLES: Readonly<Record<ItemStatsViewMode, string>> = {
  source: "The item's own lines, the runeword, each socket filler and each enhancement apart",
  total: 'Every stat added up into one list, as the game shows it',
};
/** The perks a build variant's specialization lacks (PlannedItemTooltip `missingPerks`) */
export interface MissingPerks {
  readonly powerOverwhelming?: boolean;
  readonly sanctimonious?: boolean;
  readonly hallowedAccessories?: boolean;
}

/** The linked note of the perk an enhancement needs, a warning when the variant lacks it */
function EnhancementPerkNote({ entry, missing }: { readonly entry: PlannedEnhancementPerk; readonly missing?: MissingPerks }) {
  return entry.kind === 'anointment' ? (
    <PerkNote lead={PERK_LEADS.secondAnointment} perk={entry.perk} missing={missing?.sanctimonious === true} />
  ) : (
    <PerkNote lead={PERK_LEADS.sanctification} perk={entry.perk} missing={missing?.hallowedAccessories === true} />
  );
}

const VIEW_OPTIONS = ITEM_STATS_VIEW_OPTIONS.map((option) => ({ ...option, title: VIEW_TITLES[option.value] }));

interface PlannedItemTooltipProps {
  readonly item: PlannedItem;
  readonly data: PlannerTextData;
  /** Removes `item.affixes[index]` (the outdated affixes' buttons); without it they have none */
  readonly onRemoveAffix?: (index: number) => void;
  /**
   * The stats view. Omitted: the remembered setting (`itemStatsView`), with the By source / Added up switch above the
   * card; given: that view, without the switch.
   */
  readonly statsView?: ItemStatsViewMode;
  readonly className?: string;
  /**
   * The perks a build variant's specialization lacks (true: missing; a build's card passes its PlannedItemContext): the
   * perk notes (Power Overwhelming for a runeword, Sanctimonious for a second anointment, Hallowed Accessories for a
   * ring's or amulet's sanctification) become warnings. Omitted (the planner page, no specialization): the notes.
   */
  readonly missingPerks?: MissingPerks;
  /** A build editor, whose Maple Leaves box shows the meld hint (meldBeforeTransformHint): the notes leave it out */
  readonly omitMeldHint?: boolean;
}

/**
 * The planned item as the game's tooltip shows it (renderPlannedItem): what is wrong with it first, then the card in the
 * stash item cards' look, then what the numbers leave out. The base lines are the final numbers (enhancements
 * included) in both views; the stats are by source (own lines, runeword, socket fillers, enhancements) or added up.
 * Presentational: the Item Planner's preview and the builds' planned item card both draw it.
 */
export function PlannedItemTooltip({
  item,
  data,
  onRemoveAffix,
  statsView,
  className,
  missingPerks,
  omitMeldHint = false,
}: PlannedItemTooltipProps) {
  const dispatch = useDispatch();
  const stored = useSelector(selectItemStatsView);
  const mode = statsView ?? stored;
  const view = renderPlannedItem(item, data);
  const base = data.bases.find((entry) => entry.code === item.base);
  const problems = itemProblems(item, base, data.affixes, data.types, data.runewords, data);
  const outdated = outdatedAffixes(item, data.affixes);
  const notes = omitMeldHint ? view.notes.filter((note) => !isMeldBeforeTransformHint(note)) : view.notes;
  const facts = [item.q === 'magic' ? 'Magic' : 'Rare', `Item level ${String(item.ilvl)}`];

  return (
    <div className={cn('space-y-3', className)}>
      {problems.length > 0 && (
        <div role="alert" className="space-y-1 rounded-xl border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
          <p className="flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-300">
            <AlertTriangle className="size-4" />
            This item cannot roll as planned
          </p>
          <ul className="list-disc space-y-0.5 pl-5 text-amber-900 dark:text-amber-200">
            {problems.map((problem, index) => (
              <li key={`${String(index)}:${problem}`}>{problem}</li>
            ))}
          </ul>
        </div>
      )}

      {statsView === undefined && (
        <div className="flex justify-end">
          <SegmentedControl
            aria-label="Stats view"
            className="h-7"
            value={mode}
            options={VIEW_OPTIONS}
            onChange={(next) => dispatch(setItemStatsView(next))}
          />
        </div>
      )}

      <article aria-label="Item preview" className="flex flex-col gap-2 rounded-xl border bg-card p-4 text-center text-sm shadow-sm">
        <header className="flex flex-col items-center gap-1">
          <ItemIcon item={{ kind: 'base', code: item.base }} size={64} />
          <span className={cn('max-w-full text-base font-semibold wrap-anywhere', KIND_NAME_CLASS[view.quality])}>{view.name}</span>
          {view.quality === 'rare' && view.name !== view.baseName && (
            <span className={cn('text-sm', KIND_NAME_CLASS.rare)}>{view.baseName}</span>
          )}
        </header>
        <BaseLines lines={view.base} modified={view.baseModified} />
        {view.storage.length > 0 && (
          <ul aria-label="Storage limits" className="space-y-0.5 text-xs text-amber-700 dark:text-amber-400">
            {view.storage.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        )}
        {mode === 'total' ? (
          <AddedUpStats view={view} missingPerks={missingPerks} />
        ) : (
          <SourceStats view={view} missingPerks={missingPerks} />
        )}
        {outdated.length > 0 && (
          <ul className="space-y-1 border-t pt-2">
            {outdated.map((entry) => (
              <li key={entry.index} className="flex items-center justify-center gap-2 text-amber-700 dark:text-amber-400">
                <span>Outdated affix: {entry.name}</span>
                {onRemoveAffix !== undefined && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-6"
                    aria-label={`Remove the outdated affix ${entry.name}`}
                    onClick={() => {
                      onRemoveAffix(entry.index);
                    }}
                  >
                    <X className="size-3.5" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        <footer className="mt-auto flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border-t pt-2 text-xs text-muted-foreground">
          <span>{facts.join(' · ')}</span>
        </footer>
      </article>

      {notes.length > 0 && (
        <ul className="space-y-0.5 text-xs text-muted-foreground">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A runeword that adds nothing: why (both views) */
function RunewordProblem({ view }: { readonly view: PlannedItemView }) {
  const status = view.runeword?.status;
  if (status === 'outdated')
    return <p className="text-xs text-amber-700 dark:text-amber-400">Outdated runeword: its stats are left out.</p>;
  if (status === 'unfit')
    return <p className="text-xs text-amber-700 dark:text-amber-400">It cannot be made in this item as it is: its stats are left out.</p>;
  return null;
}

/** By source: the item's own lines, the runeword block, the socket fillers, the enhancements by kind */
function SourceStats({ view, missingPerks }: { readonly view: PlannedItemView; readonly missingPerks?: MissingPerks }) {
  return (
    <>
      <PlannedLines lines={view.stats} className={STAT_LINE_CLASS} />
      <PlannedLines lines={view.textMods} className={STAT_LINE_CLASS} />
      {view.runeword !== null && (
        <div className="space-y-1 border-t pt-2">
          <p className={cn('font-medium', view.runeword.status !== 'ok' && 'text-amber-700 dark:text-amber-400')}>
            Runeword: {view.runeword.name}
          </p>
          <RunewordProblem view={view} />
          <PlannedLines lines={view.runeword.lines} className={STAT_LINE_CLASS} />
          <PerkNote
            lead={PERK_LEADS.powerOverwhelming}
            perk={POWER_OVERWHELMING}
            missing={missingPerks?.powerOverwhelming === true}
            className="text-xs"
          />
        </div>
      )}
      {view.socketed.length > 0 && (
        <div className="space-y-1 border-t pt-2">
          <p className="text-xs text-muted-foreground">Socketed with</p>
          <ul className="space-y-1">
            {/* a runeword's sockets in its recipe's order: the jewel sockets first, then the runes (stored runes first) */}
            {(view.runeword === null
              ? view.socketed
              : [...view.socketed.filter((entry) => entry.kind === 'jewel'), ...view.socketed.filter((entry) => entry.kind !== 'jewel')]
            ).map((filler, index) => (
              <li key={`${String(index)}:${filler.code}`}>
                <span className={cn('font-medium', filler.jewel !== null && KIND_NAME_CLASS[filler.jewel.quality])}>{filler.name}</span>
                {/* a rare jewel's own name does not say which jewel it is */}
                {filler.jewel?.quality === 'rare' && filler.name !== filler.jewel.baseName && (
                  <span className="ml-1 text-xs text-muted-foreground">{filler.jewel.baseName}</span>
                )}
                <PlannedLines lines={filler.lines} className={cn('text-xs', STAT_LINE_CLASS)} />
              </li>
            ))}
          </ul>
        </div>
      )}
      <EnhancementLines view={view} missingPerks={missingPerks} />
    </>
  );
}

/** The enhancements under one heading, a small sub-heading per kind (fixed order), each with what it adds */
function EnhancementLines({ view, missingPerks }: { readonly view: PlannedItemView; readonly missingPerks?: MissingPerks }) {
  if (view.enhancements.length === 0) return null;
  const groups = ENHANCEMENT_KINDS.flatMap((kind) => {
    const entries = view.enhancements.filter((entry) => entry.kind === kind);
    return entries.length === 0 ? [] : [{ kind, entries }];
  });
  return (
    <section aria-label="Enhancements" className="space-y-1.5 border-t pt-2 text-left">
      <h3 className="text-center text-xs font-semibold text-muted-foreground">Enhancements</h3>
      {groups.map((group) => (
        <div key={group.kind} className="space-y-0.5">
          <h4 className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{ENHANCEMENT_LABELS[group.kind]}</h4>
          <ul className="space-y-1">
            {group.entries.map((entry) => {
              const title = entryTitle(entry.title);
              return (
                <li key={entry.index}>
                  {title !== null && <span className={cn('block', entry.stale && 'text-muted-foreground')}>{title}</span>}
                  {entry.lines.map((line, lineIndex) => (
                    <span key={`${String(lineIndex)}:${line}`} className={cn('block text-xs', STAT_LINE_CLASS)}>
                      <SkillRefText line={line} hints={entry.hints} />
                    </span>
                  ))}
                  {entry.perk !== undefined ? (
                    <EnhancementPerkNote entry={entry.perk} missing={missingPerks} />
                  ) : (
                    entry.note !== undefined && <span className="block text-[11px] text-muted-foreground/80">{entry.note}</span>
                  )}
                  {entry.notAdded.map((reason, index) => (
                    <span key={`${String(index)}:${reason}`} className="block text-[11px] text-muted-foreground italic">
                      {reason}
                    </span>
                  ))}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** Added up: one stat list, the text-only bonuses, then which sources it includes and what was not added */
function AddedUpStats({ view, missingPerks }: { readonly view: PlannedItemView; readonly missingPerks?: MissingPerks }) {
  const { addedUp } = view;
  return (
    <>
      <PlannedLines lines={addedUp.lines} className={STAT_LINE_CLASS} />
      <PlannedLines lines={addedUp.text} className={STAT_LINE_CLASS} />
      {view.runeword !== null && view.runeword.status !== 'ok' && (
        <div className="space-y-1 border-t pt-2">
          <p className="font-medium text-amber-700 dark:text-amber-400">Runeword: {view.runeword.name}</p>
          <RunewordProblem view={view} />
        </div>
      )}
      {(addedUp.sources.length > 0 || addedUp.notAdded.length > 0) && (
        <div className="space-y-1 border-t pt-2 text-xs text-muted-foreground">
          {addedUp.sources.length > 0 && <p>Includes: {addedUp.sources.join(' · ')}</p>}
          {addedUp.notAdded.length > 0 && (
            <ul className="space-y-0.5 italic">
              {/* two unfit enhancements of one kind give the same sentence: the index keeps the keys apart */}
              {addedUp.notAdded.map((reason, index) => (
                <li key={`${String(index)}:${reason}`}>{reason}</li>
              ))}
            </ul>
          )}
          {view.runeword?.status === 'ok' && (
            <PerkNote
              lead={PERK_LEADS.powerOverwhelming}
              perk={POWER_OVERWHELMING}
              missing={missingPerks?.powerOverwhelming === true}
              className="text-xs"
            />
          )}
        </div>
      )}
    </>
  );
}

/** A list of display lines (they can repeat, so the index is part of the key); nothing when empty. */
export function PlannedLines({ lines, className }: { readonly lines: readonly string[]; readonly className?: string }) {
  if (lines.length === 0) return null;
  return (
    <ul className={cn('space-y-0.5', className)}>
      {lines.map((line, index) => (
        <li key={`${String(index)}:${line}`}>{line}</li>
      ))}
    </ul>
  );
}
