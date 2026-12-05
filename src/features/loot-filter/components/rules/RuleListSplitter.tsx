import { PaneSplitter } from '@/components/PaneSplitter';
import { RULE_LIST_BIG_STEP_REM, RULE_LIST_LIMITS, RULE_LIST_STEP_REM } from '../../utils/ruleListWidth';

interface RuleListSplitterProps {
  /** The two-pane grid (list, gap, editor): the 60% maximum is of its width. */
  readonly rowRef: React.RefObject<HTMLElement | null>;
  /** The list pane, whose rendered width is the splitter's value. */
  readonly listRef: React.RefObject<HTMLElement | null>;
  /** The id of the list pane (`aria-controls`). */
  readonly listId: string;
  /** A new width in rem, or null for the default: once a drag ends, on a key press and on reset. */
  readonly onResize: (rem: number | null) => void;
}

/**
 * The vertical splitter between the rule list and the editor (two-pane layouts from `lg` only; hidden when stacked): the
 * shared `PaneSplitter` sizing the list (`--rule-list-width`) from the 1rem grid gap right of it.
 */
export function RuleListSplitter({ rowRef, listRef, listId, onResize }: RuleListSplitterProps) {
  return (
    <PaneSplitter
      rowRef={rowRef}
      paneRef={listRef}
      paneId={listId}
      side="start"
      cssVar="--rule-list-width"
      limits={RULE_LIST_LIMITS}
      label="Resize the rule list"
      title="Drag to resize the rule list; double-click to reset"
      onResize={onResize}
      className="hidden lg:flex"
      stepRem={RULE_LIST_STEP_REM}
      bigStepRem={RULE_LIST_BIG_STEP_REM}
    />
  );
}
