import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { EnhanceBundle, VesselMaterial } from '../engine/schema';
import { vesselRecipeRowKey, vesselTransformRowKey } from '../engine/enhanceRows';
import {
  VESSEL_COMPLETION,
  filterVesselRecipes,
  filterVesselTransforms,
  materialText,
  pageDiffsOfRow,
  sharedTinkeringText,
  tinkeringText,
} from '../utils/enhance';
import { CELL_ICON_SIZE, IconList } from './CellIcon';
import { ItemIcon } from './ItemIcon';
import { BonusLines, NoMatches, Pills, RowPageDiffs } from './EnhanceParts';
import { enhanceSkillHints } from '../utils/skillHints';
import { LIST_CARD_CLASS, ROW_LIST_COLUMNS } from './rowListColumns';

interface EnhanceVesselProps {
  readonly bundle: EnhanceBundle;
  readonly tier: string;
  readonly search: string;
  readonly onTier: (tier: string) => void;
}

export function EnhanceVessel({ bundle, tier, search, onTier }: EnhanceVesselProps) {
  const { vessel, vesselTiers, vesselRecipes, vesselTransforms } = bundle;
  const tierInfo = vesselTiers.find((entry) => String(entry.tier) === tier);
  const options = [
    ...vesselTiers.map((entry) => ({
      value: String(entry.tier),
      label: `Tier ${String(entry.tier)}`,
      count: vesselRecipes.filter((recipe) => recipe.tier === entry.tier).length,
    })),
    { value: VESSEL_COMPLETION, label: 'Completion', count: vesselTransforms.length },
  ];

  return (
    <div className="space-y-4">
      <Pills label="Vessel tier" value={tier} onChange={onTier} options={options} />
      <p className="text-sm text-muted-foreground">
        The {vessel.item} starts with {vessel.startSouls} souls. Each recipe spends souls; a tier is done when its souls are used up, and
        the next tier only opens then. At 0 souls it can be turned into a mythical weapon.
      </p>
      {tierInfo !== undefined ? (
        <VesselTierList bundle={bundle} tier={tierInfo.tier} search={search} />
      ) : (
        <VesselCompletion bundle={bundle} search={search} />
      )}
    </div>
  );
}

function VesselTierList({ bundle, tier, search }: { readonly bundle: EnhanceBundle; readonly tier: number; readonly search: string }) {
  const info = bundle.vesselTiers.find((entry) => entry.tier === tier);
  const all = bundle.vesselRecipes.filter((recipe) => recipe.tier === tier);
  const recipes = filterVesselRecipes(all, search);
  const costs = [...new Set(all.map((recipe) => recipe.soulCost))].sort((a, b) => a - b);
  if (info === undefined) return null;

  return (
    <div className="space-y-3">
      <Card className="gap-2 py-4">
        <CardHeader className="px-4">
          <CardTitle className="text-base">
            Tier {tier}: {info.startSouls} → {info.endSouls} souls
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {all.length} recipes costing {costs.join(', ')} souls. Every recipe is the {bundle.vessel.item} plus the materials listed;
            {all.some((recipe) => recipe.maxTimes !== undefined) && ' some bonuses can only be taken a limited number of times;'} the last
            use of the tier must leave exactly {info.endSouls} souls.
          </p>
        </CardHeader>
      </Card>

      {search !== '' && (
        <p className="text-sm text-muted-foreground">
          {recipes.length} of {all.length} recipes match
        </p>
      )}
      {recipes.length === 0 ? (
        <NoMatches />
      ) : (
        <ul className={cn('divide-y', LIST_CARD_CLASS, ROW_LIST_COLUMNS)}>
          {recipes.map((recipe) => (
            <li
              key={`${recipe.materials.map(materialText).join('+')}|${recipe.lines.join('|')}`}
              className="flex flex-col gap-1.5 px-3 py-2 text-sm sm:flex-row sm:items-start sm:gap-4"
            >
              <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:w-72">
                <Badge variant="secondary" title="Souls spent">
                  {recipe.soulCost} souls
                </Badge>
                {recipe.maxTimes !== undefined && (
                  <Badge variant="outline" title="From the recipe's cap row">
                    max {recipe.maxTimes}×
                  </Badge>
                )}
                <MaterialList materials={recipe.materials} />
              </div>
              <div className="min-w-0 space-y-1">
                {recipe.storesAnointment === true ? (
                  <p>
                    Stores an anointment. It is applied when the Vessel is transformed into a mythical weapon, rolling that weapon type's
                    pool.
                  </p>
                ) : (
                  <BonusLines lines={recipe.lines} hints={enhanceSkillHints(recipe.mods, bundle.skills)} />
                )}
                <RowPageDiffs diffs={pageDiffsOfRow(bundle, vesselRecipeRowKey(recipe))} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A recipe's materials with their icons ("2× Heart + Brain + …") */
function MaterialList({ materials, className }: { readonly materials: readonly VesselMaterial[]; readonly className?: string }) {
  return (
    <IconList
      className={cn('text-muted-foreground', className)}
      items={materials.map((material) => ({ item: { kind: 'item', code: material.code }, text: materialText(material) }))}
    />
  );
}

interface VesselCompletionProps {
  readonly bundle: EnhanceBundle;
  readonly search: string;
}

function VesselCompletion({ bundle, search }: VesselCompletionProps) {
  const transforms = bundle.vesselTransforms;
  const { item } = bundle.vessel;
  const shown = filterVesselTransforms(transforms, search);
  // Said once in the header when every transform adds the same; otherwise on each row
  const sharedTinkering = sharedTinkeringText(transforms);
  return (
    <div className="space-y-3">
      <Card className="gap-2 py-4">
        <CardHeader className="px-4">
          <CardTitle className="text-base">Completion: 0 souls</CardTitle>
          <p className="text-sm text-muted-foreground">
            {transforms.length} transforms: the {item} plus three Blemished gems turns into the mythical weapon the gems pick
            {transforms.every((transform) => transform.keepsMods) && ', keeping its Vessel bonuses'}.
            {sharedTinkering !== null && ` Each transform also adds ${sharedTinkering}.`}
          </p>
        </CardHeader>
      </Card>
      {shown.length === 0 ? (
        <NoMatches />
      ) : (
        <ul className={cn('divide-y', LIST_CARD_CLASS, ROW_LIST_COLUMNS)}>
          {shown.map((transform) => (
            <li key={transform.output.code} className="flex flex-col gap-1 px-3 py-2 text-sm sm:flex-row sm:gap-4">
              <MaterialList materials={transform.materials} className="sm:w-72 sm:shrink-0" />
              <div className="min-w-0 space-y-1">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span aria-hidden="true">→</span>
                  <ItemIcon item={{ kind: 'item', code: transform.output.code }} size={CELL_ICON_SIZE} />
                  {transform.output.name}
                </span>
                {sharedTinkering === null && tinkeringText(transform) !== null && (
                  <p className="text-blue-700 dark:text-blue-400">{tinkeringText(transform)}</p>
                )}
                <RowPageDiffs diffs={pageDiffsOfRow(bundle, vesselTransformRowKey(transform.output.code))} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
