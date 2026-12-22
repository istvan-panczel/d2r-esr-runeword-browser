import { describe, expect, it } from 'vitest';
import type { SkillDetail } from '../engine/schema.ts';
import { serializeBundle } from './writeBundle.ts';
import { applySkillInfoPage, cellParagraphs, createNameResolver, expandSkillHeading, parseSkillInfoPage } from './skillInfoPage.ts';

/** A cell as the page writes it since ESR 3.4 (a grid cell, an inner div, a <font> wrapper, hand-wrapped text) */
const cell = (html: string) => `<div class="dg-c" data-label="x"><div>
                    <font face="arial,helvetica" size="-1">${html}
                    </font>
                </div></div>`;
const row = (...cells: string[]) => `<div class="dg-r">${cells.map(cell).join('')}</div>`;
const header = (...cells: string[]) =>
  `<div class="dg-h">${cells.map((text) => `<div class="dg-c"><div>${text}</div></div>`).join('')}</div>`;
const title = (text: string) => `<div class="dg-t" style="text-align: center">
                    <b>${text}</b>
                </div>`;

const PAGE = `<html><body>
  <div class="dg dg-legacy dg-2"><div class="dg-note"><font>Here you can find information about mercenaries and various oskills.<br></font></span></div></div>
  <!-- <div class="dg dg-legacy dg-3"> a commented-out grid opens nothing -->
  <div class="dg dg-legacy dg-3" style="--cols:repeat(3,minmax(0,1fr))">${title('Mercenaries')}${header('Hireling', 'Subtype', 'Skills')}
    <!-- Desert Mercenary -->
    ${row('Desert Mercenary', 'Comb - Nightmare', 'Fanaticism, Fend, Spearstorm, Dance of\n                        Death')}
    ${row('Eastern Sorcerer', 'Lightning', 'Lightning Damage Aura, Conduit, Ancients&#39; Presence')}
    ${row('Eastern Sorcerer', 'Cold', 'Whirlpool')}
  </div>
  <a name="oskills"></a>
  <div class="dg dg-legacy dg-2" style="--cols:repeat(2,minmax(0,1fr))">${title('Oskills')}${header('Skill', 'Description')}
    ${row('Fire/Cold/Lightning/Poison/Magic/Wind Surge', 'A small area of effect instant spell damage\n   skill. Each skill gets synergy bonuses.')}
    ${row('Warm Up', 'A buff that grants 2% attack speed per level.<br>Also regenerates life.')}
    ${row('Delirium', 'Curse Immunity (does <strong>NOT</strong> clear present curses) for 4 seconds.')}
    ${row('Axe Throw', 'A simple axe.')}
    ${row('Empowered Enchant', 'Every variant.')}
    ${row('Made Up Skill', 'Nobody has it.')}
  </div>
</body></html>`;

function detail(id: string, name: string, cls: SkillDetail['cls'] = null, description: string[] = []): SkillDetail {
  return { id, name, cls, page: cls === null ? null : 1, reqLevel: 1, maxLevel: 20, description };
}

const SKILLS = (): SkillDetail[] => [
  detail('Fanaticism', 'Fanaticism', 'pal', ['Increases attack speed']),
  detail('Fend', 'Fend', 'ama'),
  detail('Spearstorm', 'Spearstorm', 'ama'),
  detail('Dance of Death', 'Dance of Death', 'ama'),
  detail('Conduit', 'Conduit', 'sor'),
  detail('Conduit Proc', 'Conduit'),
  {
    ...detail('Whirlpool Hireling', 'Whirlpool'),
    origin: 'mercenary',
    variantOf: 'Whirlpool',
    grantedBy: [{ item: 0, how: 'mercenary', level: 6 }],
  },
  detail('Whirlpool', 'Whirlpool', 'dru'),
  detail('Lightning Damage Aura', 'Lightning Damage Aura', null, ['An aura']),
  detail('Shout of the Ancients', 'Shout of the Ancients', 'bar'),
  ...['Fire', 'Cold', 'Lightning', 'Poison', 'Magic', 'Wind'].map((element) => detail(`${element} Surge`, `${element} Surge`)),
  detail('Warm Up', 'Warm Up'),
  detail('Delerium Change', 'Delirium'),
  detail('Axe Proc', 'Thrown Axe'),
  detail('Empowered Enchant Cold', 'Empowered Enchant'),
  detail('Empowered Enchant Fire', 'Empowered Enchant'),
];

