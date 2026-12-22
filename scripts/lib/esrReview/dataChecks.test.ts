import { describe, expect, it } from 'vitest';
import { EMPTY_LAUNCHER_VERSIONS, type LauncherVersions } from '../launcherInfo.ts';
import {
  craftsCheck,
  cubeFallbackCheck,
  cubeIconsCheck,
  cubeOps,
  cubeOpsCheck,
  iconInputsCheck,
  manifestChecks,
  missingIconsCheck,
  skillIdCheck,
  unknownSourcesCheck,
  unresolvedCubeIcons,
  vanillaArtCheck,
  versionChecks,
} from './dataChecks.ts';
import { findShifts, idShiftChecks, idSpaces } from './idShifts.ts';

const manifest = { esrVersion: '3.2.24', esrTag: '3.2.24', esrCommit: 'b0622767aaaa' };
const launcher = { ...EMPTY_LAUNCHER_VERSIONS, modVersion: '3.2.24', loaderVersion: '1.3.1', gameVersion: '3.3.0', gameBuild: '93847' };
const byId = (checks: { id: string; status: string }[]) => Object.fromEntries(checks.map((check) => [check.id, check.status]));

describe('version checks', () => {
  it('is all ok for an unchanged, tagged clone', () => {
    const checks = versionChecks({
      head: manifest,
      working: manifest,
      cloneCommit: 'b0622767aaaa',
      cloneTag: '3.2.24',
      launcherOld: launcher,
      launcherNew: launcher,
    });
    expect(byId(checks)).toEqual({
      'versions.manifest': 'ok',
      'versions.clone-tag': 'ok',
      'versions.mod-version': 'ok',
      'versions.launcher': 'ok',
    });
  });

  it('flags an untagged clone, a stale modVersion and a loader bump', () => {
    const working = { esrVersion: '3.2.24', esrTag: '3.2.25', esrCommit: 'c0ffee' };
    const checks = versionChecks({
      head: manifest,
      working,
      cloneCommit: 'c0ffee',
      cloneTag: '3.2.25',
      launcherOld: launcher,
      launcherNew: { ...launcher, loaderVersion: '1.4.0' },
    });
    expect(byId(checks)).toMatchObject({
      'versions.manifest': 'finding',
      'versions.mod-version': 'finding',
      'versions.launcher': 'finding',
    });
    const untagged = versionChecks({
      head: manifest,
      working: manifest,
      cloneCommit: 'b0622767aaaa',
      cloneTag: null,
      launcherOld: launcher,
      launcherNew: launcher,
    });
    expect(byId(untagged)['versions.clone-tag']).toBe('finding');
    expect(checks.find((check) => check.status === 'finding')?.summary).toContain('Why it matters:');
  });

  describe('versions.launcher', () => {
    const core: LauncherVersions = { ...launcher, coreVersion: '1.3.1-beta', saveRevision: '5' };
    const launcherCheck = (
      launcherOld: typeof core,
      launcherNew: typeof core,
      supportedSaveRevisions: readonly number[] | null = [5, 6]
    ) => {
      const checks = versionChecks({
        head: manifest,
        working: manifest,
        cloneCommit: 'b0622767aaaa',
        cloneTag: '3.2.24',
        launcherOld,
        launcherNew,
        supportedSaveRevisions,
      });
      const check = checks.find(({ id }) => id === 'versions.launcher');
      if (check === undefined) throw new Error('no versions.launcher check');
      return check;
    };

    it('is ok when the DLL, the save revision and metadata.json agree and did not move', () => {
      const check = launcherCheck(core, core);
      expect(check.status).toBe('ok');
      expect(check.details).toContain('D2RCore.dll: 1.3.1-beta');
      expect(check.details).toContain("save revision 5: read by the app's parsers (5 and 6)");
    });

    it('flags a new D2RCore and save revision although metadata.json did not move, and asks for new saves', () => {
      const check = launcherCheck(core, { ...core, coreVersion: '1.4.2-beta', saveRevision: '6' });
      expect(check.status).toBe('finding');
      expect(check.summary).toContain('Changed: D2RCore.dll, save revision');
      expect(check.summary).toContain('metadata.json says d2rloader.version 1.3.1 but D2RCore.dll is 1.4.2-beta');
      expect(check.summary).toContain('saves written by the new version are needed');
      expect(check.summary).not.toContain('HIGH PRIORITY');
      expect(check.details).toEqual(
        expect.arrayContaining(['d2rloader.version: 1.3.1', 'D2RCore.dll: 1.3.1-beta → 1.4.2-beta', 'save revision: 5 → 6'])
      );
    });

    it('flags metadata.json disagreeing with the DLL even when nothing changed', () => {
      const stale = { ...core, coreVersion: '1.4.2-beta', saveRevision: '6' };
      const check = launcherCheck(stale, stale);
      expect(check.status).toBe('finding');
      expect(check.summary).not.toContain('Changed:');
      expect(check.summary).toContain('metadata.json says d2rloader.version 1.3.1');
    });

    it('puts a save revision the parsers do not list first, as high priority', () => {
      const check = launcherCheck(core, { ...core, saveRevision: '7' });
      expect(check.status).toBe('finding');
      expect(check.summary.startsWith('HIGH PRIORITY: D2RCore.dll writes save revision 7')).toBe(true);
      expect(check.summary).toContain('they read 5 and 6');
      expect(check.summary).toContain('SUPPORTED_SAVE_REVISIONS');
      expect(check.details).toContain("save revision 7: NOT read by the app's parsers (they read 5 and 6)");
    });

    it('does not judge the revision when the parsers list could not be read', () => {
      const check = launcherCheck(core, { ...core, saveRevision: '7' }, null);
      expect(check.summary).toContain('Changed: save revision');
      expect(check.summary).not.toContain('HIGH PRIORITY');
    });

    it('flags a save revision that can no longer be found', () => {
      expect(launcherCheck(core, { ...core, saveRevision: null }).status).toBe('finding');
    });
  });

  it('notices bundles built from another commit than the clone HEAD', () => {
    const checks = versionChecks({
      head: manifest,
      working: manifest,
      cloneCommit: 'deadbeef',
      cloneTag: '3.2.24',
      launcherOld: launcher,
      launcherNew: launcher,
    });
    expect(byId(checks)['versions.manifest']).toBe('finding');
  });
});

