import { createContext, use, useId, useRef, useState, type ReactNode } from 'react';
import { ConfirmDeleteDialog } from '@/features/loot-filter/components/ConfirmDeleteDialog';
import { toast } from 'sonner';
import { Plus, RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';
import type { PickerSlot } from '@/features/builds/utils/slotFit';
import { StatInput } from '@/features/game-data/components/CharacterForm';
import { ComboPicker } from '@/features/game-data/components/ComboPicker';
import { ItemIcon } from '@/features/game-data/components/ItemIcon';
import type { Affix, BaseItem } from '@/features/game-data/engine/schema';
import { isQuiverBase, plannerMaxSockets, plannerSocketCap, plannerSocketCapByLevel } from '../engine/plannerSockets';
import { formatAffixLevel } from '@/features/game-data/utils/filterAffixes';
import { PLANNED_ILVL_MAX, PLANNED_ILVL_MIN, PLANNED_NAME_MAX_LENGTH, type PlannedItem, type PlannedQuality } from '../model/plannedItem';
import { affixPickerSource, affixTitle, kindSlots, kindSlotsHeading, type SlotRow } from '../engine/plannerAffixList';
import {
  affixBlockText,
  affixSocketCount,
  affixStatuses,
  baseQualities,
  baseThresholds,
  canBeEthereal,
  extraAffixPerk,
  EXTRA_AFFIX_PERKS,
  plannerEnhancementTarget,
  RARE_JEWEL_RULE,
  type ExtraAffixPerk,
  type PickedAffixStatus,
} from '../engine/plannerLegality';
import { renderPlannedItem, type PlannedItemView } from '../engine/plannerItemText';
import { rowRunes, runewordJewelSockets } from '../engine/plannerRuneword';
import { isJewelBase } from '../engine/plannerJewels';
import { plannerBaseOptions } from '../engine/plannerOptions';
import {
  baseChangeMessage,
  rolledAsChangeMessage,
  runewordJewelsMessage,
  runewordRemovedMessage,
  socketLossConfirm,
  socketLossMessage,
  transformEndedMessage,
} from '../engine/plannerPreview';
import { magicAffixes, plannerActions, reducePlanner, type PlannerAction } from '../engine/plannerReducer';
import { craftsStoppedFitting, stoppedFittingText } from '@/features/builds/utils/crafts';
import { affixBaseOf, transformKindLabel, transformOptions } from '../engine/plannerTransform';
import type { PlannerData } from '../hooks/usePlannerData';
import { AffixRollInputs } from './AffixRollInputs';
import { AffixSlotPicker } from './AffixSlotPicker';
import { EnhancementsEditor } from './EnhancementsEditor';
import { MapleLeavesSwitch } from './MapleLeavesSwitch';
import { RunewordEditor } from './RunewordEditor';
import { SocketEditor, type SocketLock } from './SocketEditor';

export interface ItemCrafterProps {
  readonly value: PlannedItem | null;
  readonly onChange: (item: PlannedItem | null) => void;
  readonly data: PlannerData;
  /** Limits the bases to those of this gear slot's group (the build editor's slot) */
  readonly slot?: PickerSlot;
  /**
   * Leaves out the Enhancements section (the build editor's dialog: a build's enhancements are the slot's crafts,
   * edited on the slot). The item's own `crafts` are then neither shown nor changed here.
   */
  readonly hideEnhancements?: boolean;
  /**
   * Fixes parts of the item (the build editor's magic runeword base: the base is the runeword's, the quality magic):
   * `base` shows the base without the picker and Clear; `quality` offers only that quality.
   */
  readonly lock?: { readonly base?: boolean; readonly quality?: PlannedQuality };
  /** Leaves out the Sockets and Runeword sections (a magic runeword base: the runeword sets the sockets) */
  readonly hideSockets?: boolean;
  readonly hideRuneword?: boolean;
  /**
   * The prefix of the crafter's element ids (default `planner`): a crafter inside another one's dialog (a socket's
   * jewel) needs its own, or its labels and focus targets would find the outer crafter's elements
   */
  readonly idPrefix?: string;
}

/** The crafter's element id prefix (ItemCrafterProps.idPrefix) */
const IdPrefix = createContext('planner');

/** The quiver's socket (plannerSockets.ts; the cube recipes page says the quantity is not shown) */
const QUIVER_SOCKET_NOTE =
  "A quiver gets its socket in the cube: a Blemished Gem and a Socket Donut for a magic quiver, Lucion's Essence for a rare one. " +
  'Gems and runes in it give their weapon bonuses. A socketed quiver does not show its quantity.';

/** A text with its first letter upper case */
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const perkLabel = (perk: ExtraAffixPerk) => `${EXTRA_AFFIX_PERKS[perk].title} (${EXTRA_AFFIX_PERKS[perk].treeName}): one more affix`;

/**
 * The item editor, controlled: every edit goes through the planner reducer (`reducePlanner`) and reaches the parent as
 * the next item through `onChange`. Self-contained (no store, no route) so a dialog can host it too.
 */
export function ItemCrafter(props: ItemCrafterProps) {
  const {
    value,
    onChange,
    data,
    slot,
    hideEnhancements = false,
    lock,
    hideSockets = false,
    hideRuneword = false,
    idPrefix = 'planner',
  } = props;
  // An explicit click that would remove planned jewels (a lower socket count, a Socketed affix pick) waits for a yes
  // (kept after closing, so the text does not change while the dialog closes)
  const [asking, setAsking] = useState<{ action: PlannerAction; text: NonNullable<ReturnType<typeof socketLossConfirm>> } | null>(null);
  const [askOpen, setAskOpen] = useState(false);
  const apply = (action: PlannerAction) => {
    const next = reducePlanner(value, action, data);
    if (next === value) return;
    onChange(next);
    // a quality or item level change can remove the runeword, Remove does (the base change has its own message), a new
    // runeword can leave out the planned jewels, and any other action that cut the sockets says what went
    if (value === null || next === null) return;
    const own = data.bases.find((entry) => entry.code === next.base);
    // the enhancements made as another type that stop counting once the item is no longer transformed
    const stopped = () => {
      const lookups = data.craftData.lookups;
      const before = own === undefined ? undefined : plannerEnhancementTarget(own, data.typeByCode, lookups, value);
      const after = own === undefined ? undefined : plannerEnhancementTarget(own, data.typeByCode, lookups, next);
      if (before === undefined || after === undefined || lookups === undefined) return undefined;
      return stoppedFittingText(craftsStoppedFitting(next.crafts ?? [], before, after, lookups));
    };
    if (action.type === 'setQuality' || action.type === 'setItemLevel' || action.type === 'removeRuneword') {
      const message = runewordRemovedMessage(value, next);
      if (message !== null) toast.info(message);
      const transform = own === undefined ? null : transformEndedMessage(value, next, magicAffixes(value, own).length, own, stopped());
      if (transform !== null) toast.info(transform);
    }
    // a changed "affixes rolled as" keeps the affixes that still fit: say what it removed (never the sockets: no
    // socket loss message for it)
    if (action.type === 'setRolledAs') {
      const message = own === undefined ? null : rolledAsChangeMessage(value, next, affixBaseOf(next, own, data.bases), stopped());
      if (message !== null) toast.info(message);
    }
    if (action.type === 'setRuneword') {
      const message = runewordJewelsMessage(value, next);
      if (message !== null) toast.info(message);
    }
    const lost = socketLossMessage(value, next, action);
    if (lost !== null) toast.info(lost);
  };
  const dispatch = (action: PlannerAction) => {
    const next = reducePlanner(value, action, data);
    const text = value === null || next === null ? null : socketLossConfirm(value, next, action);
    if (text === null) {
      apply(action);
      return;
    }
    setAsking({ action, text });
    setAskOpen(true);
  };
  const base = value === null ? undefined : data.bases.find((entry) => entry.code === value.base);

  const basePicker = (
    <Section title="Base">
      <div className="flex items-center gap-3">
        {base !== undefined && <ItemIcon item={{ kind: 'base', code: base.code }} size={48} />}
        <ComboPicker
          id={`${idPrefix}-base`}
          className="min-w-0 flex-1"
          options={plannerBaseOptions(data.bases, data.types, slot)}
          selectedId={base?.code ?? null}
          placeholder="Pick a base…"
          searchPlaceholder="Search name, type or code…"
          onSelect={(code) => {
            const next = reducePlanner(value, plannerActions.setBase(code), data);
            if (next === value) return;
            onChange(next);
            // A base change keeps what still fits: say what it removed
            const message =
              value === null || next === null
                ? null
                : baseChangeMessage(value, next, data.bases.find((b) => b.code === code)?.name ?? code);
            if (message !== null) toast.info(message);
          }}
        />
        {value !== null && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              dispatch(plannerActions.clear());
            }}
          >
            <X className="size-4" />
            Clear
          </Button>
        )}
      </div>
      {value === null && (
        <p className="text-sm text-muted-foreground">
          {slot === undefined
            ? 'Pick a weapon, armour, ring, amulet, quiver or jewel base to start.'
            : 'Pick a weapon, armour, ring, amulet or quiver base to start.'}
        </p>
      )}
      {value !== null && base === undefined && (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          This item&apos;s base &ldquo;{value.base}&rdquo; is not in the current game data. Pick a base to start over with it.
        </p>
      )}
    </Section>
  );

  const baseSection = lock?.base === true && value !== null ? <LockedBase code={value.base} base={base} /> : basePicker;
  if (value === null || base === undefined) return <div className="space-y-4">{baseSection}</div>;
  return (
    <IdPrefix value={idPrefix}>
      <div className="space-y-4">
        {baseSection}
        <CrafterBody
          item={value}
          base={base}
          data={data}
          dispatch={dispatch}
          hideEnhancements={hideEnhancements}
          lockQuality={lock?.quality}
          hideSockets={hideSockets}
          hideRuneword={hideRuneword}
        />
      </div>
      <ConfirmDeleteDialog
        open={askOpen}
        name={null}
        title={asking?.text.title}
        description={asking?.text.description}
        confirmLabel={asking?.text.confirm}
        onCancel={() => {
          setAskOpen(false);
        }}
        onConfirm={() => {
          setAskOpen(false);
          if (asking !== null) apply(asking.action);
        }}
      />
    </IdPrefix>
  );
}

