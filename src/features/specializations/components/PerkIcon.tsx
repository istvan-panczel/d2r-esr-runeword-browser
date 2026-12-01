import { useState } from 'react';
import { cn } from '@/lib/utils';
import { gameDataUrl } from '@/features/game-data/engine/browser/loadGameData';

interface PerkIconProps {
  /** specializations.json `icon` key; undefined renders the empty frame */
  readonly icon: string | undefined;
  readonly size: number;
  readonly className?: string;
}

/** The perk's HD icon (icons/specializations/<key>.webp, a round socket), or an empty circle when it has none or fails */
export function PerkIcon({ icon, size, className }: PerkIconProps) {
  const [failed, setFailed] = useState<string | null>(null);
  const show = icon !== undefined && failed !== icon;
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted', className)}
      style={{ width: size, height: size }}
    >
      {show && (
        <img
          src={gameDataUrl(`icons/specializations/${icon}.webp`)}
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          alt=""
          draggable={false}
          className="size-full"
          onError={() => {
            setFailed(icon);
          }}
        />
      )}
    </span>
  );
}
