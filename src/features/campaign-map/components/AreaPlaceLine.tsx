import { cn } from '@/lib/utils';
import type { AreaPlace } from '../engine/types';
import { FactSourceLabel } from './FactSourceLabel';

interface AreaPlaceLineProps {
  readonly place: AreaPlace;
  readonly className?: string;
}

/** "Location: Act 1 Tamoe Highland · Size: Level 1 and Level 2" with its source label (Special areas cards, panel header) */
export function AreaPlaceLine({ place, className }: AreaPlaceLineProps) {
  return (
    <span className={cn('block text-xs text-muted-foreground', className)}>
      {place.location !== undefined && (
        <>
          Location: <span className="text-foreground">{place.location}</span>
        </>
      )}
      {place.location !== undefined && place.size !== undefined && ' · '}
      {place.size !== undefined && (
        <>
          Size: <span className="text-foreground">{place.size}</span>
        </>
      )}
      <FactSourceLabel source={place.source} />
    </span>
  );
}
