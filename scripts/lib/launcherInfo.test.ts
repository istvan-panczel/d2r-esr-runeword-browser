import { describe, expect, it } from 'vitest';
import {
  EMPTY_LAUNCHER_VERSIONS,
  findLootFilterDll,
  formatLauncherVersions,
  parseLauncherMetadata,
  parseSaveFormatMode,
  readCoreVersion,
  readPluginVersion,
  readSaveRevision,
  readSaveRevisions,
  sameLoaderVersion,
} from './launcherInfo.ts';

/** `0x445200NN` little-endian after the given opcode bytes, as an x86 instruction holds it. */
const saveConstant = (revision: number, ...opcode: number[]) => Buffer.from([...opcode, revision, 0x00, 0x52, 0x44]);

describe('launcherInfo', () => {
  it('reads the versions of metadata.json', () => {
    const text =
      '﻿' +
      JSON.stringify({
        metadata: { modVersion: '3.2.24' },
        d2rloader: { version: '1.3.1', bins: { gameVersion: '3.3.0', gameBuild: '93847' } },
      });
    expect(parseLauncherMetadata(text)).toEqual({ modVersion: '3.2.24', loaderVersion: '1.3.1', gameVersion: '3.3.0', gameBuild: '93847' });
    expect(parseLauncherMetadata('{ broken')).toEqual({ modVersion: null, loaderVersion: null, gameVersion: null, gameBuild: null });
    expect(parseLauncherMetadata(null).modVersion).toBeNull();
  });

  it('reads the save format mode of its section', () => {
    const toml = '[d2rcore]\nmodels = false\nmode = "other"\n\n[d2rcore.save_format]\n# comment\nmode = "extended"\n';
    expect(parseSaveFormatMode(toml)).toBe('extended');
    expect(parseSaveFormatMode('mode = "x"\n')).toBe('x');
    expect(parseSaveFormatMode('models = false\n')).toBeNull();
  });

  it('reads the plugin version after the NUL-terminated plugin id', () => {
    const bytes = Buffer.concat([
      Buffer.from('MZ\0\0# celestialrayone.loot-filter\n'),
      Buffer.from('celestialrayone.loot-filter\0'),
      Buffer.from('1.5.3\0\0\0'),
    ]);
    expect(readPluginVersion(bytes)).toBe('1.5.3');
    expect(readPluginVersion(Buffer.from('celestialrayone.loot-filter\0\0\0not a version\0'))).toBeNull();
    expect(readPluginVersion(null)).toBeNull();
  });

  it('reads the D2RCore version of its log string', () => {
    const dll = Buffer.concat([Buffer.from('MZ\0D2RCore vNext\0'), Buffer.from('D2RCore v1.4.2-beta (Release) loaded.\0')]);
    expect(readCoreVersion(dll)).toBe('1.4.2-beta');
    expect(readCoreVersion(Buffer.from('D2RCore v1.3.1\0'))).toBe('1.3.1');
    expect(readCoreVersion(Buffer.from('D2RCore version unknown\0'))).toBeNull();
    expect(readCoreVersion(null)).toBeNull();
  });

  it('reads the save revisions D2RCore compares with and writes, the newest as the one it writes', () => {
    // the 1.3.1-beta shape: cmp ecx / cmp eax / mov ecx with revision 5
    const old = Buffer.concat([
      Buffer.from('MZ\0\0'),
      saveConstant(5, 0x81, 0xf9),
      Buffer.from([0x90, 0x90]),
      saveConstant(5, 0x3d),
      saveConstant(5, 0xb9),
    ]);
    expect(readSaveRevisions(old)).toEqual([5]);
    expect(readSaveRevision(old)).toBe('5');
    // the 1.4.2-beta shape: still compares with 5, writes 6
    const next = Buffer.concat([
      Buffer.from('MZ\0\0'),
      saveConstant(5, 0x3d),
      Buffer.from([0x01]),
      saveConstant(6, 0xb8),
      saveConstant(6, 0xb9),
    ]);
    expect(readSaveRevisions(next)).toEqual([5, 6]);
    expect(readSaveRevision(next)).toBe('6');
  });

  it('ignores the same bytes inside data and a zero revision', () => {
    // both real builds hold `D2 D8 81 00 52 44`: no immediate of a mov or cmp
    const data = Buffer.concat([saveConstant(0x81, 0xd2, 0xd8), saveConstant(0, 0xb8), Buffer.from([0x00, 0x52, 0x44])]);
    expect(readSaveRevisions(data)).toEqual([]);
    expect(readSaveRevision(data)).toBeNull();
    expect(readSaveRevision(null)).toBeNull();
    // `81` needs a cmp r32 ModRM byte (F8–FF) after it
    expect(readSaveRevisions(saveConstant(7, 0x81, 0x40))).toEqual([]);
    expect(readSaveRevisions(saveConstant(7, 0x81, 0xfa))).toEqual([7]);
  });

  it('compares the metadata.json loader version with the DLL by their numbers', () => {
    expect(sameLoaderVersion('1.3.1', '1.3.1-beta')).toBe(true);
    expect(sameLoaderVersion('1.3.1', '1.4.2-beta')).toBe(false);
    expect(sameLoaderVersion(null, '1.4.2-beta')).toBe(true);
    expect(sameLoaderVersion('1.3.1', null)).toBe(true);
  });

  it('finds the loot filter DLL under d2rloader/', () => {
    expect(findLootFilterDll(['d2rloader/plugins/a.dll', 'd2rloader/plugins/d2rl-celestialrayone-loot-filter.dll'])).toBe(
      'd2rloader/plugins/d2rl-celestialrayone-loot-filter.dll'
    );
    expect(findLootFilterDll(['other/loot-filter.dll'])).toBeNull();
  });

  it('formats changed fields as before → after', () => {
    const before = { ...EMPTY_LAUNCHER_VERSIONS, modVersion: '3.2.20', loaderVersion: '1.3.1' };
    expect(formatLauncherVersions(before, { ...before, modVersion: '3.2.24' })).toBe(
      'metadata.modVersion 3.2.20 → 3.2.24, d2rloader.version 1.3.1, bins.gameVersion —, bins.gameBuild —, save_format mode —, loot filter plugin —, D2RCore.dll —, save revision —'
    );
    expect(formatLauncherVersions(before, { ...before, coreVersion: '1.4.2-beta', saveRevision: '6' })).toContain(
      'D2RCore.dll — → 1.4.2-beta, save revision — → 6'
    );
  });
});
