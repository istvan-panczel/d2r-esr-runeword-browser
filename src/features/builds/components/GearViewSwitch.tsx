import { useDispatch, useSelector } from 'react-redux';
import { SegmentedControl, type SegmentedOption } from '@/features/loot-filter/components/rules/conditions/SegmentedControl';
import { GEAR_VIEW_OPTIONS, selectGearView, setGearView, type GearViewMode } from '@/features/settings';

const VIEW_TITLES: Readonly<Record<GearViewMode, string>> = {
  compact: 'A paperdoll of the slots and the selected item',
  full: 'Every item as a full card',
};

const OPTIONS: readonly SegmentedOption<GearViewMode>[] = GEAR_VIEW_OPTIONS.map((option) => ({
  ...option,
  title: VIEW_TITLES[option.value],
}));

/**
 * The Compact / Full toggle of a build's gear: one remembered setting (`gearView`) for the build page and the editor.
 * Read the current view with `useSelector(selectGearView)`.
 */
export function GearViewSwitch({ className }: { readonly className?: string }) {
  const dispatch = useDispatch();
  const view = useSelector(selectGearView);
  return (
    <SegmentedControl
      aria-label="Gear view"
      className={className ?? 'h-8'}
      value={view}
      options={OPTIONS}
      onChange={(next) => dispatch(setGearView(next))}
    />
  );
}