/** The base without the picker (`lock.base`): its icon and name */
function LockedBase({ code, base }: { readonly code: string; readonly base: BaseItem | undefined }) {
  return (
    <Section title="Base">
      <div className="flex items-center gap-3">
        {base !== undefined && <ItemIcon item={{ kind: 'base', code: base.code }} size={48} />}
        <span className="text-sm font-medium">{base?.name ?? code}</span>
      </div>
      {base === undefined && (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          This item&apos;s base &ldquo;{code}&rdquo; is not in the current game data.
        </p>
      )}
    </Section>
  );
}

interface CrafterBodyProps {
  readonly item: PlannedItem;
  readonly base: BaseItem;
  readonly data: PlannerData;
  readonly dispatch: (action: PlannerAction) => void;
  readonly hideEnhancements: boolean;
  readonly lockQuality: PlannedQuality | undefined;
  readonly hideSockets: boolean;
  readonly hideRuneword: boolean;
}

type PickerTarget = { readonly kind: Affix['kind']; readonly replaceIndex?: number } | null;

function CrafterBody({ item, base, data, dispatch, hideEnhancements, lockQuality, hideSockets, hideRuneword }: CrafterBodyProps) {
  const idPrefix = use(IdPrefix);
  const [picker, setPicker] = useState<PickerTarget>(null);
  // The affix row to focus once the picker has closed after a pick (the button that opened it may be gone)
  const focusRow = useRef<number | null>(null);
  // The "Add a …" / "Replace" control that opened the picker: focus goes back to it when nothing was picked
  const opener = useRef<HTMLElement | null>(null);
  // a transformed item's affixes follow the base they were rolled on (plannerTransform); a jewel's are its own
  const affixBase = affixBaseOf(item, base, data.bases);
  const statuses = affixStatuses(item, base, data.affixes, data.types, affixBase);
  const view = renderPlannedItem(item, data);
  const qualities = baseQualities(base, data.types).filter((quality) => lockQuality === undefined || quality === lockQuality);
  const thresholds = baseThresholds(base, data.types);
  const perk = extraAffixPerk(base);
  const prefixes = kindSlots(item, base, statuses.picked, 'p');
  const suffixes = kindSlots(item, base, statuses.picked, 's');
  const automodRows = statuses.picked.filter((status) => status.planned.k === 'a');
  const hasAutomodPool = statuses.automods.some((status) => !status.reasons.includes('automod-pool'));
  const jewel = isJewelBase(base);
  // the planner's enhancement target (plannerEnhancementTarget: transformed, runeword, mapled); a jewel's offers only
  // Sanctification (its Maple Leaves switch never shows: no jewel enhancement adds a level requirement)
  const enhancementTarget = plannerEnhancementTarget(base, data.typeByCode, data.craftData.lookups, item);
  const pickerSource =
    picker === null ? null : affixPickerSource(item, base, data.affixes, picker.kind, picker.replaceIndex, data.types, affixBase);
  const replacedStatus = picker?.replaceIndex === undefined ? undefined : statuses.picked.at(picker.replaceIndex);
  const replacing =
    replacedStatus === undefined
      ? undefined
      : replacedStatus.affix === null
        ? replacedStatus.planned.name
        : affixTitle(replacedStatus.affix);

  const openPicker = (kind: Affix['kind'], replaceIndex?: number) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPicker({ kind, replaceIndex });
  };
  const rowProps = { item, data, alvl: statuses.alvl, dispatch, onReplace: openPicker };

  return (
    <>
      {/* a jewel is never transformed */}
      {!jewel && <TransformSection item={item} base={base} data={data} dispatch={dispatch} qualityLocked={lockQuality !== undefined} />}
      <Section title="Quality and level">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Quality</p>
            <div className="flex gap-1">
              {qualities.map((quality) => (
                <Button
                  key={quality}
                  size="sm"
                  variant={item.q === quality ? 'default' : 'outline'}
                  aria-pressed={item.q === quality}
                  onClick={() => {
                    dispatch(plannerActions.setQuality(quality));
                  }}
                >
                  {quality === 'magic' ? 'Magic' : 'Rare'}
                </Button>
              ))}
            </div>
          </div>
          <ItemLevelControl
            ilvl={item.ilvl}
            onCommit={(ilvl) => {
              dispatch(plannerActions.setItemLevel(ilvl));
            }}
          />
          {canBeEthereal(base) && (
            <label className="flex h-8 cursor-pointer items-center gap-1.5">
              <Checkbox
                checked={item.eth === true}
                onCheckedChange={() => {
                  dispatch(plannerActions.toggleEthereal());
                }}
              />
              <span className="text-sm">Ethereal</span>
            </label>
          )}
        </div>
        <p className="text-sm">
          Affix level <span className="font-semibold">{statuses.alvl}</span> at ilvl {item.ilvl} on {affixBase.name} (qlvl {affixBase.qlvl}
          {affixBase.magicLvl > 0 && `, magic lvl +${String(affixBase.magicLvl)}`})
        </p>
        {lockQuality === undefined && qualities.length === 1 && qualities[0] === 'magic' && (
          <p className="text-xs text-muted-foreground">This base cannot be rare.</p>
        )}
        {view.ethereal && item.eth !== true && <p className="text-xs text-muted-foreground">An affix makes the item ethereal.</p>}
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          {base.def !== null && (
            <DefenceInput
              def={item.def ?? base.def[1]}
              range={base.def}
              fromEnhanced={view.defenseFromEnhanced ? view.baseDefense : null}
              onCommit={(def) => {
                dispatch(plannerActions.setDefence(def));
              }}
            />
          )}
          {item.q === 'rare' && (
            <div className="min-w-48 flex-1 space-y-1">
              <Label htmlFor={`${idPrefix}-name`} className="text-xs font-normal text-muted-foreground">
                Name (optional)
              </Label>
              <Input
                id={`${idPrefix}-name`}
                className="h-8"
                maxLength={PLANNED_NAME_MAX_LENGTH}
                placeholder={base.name}
                value={item.name ?? ''}
                autoComplete="off"
                onChange={(event) => {
                  dispatch(plannerActions.setName(event.target.value));
                }}
              />
            </div>
          )}
        </div>
      </Section>

      <Section title="Affixes">
        {perk !== null && (
          <label className="flex cursor-pointer items-center gap-1.5">
            <Checkbox
              checked={item.extra === true}
              onCheckedChange={() => {
                dispatch(plannerActions.toggleExtra());
              }}
            />
            <span className="text-sm">{perkLabel(perk)}</span>
          </label>
        )}
        {jewel && item.q === 'rare' && <p className="text-xs text-muted-foreground">{sentence(RARE_JEWEL_RULE)}.</p>}
        <KindBlock
          title="Prefixes"
          kind="p"
          slots={prefixes}
          rowProps={rowProps}
          onAdd={() => {
            openPicker('p');
          }}
        />
        <KindBlock
          title="Suffixes"
          kind="s"
          slots={suffixes}
          rowProps={rowProps}
          onAdd={() => {
            openPicker('s');
          }}
        />
      </Section>

      {(hasAutomodPool || automodRows.length > 0) && (
        <Section title="Automatic modifier (optional)">
          <p className="text-xs text-muted-foreground">
            Some bases can roll a modifier of their own, apart from the prefixes and suffixes. It has no name on the item: its stat simply
            shows among the item&apos;s lines. Pick it here if your item has one; leave this empty if it does not.
          </p>
          {automodRows.map((status) => (
            <AffixRow key={status.index} status={status} extra={false} {...rowProps} />
          ))}
          {automodRows.length === 0 && (
            <AddButton
              label="Pick the automatic modifier"
              onClick={() => {
                openPicker('a');
              }}
            />
          )}
        </Section>
      )}

      <Section title="Sockets" hidden={hideSockets || jewel}>
        <SocketEditor
          sockets={view.sockets}
          cap={plannerSocketCap(base, item.ilvl, thresholds)}
          maxCap={plannerMaxSockets(base)}
          capByLevel={plannerSocketCapByLevel(base)}
          {...(isQuiverBase(base) ? { note: QUIVER_SOCKET_NOTE } : {})}
          fromAffix={affixSocketCount(item, base, data.affixes, thresholds)}
          socketed={item.socketed ?? []}
          socketViews={view.socketed}
          fillers={data.fillers}
          data={data}
          idPrefix={idPrefix}
          onSockets={(count) => {
            dispatch(plannerActions.setSockets(count));
          }}
          onFiller={(index, code) => {
            dispatch(plannerActions.setFiller(index, code));
          }}
          onJewel={(index, jewel) => {
            dispatch(plannerActions.setSocketJewel(index, jewel));
          }}
          onClearFiller={(index) => {
            dispatch(plannerActions.clearFiller(index));
          }}
          lock={socketLock(view, item, base, data)}
        />
      </Section>

      {item.q === 'magic' && !hideRuneword && !jewel && (
        <Section title="Runeword (optional)">
          <RunewordEditor
            item={item}
            base={base}
            data={data}
            view={view}
            idPrefix={idPrefix}
            onPick={(key, row) => {
              dispatch(plannerActions.setRuneword(key, row));
            }}
            onRemove={() => {
              dispatch(plannerActions.removeRuneword());
            }}
            onRoll={(mod, value) => {
              dispatch(plannerActions.setRunewordRoll(mod, value));
            }}
          />
        </Section>
      )}

      {/* a jewel's Enhancements section holds Sanctification only (plannerEnhancementTarget) */}
      {!hideEnhancements && !(jewel && enhancementTarget === undefined) && (
        <Section title="Enhancements">
          {enhancementTarget === undefined ? (
            <p className="text-sm text-muted-foreground">The planner has no enhancements for this base.</p>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">
                {jewel
                  ? "Sanctification is added into the jewel's numbers. Set what each bonus rolled."
                  : enhancementTarget.sanctification === 'perk'
                    ? "Corruption, anointment, forging, Dragon Stones, gem melds and sanctification are added into the item's numbers. Set what a random bonus rolled."
                    : "Corruption, anointment, forging, Dragon Stones and gem melds are added into the item's numbers. Set what a random bonus rolled."}
              </p>
              <EnhancementsEditor
                target={enhancementTarget}
                item={{ quality: item.q, itemText: data.itemText, idPrefix }}
                crafts={item.crafts ?? []}
                craftData={data.craftData}
                onChange={(crafts) => {
                  dispatch(plannerActions.setCrafts(crafts));
                }}
              />
              {data.craftData.status === 'ready' && (
                <MapleLeavesSwitch
                  crafts={item.crafts ?? []}
                  quality={item.q}
                  on={item.mapled === true}
                  target={enhancementTarget}
                  lookups={data.craftData.lookups}
                  onChange={(on) => {
                    dispatch(plannerActions.setMapled(on));
                  }}
                />
              )}
            </>
          )}
          {item.rw !== undefined && (
            <p className="text-xs text-muted-foreground">
              A runeword cannot be corrupted or anointed. Whether a magic runeword can take All Skills or Stat Forging is not verified.
            </p>
          )}
        </Section>
      )}

      {picker !== null && pickerSource !== null && (
        <AffixSlotPicker
          open
          onOpenChange={(open) => {
            if (!open) setPicker(null);
          }}
          kind={picker.kind}
          replacing={replacing}
          source={pickerSource}
          onPick={(id) => {
            // the new row: the replaced one, else the end (an automod replaces the automod, which leaves the list first)
            focusRow.current = picker.replaceIndex ?? item.affixes.filter((planned) => picker.kind !== 'a' || planned.k !== 'a').length;
            dispatch(
              picker.replaceIndex === undefined
                ? plannerActions.addAffix(picker.kind, id)
                : plannerActions.replaceAffix(picker.replaceIndex, id)
            );
            setPicker(null);
          }}
          onCloseAutoFocus={(event) => {
            const index = focusRow.current;
            const from = opener.current;
            focusRow.current = null;
            opener.current = null;
            const control =
              index === null
                ? from?.isConnected === true
                  ? from
                  : null
                : document.getElementById(`${idPrefix}-affix-row-${String(index)}`)?.querySelector<HTMLElement>('button, input');
            if (control == null) return;
            event.preventDefault();
            control.focus();
          }}
        />
      )}
    </>
  );
}

