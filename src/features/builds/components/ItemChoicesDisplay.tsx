import { ItemIcon } from '@/features/game-data/components/ItemIcon';
import {
  isPlannedJewelFiller,
  type EquipmentSlot,
  type ItemRef,
  type RunewordItemRef,
  type SocketFiller,
  type WeaponSwapSlot,
} from '../buildData';
import { useRunewordBases } from '../hooks/useRunewordBases';
import { useSocketFillerCatalog } from '../hooks/useSocketFillerCatalog';
import { slotToColumn } from '../utils/buildSnapshot';
import { hasItemChoices, socketedOf } from '../utils/itemChoices';
import { baseSummary, rowsForBase } from '../utils/runewordBases';
import { fillerBonusLines } from '../utils/socketFillers';
import { runewordJewelProblem } from '../utils/socketJewels';
import { PlannedJewelFiller } from './PlannedJewelFiller';

interface ItemChoicesDisplayProps {
  readonly item: ItemRef;
  readonly slot: EquipmentSlot | WeaponSwapSlot;
}

/**
 * Read-only author choices under an item card: the runeword base, then the socket fillers with their bonuses (a planned
 * jewel with its own stat lines; a runeword's planned jewels checked against its recipe rows).
 */
export function ItemChoicesDisplay({ item, slot }: ItemChoicesDisplayProps) {
  if (!hasItemChoices(item)) return null;
  return (
    <div className="space-y-1 rounded-md border bg-muted/30 px-3 py-2 text-sm">
      {item.type === 'runeword' && item.base !== undefined && <RunewordBaseLine item={item} slot={slot} />}
      {socketedOf(item).length > 0 && (
        // a runeword's fillers are its jewel sockets only, in the recipe's jewel order (its runes are the runeword's): each
        // named "Jewel socket N" as in the build editor and the Item Planner
        <SocketedLines
          fillers={socketedOf(item)}
          slot={slot}
          heading={item.type === 'runeword' ? 'Jewel sockets:' : 'Socketed:'}
          numbered={item.type === 'runeword'}
        />
      )}
      {item.type === 'runeword' && socketedOf(item).some(isPlannedJewelFiller) && <RunewordJewelCheck item={item} slot={slot} />}
    </div>
  );
}

function RunewordBaseLine({ item, slot }: { readonly item: RunewordItemRef; readonly slot: EquipmentSlot | WeaponSwapSlot }) {
  const state = useRunewordBases(item, slot);
  const label =
    state.status === 'ready' && state.chosenBase !== undefined ? baseSummary(state.chosenBase, state.typeNames) : (item.base?.name ?? '');
  const code = item.base?.code;
  return (
    <p className="flex items-center gap-1.5">
      {code !== undefined && <ItemIcon item={{ kind: 'base', code }} size={24} />}
      <span>
        <span className="text-xs font-medium text-muted-foreground">Base: </span>
        {label}
      </span>
    </p>
  );
}

function SocketedLines({
  fillers,
  slot,
  heading,
  numbered,
}: {
  readonly fillers: readonly SocketFiller[];
  readonly slot: EquipmentSlot | WeaponSwapSlot;
  readonly heading: string;
  /** A runeword's jewel sockets: each filler with its "Jewel socket N" */
  readonly numbered: boolean;
}) {
  const catalog = useSocketFillerCatalog();
  const column = slotToColumn(slot);
  return (
    <div>
      <p className="text-xs font-medium text-muted-foreground">{heading}</p>
      <ul className="space-y-0.5">
        {fillers.map((filler, index) => {
          if (isPlannedJewelFiller(filler))
            return (
              <li key={`${String(index)}:jewel`}>
                <PlannedJewelFiller jewel={filler} {...(numbered ? { place: `jewel socket ${String(index + 1)}` } : {})} />
              </li>
            );
          const lines = catalog === undefined ? null : fillerBonusLines(filler, catalog, column);
          return (
            <li key={`${String(index)}:${filler}`}>
              {numbered && <span className="mr-1 text-xs text-muted-foreground">Jewel socket {index + 1}</span>}
              {filler}
              {lines !== null && lines.length > 0 && <span className="block text-xs text-muted-foreground">{lines.join(', ')}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** A runeword's planned jewels against its recipe rows (narrowed to the chosen base): a line when no row takes them */
function RunewordJewelCheck({ item, slot }: { readonly item: RunewordItemRef; readonly slot: EquipmentSlot | WeaponSwapSlot }) {
  const state = useRunewordBases(item, slot);
  if (state.status !== 'ready') return null;
  const baseRows = state.chosenBase === undefined ? [] : rowsForBase(state.rows, state.chosenBase);
  const problem = runewordJewelProblem(item.name, baseRows.length > 0 ? baseRows : state.rows, item.socketed ?? []);
  return problem === null ? null : <p className="text-xs text-amber-700 dark:text-amber-400">{problem}</p>;
}
