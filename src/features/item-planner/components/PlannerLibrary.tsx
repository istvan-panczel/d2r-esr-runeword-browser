import { useState } from 'react';
import { toast } from 'sonner';
import { Check, ClipboardPaste, Code, Link, Pencil, Save, Trash2, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { ItemIcon } from '@/features/game-data/components/ItemIcon';
import { ConfirmDeleteDialog } from '@/features/loot-filter/components/ConfirmDeleteDialog';
import { KIND_NAME_CLASS } from '@/features/stash/components/items/itemClasses';
import type { PlannedItem } from '../model/plannedItem';
import { decodePlannedItem } from '../engine/plannerCode';
import { renderPlannedItem } from '../engine/plannerItemText';
import { codeErrorText } from '../engine/plannerPreview';
import {
  addEntry,
  deleteEntry,
  isFull,
  PLANNER_LABEL_MAX_LENGTH,
  PLANNER_LIBRARY_MAX_ENTRIES,
  readPlannerLibrary,
  renameEntry,
  updateEntry,
  writePlannerLibrary,
  type PlannerLibrary as Library,
  type PlannerLibraryEntry,
} from '../store/plannerLibrary';
import type { PlannerData } from '../hooks/usePlannerData';
import { copyItemCode, copyItemLink } from './copyItem';

const storage = () => (typeof window === 'undefined' ? null : window.localStorage);

interface PlannerLibraryProps {
  /** The item being edited (null: nothing to save) */
  readonly item: PlannedItem | null;
  /** The library entry the item was loaded from or last saved to */
  readonly entryId: string | null;
  readonly data: PlannerData;
  /** Load an item into the crafter: from an entry (its id) or from a pasted code (null) */
  readonly onLoad: (item: PlannedItem, entryId: string | null) => void;
  /** The item was saved to a new entry */
  readonly onSaved: (entryId: string) => void;
}

/** "My items": the planned items kept in this browser, and the paste-a-code field. */
export function PlannerLibrary({ item, entryId, data, onLoad, onSaved }: PlannerLibraryProps) {
  const [library, setLibrary] = useState<Library>(() => readPlannerLibrary(storage()));
  const [deleting, setDeleting] = useState<PlannerLibraryEntry | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);

  const commit = (next: Library) => {
    if (next === library) return;
    setLibrary(next);
    if (!writePlannerLibrary(storage(), next)) toast.error('Could not save to this browser: its storage is full or blocked');
  };
  const displayName = (planned: PlannedItem) => renderPlannedItem(planned, data).name;
  const loaded = entryId === null ? undefined : library.entries.find((entry) => entry.id === entryId);
  const changed = loaded !== undefined && item !== null && JSON.stringify(loaded.item) !== JSON.stringify(item);

  const saveNew = () => {
    if (item === null) return;
    const id = crypto.randomUUID();
    const next = addEntry(library, { id, label: displayName(item), item }, Date.now());
    if (next === library) {
      toast.error(`The library is full (${String(PLANNER_LIBRARY_MAX_ENTRIES)} items). Delete one first.`);
      return;
    }
    commit(next);
    onSaved(id);
    toast.success('Item saved');
  };

  return (
    <section aria-labelledby="planner-library" className="space-y-3 rounded-xl border bg-card p-3 shadow-sm sm:p-4">
      <h2 id="planner-library" className="text-sm font-semibold">
        My items <span className="font-normal text-muted-foreground">{library.entries.length}</span>
      </h2>
      <p className="text-xs text-muted-foreground">Kept in this browser only. Share an item with its code or link.</p>

      {item !== null && (
        <div className="flex flex-wrap gap-2">
          {loaded !== undefined && (
            <Button
              size="sm"
              disabled={!changed}
              onClick={() => {
                commit(updateEntry(library, loaded.id, item, Date.now()));
                toast.success(`“${loaded.label}” updated`);
              }}
            >
              <Save className="size-4" />
              {changed ? `Update “${loaded.label}”` : 'Saved'}
            </Button>
          )}
          <Button size="sm" variant={loaded === undefined ? 'default' : 'outline'} disabled={isFull(library)} onClick={saveNew}>
            <Save className="size-4" />
            {loaded === undefined ? 'Save item' : 'Save as new'}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              copyItemCode(item);
            }}
          >
            <Code className="size-4" />
            Copy code
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              copyItemLink(item);
            }}
          >
            <Link className="size-4" />
            Copy link
          </Button>
        </div>
      )}

      {library.entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">No saved items yet.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {library.entries.map((entry) => (
            <li key={entry.id} className={cn('flex flex-wrap items-center gap-2 px-2 py-1.5', entry.id === entryId && 'bg-accent/50')}>
              <ItemIcon item={{ kind: 'base', code: entry.item.base }} size={28} />
              {renaming === entry.id ? (
                <RenameField
                  label={entry.label}
                  onDone={(label) => {
                    setRenaming(null);
                    if (label !== null && label.trim() !== '') commit(renameEntry(library, entry.id, label, Date.now()));
                  }}
                />
              ) : (
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  title="Load into the planner"
                  onClick={() => {
                    onLoad(entry.item, entry.id);
                  }}
                >
                  <span className="block truncate text-sm font-medium">{entry.label}</span>
                  <span className={cn('block truncate text-xs', KIND_NAME_CLASS[entry.item.q])}>{displayName(entry.item)}</span>
                </button>
              )}
              {renaming !== entry.id && (
                <span className="flex shrink-0 items-center">
                  <IconButton
                    label={`Load ${entry.label}`}
                    onClick={() => {
                      onLoad(entry.item, entry.id);
                    }}
                  >
                    <Upload className="size-4" />
                  </IconButton>
                  <IconButton
                    label={`Rename ${entry.label}`}
                    onClick={() => {
                      setRenaming(entry.id);
                    }}
                  >
                    <Pencil className="size-4" />
                  </IconButton>
                  <IconButton
                    label={`Copy the code of ${entry.label}`}
                    onClick={() => {
                      copyItemCode(entry.item);
                    }}
                  >
                    <Code className="size-4" />
                  </IconButton>
                  <IconButton
                    label={`Copy the link of ${entry.label}`}
                    onClick={() => {
                      copyItemLink(entry.item);
                    }}
                  >
                    <Link className="size-4" />
                  </IconButton>
                  <IconButton
                    label={`Delete ${entry.label}`}
                    onClick={() => {
                      setDeleting(entry);
                    }}
                  >
                    <Trash2 className="size-4" />
                  </IconButton>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      <PasteCode
        onLoad={(pasted) => {
          onLoad(pasted, null);
        }}
      />

      <ConfirmDeleteDialog
        open={deleting !== null}
        name={deleting?.label ?? null}
        title="Delete item?"
        description={`“${deleting?.label ?? ''}” is removed from this browser. Copy its code first if you want to keep it; this cannot be undone.`}
        onCancel={() => {
          setDeleting(null);
        }}
        onConfirm={() => {
          if (deleting !== null) commit(deleteEntry(library, deleting.id));
          setDeleting(null);
        }}
      />
    </section>
  );
}

function IconButton({
  label,
  onClick,
  children,
}: {
  readonly label: string;
  readonly onClick: () => void;
  readonly children: React.ReactNode;
}) {
  return (
    <Button variant="ghost" size="icon" className="size-8" aria-label={label} title={label} onClick={onClick}>
      {children}
    </Button>
  );
}

/** Inline label editor: Enter or the check saves, Escape or the cross cancels (`onDone(null)`). */
function RenameField({ label, onDone }: { readonly label: string; readonly onDone: (label: string | null) => void }) {
  const [text, setText] = useState(label);
  return (
    <form
      className="flex min-w-0 flex-1 items-center gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        onDone(text);
      }}
    >
      <Input
        autoFocus
        aria-label="Item label"
        className="h-8 min-w-0 flex-1"
        maxLength={PLANNER_LABEL_MAX_LENGTH}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onDone(null);
        }}
      />
      <IconButton
        label="Save the label"
        onClick={() => {
          onDone(text);
        }}
      >
        <Check className="size-4" />
      </IconButton>
      <IconButton
        label="Cancel"
        onClick={() => {
          onDone(null);
        }}
      >
        <X className="size-4" />
      </IconButton>
    </form>
  );
}

