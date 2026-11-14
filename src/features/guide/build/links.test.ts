import { describe, expect, it } from 'vitest';
import { resolveLink } from './links.ts';
import { createGuideContext } from './context.ts';
import { fixtureContext, fixtureGameData } from './testContext.mock.ts';

describe('resolveLink', () => {
  const ctx = fixtureContext();

  it.each([
    ['rw:Enigma', 'app', '/runewords?name=Enigma'],
    ['gw:Some%20Gemword', 'app', '/gemwords?name=Some%20Gemword'],
    ['unique:Annihilus', 'app', '/uniques?name=Annihilus'],
    ["unique:Artemis'%20Wrath", 'app', "/uniques?name=Artemis'%20Wrath"],
    ['mythical:Frostmourne', 'app', '/mythicals?name=Frostmourne'],
    ['socketable:El%20Rune', 'app', '/socketables?name=El%20Rune'],
    ['gw:A%26B', 'app', '/gemwords?name=A%26B'],
    ['base:crs', 'app', '/bases?search=%22Crystal%20Sword%22'],
    ['type:swor', 'app', '/item-types?type=swor'],
    ['bestbase:Enigma', 'app', '/best-base?rw=Enigma'],
    ['affixes:base=7cr&ilvl=85', 'app', '/affixes?base=7cr&ilvl=85'],
    ['page:/bases', 'app', '/bases'],
    ['https://example.com/x', 'external', 'https://example.com/x'],
    [
      'docs:Eastern%20Sun%20Resurrected%20Cube%20Recipes.html#special',
      'external',
      'https://easternsunresurrected.com/Eastern%20Sun%20Resurrected%20Cube%20Recipes.html#special',
    ],
  ])('%s', (url, kind, href) => {
    expect(resolveLink(url, ctx)).toEqual({ kind, href });
  });

  it('rejects unique, mythical and socketable names missing from sources.json, case-insensitively', () => {
    expect(resolveLink('unique:annihilus', ctx)).toEqual({ kind: 'app', href: '/uniques?name=annihilus' });
    expect(resolveLink('unique:Nope', ctx)).toEqual({
      error: 'unknown unique item "Nope" (unique:, checked against sources.json and the ESR item tables)',
    });
    expect(resolveLink('mythical:Nope', ctx)).toHaveProperty('error');
    expect(resolveLink('socketable:Annihilus', ctx)).toEqual({
      error: 'unknown socketable (gem, rune or crystal) "Annihilus" (socketable:, checked against sources.json and the ESR item tables)',
    });
    expect(resolveLink('unique:El%20Rune', ctx)).toHaveProperty('error');
    expect(resolveLink('gw:Anything', ctx)).toEqual({ kind: 'app', href: '/gemwords?name=Anything' });
  });

  it('tells uniques, mythicals and socketables apart with the ESR tables', () => {
    const targets = (name: string) =>
      (['unique', 'mythical', 'socketable'] as const).filter((scheme) => !('error' in resolveLink(`${scheme}:${name}`, ctx)));
    expect(targets('Frostmourne')).toEqual(['mythical']);
    expect(targets('Pelta Lunata')).toEqual(['unique']);
    expect(targets('Zod Rune')).toEqual(['socketable']);
    expect(targets('Anvil Stone')).toEqual([]);
    // Without the clone the kinds cannot be told apart
    const lenient = fixtureContext({ esr: null });
    expect(resolveLink('unique:Frostmourne', lenient)).toHaveProperty('kind', 'app');
    expect(resolveLink('socketable:Anvil Stone', lenient)).toHaveProperty('kind', 'app');
  });

  it('rejects unknown runewords, bases, types and schemes', () => {
    expect(resolveLink('rw:Enigmaa', ctx)).toEqual({ error: 'unknown runeword "Enigmaa" (rw:)' });
    expect(resolveLink('base:zzz', ctx)).toHaveProperty('error');
    expect(resolveLink('type:zzz', ctx)).toHaveProperty('error');
    expect(resolveLink('ftp:x', ctx)).toHaveProperty('error');
    expect(resolveLink('relative/path', ctx)).toHaveProperty('error');
    expect(resolveLink('page:game-data', ctx)).toHaveProperty('error');
    expect(resolveLink('page:/builds', ctx)).toHaveProperty('error');
    expect(resolveLink('page:/bases?search=x', ctx)).toEqual({ kind: 'app', href: '/bases?search=x' });
  });

  it('checks the kind of a page:/modifiers link against modifiers.json', () => {
    expect(resolveLink('page:/modifiers?kind=deadly-strike', ctx)).toEqual({ kind: 'app', href: '/modifiers?kind=deadly-strike' });
    expect(resolveLink('page:/modifiers', ctx)).toEqual({ kind: 'app', href: '/modifiers' });
    expect(resolveLink('page:/modifiers?kind=deadly-strik', ctx)).toEqual({
      error:
        'page: link "/modifiers?kind=deadly-strik": unknown modifier kind "deadly-strik" (a kind key of public/game-data/modifiers.json)',
    });
  });

  it('resolves dropfinder: to the plain Drop Finder page for any sources.json item, without the name in the URL', () => {
    const external = { kind: 'external', href: 'https://easternsunresurrected.com/drop-finder.html' };
    expect(resolveLink('dropfinder:Annihilus', ctx)).toEqual(external);
    expect(resolveLink('dropfinder:Worldstone%20Shard', ctx)).toEqual(external);
    expect(resolveLink('dropfinder:Anvil%20Stone', ctx)).toEqual(external);
    expect(resolveLink('dropfinder:artemis’%20wrath', ctx)).toEqual(external);
    // Without the clone it still checks sources.json
    expect(resolveLink('dropfinder:Zod%20Rune', fixtureContext({ esr: null }))).toEqual(external);
    // A plain link to the page stays a plain external link
    expect(resolveLink('https://easternsunresurrected.com/drop-finder.html', ctx)).toEqual(external);
  });

  it('resolves skill: to the skilldetails.json id (an id, or a name one skill carries)', () => {
    expect(resolveLink('skill:Teleport', ctx)).toEqual({ kind: 'skill', href: 'Teleport' });
    expect(resolveLink('skill:teleport', ctx)).toEqual({ kind: 'skill', href: 'Teleport' });
    expect(resolveLink('skill:Bind%20Monster', ctx)).toEqual({ kind: 'skill', href: 'Bind Demon' });
    expect(resolveLink('skill:Lower%20Resist%20Aura', ctx)).toEqual({ kind: 'skill', href: 'Lower Resist Aura' });
    // An id that is also a shared name: the id, with a warning unless written as an id
    expect(resolveLink('skill:Lower%20Resist', ctx)).toMatchObject({
      kind: 'skill',
      href: 'Lower Resist',
      warning: expect.stringContaining('skill:id:Lower Resist') as unknown,
    });
    expect(resolveLink('skill:id:Lower%20Resist', ctx)).toEqual({ kind: 'skill', href: 'Lower Resist' });
  });

  it('rejects skill: targets that name no skill or several', () => {
    expect(resolveLink('skill:Telport', ctx)).toEqual({ error: 'skill: "Telport" is no skill id or name of skilldetails.json' });
    const twoNames = createGuideContext({
      glossary: [],
      esr: null,
      docs: null,
      gameData: {
        ...fixtureGameData(),
        skills: [
          { id: 'A', name: 'Same' },
          { id: 'B', name: 'Same' },
        ],
      },
    });
    expect(resolveLink('skill:Same', twoNames)).toEqual({ error: 'skill: "Same" is the name of several skills (A, B); use skill:id:<id>' });
  });

  it('rejects dropfinder: names missing from sources.json', () => {
    expect(resolveLink('dropfinder:Anihilus', ctx)).toEqual({
      error: 'unknown item "Anihilus" (dropfinder:, checked against sources.json: uniques, set items and misc items)',
    });
    expect(resolveLink('dropfinder:%20', ctx)).toHaveProperty('error');
  });

  it('warns about docs files or anchors missing from the clone, and skips the check without one', () => {
    expect(resolveLink('docs:gems.htm#x', ctx)).toMatchObject({ warning: 'docs: file "gems.htm" not found in the ESR clone\'s docs/' });
    expect(resolveLink('docs:Eastern%20Sun%20Resurrected%20Cube%20Recipes.html#nope', ctx)).toHaveProperty('warning');
    expect(resolveLink('docs:gems.htm#x', fixtureContext({ docs: null }))).toEqual({
      kind: 'external',
      href: 'https://easternsunresurrected.com/gems.htm#x',
    });
  });
});
