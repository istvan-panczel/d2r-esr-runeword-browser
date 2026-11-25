/**
 * Row keys of the Enhance page lists: an enhance.json `pageDiffs` entry names the row it is about with one of these, so
 * the page can show "the official page reads differently" on that row. Shared by the generator and the page.
 */
import type { VesselMaterial } from './schema';

export const corruptionRowKey = (slot: string, roll: number) => `corruption:${slot}:${String(roll)}`;
export const anointmentRowKey = (pool: string, roll: number) => `anointment:${pool}:${String(roll)}`;
export const sanctificationRowKey = (roll: number) => `sanctification:${String(roll)}`;
export const standardRowKey = (charm: string) => `standard:${charm}`;
export const vesselRecipeRowKey = (recipe: { tier: number; materials: readonly Pick<VesselMaterial, 'code' | 'qty'>[] }) =>
  `vessel:${String(recipe.tier)}:${recipe.materials.map((material) => `${material.code}*${String(material.qty)}`).join('+')}`;
export const vesselTransformRowKey = (output: string) => `completion:${output}`;