describe('manifest checks', () => {
  it('lists changed counts and new warnings', () => {
    const [counts, warnings] = manifestChecks(
      { counts: { a: 1, b: 2 }, warnings: ['bases: old', 'bases: kept'] },
      { counts: { a: 1, b: 3, c: 4 }, warnings: ['bases: kept', 'stash: new'] }
    );
    expect(counts).toMatchObject({ status: 'info', details: ['b: 2 → 3', 'c: (new) → 4'] });
    expect(warnings).toMatchObject({ status: 'finding', details: ['+ stash: new', '- bases: old'] });
    expect(
      manifestChecks({ counts: { a: 1 }, warnings: ['x'] }, { counts: { a: 1 }, warnings: ['x'] }).map((check) => check.status)
    ).toEqual(['ok', 'ok']);
  });
});

describe('skill ids', () => {
  const skills = (id: string) => ({ classes: [{ code: 'ama', tabs: [{ page: 1, skills: [{ id, row: 1, col: 1 }] }] }] });
  const details = (id: string) => ({
    skills: [
      { id, name: id, cls: 'ama' },
      { id: 'Teleport', name: 'Teleport', cls: null },
    ],
  });

  it('reports a removed id with a rename hint from the tree slot', () => {
    const check = skillIdCheck(
      { details: details('Old Arrow'), skills: skills('Old Arrow') },
      { details: details('New Arrow'), skills: skills('New Arrow') }
    );
    expect(check.status).toBe('finding');
    expect(check.details[0]).toBe('- ama/Old Arrow (renamed to ama/New Arrow? same tree slot ama:1:1:1)');
  });

  it('is ok when nothing moved', () => {
    expect(skillIdCheck({ details: details('A'), skills: skills('A') }, { details: details('A'), skills: skills('A') }).status).toBe('ok');
  });
});

