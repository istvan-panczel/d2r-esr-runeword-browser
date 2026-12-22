/**
 * Walks every real ESR character save with the committed stash.json. Skipped without the saves: copy the .d2s and
 * .d2rl files from "Saved Games/Diablo II Resurrected/mods/Eastern_Sun_Resurrected" into test-fixtures/character/
 * (gitignored, never committed: they are personal saves).
 *
 * The saves directly in test-fixtures/character/ are save format revision 5 (ESR 3.2.10 to 3.3.02). The two under
 * ground-truth/ are one character saved under ESR 3.3.04 (revision 5) and, unchanged, under ESR 3.4 (revision 6):
 * the last block reads both and compares them.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import type { StashBundle } from '../../game-data/engine/schema.ts';
import { createCharacterData } from './characterData.ts';
import { d2rlMatchesSave, parseD2rl } from './d2rl.ts';
import { computeCharacterChecksum, parseCharacter } from './parseCharacter.ts';
import { assessSaveAge } from './saveAge.ts';
import type { CharacterFile, CharacterItem, WeaponSet } from './types.ts';

/** One character saved under each save format revision, with nothing moved in between (counts are facts of the two files) */
const REVISION_SAVES = [
  { dir: 'ground-truth/spintowin-3.3.04', revision: 5, version: 0x44520005, esrVersion: '3.3.04', gameBuild: '', charmBlocks: 0 },
  { dir: 'ground-truth/spintowin-3.4', revision: 6, version: 0x44520006, esrVersion: '3.4', gameBuild: '95041', charmBlocks: 29 },
] as const;
/** The Charm Inventory grid (the charm-inv plugin's charminv.txt in ESR: gridX 8, gridY 8) */
const CHARM_GRID = { width: 8, height: 8 };

const FIXTURE_DIR = resolve(__dirname, '../../../../test-fixtures/character');
const BUNDLE = resolve(__dirname, '../../../../public/game-data/stash.json');

/** The ESR version each save was last written with, read from its .d2rl */
const VERSIONS: Record<string, string> = {
  SpinToWin: '3.3.02',
  Javazon: '3.3.02',
  ZealoProcadin: '3.3.02',
  Dudu: '3.2.24',
  PhysMagicBowazo: '3.2.24',
  Soso: '3.2.24',
  Wawa: '3.2.24',
  cheat: '3.2.24',
  Mefi: '3.2.18',
  Trapsin: '3.2.17',
  EleBowazon: '3.2.10',
};
const NAMES = Object.keys(VERSIONS);
const SAVES = [...NAMES.map((name) => `${name}.d2s`), 'swap/SpinToWin.d2s'];

const readBytes = (path: string) => new Uint8Array(readFileSync(resolve(FIXTURE_DIR, path)));

