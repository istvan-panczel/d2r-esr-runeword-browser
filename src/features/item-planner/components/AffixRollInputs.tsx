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
      {mods.map((mod, index) => {
        const roll = rolls[index] ?? mod.max;
        const lines = modRollLines(mod, roll, itemText);
        const range = modRange(mod);
        const key = `${String(index)}:${mod.prop}`;
        if (range === null) {
          if (lines.length === 0) return null;
          return (
            <li key={key} className={STAT_LINE_CLASS}>
              {lines.join(', ')}
            </li>
          );
        }
        const id = `${idPrefix}-roll-${String(index)}`;
        return (
          <li key={key} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <label htmlFor={id} className={`min-w-0 flex-1 basis-48 ${STAT_LINE_CLASS}`}>
              {lines.join(', ')}
            </label>
            <span className="flex items-center gap-2">
              <RollInput
                id={id}
                value={roll}
                range={range}
                onCommit={(value) => {
                  onRoll(index, value);
                }}
              />
              <Slider
                className="w-28"
                min={range[0]}
                max={range[1]}
                step={1}
                value={[roll]}
                onValueChange={(values) => {
                  const value = values.at(0);
                  if (value !== undefined) onRoll(index, value);
                }}
                thumbProps={{ 'aria-label': `Roll of ${lines.join(', ')}` }}
              />
              <span className="w-20 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                {range[0]} to {range[1]}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

interface RollInputProps {
  readonly id: string;
  readonly value: number;
  readonly range: readonly [number, number];
  readonly onCommit: (value: number) => void;
}

/** A whole-number input that commits every value inside the range and shows the stored roll again on blur. */
function RollInput({ id, value, range, onCommit }: RollInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Input
      id={id}
      type="number"
      inputMode="numeric"
      min={range[0]}
      max={range[1]}
      value={draft ?? String(value)}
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
