import type { SkillDetail } from '@/features/game-data/engine/schema';
import { cn } from '@/lib/utils';
import { prerequisiteLinks, SKILL_COLUMNS, SKILL_ROWS, type SkillTabView, type SkillTileMark } from '../utils/skills';
import { SkillTile, type SkillTileDecoration } from './SkillTile';

interface SkillTreeTabProps {
  readonly tab: SkillTabView;
  readonly markOf: (id: string) => SkillTileMark;
  readonly onSelect: (id: string) => void;
  /** Shown after the tab name when above 0 (the builds pages' points in the tab) */
  readonly count?: number;
  /** Per-tile badge / dimming */
  readonly tileProps?: (skill: SkillDetail) => SkillTileDecoration;
  readonly className?: string;
}

/** Grid gaps in rem: the row gap leaves room for the prerequisite line between two tiles of one column */
const COLUMN_GAP_REM = 0.25;
const ROW_GAP_REM = 0.75;

/**
 * One skill tab as the in-game grid: 6 rows × 3 columns, each skill at its skilldesc row / column, with thin lines from
 * each prerequisite to the skills that need it behind the tiles. The rows are equal (`1fr`: as tall as the tallest
 * tile) and the columns too, so the lines come from the grid positions alone: the SVG reaches half a gap past each
 * edge, which makes every cell plus its gap exactly 1 × 1 of the viewBox, and its lines run centre to centre. The tiles
 * sit on an opaque card backing, so a line shows only in the gaps and the empty cells.
 */
export function SkillTreeTab({ tab, markOf, onSelect, count, tileProps, className }: SkillTreeTabProps) {
  const links = prerequisiteLinks(tab);
  return (
    <section aria-label={`${tab.name} skills`} className={cn('rounded-lg border bg-card p-2', className)}>
      <h3 className="mb-2 px-1 text-sm font-semibold">
        {tab.name}
        {count !== undefined && count > 0 && <span className="font-normal text-muted-foreground"> · {count}</span>}
      </h3>
      <div
        className="relative grid"
        style={{
          gridTemplateColumns: `repeat(${String(SKILL_COLUMNS)}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${String(SKILL_ROWS)}, minmax(5.5rem, 1fr))`,
          columnGap: `${String(COLUMN_GAP_REM)}rem`,
          rowGap: `${String(ROW_GAP_REM)}rem`,
        }}
      >
        {links.length > 0 && (
          <svg
            aria-hidden
            viewBox={`0 0 ${String(SKILL_COLUMNS)} ${String(SKILL_ROWS)}`}
            preserveAspectRatio="none"
            className="pointer-events-none absolute stroke-muted-foreground/50"
            style={{
              left: `-${String(COLUMN_GAP_REM / 2)}rem`,
              top: `-${String(ROW_GAP_REM / 2)}rem`,
              width: `calc(100% + ${String(COLUMN_GAP_REM)}rem)`,
              height: `calc(100% + ${String(ROW_GAP_REM)}rem)`,
            }}
          >
            {links.map((link) => (
              <line
                key={link.key}
                x1={link.x1}
                y1={link.y1}
                x2={link.x2}
                y2={link.y2}
                strokeWidth={1.5}
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
        )}
        {tab.cells.map((cell) => (
          // The opaque backing hides the lines behind the tile (the tile's own marks are translucent)
          <div key={cell.detail.id} className="relative grid rounded-md bg-card" style={{ gridRow: cell.row, gridColumn: cell.col }}>
            <SkillTile skill={cell.detail} mark={markOf(cell.detail.id)} onSelect={onSelect} {...tileProps?.(cell.detail)} />
          </div>
        ))}
      </div>
    </section>
  );
}
