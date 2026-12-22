import { describe, expect, it } from 'vitest';
import {
  applyWording,
  carryOver,
  changesErrors,
  changesSkeleton,
  diffLines,
  diffSection,
  lineTemplate,
  matchThings,
  mergeLevelTexts,
  mergeWordingNotes,
  numberPairs,
  procSkill,
  similarity,
  statKey,
  substitutionCandidates,
  type ChangeEntry,
  type ChangeRules,
  type ChangesFile,
  type Thing,
} from './esrChanges.ts';

const NO_RULES: ChangeRules = { wording: [], groups: [], scaled: [] };
const WORDING = [{ id: 'physical-resist', from: 'Physical Damage Resist', to: 'Physical Resist' }];

function thing(key: string, lines: string[], extra: Partial<Thing> = {}): Thing {
  return { key, name: key, sub: 'Base', parts: [{ label: '', lines }], ...extra };
}

describe('line keys', () => {
  it('replaces numbers in a template', () => {
    expect(lineTemplate('+(25 to 50)% Deadly Strike')).toBe('+(# to #)% Deadly Strike');
    expect(lineTemplate('Adds 1.5-20 Fire Damage')).toBe('Adds #-# Fire Damage');
  });

  it('gives a rolled, a fixed and a per-level line of one stat the same stat key', () => {
    const key = statKey('+(25 to 50)% Deadly Strike');
    expect(statKey('+50% Deadly Strike')).toBe(key);
    expect(statKey('+0.75% Deadly Strike (Based on Character Level)')).toBe(key);
    expect(statKey('+50% Deadly Strike Damage')).not.toBe(key);
  });

  it('reads the skill of a proc line', () => {
    expect(procSkill('5% Chance to Cast Level 15 Orb of Winter on Ranged Attack')).toBe('Orb of Winter');
    expect(procSkill('25% Chance to Cast Level 20 Fire Surge when you Kill an Enemy')).toBe('Fire Surge');
    expect(procSkill('+10 to Strength')).toBeNull();
  });

  it('rates shared words', () => {
    expect(
      similarity(
        'You can forge your weapon and armor an additional time.',
        'You can forge your weapon and armor an additional time. Extra.'
      )
    ).toBeGreaterThan(0.8);
    expect(similarity('Adds fire damage', 'Slows the target')).toBe(0);
  });
});

describe('diffLines', () => {
  it('ignores order and equal lines', () => {
    expect(diffLines(['+10 to Life', '+5 to Mana'], ['+5 to Mana', '+10 to Life']).lines).toEqual([]);
  });

  it('pairs a changed value, and reports added and removed lines', () => {
    const { lines } = diffLines(['+10 to Life', 'Cannot be Frozen'], ['+20 to Life', '+5% Faster Cast Rate']);
    expect(lines).toEqual([
      { kind: 'changed', old: '+10 to Life', new: '+20 to Life' },
      { kind: 'added', text: '+5% Faster Cast Rate' },
      { kind: 'removed', text: 'Cannot be Frozen' },
    ]);
  });

  it('pairs a stat that changed its roll shape, and a proc that changed its trigger', () => {
    const { lines } = diffLines(
      ['+(25 to 50)% Deadly Strike', '2% Chance to Cast Level 40 Holy Rain on Striking'],
      ['10% Chance to Cast Level 40 Holy Rain on Ranged Attack', '+1% Deadly Strike (Based on Character Level)']
    );
    expect(lines).toEqual([
      {
        kind: 'changed',
        old: '2% Chance to Cast Level 40 Holy Rain on Striking',
        new: '10% Chance to Cast Level 40 Holy Rain on Ranged Attack',
      },
      { kind: 'changed', old: '+(25 to 50)% Deadly Strike', new: '+1% Deadly Strike (Based on Character Level)' },
    ]);
  });

  it('pairs structured lines by their head and long sentences by shared words', () => {
    expect(diffLines(['Mythical Impaler: Emerald + Skull'], ['Mythical Impaler: Emerald + Topaz']).lines).toEqual([
      { kind: 'changed', old: 'Mythical Impaler: Emerald + Skull', new: 'Mythical Impaler: Emerald + Topaz' },
    ]);
    const old = 'You can create runewords in magic items and socket them as normal items';
    const next = 'You can create runewords in magic items that only have one affix and socket them as normal items';
    expect(diffLines([old], [next]).lines).toEqual([{ kind: 'changed', old, new: next }]);
  });

  it('keeps duplicate lines apart', () => {
    expect(diffLines(['All Resists +25'], ['All Resists +25', 'All Resists +25']).lines).toEqual([
      { kind: 'added', text: 'All Resists +25' },
    ]);
  });

  it('treats a line that differs only by a wording rule as unchanged, and counts it', () => {
    const diff = diffLines(['Physical Damage Resist: +20%', '+5 to Life'], ['Physical Resist: +20%', '+5 to Life'], WORDING);
    expect(diff.lines).toEqual([]);
    expect(diff.reworded).toEqual({ 'physical-resist': 1 });
    expect(applyWording('-5% to Enemy Physical Damage Resist', WORDING)).toBe('-5% to Enemy Physical Resist');
  });

  it('still reports a value change on a reworded line, with the old text as it was', () => {
    expect(diffLines(['Physical Damage Resist: +20%'], ['Physical Resist: +10%'], WORDING).lines).toEqual([
      { kind: 'changed', old: 'Physical Damage Resist: +20%', new: 'Physical Resist: +10%' },
    ]);
  });
});

