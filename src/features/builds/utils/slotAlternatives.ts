import type { ItemAlternative, ItemRef } from '../buildData';
import { itemRefName } from './buildSnapshot';

/** One entry of a slot's item list on the build page: the main item (index -1) or an alternative. */
export interface AlternativeEntry {
  readonly key: string;
  /** -1 for the main item, else the alternative's index */
  readonly index: number;
  /** "Main", "Alt 1", "Alt 2" … */
  readonly label: string;
  /** The item's name, or "—" for an empty main slot */
  readonly name: string;
  /** The first non-blank line of the entry's note */
  readonly note: string | undefined;
}

/** The first non-blank line of a note, trimmed. */
export function firstNoteLine(note: string | undefined): string | undefined {
  return note
    ?.split('\n')
    .map((line) => line.trim())
    .find((line) => line.length > 0);
}

/** A slot's item list: the main item first, then its alternatives in order. */
export function alternativeEntries(
  mainItem: ItemRef | null,
  mainNote: string | undefined,
  alternatives: readonly ItemAlternative[]
): AlternativeEntry[] {
  return [
    { key: 'main', index: -1, label: 'Main', name: mainItem !== null ? itemRefName(mainItem) : '—', note: firstNoteLine(mainNote) },
    ...alternatives.map((alternative, index) => ({
      key: `alt-${String(index)}`,
      index,
      label: `Alt ${String(index + 1)}`,
      name: itemRefName(alternative.ref),
      note: firstNoteLine(alternative.note),
    })),
  ];
}