describe('unknown sources', () => {
  const doc = (...names: string[]) => ({
    items: names.map((name) => ({ name, item: 'misc', code: name.slice(0, 3), labels: [{ kind: 'unknown', text: '?' }] })),
  });
  it('reports only the new ones as findings', () => {
    expect(unknownSourcesCheck(doc('Ore'), doc('Ore')).status).toBe('ok');
    expect(unknownSourcesCheck(doc('Ore'), doc('Ore', 'Elixir')).details).toEqual(['+ Elixir (misc Eli)']);
    expect(unknownSourcesCheck(doc('Ore'), doc()).status).toBe('info');
  });
});

describe('id shifts', () => {
  it('finds renamed and vanished ids, not appended ones', () => {
    const before = new Map([
      ['0', 'a'],
      ['1', 'b'],
      ['2', 'c'],
    ]);
    const after = new Map([
      ['0', 'a'],
      ['1', 'x'],
      ['3', 'd'],
    ]);
    expect(findShifts(before, after)).toEqual([
      { id: '1', before: 'b', after: 'x' },
      { id: '2', before: 'c', after: null },
    ]);
  });

  it('checks every id space per file', () => {
    const side = (soundTwo: string) =>
      idSpaces({
        lootfilter: { uniques: [{ id: 0, name: 'Cello' }], sounds: ['', 'gong', soundTwo] },
        stashnames: { runewords: [{ id: 1742, key: 'Deadly' }] },
        itemtext: { stats: [{ stat: 'strength' }], magicPrefixes: ['Sturdy'] },
        stash: { stats: [[14, 1000, 0]] },
      });
    const checks = idShiftChecks(side('mid'), side('tink'));
    expect(checks.map((check) => [check.id, check.status])).toEqual([
      ['ids.lootfilter', 'finding'],
      ['ids.stashnames', 'ok'],
      ['ids.itemtext', 'ok'],
      ['ids.stash', 'ok'],
    ]);
    expect(checks[0].details).toEqual(['sounds 2: "mid" → "tink"']);
  });
});

describe('build crafts', () => {
  const enhance = (line: string) => ({
    corruptionOutcomes: [{ slot: 'weapon', roll: 1, lines: [line] }],
    anointmentOutcomes: [{ pool: 'ring', roll: 2, label: 'of X', lines: ['y'] }],
  });
  const crafting = {
    forgings: [{ kind: 'skill', key: 'ama', bySlot: { weapon: ['+1'] } }],
    stacking: [{ kind: 'dstone', material: { code: 'sss' }, bySlot: {} }],
  };

  it('flags a changed outcome at a stored key', () => {
    const check = craftsCheck({ enhance: enhance('+10% ED'), crafting }, { enhance: enhance('+20% ED'), crafting });
    expect(check.status).toBe('finding');
    expect(check.details).toEqual(['~ corruption weapon:1: +10% ED → +20% ED']);
    expect(craftsCheck({ enhance: enhance('a'), crafting }, { enhance: enhance('a'), crafting }).status).toBe('ok');
  });
});

describe('cube', () => {
  const cube = (rows: number) => ({
    families: [
      { id: 'other:x', rowCount: rows },
      { id: 'socket', rowCount: 9 },
    ],
  });
  const counts = (families: number, rows: number) => ({ counts: { cubeFallbackFamilies: families, cubeFallbackRows: rows } });

  it('flags growing fallback families', () => {
    expect(cubeFallbackCheck({ manifest: counts(1, 3), cube: cube(3) }, { manifest: counts(1, 3), cube: cube(3) }).status).toBe('ok');
    const check = cubeFallbackCheck({ manifest: counts(1, 3), cube: cube(3) }, { manifest: counts(1, 5), cube: cube(5) });
    expect(check.status).toBe('finding');
    expect(check.details).toContain('~ other:x: 3 → 5 rows');
  });

  it('flags only new unknown ops', () => {
    const known = [3, 15, 16, 17, 18];
    expect(cubeOps([0, 18, 18, 6])).toEqual(
      new Map([
        [18, 2],
        [6, 1],
      ])
    );
    expect(cubeOpsCheck(cubeOps([18]), cubeOps([18]), known).status).toBe('ok');
    expect(cubeOpsCheck(cubeOps([6]), cubeOps([6, 6]), known)).toMatchObject({ status: 'ok', details: ['op 6: 1 → 2 enabled rows'] });
    expect(cubeOpsCheck(cubeOps([6]), cubeOps([6, 29]), known).status).toBe('finding');
  });
});