describe('mergeLevelTexts', () => {
  it('joins the differing part and keeps the shared text once', () => {
    expect(mergeLevelTexts(['Fire Damage: 10-20', 'Fire Damage: 55-70', 'Fire Damage: 105-120'])).toBe(
      'Fire Damage: 10-20 | 55-70 | 105-120'
    );
    expect(mergeLevelTexts(['Radius: 3.3 yards', 'Radius: 4.7 yards'])).toBe('Radius: 3.3 | 4.7 yards');
  });

  it('does not cut inside a number', () => {
    expect(mergeLevelTexts(['Damage: +10%', 'Damage: +100%', 'Damage: +200%'])).toBe('Damage: +10 | +100 | +200%');
    expect(mergeLevelTexts(['Lightning Damage: 1-10', 'Lightning Damage: 1-120'])).toBe('Lightning Damage: 1-10 | 1-120');
  });

  it('returns an unchanging line once', () => {
    expect(mergeLevelTexts(['Absorbs 100%', 'Absorbs 100%'])).toBe('Absorbs 100%');
    expect(mergeLevelTexts([])).toBe('');
  });
});

describe('matchThings', () => {
  it('pairs by key and reports the rest', () => {
    const match = matchThings([thing('a', []), thing('b', [])], [thing('b', []), thing('c', [])]);
    expect(match.pairs.map((pair) => pair.old.key)).toEqual(['b']);
    expect(match.added.map((item) => item.key)).toEqual(['c']);
    expect(match.removed.map((item) => item.key)).toEqual(['a']);
  });

  it('reports a rename when exactly one old and one new thing share the rename key', () => {
    const match = matchThings(
      [thing('Master of Puppets|nsy', [], { name: 'Master of Puppets', renameKey: 'nsy' })],
      [thing('The Crimson Toll|nsy', [], { name: 'The Crimson Toll', renameKey: 'nsy' })]
    );
    expect(match.pairs).toHaveLength(1);
    expect(match.pairs[0].renamed).toBe(true);
    expect(match.added).toEqual([]);
  });

  it('does not guess when the rename key is ambiguous', () => {
    const old = [thing('A|rin', [], { name: 'A', renameKey: 'rin' }), thing('B|rin', [], { name: 'B', renameKey: 'rin' })];
    const next = [thing('C|rin', [], { name: 'C', renameKey: 'rin' }), thing('D|rin', [], { name: 'D', renameKey: 'rin' })];
    const match = matchThings(old, next);
    expect(match.pairs).toEqual([]);
    expect(match.added).toHaveLength(2);
    expect(match.removed).toHaveLength(2);
  });

  it('sees a change of letter case as a rename', () => {
    const match = matchThings(
      [thing('hand of Justice|x', [], { name: 'hand of Justice' })],
      [thing('Hand of Justice|y', [], { name: 'Hand of Justice' })]
    );
    expect(match.pairs[0].renamed).toBe(true);
  });

  it('pairs same-name leftovers in order when the name has as many on both sides', () => {
    const match = matchThings(
      [thing('Rain|armor', [], { name: 'Rain' }), thing('Rain|helm', [], { name: 'Rain' })],
      [thing('Rain|body armor', [], { name: 'Rain' }), thing('Rain|circlet', [], { name: 'Rain' })]
    );
    expect(match.pairs.map((pair) => [pair.old.key, pair.next.key, pair.renamed])).toEqual([
      ['Rain|armor', 'Rain|body armor', false],
      ['Rain|helm', 'Rain|circlet', false],
    ]);
  });
});

