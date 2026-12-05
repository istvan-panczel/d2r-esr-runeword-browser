import { SegmentedControl, type SegmentedOption } from '@/features/loot-filter/components/rules/conditions/SegmentedControl';
import type { WeaponSet } from '../utils/gearTiles';

const SET_OPTIONS: readonly SegmentedOption<WeaponSet>[] = [
  { value: 'I', label: 'Set I', title: 'The main weapon and shield' },
  { value: 'II', label: 'Set II', title: 'The weapon swap' },
];

interface WeaponSetSwitchProps {
  readonly value: WeaponSet;
  readonly onChange: (set: WeaponSet) => void;
}

/** The Compact gear view's `Set I | Set II` switch over the Player doll's two hands (the build page and the editor). */
export function WeaponSetSwitch({ value, onChange }: WeaponSetSwitchProps) {
  return <SegmentedControl aria-label="Weapon set" className="h-8" value={value} options={SET_OPTIONS} onChange={onChange} />;
}