describe('icons', () => {
  const side = (icons: Record<string, object>) => ({
    icons: { bases: { hax: {} }, uniques: icons, sets: {} },
    bases: { bases: [{ code: 'hax', name: 'Hand Axe' }] },
    lootfilter: { uniques: [{ name: 'Cello', disabled: true }, { name: 'Ore' }], sets: [] },
  });

  it('flags items that newly have no icon', () => {
    expect(missingIconsCheck(side({ Ore: {} }), side({ Ore: {} })).status).toBe('ok');
    expect(missingIconsCheck(side({ Ore: {} }), side({}))).toMatchObject({ status: 'finding', details: ['unique Ore'] });
  });

  it('needs the vanilla art only on a version change', () => {
    expect(vanillaArtCheck('../d2r-vanilla-art', true, true).status).toBe('ok');
    expect(vanillaArtCheck('../d2r-vanilla-art', false, false).status).toBe('info');
    expect(vanillaArtCheck('../d2r-vanilla-art', false, true).status).toBe('finding');
  });

  it('groups changed icon inputs', () => {
    expect(iconInputsCheck([]).status).toBe('ok');
    const check = iconInputsCheck([
      'Eastern_Sun_Resurrected.mpq/data/hd/items/items.json',
      'Eastern_Sun_Resurrected.mpq/data/hd/global/ui/items/misc/potion/elixir.sprite',
      'Eastern_Sun_Resurrected.mpq/data/hd/global/ui/spells/hireables/hrskillicon.sprite',
    ]);
    expect(check.details).toEqual([
      'hd/items/items.json: 1 files',
      'hd/global/ui/items/ (item sprites): 1 files',
      'hd/global/ui/spells/ (skill icon sheets): 1 files',
    ]);
  });
});

describe('cube icons', () => {
  const icons = { bases: { hax: {} }, quest: {}, items: { r12: {} }, types: { ring: {} }, uniques: { Ore: {} }, sets: {} };
  const cube = (map: Record<string, string>) => ({ icons: map });

  it('resolves each token prefix in its icons.json sections', () => {
    const map = { 'Hand Axe': 'i:hax', 'A Rune': 'i:r12', Ring: 't:ring', Ore: 'u:Ore', 'Any Armor': 't:armo', Sigon: 's:Sigon' };
    expect([...unresolvedCubeIcons(cube(map), icons)]).toEqual([
      ['t:armo', 'Any Armor'],
      ['s:Sigon', 'Sigon'],
    ]);
  });

  it('keys by token, so a new cell naming a type without art is not new', () => {
    const head = { cube: cube({ 'Any Armor': 't:armo' }), icons };
    expect(cubeIconsCheck(head, { cube: cube({ 'Any Armor': 't:armo', 'Any Armor (ethereal)': 't:armo' }), icons }).status).toBe('ok');
  });

  it('flags tokens that newly resolve to nothing', () => {
    const head = { cube: cube({ 'A Rune': 'i:r12' }), icons };
    const working = { cube: cube({ 'A Rune': 'i:r12', 'Hu Rune': 'i:r48' }), icons };
    expect(cubeIconsCheck(head, working)).toMatchObject({ status: 'finding', details: ['+ i:r48 (Hu Rune)'] });
    expect(cubeIconsCheck(working, head)).toMatchObject({ status: 'info', details: ['- i:r48 (Hu Rune)'] });
  });
});
