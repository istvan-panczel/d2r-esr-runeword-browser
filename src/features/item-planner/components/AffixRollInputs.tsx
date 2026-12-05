import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import type { AffixMod, ItemTextBundle } from '@/features/game-data/engine/schema';
import { STAT_LINE_CLASS } from '@/features/stash/components/items/itemClasses';
import { modRollLines } from '../engine/plannerItemText';
import { modRange } from '../engine/plannerStats';

interface AffixRollInputsProps {
  /** An affix's (or a runeword row's) mods */
  readonly mods: readonly AffixMod[];
  /** The stored rolls, aligned with `mods` */
  readonly rolls: readonly number[];
  readonly itemText: ItemTextBundle;
  /** Unique per row: the inputs' ids */
  readonly idPrefix: string;
  readonly onRoll: (mod: number, value: number) => void;
}

/**
 * One line per mod of an affix (or a runeword) at its roll: a rollable mod gets a number input and a slider limited
 * to its range, a fixed mod just its line.
 */
export function AffixRollInputs({ mods, rolls, itemText, idPrefix, onRoll }: AffixRollInputsProps) {
  return (
    <ul className="space-y-1.5">
      {mods.map((mod, index) => (
        <RollRow
          key={`${String(index)}:${mod.prop}`}
          mod={mod}
          roll={rolls[index] ?? mod.max}
          itemText={itemText}
          id={`${idPrefix}-roll-${String(index)}`}
          onRoll={(value) => {
            onRoll(index, value);
          }}
        />
      ))}
    </ul>
  );
}

interface RollRowProps {
  /** An affix, runeword or enhancement outcome mod */
  readonly mod: Pick<AffixMod, 'min' | 'max' | 'stats' | 'text'>;
  readonly roll: number;
  readonly itemText: ItemTextBundle;
  /** The input's id (unique on the page) */
  readonly id: string;
  readonly onRoll: (value: number) => void;
  /** Added to the line ("(25% chance)") */
  readonly suffix?: string;
  /** The roll cannot be changed now (a chance bonus that did not roll) */
  readonly disabled?: boolean;
}

/** One mod at its roll (an `li`): a rollable mod with a number input and a slider limited to its range, else its line */
export function RollRow({ mod, roll, itemText, id, onRoll, suffix, disabled = false }: RollRowProps) {
  const text = [modRollLines(mod, roll, itemText).join(', '), ...(suffix === undefined ? [] : [suffix])].join(' ');
  const range = modRange(mod);
  if (range === null) {
    if (text === '') return null;
    return <li className={STAT_LINE_CLASS}>{text}</li>;
  }
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <label htmlFor={id} className={`min-w-0 flex-1 basis-48 ${STAT_LINE_CLASS}`}>
        {text}
      </label>
      <span className="flex items-center gap-2">
        <RollInput id={id} value={roll} range={range} disabled={disabled} onCommit={onRoll} />
        <Slider
          className="w-28"
          min={range[0]}
          max={range[1]}
          step={1}
          value={[roll]}
          disabled={disabled}
          onValueChange={(values) => {
            const value = values.at(0);
            if (value !== undefined) onRoll(value);
          }}
          thumbProps={{ 'aria-label': `Roll of ${text}` }}
        />
        <span className="w-20 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
          {range[0]} to {range[1]}
        </span>
      </span>
    </li>
  );
}

interface RollInputProps {
  readonly id: string;
  readonly value: number;
  readonly range: readonly [number, number];
  readonly disabled?: boolean;
  readonly onCommit: (value: number) => void;
}

/** A whole-number input that commits every value inside the range and shows the stored roll again on blur. */
function RollInput({ id, value, range, disabled = false, onCommit }: RollInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Input
      id={id}
      type="number"
      inputMode="numeric"
      min={range[0]}
      max={range[1]}
      value={draft ?? String(value)}
      disabled={disabled}
      onChange={(event) => {
        setDraft(event.target.value);
        const parsed = Number(event.target.value);
        if (event.target.value !== '' && Number.isInteger(parsed) && parsed >= range[0] && parsed <= range[1]) onCommit(parsed);
      }}
      onBlur={() => {
        setDraft(null);
      }}
      autoComplete="off"
      className="h-8 w-20 tabular-nums"
    />
  );
}
