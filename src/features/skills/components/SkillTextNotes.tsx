import { useId, useState } from 'react';
import type { SkillTextNote } from '@/features/game-data/engine/schema';
import { keyed } from '../utils/skills';
import { useSkillNotes } from '../hooks/useSkillNotes';
import { InfoMark } from './InfoMark';
import { NotCheckedMark } from './NotCheckedMark';

/** Notes shown before "Show all" */
const NOTES_SHOWN = 3;

const NOT_CHECKED =
  'The skill tooltip (or its description) and the game files disagree here. Which one the game follows is not checked in game yet; the question is on the list for the mod author.';

/**
 * "Tooltip vs game files": where ESR's skill text and its data disagree (skillnotes.json, loaded with the first card),
 * one line per note: what the tooltip says → what the files give, the cells in a popover, "Not checked in game yet".
 * Card only (not the peek). Nothing while the bundle loads or when the skill has no notes.
 */
export function SkillTextNotes({ skillId }: { readonly skillId: string }) {
  const bundle = useSkillNotes();
  const headingId = useId();
  // The card keys this block by skill (SkillDetailCard), so the fold starts closed for every skill
  const [expanded, setExpanded] = useState(false);
  const notes = bundle?.skills[skillId] ?? [];
  if (notes.length === 0) return null;
  const shown = expanded ? notes : notes.slice(0, NOTES_SHOWN);
  return (
    <section aria-labelledby={headingId} className="space-y-1 rounded-md border border-dashed px-3 py-2 text-xs">
      <h3 id={headingId} className="font-medium text-muted-foreground">
        Tooltip vs game files
      </h3>
      <ul className="space-y-1.5">
        {keyed(shown, (note) => `${note.says}|${note.gives}`).map(({ key, value: note }) => (
          <li key={key} className="leading-snug">
            <NoteText note={note} />
            <span className="ml-1.5 inline-flex flex-wrap items-baseline gap-x-2">
              <InfoMark label="Cells" className="text-[0.6875rem] italic">
                <NoteEvidence note={note} />
              </InfoMark>
              <NotCheckedMark reason={note.question === undefined ? NOT_CHECKED : `${NOT_CHECKED} (${note.question})`} />
            </span>
          </li>
        ))}
      </ul>
      {notes.length > NOTES_SHOWN && (
        <button
          type="button"
          className="font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
          aria-expanded={expanded}
          onClick={() => {
            setExpanded((value) => !value);
          }}
        >
          {expanded ? 'Show fewer' : `Show all ${String(notes.length)}`}
        </button>
      )}
    </section>
  );
}

function NoteText({ note }: { readonly note: SkillTextNote }) {
  // A no-op note is about a formula, not a tooltip line
  if (note.kind === 'no-op')
    return (
      <span>
        <span className="text-muted-foreground">In the game files, </span>
        <code className="font-mono text-[0.6875rem] break-all">{note.says}</code>
        <span className="text-muted-foreground"> gives </span>
        <span>{note.gives}</span>
      </span>
    );
  return (
    <span>
      <span className="text-muted-foreground">The tooltip says </span>
      <q className="text-blue-700 dark:text-blue-300">{note.says}</q>
      <span className="text-muted-foreground">; the game files give </span>
      <span>{note.gives}</span>
    </span>
  );
}

/** The cells a note rests on, as written in the files */
function NoteEvidence({ note }: { readonly note: SkillTextNote }) {
  return (
    <div className="space-y-1.5">
      {note.evidence.length > 0 ? (
        <ul className="space-y-1">
          {keyed(note.evidence, (cell) => `${cell.file}|${cell.row}|${cell.column}`).map(({ key, value: cell }) => (
            <li key={key} className="break-words">
              <span className="text-muted-foreground">
                {cell.file} · {cell.row} · {cell.column}:
              </span>{' '}
              <code className="font-mono text-[0.6875rem] break-all">{cell.value === '' ? '(blank)' : cell.value}</code>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">No single cell: the formulas of the skill do not read it at all.</p>
      )}
      <p className="text-muted-foreground">
        {note.source === 'auto' ? 'Found by a check of the game files' : 'Hand-checked note'}
        {note.question === undefined ? '' : ` · mod-author question ${note.question}`}
      </p>
    </div>
  );
}