describe('diffSection', () => {
  it('makes an entry per changed, new and removed thing, in the new order', () => {
    const diff = diffSection(
      'uniques',
      [thing('a', ['+1 to Life']), thing('b', ['+1 to Mana']), thing('gone', ['x'])],
      [thing('b', ['+2 to Mana']), thing('a', ['+3 to Life']), thing('fresh', ['y'], { facts: [['Required level', '90']] })],
      NO_RULES
    );
    expect(diff.entries.map((entry) => [entry.id, entry.status])).toEqual([
      ['uniques/b', 'changed'],
      ['uniques/a', 'changed'],
      ['uniques/fresh', 'new'],
      ['uniques/gone', 'removed'],
    ]);
    expect(diff.entries[2].lines).toEqual([
      { kind: 'added', label: 'Required level', text: '90' },
      { kind: 'added', text: 'y' },
    ]);
    expect(diff.entries.every((entry) => entry.verdict === 'pending' && entry.summary === '')).toBe(true);
  });

  it('diffs facts by label and parts by heading', () => {
    const old = thing('skill', ['a'], {
      facts: [['Required level', '6']],
      parts: [{ label: 'Synergies', lines: ['Zeal: +15% Damage per Level'] }],
    });
    const next = thing('skill', ['a'], {
      facts: [['Required level', '12']],
      parts: [{ label: 'Synergies', lines: ['Zeal: +10% Damage per Level'] }],
    });
    expect(diffSection('skills', [old], [next], NO_RULES).entries[0].lines).toEqual([
      { kind: 'changed', label: 'Required level', old: '6', new: '12' },
      { kind: 'changed', old: 'Zeal: +15% Damage per Level', new: 'Zeal: +10% Damage per Level', part: 'Synergies' },
    ]);
  });

  it('does not report a soft fact that is only missing on one side', () => {
    const old = thing('skill', [], { facts: [['Shapeshift rule', 'any form']], softFacts: ['Shapeshift rule'] });
    const next = thing('skill', [], { softFacts: ['Shapeshift rule'] });
    expect(diffSection('skills', [old], [next], NO_RULES).entries).toEqual([]);
    const changed = thing('skill', [], { facts: [['Shapeshift rule', 'ends the form']], softFacts: ['Shapeshift rule'] });
    expect(diffSection('skills', [old], [changed], NO_RULES).entries).toHaveLength(1);
  });

  it('collapses things that only differ by a wording rule into a counted note', () => {
    const diff = diffSection(
      'uniques',
      [thing('a', ['Physical Damage Resist: +5%']), thing('b', ['Physical Damage Resist: +9%', '+1 to Life'])],
      [thing('a', ['Physical Resist: +5%']), thing('b', ['Physical Resist: +9%', '+2 to Life'])],
      { ...NO_RULES, wording: WORDING }
    );
    expect(diff.entries.map((entry) => entry.id)).toEqual(['uniques/b']);
    expect(diff.entries[0].lines).toEqual([{ kind: 'changed', old: '+1 to Life', new: '+2 to Life' }]);
    expect(diff.collapsed).toEqual([expect.objectContaining({ rule: 'physical-resist', section: 'uniques', count: 2 })]);
  });

  it('merges the notes of one wording rule across sections, with the count per section', () => {
    const wording = { from: 'Physical Damage Resist', to: 'Physical Resist' };
    const note = (section: string, count: number) => ({ rule: 'physical-resist', section, count, text: 'x', wording });
    const other = { rule: 'scaled', section: 'sets', count: 4, text: 'kept' };
    const merged = mergeWordingNotes(
      [note('uniques', 2), other, note('sets', 1)],
      [
        { id: 'uniques', label: 'Uniques' },
        { id: 'sets', label: 'Set items' },
      ]
    );
    expect(merged).toEqual([
      {
        rule: 'physical-resist',
        section: '',
        count: 3,
        text: '3 lines now read “Physical Resist” instead of “Physical Damage Resist” (Uniques 2, Set items 1): a rewording, not listed.',
        wording,
      },
      other,
    ]);
    expect(mergeWordingNotes([note('uniques', 1)], [])).toEqual([note('uniques', 1)]);
  });

  it('folds things a group rule explains completely into one entry', () => {
    const rules: ChangeRules = {
      ...NO_RULES,
      groups: [{ id: 'ranged', from: / on Striking$/, to: ' on Ranged Attack', title: 'Proc moved' }],
    };
    const proc = (trigger: string, level = 5) => `10% Chance to Cast Level ${String(level)} Arrow on ${trigger}`;
    const diff = diffSection(
      'uniques',
      [thing('bow', [proc('Striking')]), thing('crossbow', [proc('Striking')]), thing('other', [proc('Striking')])],
      [thing('bow', [proc('Ranged Attack')]), thing('crossbow', [proc('Ranged Attack')]), thing('other', [proc('Ranged Attack', 9)])],
      rules
    );
    expect(diff.entries.map((entry) => entry.id)).toEqual(['uniques/group:ranged', 'uniques/other']);
    expect(diff.entries[0].lines.map((line) => line.label)).toEqual(['bow', 'crossbow']);
    expect(diff.entries[0].sub).toBe('2 items');
    expect(diff.collapsed).toEqual([expect.objectContaining({ rule: 'ranged', count: 2 })]);
  });

  it('makes one entry of three or more things with exactly the same change', () => {
    const boss = (name: string, chance: string) => thing(name, [`Alien Artefact: ${chance}`]);
    const diff = diffSection(
      'areas',
      ['a', 'b', 'c'].map((name) => boss(name, '2%')),
      ['a', 'b', 'c'].map((name) => boss(name, '4%')),
      NO_RULES
    );
    expect(diff.entries).toHaveLength(1);
    expect(diff.entries[0]).toMatchObject({ id: 'areas/same:a', name: '3 with the same change', sub: 'a, b, c' });
    expect(diff.collapsed).toEqual([expect.objectContaining({ rule: 'same-change', count: 3 })]);
  });

  it('folds numbers-only rows of a scaled section into one entry with a factor per group', () => {
    const row = (key: string, group: string, value: number) =>
      thing(key, [`+${String(value)}% Enhanced Damage`, 'Fixed line'], { scaleGroup: group });
    const old = [
      row('r1', '2 gems', 100),
      row('r2', '2 gems', 200),
      row('r3', '3 gems', 100),
      row('r4', '3 gems', 300),
      row('other', '3 gems', 50),
    ];
    const next = [
      row('r1', '2 gems', 90),
      row('r2', '2 gems', 180),
      row('r3', '3 gems', 80),
      row('r4', '3 gems', 240),
      thing('other', ['Reworked']),
    ];
    const diff = diffSection('gemwords', old, next, { ...NO_RULES, scaled: ['gemwords'] });
    expect(diff.entries.map((entry) => entry.id)).toEqual(['gemwords/group:scaled', 'gemwords/other']);
    expect(diff.entries[0].lines.slice(0, 2)).toEqual([
      { kind: 'info', label: '2 gems', text: 'values × 0.90 (2 rows)' },
      { kind: 'info', label: '3 gems', text: 'values × 0.80 (2 rows)' },
    ]);
    expect(diff.collapsed).toEqual([expect.objectContaining({ rule: 'scaled', count: 4 })]);
  });

  it('does not fold when the numbers move in both directions', () => {
    const row = (key: string, value: number) => thing(key, [`+${String(value)} to Life`]);
    const diff = diffSection(
      'gemwords',
      ['a', 'b', 'c', 'd'].map((key) => row(key, 100)),
      [row('a', 90), row('b', 110), row('c', 80), row('d', 70)],
      { ...NO_RULES, scaled: ['gemwords'] }
    );
    expect(diff.entries).toHaveLength(4);
  });
});

