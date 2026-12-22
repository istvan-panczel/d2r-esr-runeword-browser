/**
 * D2RLoader's extended save format puts "RD" in the high half of a save's version field and its format revision in the
 * low half (`0x44520006`). Stash sections, character saves and every item carry it; the item's own revision decides the
 * item layout (parseItem.ts).
 *
 * Revision 5: D2RLoader up to 1.3.1-beta (ESR 3.2.10 to 3.3.04). Revision 6: D2RLoader 1.4.x (ESR 3.4).
 */
export const LOADER_VERSION_TAG = 0x4452;
export const SUPPORTED_SAVE_REVISIONS = [5, 6] as const;
export const LATEST_SAVE_REVISION = 6;

/** The version field of a save written with the given extended format revision. */
export function extendedVersion(revision: number): number {
  return LOADER_VERSION_TAG * 0x10000 + revision;
}

/** The extended format revision of a version field; null when the field is not D2RLoader's ("RD" missing). */
export function extendedRevision(version: number): number | null {
  return version >>> 16 === LOADER_VERSION_TAG ? version & 0xffff : null;
}

export function isSupportedRevision(revision: number | null): boolean {
  return revision !== null && (SUPPORTED_SAVE_REVISIONS as readonly number[]).includes(revision);
}

/** "5 and 6", for error messages */
export const SUPPORTED_REVISIONS_TEXT = SUPPORTED_SAVE_REVISIONS.join(' and ');
