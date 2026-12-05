import { describe, expect, it } from 'vitest';
import { createSavedModReader } from './savedStatMods.ts';
import { createSkillLookup } from './stats/skills.ts';
import { TEST_STRINGS, testStatIndex, testTables } from './stats/testContext.mock.ts';

const tables = testTables();
const statIds = new Map([...testStatIndex()].map(([name, stat]) => [name, stat.id]));
const id = (name: string) => statIds.get(name) ?? -1;

function reader() {
  const warnings: string[] = [];
  const read = createSavedModReader(
    {
      statIds,
      expand: { properties: tables.properties, strings: TEST_STRINGS, skills: createSkillLookup(tables, TEST_STRINGS) },
      groups: tables.groups,
    },
    (warning) => warnings.push(warning)
  );
  return { read, warnings };
}

describe('createSavedModReader', () => {
  it('keeps a plain stat with its roll range, param 0', () => {
    const { read, warnings } = reader();
    expect(read({ code: 'str', param: null, min: 1, max: 3 }, 'here')).toEqual({ stats: [[id('strength'), 0, 1, 3]] });
    expect(warnings).toEqual([]);
  });

  it('writes param 0 for the cold min / max damage a save stores without a param (the length keeps it)', () => {
    const { read } = reader();
    const stats = read({ code: 'dmg-cold', param: '50', min: 4, max: 8 }, 'here').stats ?? [];
    expect(stats.filter(([stat]) => stat === id('coldmindam') || stat === id('coldmaxdam')).map(([, param]) => param)).toEqual([0, 0]);
  });

  it('reads the entries of a PickMode 0 property group as their own mods', () => {
    const { read, warnings } = reader();
    expect(read({ code: 'each', param: null, min: 0, max: 0 }, 'here')).toEqual({
      stats: [
        [id('strength'), 0, 3, 3],
        [id('fireresist'), 0, 10, 10],
      ],
    });
    expect(warnings).toEqual([]);
  });

  it('keeps a random group pool as text, with a warning', () => {
    const { read, warnings } = reader();
    expect(read({ code: 'pick-weighted', param: null, min: 0, max: 0 }, 'Runeword9')).toEqual({ text: 'pick-weighted (random pool)' });
    expect(warnings).toEqual(['Runeword9: property group "pick-weighted" rolls a random pool, kept as text']);
  });

  it('gives a mod that is no saved stat its text', () => {
    const { read } = reader();
    expect(read({ code: 'sock', param: null, min: 2, max: 2 }, 'here')).toEqual({ text: 'Socketed (2)' });
  });
});