describe('expandSkillHeading', () => {
  it('expands slash groups with the last member’s suffix', () => {
    expect(expandSkillHeading('Fire/Cold/Lightning/Poison/Magic/Wind Surge')).toEqual([
      'Fire Surge',
      'Cold Surge',
      'Lightning Surge',
      'Poison Surge',
      'Magic Surge',
      'Wind Surge',
    ]);
    expect(expandSkillHeading('Fire/Cold/Lightning Damage Aura')).toEqual([
      'Fire Damage Aura',
      'Cold Damage Aura',
      'Lightning Damage Aura',
    ]);
    expect(expandSkillHeading('Fire/Cold/Lightning/Magic/Non-Elemental Spike Nova')).toEqual([
      'Fire Spike Nova',
      'Cold Spike Nova',
      'Lightning Spike Nova',
      'Magic Spike Nova',
      'Non-Elemental Spike Nova',
    ]);
  });

  it('splits comma parts and keeps multi-word members', () => {
    expect(expandSkillHeading('Axe Throw, Fire/Cold/Lightning/Magic Enhanced Axe')).toEqual([
      'Axe Throw',
      'Fire Enhanced Axe',
      'Cold Enhanced Axe',
      'Lightning Enhanced Axe',
      'Magic Enhanced Axe',
    ]);
    expect(expandSkillHeading('Blades of Ice/Claws of Thunder/Fists of Fire Discharge')).toEqual([
      'Blades of Ice Discharge',
      'Claws of Thunder Discharge',
      'Fists of Fire Discharge',
    ]);
    // The first member is as long as the last: one word of the last one is its own prefix
    expect(expandSkillHeading('Dragon Fury/Execute Discharge')).toEqual(['Dragon Fury Discharge', 'Execute Discharge']);
    expect(expandSkillHeading("Death's Web")).toEqual(["Death's Web"]);
  });
});

describe('parseSkillInfoPage', () => {
  it('reads the Oskills and Mercenaries tables, skipping the title and header rows', () => {
    const page = parseSkillInfoPage(PAGE);
    expect(page.warnings).toEqual([]);
    expect(page.mercenaries).toEqual([
      { hireling: 'Desert Mercenary', subtype: 'Comb - Nightmare', skills: ['Fanaticism', 'Fend', 'Spearstorm', 'Dance of Death'] },
      { hireling: 'Eastern Sorcerer', subtype: 'Lightning', skills: ['Lightning Damage Aura', 'Conduit', "Ancients' Presence"] },
      { hireling: 'Eastern Sorcerer', subtype: 'Cold', skills: ['Whirlpool'] },
    ]);
    expect(page.oskills.map((entry) => entry.heading)).toEqual([
      'Fire/Cold/Lightning/Poison/Magic/Wind Surge',
      'Warm Up',
      'Delirium',
      'Axe Throw',
      'Empowered Enchant',
      'Made Up Skill',
    ]);
    expect(page.oskills[0]?.text).toEqual(['A small area of effect instant spell damage skill. Each skill gets synergy bonuses.']);
    expect(page.oskills[0]?.names).toHaveLength(6);
    // <br> breaks paragraphs, tags are stripped
    expect(page.oskills[1]?.text).toEqual(['A buff that grants 2% attack speed per level.', 'Also regenerates life.']);
    expect(page.oskills[2]?.text).toEqual(['Curse Immunity (does NOT clear present curses) for 4 seconds.']);
  });

  it('warns when a table is missing', () => {
    expect(parseSkillInfoPage('<html></html>').warnings).toEqual([
      'skilldetails: skill_information.htm has no "Oskills" table',
      'skilldetails: skill_information.htm has no "Mercenaries" table',
    ]);
  });

  it('normalises cell text', () => {
    expect(cellParagraphs('<font> a&nbsp;b &amp; c<br/>\n  d </font>')).toEqual(['a b & c', 'd']);
  });
});

