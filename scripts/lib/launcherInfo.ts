/**
 * Versions the ESR launcher files carry, read from text and bytes (the CLIs do the git and fs reads):
 * `d2rloader/metadata.json` (mod version, D2RLoader version, game version and build), the save format `mode` of
 * `d2rloader/config/d2rloader.toml`, the plugin version embedded in a plugin DLL, and what the launcher binary itself
 * says (`d2rloader-install/D2RCore.dll`: its version string and the extended save revision it writes; metadata.json's
 * `d2rloader.version` can lag behind it, as in ESR 3.4). Shared by esr-release-diff.ts and esr-update-review.ts.
 */

export const LAUNCHER_METADATA_FILE = 'd2rloader/metadata.json';
export const LAUNCHER_CONFIG_FILE = 'd2rloader/config/d2rloader.toml';
export const LOOT_FILTER_SOURCES_FILE = 'LootFilters/sources.json';
/** The launcher core the installer ships: the real D2RLoader version and the save format live in it. */
export const LOADER_CORE_FILE = 'd2rloader-install/D2RCore.dll';
/** The plugin id the loot filter DLL embeds right before its version string. */
export const LOOT_FILTER_PLUGIN_ID = 'celestialrayone.loot-filter';
/** Matches the loot filter plugin among the files under d2rloader/ (`d2rl-celestialrayone-loot-filter.dll` at 3.2.24). */
const LOOT_FILTER_DLL = /(^|\/)[^/]*loot-filter[^/]*\.dll$/i;

export interface LauncherVersions {
  /** `metadata.modVersion`: the ESR version the app labels its data with */
  modVersion: string | null;
  /** `d2rloader.version` */
  loaderVersion: string | null;
  /** `d2rloader.bins.gameVersion` / `gameBuild`: the retail D2R build the loader targets */
  gameVersion: string | null;
  gameBuild: string | null;
  /** `mode` under `[d2rcore.save_format]` of d2rloader.toml ("extended" at 3.2.24) */
  saveFormatMode: string | null;
  /** Version embedded in the loot filter plugin DLL */
  lootFilterPlugin: string | null;
  /** The `D2RCore v<version>` string of D2RCore.dll ("1.4.2-beta" at ESR 3.4, while metadata.json still said 1.3.1) */
  coreVersion: string | null;
  /** The highest extended save revision D2RCore.dll holds as a `0x445200NN` constant ("5" up to ESR 3.3.04, "6" at 3.4) */
  saveRevision: string | null;
}

export const EMPTY_LAUNCHER_VERSIONS: LauncherVersions = {
  modVersion: null,
  loaderVersion: null,
  gameVersion: null,
  gameBuild: null,
  saveFormatMode: null,
  lootFilterPlugin: null,
  coreVersion: null,
  saveRevision: null,
};

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const asString = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);
const asBuffer = (bytes: Uint8Array): Buffer => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/** The version fields of metadata.json; nulls for a missing or malformed file. */
export function parseLauncherMetadata(
  text: string | null
): Pick<LauncherVersions, 'modVersion' | 'loaderVersion' | 'gameVersion' | 'gameBuild'> {
  let parsed: unknown;
  try {
    parsed = text === null || text.trim() === '' ? null : JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    parsed = null;
  }
  const root = asRecord(parsed);
  const loader = asRecord(root.d2rloader);
  const bins = asRecord(loader.bins);
  return {
    modVersion: asString(asRecord(root.metadata).modVersion),
    loaderVersion: asString(loader.version),
    gameVersion: asString(bins.gameVersion),
    gameBuild: asString(bins.gameBuild) ?? (typeof bins.gameBuild === 'number' ? String(bins.gameBuild) : null),
  };
}

/** `mode = "…"` under `[d2rcore.save_format]` (else the first top-level-looking `mode =` line); null when absent. */
export function parseSaveFormatMode(toml: string | null): string | null {
  if (toml === null) return null;
  let section = '';
  let fallback: string | null = null;
  for (const raw of toml.split(/\r?\n/)) {
    const line = raw.trim();
    const header = /^\[([^\]]+)\]/.exec(line);
    if (header) {
      section = header[1].trim();
      continue;
    }
    const match = /^mode\s*=\s*"([^"]*)"/.exec(line);
    if (!match) continue;
    if (section === 'd2rcore.save_format') return match[1];
    fallback ??= match[1];
  }
  return fallback;
}

/**
 * The version string a D2RLoader plugin DLL stores after its NUL-terminated plugin id (`celestialrayone.loot-filter\0
 * 1.5.3\0`, what `strings` shows as the line after the id). Null when the id or a version-shaped string is missing.
 */
export function readPluginVersion(dll: Uint8Array | null, pluginId = LOOT_FILTER_PLUGIN_ID): string | null {
  if (dll === null) return null;
  const bytes = asBuffer(dll);
  const needle = Buffer.from(`${pluginId}\0`, 'latin1');
  for (let at = bytes.indexOf(needle); at !== -1; at = bytes.indexOf(needle, at + 1)) {
    let start = at + needle.length;
    while (start < bytes.length && bytes[start] === 0) start++;
    let end = start;
    while (end < bytes.length && end - start < 32 && bytes[end] >= 0x20 && bytes[end] < 0x7f) end++;
    const text = bytes.subarray(start, end).toString('latin1');
    if (/^\d+(\.\d+){1,3}$/.test(text)) return text;
  }
  return null;
}