describe('numberPairs', () => {
  it('returns the changed values of numbers-only lines', () => {
    expect(numberPairs([{ kind: 'changed', old: '+(27 to 41) Defense', new: '+(25 to 38) Defense' }])).toEqual([
      [27, 25],
      [41, 38],
    ]);
  });

  it('is null when a line changed its wording or was added', () => {
    expect(numberPairs([{ kind: 'changed', old: '+5 to Life', new: '+5 to Mana' }])).toBeNull();
    expect(numberPairs([{ kind: 'added', text: '+5 to Life' }])).toBeNull();
  });
});

describe('substitutionCandidates', () => {
  it('lists the substitutions that explain many changed lines', () => {
    const entries = Array.from({ length: 5 }, (_, index): ChangeEntry => ({
      id: `s/${String(index)}`,
      section: 's',
      name: 'x',
      sub: '',
      status: 'changed',
      lines: [{ kind: 'changed', old: `+${String(index)} to Melee Attacks`, new: `+${String(index)} to Melee Swings` }],
      verdict: 'pending',
      summary: '',
    }));
    expect(substitutionCandidates(entries)).toEqual([{ from: 'Attacks', to: 'Swings', count: 5 }]);
    expect(substitutionCandidates(entries.slice(0, 3))).toEqual([]);
  });
});

