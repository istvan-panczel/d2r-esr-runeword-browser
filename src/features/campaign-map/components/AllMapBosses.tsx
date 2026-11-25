import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Skull } from 'lucide-react';
import type { OfficialAbilities } from '../data/mapBosses';
import type { CampaignNote } from '../engine/types';
import type { MapBossTierGroup } from '../utils/mapBossFacts';
import { AreaLink } from './AreaLink';
import { FactSourceLabel } from './FactSourceLabel';
import { MAP_BOSSES_GUIDE_PATH, UBER_HEADING, UberNotes } from './MapBossSection';

const HEADING_ID = 'all-map-bosses';

interface AllMapBossesProps {
  readonly groups: readonly MapBossTierGroup[];
  /** Area name by id (the arena links) */
  readonly nameOf: (id: number) => string;
  readonly areaHref: (id: number) => string;
  /** Show the arena on the map: select it and bring it into view */
  readonly onShow: (id: number) => void;
}

/**
 * The Endgame Maps tab's overview list (side column, no area selected): every map boss once, by tier, with the
 * official page's ability names, its uber variant notes and a link that opens its arena on the map.
 */
export function AllMapBosses({ groups, nameOf, areaHref, onShow }: AllMapBossesProps) {
  const count = groups.reduce((sum, group) => sum + group.bosses.length, 0);
  return (
    <section aria-labelledby={HEADING_ID} className="space-y-3 rounded-lg border bg-card p-4 text-sm shadow-xs">
      <div>
        <h2 id={HEADING_ID} className="font-semibold">
          All map bosses <span className="font-normal text-muted-foreground tabular-nums">({count})</span>
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Ability names (also of the minions) as the official Endgame Maps page writes them; pick an arena for the fight, the rewards and
          how to hurt the invincible ones.
        </p>
      </div>
      {groups.map((group) => (
        <div key={group.tier}>
          <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Tier {group.tier}</h3>
          <ul className="space-y-2.5">
            {group.bosses.map((boss) => (
              <li key={boss.id}>
                <p className="flex items-start gap-1.5 font-medium">
                  <Skull className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  {boss.name}
                </p>
                {boss.arenaId !== null && (
                  <AreaLink
                    id={boss.arenaId}
                    href={areaHref(boss.arenaId)}
                    onSelect={onShow}
                    className="ml-5 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                  >
                    {boss.zone !== null && !nameOf(boss.arenaId).startsWith(boss.zone) ? `${boss.zone}: ` : ''}
                    {nameOf(boss.arenaId)}
                    <ArrowRight className="size-3" aria-hidden />
                    <span className="sr-only"> (show on the map)</span>
                  </AreaLink>
                )}
                {boss.abilities !== null && <BossAbilities abilities={boss.abilities} />}
                {boss.uber.length > 0 && <BossUber notes={boss.uber} />}
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p>
        <Link to={MAP_BOSSES_GUIDE_PATH} className="inline-flex items-center gap-1.5 text-primary hover:underline">
          <BookOpen className="size-3.5" aria-hidden />
          Guide: endgame map bosses
        </Link>
      </p>
    </section>
  );
}

/** The ability names, then a "Minions:" line for a boss whose minions have named abilities; the source chip ends both */
function BossAbilities({ abilities }: { readonly abilities: OfficialAbilities }) {
  const minions = abilities.minions ?? [];
  const source = <FactSourceLabel source={abilities.source} />;
  return (
    <div className="ml-5 space-y-0.5 text-xs text-muted-foreground">
      <p>
        {abilities.names.join(' · ')}
        {minions.length === 0 && source}
      </p>
      {minions.length > 0 && (
        <p>
          <span className="font-medium text-foreground/80">Minions:</span>{' '}
          {minions.map((minion) => `${minion.name} (${minion.names.join(', ')})`).join(' · ')}
          {source}
        </p>
      )}
    </div>
  );
}

/** The "Uber variant (/players 8)" group: the same notes as the boss's panel */
function BossUber({ notes }: { readonly notes: readonly CampaignNote[] }) {
  return (
    <div className="mt-1 ml-5 text-xs text-muted-foreground">
      <p className="font-medium text-foreground/80">{UBER_HEADING}</p>
      <UberNotes notes={notes} />
    </div>
  );
}