describe.skipIf(!existsSync(resolve(FIXTURE_DIR, 'SpinToWin.d2s')) || !existsSync(BUNDLE))('ESR character save fixtures', () => {
  const bundle = JSON.parse(readFileSync(BUNDLE, 'utf-8')) as StashBundle;
  const data = createCharacterData(bundle);
  const parsed = new Map<string, CharacterFile>(SAVES.map((save) => [save, parseCharacter(readBytes(save), data)]));
  const character = (save: string): CharacterFile => {
    const found = parsed.get(save);
    if (found === undefined) throw new Error(`no save ${save}`);
    return found;
  };
  const equippedItems = (save: string): CharacterItem[] => character(save).items.player.filter((item) => item.location.kind === 'equipped');
  const weaponIdentity = (set: WeaponSet) =>
    [set.rightHand, set.leftHand].map((item) =>
      item === null ? null : { code: item.code, uniqueId: item.uniqueId, runewordId: item.runewordId, sockets: item.sockets }
    );

  it.each(SAVES)('%s consumes the file exactly and has a valid checksum', (save) => {
    const bytes = readBytes(save);
    const file = character(save);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getUint32(12, true)).toBe(computeCharacterChecksum(bytes));
    expect(file.fileSize).toBe(bytes.length);
    expect(file.incomplete).toBeNull();
    expect(file.sections[0]?.start).toBe(0);
    expect(file.sections.at(-1)?.end).toBe(bytes.length);
    file.sections.forEach((section, i) => {
      if (i > 0) expect(section.start).toBe(file.sections[i - 1]?.end);
    });
    expect(file.skills).toHaveLength(35);
    // Every stored item has a real location
    for (const item of file.items.player) expect(item.location.kind).not.toBe('unknown');
    console.log(
      `${save}: ${file.className} L${String(file.level)} active ${String(file.activeWeapon)}, ${String(file.items.player.length)} items, merc ${String(file.items.merc.length)}`
    );
  });

  it('reads SpinToWin as a level 102 Barbarian with 11 equipped and 30 charm-inventory items', () => {
    const file = character('SpinToWin.d2s');
    expect(file.name).toBe('SpinToWin');
    expect(file.className).toBe('Barbarian');
    expect(file.level).toBe(102);
    expect(file.items.player.filter((item) => item.location.kind === 'equipped')).toHaveLength(11);
    expect(file.items.player.filter((item) => item.location.kind === 'charm')).toHaveLength(30);
    expect(file.items.player.filter((item) => item.storePage === 7)).toHaveLength(30);
    expect(file.items.corpses).toHaveLength(0);
    expect(file.items.golem).toBeNull();
    // hotkeys and hand skills are skills.txt rows
    expect(file.handSkills.left.skillId).toBe(574);
    expect(file.hotkeys[0]?.skillId).toBe(582);
    expect(file.skills[0]?.skillId).toBe(558);
    // socketed children sit under their parent
    expect(equippedItems('SpinToWin.d2s').some((item) => item.socketed.length > 0)).toBe(true);
    expect(
      equippedItems('SpinToWin.d2s')
        .flatMap((item) => item.socketed)
        .every((child) => child.location.kind === 'socketed')
    ).toBe(true);
  });

  it('gives the weapon sets normalised identically for a save with the swap active and one without', () => {
    const normal = character('SpinToWin.d2s');
    const swapped = character('swap/SpinToWin.d2s');
    expect(normal.activeWeapon).toBe(0);
    expect(swapped.activeWeapon).toBe(1);
    for (const index of [0, 1] as const) {
      expect(weaponIdentity(swapped.gear.weaponSets[index]), `set ${String(index + 1)}`).toEqual(
        weaponIdentity(normal.gear.weaponSets[index])
      );
    }
    // Thunder Star (unique row 215, 0fl) is set II; on the swap save the file keeps it in body 4, on the other in 11
    const thunderStar = (file: CharacterFile) => file.items.player.find((item) => item.code === '0fl' && item.uniqueId === 215);
    expect(thunderStar(swapped)?.location).toMatchObject({ kind: 'equipped', slot: 'rightHand', weaponSet: 2, rawBody: 4 });
    expect(thunderStar(normal)?.location).toMatchObject({ kind: 'equipped', slot: 'rightHand', weaponSet: 2, rawBody: 11 });
    // Set I holds the two 0fb swords
    expect(normal.gear.weaponSets[0].rightHand?.code).toBe('0fb');
    expect(normal.gear.weaponSets[0].leftHand?.code).toBe('0fb');
  });

  it('turns the quest item sentinel into no unique on the saves that carry one', () => {
    for (const save of ['PhysMagicBowazo.d2s', 'ZealoProcadin.d2s']) {
      const quest = character(save).items.player.filter((item) => item.code === 'hdm' || item.code === 'hst');
      expect(quest.length, save).toBeGreaterThan(0);
      expect(quest.map((item) => item.uniqueId)).toEqual(quest.map(() => null));
    }
  });

  it.each(NAMES)('%s: .d2rl version and hash match its save', async (name) => {
    const save = readBytes(`${name}.d2s`);
    const sidecar = parseD2rl(readBytes(`${name}.d2rl`));
    expect(sidecar.esrVersion).toBe(VERSIONS[name]);
    expect(await d2rlMatchesSave(sidecar, save)).toBe(true);
    expect(sidecar.d2sSize).toBe(save.length);
    // A sidecar never matches another save
    expect(await d2rlMatchesSave(sidecar, new Uint8Array([1, 2, 3]))).toBe(false);
  });

  it('flags the saves from before ESR 3.3.02 by date, and passes the current ones', () => {
    const bundleDate = '2026-11-08T08:37:34+02:00';
    const status = (name: string) =>
      assessSaveAge({ lastSavedAt: character(`${name}.d2s`).lastSavedAt, sidecarVersion: null, bundleVersion: '3.3.02', bundleDate })
        .status;
    for (const name of NAMES) {
      expect(status(name), name).toBe(VERSIONS[name] === '3.3.02' ? 'saved-after-release' : 'saved-before-release');
    }
  });
});