/**
 * The version in the `D2RCore v1.4.2-beta (Release) loaded.` log string of D2RCore.dll ("1.4.2-beta"); null when the
 * string or a version-shaped text after it is missing.
 */
export function readCoreVersion(dll: Uint8Array | null): string | null {
  if (dll === null) return null;
  const bytes = asBuffer(dll);
  const needle = Buffer.from('D2RCore v', 'latin1');
  for (let at = bytes.indexOf(needle); at !== -1; at = bytes.indexOf(needle, at + 1)) {
    const start = at + needle.length;
    let end = start;
    while (end < bytes.length && end - start < 40 && bytes[end] > 0x20 && bytes[end] < 0x7f) end++;
    const text = bytes.subarray(start, end).toString('latin1');
    if (/^\d+(\.\d+){1,3}(-[0-9A-Za-z.]+)?$/.test(text)) return text;
  }
  return null;
}

/** "RD" in the high half of a save's version field: the bytes `NN 00 52 44` of the little-endian `0x445200NN`. */
const SAVE_VERSION_SUFFIX = Buffer.from([0x00, 0x52, 0x44]);

/** True when the 32-bit value starting at `at` is the immediate of a `mov r32`, `cmp eax` or `cmp r32` instruction. */
function isImmediateOperand(bytes: Buffer, at: number): boolean {
  if (at < 1) return false;
  const opcode = bytes[at - 1];
  if (opcode === 0x3d || (opcode >= 0xb8 && opcode <= 0xbf)) return true;
  return at >= 2 && bytes[at - 2] === 0x81 && opcode >= 0xf8;
}

/**
 * The extended save revisions D2RCore.dll compares against or writes: every `0x445200NN` that is the immediate of an
 * x86 `mov r32, imm32` (B8–BF), `cmp eax, imm32` (3D) or `cmp r32, imm32` (81 F8–FF), ascending. The opcode test
 * drops the same four bytes inside unrelated data (both builds hold one such `0x44520081`). The 1.3.1-beta core has
 * `0x44520005` 35 times; the 1.4.2-beta core writes `0x44520006` and still compares with 5.
 */
export function readSaveRevisions(dll: Uint8Array | null): number[] {
  if (dll === null) return [];
  const bytes = asBuffer(dll);
  const found = new Set<number>();
  for (let at = bytes.indexOf(SAVE_VERSION_SUFFIX); at !== -1; at = bytes.indexOf(SAVE_VERSION_SUFFIX, at + 1)) {
    if (at >= 1 && bytes[at - 1] !== 0 && isImmediateOperand(bytes, at - 1)) found.add(bytes[at - 1]);
  }
  return [...found].sort((a, b) => a - b);
}

/** The newest save revision of D2RCore.dll (the one it writes), as text; null when no constant is found. */
export function readSaveRevision(dll: Uint8Array | null): string | null {
  const newest = readSaveRevisions(dll).at(-1);
  return newest === undefined ? null : String(newest);
}

/**
 * True when metadata.json's `d2rloader.version` and the D2RCore.dll version name the same release: the same leading
 * numbers ("1.3.1" and "1.3.1-beta"). Unknown on either side counts as agreeing (nothing to compare).
 */
export function sameLoaderVersion(metadataVersion: string | null, coreVersion: string | null): boolean {
  if (metadataVersion === null || coreVersion === null) return true;
  const numbers = (version: string) => /^\d+(\.\d+)*/.exec(version.trim())?.[0] ?? version.trim();
  return numbers(metadataVersion) === numbers(coreVersion);
}

/** The loot filter plugin DLL among repository paths (`git ls-tree -r --name-only <rev> d2rloader/`), or null. */
export function findLootFilterDll(paths: readonly string[]): string | null {
  return paths.find((path) => path.startsWith('d2rloader/') && LOOT_FILTER_DLL.test(path)) ?? null;
}

export interface VersionChange {
  field: keyof LauncherVersions;
  label: string;
  before: string | null;
  after: string | null;
}

export const LAUNCHER_VERSION_LABELS: Readonly<Record<keyof LauncherVersions, string>> = {
  modVersion: 'metadata.modVersion',
  loaderVersion: 'd2rloader.version',
  gameVersion: 'bins.gameVersion',
  gameBuild: 'bins.gameBuild',
  saveFormatMode: 'save_format mode',
  lootFilterPlugin: 'loot filter plugin',
  coreVersion: 'D2RCore.dll',
  saveRevision: 'save revision',
};

/** Every field, before and after, in display order (changed or not). */
export function compareLauncherVersions(before: LauncherVersions, after: LauncherVersions): (VersionChange & { changed: boolean })[] {
  return (Object.keys(LAUNCHER_VERSION_LABELS) as (keyof LauncherVersions)[]).map((field) => ({
    field,
    label: LAUNCHER_VERSION_LABELS[field],
    before: before[field],
    after: after[field],
    changed: before[field] !== after[field],
  }));
}

/** "metadata.modVersion 3.2.20 → 3.2.24, d2rloader.version 1.3.1, …" (unchanged fields once). */
export function formatLauncherVersions(before: LauncherVersions, after: LauncherVersions): string {
  return compareLauncherVersions(before, after)
    .map(({ label, before: a, after: b, changed }) => `${label} ${changed ? `${a ?? '—'} → ${b ?? '—'}` : (b ?? '—')}`)
    .join(', ');
}