/**
 * "Transformed item" (Ancient Scrolls 31–36, plannerTransform.ts): for a rare glove, belt or boot base with rare
 * counterparts, a switch and the choice of the base the affixes were rolled as (the item's own first); for a magic one a
 * muted line, left out when the quality cannot change (`qualityLocked`: the build editor's magic runeword base).
 * Nothing for other bases.
 */
function TransformSection({
  item,
  base,
  data,
  dispatch,
  qualityLocked,
}: {
  readonly item: PlannedItem;
  readonly base: BaseItem;
  readonly data: PlannerData;
  readonly dispatch: (action: PlannerAction) => void;
  readonly qualityLocked: boolean;
}) {
  const helpId = useId();
  const options = transformOptions(base, data.bases);
  if (options.length === 0 || transformKindLabel(base) === undefined) return null;
  if (item.q !== 'rare') {
    if (qualityLocked) return null;
    return (
      <p className="px-1 text-xs text-muted-foreground">The transform recipes take rare, set, crafted and unique items, not magic ones.</p>
    );
  }
  const on = item.rolledAs !== undefined;
  return (
    <Section title="Transformed item">
      <label className="flex cursor-pointer items-center gap-1.5">
        <Checkbox
          checked={on}
          aria-describedby={helpId}
          onCheckedChange={() => {
            dispatch(plannerActions.setRolledAs(on ? null : base.code));
          }}
        />
        <span className="text-sm">This item was transformed</span>
      </label>
      <p id={helpId} className="text-xs text-muted-foreground">
        The Ancient Scrolls 31–36 turn rare, set, crafted and unique gloves, belts and boots into each other in the cube and keep their
        modifiers. Here the affixes are those of the type the item was rolled as, and each enhancement can be made as any of the three
        types.
      </p>
      {on && (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Affixes rolled as</p>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Affixes rolled as">
            {options.map((option) => (
              <Button
                key={option.code}
                size="sm"
                variant={item.rolledAs === option.code ? 'default' : 'outline'}
                aria-pressed={item.rolledAs === option.code}
                onClick={() => {
                  dispatch(plannerActions.setRolledAs(option.code));
                }}
              >
                {option.kind}: {option.name}
                {option.own && ' (this item)'}
              </Button>
            ))}
          </div>
        </div>
      )}
    </Section>
  );
}