describe.each(REVISION_SAVES)('SpinToWin saved under save format revision $revision (ESR $esrVersion)', (fixture) => {
  const file = `${fixture.dir}/SpinToWin.d2s`;
  describe.skipIf(!existsSync(resolve(FIXTURE_DIR, file)) || !existsSync(BUNDLE))(file, () => {
    const data = createCharacterData(JSON.parse(readFileSync(BUNDLE, 'utf-8')) as StashBundle);
    const bytes = readBytes(file);
    const character = parseCharacter(bytes, data);
    const withSocketed = character.items.player.flatMap((item) => [item, ...item.socketed]);
    const charms = character.items.player.filter((item) => item.location.kind === 'charm');

    it('consumes the file exactly, with a valid checksum and the revision in the header and on every item', () => {
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      expect(view.getUint32(12, true)).toBe(computeCharacterChecksum(bytes));
      expect(character.version).toBe(fixture.version);
      expect(character.fileSize).toBe(bytes.length);
      expect(character.incomplete).toBeNull();
      expect(character.sections[0]?.start).toBe(0);
      expect(character.sections.at(-1)?.end).toBe(bytes.length);
      character.sections.forEach((section, i) => {
        if (i > 0) expect(section.start).toBe(character.sections[i - 1]?.end);
      });
      expect(character.skills).toHaveLength(35);
      expect(character.items.player).toHaveLength(82);
      expect(withSocketed).toHaveLength(157);
      expect(new Set(withSocketed.map((item) => item.revision))).toEqual(new Set([fixture.revision]));
      for (const item of character.items.player) expect(item.location.kind).not.toBe('unknown');
    });

    it('has the 32-byte block on exactly the Charm Inventory items of a revision 6 save, the same bytes on each', () => {
      expect(charms).toHaveLength(29);
      expect(charms.every((item) => item.storePage === 7 && item.mode === 0)).toBe(true);
      const blocks = withSocketed.filter((item) => item.pageIdentity !== null);
      expect(blocks).toHaveLength(fixture.charmBlocks);
      expect(blocks.filter((item) => item.location.kind !== 'charm')).toEqual([]);
      expect(new Set(blocks.map((item) => item.pageIdentity)).size).toBe(fixture.charmBlocks === 0 ? 0 : 1);
      for (const item of blocks) expect(item.pageIdentity).toMatch(/^[0-9a-f]{64}$/);
    });

    it('places the Charm Inventory items inside the 8 x 8 grid without overlaps, using its last column and row', () => {
      const cells = new Set<string>();
      for (const item of charms) {
        const where = `${item.code} at ${String(item.x)},${String(item.y)}`;
        expect(item.width, where).not.toBeNull();
        const width = item.width ?? 1;
        const height = item.height ?? 1;
        expect(item.x + width, where).toBeLessThanOrEqual(CHARM_GRID.width);
        expect(item.y + height, where).toBeLessThanOrEqual(CHARM_GRID.height);
        for (let dx = 0; dx < width; dx++) {
          for (let dy = 0; dy < height; dy++) {
            const cell = `${String(item.x + dx)},${String(item.y + dy)}`;
            expect(cells.has(cell), `${where} overlaps`).toBe(false);
            cells.add(cell);
          }
        }
      }
      expect(Math.max(...charms.map((item) => item.x + (item.width ?? 1)))).toBe(CHARM_GRID.width);
      expect(Math.max(...charms.map((item) => item.y + (item.height ?? 1)))).toBe(CHARM_GRID.height);
    });

    it('reads socketed items under their parent, never with a block of their own', () => {
      const parents = character.items.player.filter((item) => item.socketed.length > 0);
      expect(parents).toHaveLength(18);
      expect(parents.reduce((sum, item) => sum + item.socketed.length, 0)).toBe(75);
      for (const parent of parents) {
        expect(parent.socketed.length, parent.code).toBeLessThanOrEqual(parent.sockets ?? 0);
        for (const child of parent.socketed) expect([child.mode, child.location.kind, child.pageIdentity]).toEqual([6, 'socketed', null]);
      }
    });

    it('has a format 2 sidecar naming the ESR version, matching this save and no other', async () => {
      const sidecar = parseD2rl(readBytes(`${fixture.dir}/SpinToWin.d2rl`));
      expect(sidecar).toMatchObject({ formatVersion: 2, esrVersion: fixture.esrVersion, gameBuild: fixture.gameBuild });
      expect(sidecar.d2sSize).toBe(bytes.length);
      expect(sidecar.d2sChecksum).toBe(character.checksum);
      expect(sidecar.lastSavedAt).toBe(character.lastSavedAt);
      expect(await d2rlMatchesSave(sidecar, bytes)).toBe(true);
      const other = REVISION_SAVES.find((entry) => entry.dir !== fixture.dir);
      const otherFile = resolve(FIXTURE_DIR, `${other?.dir ?? ''}/SpinToWin.d2s`);
      if (existsSync(otherFile)) expect(await d2rlMatchesSave(sidecar, new Uint8Array(readFileSync(otherFile)))).toBe(false);
    });
  });
});