describe('createNameResolver', () => {
  it('matches names, then skills.txt ids, then aliases; same-name variants all match', () => {
    const resolve = createNameResolver(SKILLS());
    expect(resolve('warm up').map((skill) => skill.id)).toEqual(['Warm Up']);
    expect(resolve('Delerium Change').map((skill) => skill.id)).toEqual(['Delerium Change']);
    expect(resolve('Axe Throw').map((skill) => skill.id)).toEqual(['Axe Proc']);
    expect(resolve('Empowered Enchant').map((skill) => skill.id)).toEqual(['Empowered Enchant Cold', 'Empowered Enchant Fire']);
    expect(resolve('Conduit').map((skill) => skill.id)).toEqual(['Conduit', 'Conduit Proc']);
    expect(resolve('Conduit', true).map((skill) => skill.id)).toEqual(['Conduit']);
    // classFirst keeps item skills when no class skill has the name
    expect(resolve('Lightning Damage Aura', true).map((skill) => skill.id)).toEqual(['Lightning Damage Aura']);
    expect(resolve('Nope')).toEqual([]);
  });
});

describe('applySkillInfoPage', () => {
  const run = () => {
    const skills = SKILLS();
    const result = applySkillInfoPage(skills, parseSkillInfoPage(PAGE), new Set(['Made Up Skill']), [
      { kind: 'mercenary', name: 'Eastern Sorcerer' },
    ]);
    return { skills, result };
  };

  it('attaches the text and the mercenaries, counts and warns on unmatched names', () => {
    const { skills, result } = run();
    const byId = (id: string) => skills.find((skill) => skill.id === id);
    expect(byId('Fire Surge')?.infoPage).toEqual({
      heading: 'Fire/Cold/Lightning/Poison/Magic/Wind Surge',
      text: ['A small area of effect instant spell damage skill. Each skill gets synergy bonuses.'],
    });
    expect(byId('Wind Surge')?.infoPage?.heading).toBe('Fire/Cold/Lightning/Poison/Magic/Wind Surge');
    expect(byId('Empowered Enchant Fire')?.infoPage?.text).toEqual(['Every variant.']);
    expect(byId('Fanaticism')?.mercenaries).toEqual([{ hireling: 'Desert Mercenary', subtype: 'Comb - Nightmare' }]);
    expect(byId('Shout of the Ancients')?.mercenaries).toEqual([{ hireling: 'Eastern Sorcerer', subtype: 'Lightning' }]);
    expect(byId('Conduit')?.mercenaries).toHaveLength(1);
    expect(byId('Conduit Proc')?.mercenaries).toBeUndefined();
    // hireling.txt gives the Eastern Sorcerer the copy: the page's "Whirlpool" lands on it, not on the Druid skill
    expect(byId('Whirlpool Hireling')?.mercenaries).toEqual([{ hireling: 'Eastern Sorcerer', subtype: 'Cold' }]);
    expect(byId('Whirlpool')?.mercenaries).toBeUndefined();
    // the described skills in the page's order: row, then the heading's names; same-name variants in bundle order
    expect(result.order).toEqual([
      'Fire Surge',
      'Cold Surge',
      'Lightning Surge',
      'Poison Surge',
      'Magic Surge',
      'Wind Surge',
      'Warm Up',
      'Delerium Change',
      'Axe Proc',
      'Empowered Enchant Cold',
      'Empowered Enchant Fire',
    ]);
    expect(result.unmatched).toEqual(['Made Up Skill']);
    expect(result.warnings).toEqual([
      'skilldetails: skill_information.htm Oskills "Made Up Skill" names "Made Up Skill": a skills.txt skill not in skilldetails.json',
    ]);
    expect(result.counts).toEqual({
      skillInfoEntries: 6,
      skillInfoNames: 11,
      skillInfoSkills: 11,
      skillInfoOnlyDescription: 11,
      skillInfoMercenaryRows: 3,
      skillInfoMercenarySkills: 8,
      skillInfoMercenaryLinks: 8,
      skillInfoUnmatched: 1,
    });
  });

  it('is deterministic', () => {
    const first = run();
    const second = run();
    expect(serializeBundle(second.skills)).toBe(serializeBundle(first.skills));
    expect(second.result).toEqual(first.result);
  });
});