/**
 * The runeword's hold on the sockets: its name, the rune names of its recipe and its jewel sockets (when it applies);
 * null without a runeword
 */
function socketLock(view: PlannedItemView, item: PlannedItem, base: BaseItem, data: PlannerData): SocketLock | null {
  const runeword = view.runeword;
  if (runeword === null) return null;
  if (runeword.status !== 'ok') return { name: runeword.name, jewels: null };
  const runes = rowRunes({ codes: runeword.codes });
  return {
    name: runeword.name,
    runeNames: new Map(runes.map((code, i) => [code, runeword.runeNames[i] ?? code])),
    jewels: runewordJewelSockets(item, base, data.runewords),
  };
}

function Section({ title, hidden = false, children }: { readonly title: string; readonly hidden?: boolean; readonly children: ReactNode }) {
  if (hidden) return null;
  return (
    <section className="space-y-3 rounded-xl border bg-card p-3 shadow-sm sm:p-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function AddButton({ label, onClick }: { readonly label: string; readonly onClick: () => void }) {
  return (
    <Button variant="outline" size="sm" className="w-full justify-start border-dashed text-muted-foreground" onClick={onClick}>
      <Plus className="size-4" />
      {label}
    </Button>
  );
}

interface RowProps {
  readonly item: PlannedItem;
  readonly data: PlannerData;
  readonly alvl: number;
  readonly dispatch: (action: PlannerAction) => void;
  readonly onReplace: (kind: Affix['kind'], index: number) => void;
}

function KindBlock({
  title,
  kind,
  slots,
  rowProps,
  onAdd,
}: {
  readonly title: string;
  readonly kind: 'p' | 's';
  readonly slots: ReturnType<typeof kindSlots>;
  readonly rowProps: RowProps;
  readonly onAdd: () => void;
}) {
  const word = kind === 'p' ? 'prefix' : 'suffix';
  // The real count: a loaded item can hold more than the quality allows (shown in the warning colour)
  const over = slots.rows.some((row) => row.status.reasons.includes('slots-full'));
  return (
    <div className="space-y-2">
      <h3 className={cn('text-xs font-medium text-muted-foreground', over && 'text-amber-700 dark:text-amber-400')}>
        {kindSlotsHeading(title, slots)}
      </h3>
      {slots.rows.map((row: SlotRow) => (
        <AffixRow key={row.status.index} status={row.status} extra={row.extra} {...rowProps} />
      ))}
      {Array.from({ length: slots.empty }, (_, index) => (
        <AddButton key={index} label={`Add a ${word}`} onClick={onAdd} />
      ))}
      {slots.canAddExtra && <AddButton label={`Add an extra ${word} (perk)`} onClick={onAdd} />}
      {/* the total is the only total below both kinds' limits (slotLimits) */}
      {slots.totalFull && slots.total !== null && (
        <p className="text-xs text-muted-foreground">A rare jewel has at most {slots.total.limit} affixes.</p>
      )}
    </div>
  );
}

function AffixRow({
  status,
  extra,
  item,
  data,
  alvl,
  dispatch,
  onReplace,
}: RowProps & { readonly status: PickedAffixStatus; readonly extra: boolean }) {
  const { affix, planned, index } = status;
  const idPrefix = use(IdPrefix);
  const remove = (
    <Button
      variant="ghost"
      size="icon"
      className="size-7"
      aria-label={`Remove ${affix === null ? planned.name : affixTitle(affix)}`}
      onClick={() => {
        dispatch(plannerActions.removeAffix(index));
      }}
    >
      <X className="size-4" />
    </Button>
  );
  const rowId = `${idPrefix}-affix-row-${String(index)}`;
  if (affix === null) {
    return (
      <div id={rowId} className="flex items-center justify-between gap-2 rounded-md border border-amber-500/50 px-3 py-2 text-sm">
        <span className="text-amber-700 dark:text-amber-400">Outdated affix: {planned.name === '' ? '(unnamed)' : planned.name}</span>
        {remove}
      </div>
    );
  }
  const problems = status.reasons.map((reason) => affixBlockText(reason, { kind: planned.k, affix, alvl }));
  return (
    <div id={rowId} className={cn('space-y-2 rounded-md border px-3 py-2 text-sm', !status.ok && 'border-amber-500/50')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0">
          <span className="font-medium">{affixTitle(affix)}</span>
          {extra && <span className="ml-2 text-xs text-muted-foreground">extra affix</span>}
          <span className="ml-2 text-xs text-muted-foreground">
            {formatAffixLevel(affix)} · required level {affix.reqLvl}
          </span>
        </span>
        <span className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => {
              onReplace(planned.k, index);
            }}
          >
            <RefreshCw className="size-3.5" />
            Replace
          </Button>
          {remove}
        </span>
      </div>
      <AffixRollInputs
        mods={affix.mods}
        rolls={planned.rolls}
        itemText={data.itemText}
        idPrefix={`${idPrefix}-affix-${String(index)}-${item.base}`}
        onRoll={(mod, value) => {
          dispatch(plannerActions.setRoll(index, mod, value));
        }}
      />
      {problems.length > 0 && <p className="text-xs text-amber-700 dark:text-amber-400">{problems.join(' · ')}</p>}
    </div>
  );
}

function DefenceInput({
  def,
  range,
  fromEnhanced,
  onCommit,
}: {
  readonly def: number;
  readonly range: readonly [number, number];
  /** The base defence Enhanced Defense sets; null without Enhanced Defense */
  readonly fromEnhanced: number | null;
  readonly onCommit: (def: number) => void;
}) {
  const id = `${use(IdPrefix)}-def`;
  if (fromEnhanced !== null) {
    return (
      <div className="space-y-1">
        <Label htmlFor={id} className="text-xs font-normal text-muted-foreground">
          Base defence
        </Label>
        <Input id={id} className="h-8 w-20" value={fromEnhanced} disabled readOnly />
        <p className="max-w-64 text-xs text-muted-foreground">Enhanced Defense sets the base defence to the base&apos;s maximum + 1.</p>
      </div>
    );
  }
  return (
    <div className="flex items-end gap-2">
      <StatInput id={id} label="Base defence" value={def} range={{ min: range[0], max: range[1] }} onCommit={onCommit} />
      <span className="mb-2 text-xs text-muted-foreground tabular-nums">
        {range[0]} to {range[1]}
      </span>
    </div>
  );
}

/**
 * Item level as a number field and a slider that show what is typed or dragged at once but change the item only when
 * done (the field on blur or Enter, the slider on release): a socket cap or filler is never cut by a value on the way
 * (typing "9" on the way to "99").
 */
function ItemLevelControl({ ilvl, onCommit }: { readonly ilvl: number; readonly onCommit: (ilvl: number) => void }) {
  const id = `${use(IdPrefix)}-ilvl`;
  const [text, setText] = useState<string | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const typed = text === null ? null : Number(text);
  const shown =
    dragged ?? (typed !== null && Number.isInteger(typed) && typed >= PLANNED_ILVL_MIN && typed <= PLANNED_ILVL_MAX ? typed : ilvl);
  const commitText = () => {
    if (text === null) return;
    const value = Number(text);
    setText(null);
    if (text.trim() !== '' && Number.isFinite(value)) onCommit(value);
  };
  return (
    <>
      <div className="w-20 space-y-1">
        <Label htmlFor={id} className="text-xs font-normal text-muted-foreground">
          Item level
        </Label>
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={PLANNED_ILVL_MIN}
          max={PLANNED_ILVL_MAX}
          className="h-8"
          autoComplete="off"
          value={text ?? String(dragged ?? ilvl)}
          onChange={(event) => {
            setText(event.target.value);
          }}
          onBlur={commitText}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commitText();
            if (event.key === 'Escape') setText(null);
          }}
        />
      </div>
      <Slider
        className="mb-3 w-48"
        min={PLANNED_ILVL_MIN}
        max={PLANNED_ILVL_MAX}
        step={1}
        value={[shown]}
        onValueChange={(values) => {
          setDragged(values.at(0) ?? null);
        }}
        onValueCommit={(values) => {
          setDragged(null);
          const value = values.at(0);
          if (value !== undefined) onCommit(value);
        }}
        thumbProps={{ 'aria-label': 'Item level' }}
      />
    </>
  );
}