function PasteCode({ onLoad }: { readonly onLoad: (item: PlannedItem) => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const load = () => {
    const result = decodePlannedItem(text);
    if (!result.ok) {
      setError(codeErrorText(result.reason));
      return;
    }
    setError(null);
    setText('');
    onLoad(result.item);
    toast.success('Item loaded from the code');
  };
  return (
    <form
      className="space-y-1 border-t pt-3"
      onSubmit={(event) => {
        event.preventDefault();
        load();
      }}
    >
      <Label htmlFor="planner-paste" className="text-xs font-normal text-muted-foreground">
        Paste a code or link
      </Label>
      <div className="flex gap-2">
        <Input
          id="planner-paste"
          className="h-8 min-w-0 flex-1 font-mono text-xs"
          placeholder="ESRI1-…"
          autoComplete="off"
          spellCheck={false}
          value={text}
          aria-invalid={error !== null}
          aria-describedby={error === null ? undefined : 'planner-paste-error'}
          onChange={(event) => {
            setText(event.target.value);
            setError(null);
          }}
        />
        <Button type="submit" size="sm" variant="outline" disabled={text.trim() === ''}>
          <ClipboardPaste className="size-4" />
          Load
        </Button>
      </div>
      {error !== null && (
        <p id="planner-paste-error" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
