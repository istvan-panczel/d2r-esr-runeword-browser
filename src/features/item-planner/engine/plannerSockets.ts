/**
 * The planner's socket limit (no path aliases: the user-data scan, scripts/lib/userData/resolve.ts, imports it). The
 * base's limit at the item level (bases.json `socketCaps`, game-data `socketCapAt`), with one planner rule on top:
 *
 * - **Quivers** (Arrows `aq2`, Bolts `cq2`: types under Bow Quiver `bowq` / Crossbow Quiver `xboq`) take 1 socket at
 *   any item level. Their `socketCaps` are [0, 0, 0], but the cube adds one (cubemain "Adds Socket(1)": a magic quiver
 *   with a Blemished Gem and a Socket Donut, a rare one with Lucion's Essence). The result is the base `aq0` / `cq0`
 *   "Magic Arrows (soc)" (weapons.txt: gemsockets 1, gem apply type 0, so gems and runes give their weapon bonuses);
 *   the planner keeps the base `aq2` / `cq2`, which has the same types.
 */
import type { BaseItem } from '../../game-data/engine/schema.ts';
import { socketCapAt } from '../../game-data/engine/sockets.ts';

type Thresholds = [number, number];
type SocketBase = Pick<BaseItem, 'socketCaps' | 'ancestors'>;

/** The sockets the cube adds to a magic or rare quiver */
export const QUIVER_SOCKETS = 1;

/**
 * The planner base of a socketed quiver in a save: the cube turns Arrows `aq2` / Bolts `cq2` into "Magic Arrows (soc)"
 * `aq0` / "Magic Bolts (soc)" `cq0` (weapons.txt: same type and name string), which bases.json does not have; the
 * planner keeps `aq2` / `cq2` with QUIVER_SOCKETS sockets
 */
export const SOCKETED_QUIVER_BASES: Readonly<Partial<Record<string, string>>> = { aq0: 'aq2', cq0: 'cq2' };

/** Arrows and Bolts: a base whose types include Bow Quiver or Crossbow Quiver */
export function isQuiverBase(base: Pick<BaseItem, 'ancestors'>): boolean {
  return base.ancestors.includes('bowq') || base.ancestors.includes('xboq');
}

/** The most sockets a planned item on this base can have at the item level (see the header) */
export function plannerSocketCap(base: SocketBase, ilvl: number, thresholds: Thresholds): number {
  const cap = socketCapAt(base, ilvl, thresholds);
  return isQuiverBase(base) ? Math.max(cap, QUIVER_SOCKETS) : cap;
}

/** The most sockets a planned item on this base can have at any item level (0: it never takes sockets) */
export function plannerMaxSockets(base: SocketBase): number {
  const cap = Math.max(...base.socketCaps);
  return isQuiverBase(base) ? Math.max(cap, QUIVER_SOCKETS) : cap;
}

/** Whether the base's socket limit changes with the item level (a quiver's does not; nor does a base with one limit) */
export function plannerSocketCapByLevel(base: SocketBase): boolean {
  return !isQuiverBase(base) && Math.min(...base.socketCaps) !== Math.max(...base.socketCaps);
}