describe('the file', () => {
  const sections = [
    { id: 'uniques', label: 'Uniques' },
    { id: 'sets', label: 'Sets' },
  ];
  const diffs = { uniques: diffSection('uniques', [thing('a', ['+1 to Life'])], [thing('a', ['+2 to Life'])], NO_RULES) };
  const inputs = { esrFrom: 'old', esrTo: 'new', appRef: 'HEAD', skipped: {} };
  const skeleton = changesSkeleton({ from: '3.3.04', to: '3.4' }, inputs, sections, diffs);
  const filled: ChangesFile = {
    ...skeleton,
    note: 'Nothing was tested in game.',
    entries: skeleton.entries.map((entry) => ({ ...entry, verdict: 'buff', summary: 'More life.' })),
  };

  it('starts with every entry pending and a title that names the release', () => {
    expect(skeleton.title).toBe('ESR 3.4 – Item and Skill Changes');
    expect(skeleton.entries.map((entry) => entry.verdict)).toEqual(['pending']);
  });

  it('refuses pending verdicts, empty summaries, unknown verdicts and an empty note', () => {
    expect(changesErrors(skeleton, null)).toEqual([
      'uniques: a: verdict is pending',
      'uniques: a: no summary',
      'note (the cover paragraph with the caveats) is empty',
    ]);
    const odd = { ...filled, entries: [{ ...filled.entries[0], verdict: 'great' as never }] };
    expect(changesErrors(odd, null)).toEqual(['uniques: a: unknown verdict "great"']);
    expect(changesErrors(filled, null)).toEqual([]);
  });

  it('checks the file against a fresh diff', () => {
    expect(changesErrors(filled, skeleton.entries)).toEqual([]);
    const more: ChangeEntry = { ...skeleton.entries[0], id: 'uniques/b', name: 'b' };
    expect(changesErrors(filled, [...skeleton.entries, more])).toEqual(['uniques: b: in a fresh diff but not in the file (uniques/b)']);
    const stale: ChangeEntry = { ...skeleton.entries[0], lines: [{ kind: 'changed', old: '+1 to Life', new: '+3 to Life' }] };
    expect(changesErrors(filled, [stale])[0]).toContain('its lines differ from a fresh diff');
    expect(changesErrors(filled, [])[0]).toContain('not in a fresh diff');
  });

  it('lets a manual entry differ from the fresh diff or be absent from it', () => {
    const manual: ChangesFile = {
      ...filled,
      entries: [{ ...filled.entries[0], manual: true, lines: [{ kind: 'info', text: 'Hand-written.' }] }],
    };
    expect(changesErrors(manual, skeleton.entries)).toEqual([]);
    expect(changesErrors(manual, [])).toEqual([]);
  });

  it('carries verdicts over to a new skeleton when the lines are the same', () => {
    const carried = carryOver(skeleton, filled);
    expect(carried.entries[0]).toMatchObject({ verdict: 'buff', summary: 'More life.' });
    expect(carried.note).toBe('Nothing was tested in game.');
    const changed = changesSkeleton({ from: '3.3.04', to: '3.4' }, inputs, sections, {
      uniques: diffSection('uniques', [thing('a', ['+1 to Life'])], [thing('a', ['+5 to Life'])], NO_RULES),
    });
    expect(carryOver(changed, filled).entries[0].verdict).toBe('pending');
  });
});