describe.skipIf(REVISION_SAVES.some((fixture) => !existsSync(resolve(FIXTURE_DIR, fixture.dir, 'SpinToWin.d2s'))) || !existsSync(BUNDLE))(
  'SpinToWin: the revision 5 and the revision 6 save hold the same character',
  () => {
    const data = createCharacterData(JSON.parse(readFileSync(BUNDLE, 'utf-8')) as StashBundle);
    const [older, newer] = REVISION_SAVES.map((fixture) => parseCharacter(readBytes(`${fixture.dir}/SpinToWin.d2s`), data));
    if (older === undefined || newer === undefined) throw new Error('two saves expected');
    /** An item without what the revision changes: its place in the file, the revision and the revision 6 block */
    const content = (item: CharacterItem): unknown => ({
      ...item,
      bitOffset: 0,
      revision: 0,
      pageIdentity: null,
      socketed: item.socketed.map(content),
    });

    it('decodes every item to the same fields: stats, affixes, rare names, unique / set / runeword ids, sockets, positions', () => {
      expect(newer.items.player.map(content)).toEqual(older.items.player.map(content));
      expect(newer.items.merc.map(content)).toEqual(older.items.merc.map(content));
      // … and the comparison is not empty-handed
      const all = newer.items.player.flatMap((item) => [item, ...item.socketed]);
      const count = (test: (item: CharacterItem) => boolean) => all.filter(test).length;
      expect(count((item) => item.stats.length > 0)).toBeGreaterThan(50);
      expect(count((item) => item.quality === 'unique' && item.uniqueId !== null)).toBeGreaterThan(5);
      expect(count((item) => item.quality === 'rare' && item.rareNameIds !== null)).toBeGreaterThan(0);
      expect(count((item) => item.quality === 'magic' && item.prefixIds.length === 1)).toBeGreaterThan(0);
      expect(count((item) => item.runewordId !== null)).toBeGreaterThan(0);
    });

    it('reads the same header, skills, attributes (the saved ascendancy stats included) and quest progress', () => {
      const facts = (file: CharacterFile) => ({
        name: file.name,
        classId: file.classId,
        level: file.level,
        activeWeapon: file.activeWeapon,
        status: file.status,
        progression: file.progression,
        gameVersion: file.gameVersion,
        hotkeys: file.hotkeys,
        handSkills: file.handSkills,
        mercenary: file.mercenary,
        skills: file.skills,
        attributes: file.attributes,
        progress: file.progress,
        quests: file.quests,
        summons: file.summons,
        gear: Object.keys(file.gear),
      });
      expect(facts(newer)).toEqual(facts(older));
      expect(newer.attributes.map((stat) => stat.id).filter((id) => id >= 1064 && id <= 1067)).toEqual([1064, 1065, 1066, 1067]);
      expect(newer.lastSavedAt).toBeGreaterThan(older.lastSavedAt);
      // The sections before the items have the same sizes; the item list grew by the blocks and the extra bits
      const size = (file: CharacterFile, name: string) => {
        const section = file.sections.find((entry) => entry.name === name);
        return section === undefined ? -1 : section.end - section.start;
      };
      for (const name of ['header', 'quests', 'waypoints', 'npc', 'attributes', 'skills'])
        expect(size(newer, name), name).toBe(size(older, name));
      expect(size(newer, 'player-items') - size(older, 'player-items')).toBeGreaterThanOrEqual(29 * 32);
    });
  }
);
