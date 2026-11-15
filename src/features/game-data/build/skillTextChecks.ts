/**
 * The automatic "tooltip vs game files" notes (skillnotes.json, `source: 'auto'`): build-time checks of ESR's skill
 * tooltips against the formulas they describe. Only checks whose result is exact from the files are here (the
 * hand-judged ones are build/skillTextNotes.ts):
 *
 * - `dead-synergy`: a listed synergy (dsc3 "Receives Bonuses From") whose skill no formula of the skill reads (its row,
 *   its missiles, the helper rows and summon skills they name); a reading formula that multiplies the synergy's points
 *   by a blank Param; a formula reading the hard points of a skill nobody can put points into (another class's skill, a
 *   class-less row).
 * - `unit`: a line function 79 value (calca / calcb) between 0 and 1 printed with `%d`; a radius line in yards whose
 *   value is not the skill's range × 2/3 (the conversion the other ESR radius lines use).
 * - `synergy-value`: a synergy's "+N% X per Level" against the change N hard points make to the shown line about X.
 * - `display-formula`: a tooltip line that recomputes a value a real column holds (DISPLAY_CHECKS, a small hand map line
 *   → column), compared at every level.
 * - `combo-chance`: a combo bonus's "N% chance" against the `randomgenerator` roll of its gated formula (rolled
 *   0..1000, so N% is `> 1000 - 10·N`).
 * - `no-op`: an integer division of two constants that truncates (`16/10` = 1), a comparison or a ternary condition
 *   that has the same value in every state although it reads skills or stats.
 *
 * Each note quotes the tooltip, says what the files give and lists the cells. See docs/features/SKILLS.md ("Tooltip vs
 * game files").
 */
import type {
  SkillCalcBundle,
  SkillCalcLine,
  SkillCalcRow,
  SkillDetailsBundle,
  SkillNoteEvidence,
  SkillTextNote,
} from '../engine/schema.ts';
import {
  BARE_CHARACTER_STATS,
  BASE_SKILLS,
  CalcRun,
  createSource,
  defaultContext,
  evaluateLine,
  formatCalc,
  MAX_LEVEL,
  parseCalc,
  type CalcNode,
  type SkillCalcContext,
  type SkillCalcSource,
} from '../engine/skillCalc/index.ts';
import type { TsvRow, TsvTable } from './tsv.ts';

/** An automatic note with its skill and a stable reference (the mod-author question map key: `skill|kind|ref`) */
export interface AutoSkillNote extends SkillTextNote {
  skill: string;
  ref: string;
}

export interface SkillTextCheckInput {
  skills: TsvTable;
  skilldesc: TsvTable;
  missiles: TsvTable;
  monstats?: TsvTable;
  strings: ReadonlyMap<string, string>;
  details: SkillDetailsBundle;
  calc: SkillCalcBundle;
}

/** DisplayCheck.column: the state's duration column of the row */
export const DURATION = 'duration';

/**
 * The column a skill's state lasts for: srvstfunc 39 skills apply their aurastate for calc2 frames (48 rows in ESR
 * 3.3.04; where auralencalc is set too it equals calc2 on 14 of 20, and the tooltips of Smite, Thunder Strike, Berserk,
 * Psychic Hammer, Blade Nova, Iaigiri and Dragon Talon print clc2 as the duration); the others use auralencalc
 */
export function durationColumn(row: TsvRow): string {
  return row.has('srvstfunc') && row.str('srvstfunc') === '39' ? 'calc2' : 'auralencalc';
}

/**
 * A tooltip line that recomputes a value a real column holds. `column` is evaluated in the skill's row (or `row`) at
 * the same level, divided by `scale`; `stats` / `synergyPoints` set the state where both apply (a buff's control
 * stat, the synergy the line reads). `value` picks the line's number (default the first); `abs` compares magnitudes.
 */
export interface DisplayCheck {
  skill: string;
  line: string;
  /** A skills.txt column, or DURATION: the column the row's state lasts for (`durationColumn`) */
  column: string;
  row?: string;
  scale?: number;
  stats?: Readonly<Record<string, number>>;
  synergyPoints?: Readonly<Record<string, number>>;
  value?: number;
  abs?: boolean;
  /** Compare the line's raw calca (before its own calcb) */
  raw?: boolean;
  /** What the column is, a noun phrase for "the game files give <value> as <label> (<column>)" */
  label: string;
  /** The unit after the converted value ("seconds") */
  unit?: string;
}

export const DISPLAY_CHECKS: readonly DisplayCheck[] = [
  { skill: 'Call of the Wild', line: 'dsc2-1', column: DURATION, scale: 25, label: "the buff state's duration", unit: 'seconds' },
  { skill: 'Undead Frenzy', line: 'dsc2-1', column: DURATION, scale: 25, label: "the state's duration", unit: 'seconds' },
  {
    skill: 'Cyclone Armor',
    line: 'dsc2-2',
    column: 'localdelay',
    scale: 25,
    label: 'the cooldown without Rain Passive',
    unit: 'seconds',
  },
  {
    skill: 'Hex Bane',
    line: 'desc5',
    column: 'calc2',
    stats: { hexbanecontrol: 1 },
    label: 'the conversion with its cap of 100',
    unit: '%',
  },
  {
    skill: 'Death Sentry',
    line: 'desc2',
    column: 'aurarangecalc',
    row: 'mon death sentry',
    // Both sides in range units: the line's calca (it divides by 3 for its yards), the monster skill's min(30, …)
    raw: true,
    label: "mon death sentry's explosion radius with its cap of 30",
    unit: 'range units',
  },
  {
    skill: 'Permafrost',
    line: 'desc2',
    column: 'aurastatcalc2',
    stats: { permafrost: 10 },
    abs: true,
    label: 'the cold resist stat at 10 stacks',
    unit: '%',
  },
  {
    skill: 'Smite',
    line: 'desc5',
    column: 'aurastatcalc3',
    // maxhp 2500 (raw, in 256ths): hpregen (256ths of life per frame) × 25 frames / maxhp × 100 = the % of life per second
    stats: { maxhp: 2500 },
    synergyPoints: { Vigor: 20 },
    label: 'the life regeneration in % of life per second with 20 points in Vigor',
    unit: '%',
  },
  {
    skill: 'Blood Golem',
    line: 'dsc2-1',
    column: DURATION,
    row: 'Life Tap Golem',
    scale: 25,
    label: "Life Tap Golem's curse duration",
    unit: 'seconds',
  },
];

const FILES = { skills: 'skills.txt', skilldesc: 'skilldesc.txt', missiles: 'missiles.txt' } as const;
const SKILL_MISSILE_COLUMNS = [
  'srvmissile',
  'srvmissilea',
  'srvmissileb',
  'srvmissilec',
  'cltmissile',
  'cltmissilea',
  'cltmissileb',
  'cltmissilec',
  'cltmissiled',
];
const MISSILE_CHAIN_COLUMNS = [
  'ExplosionMissile',
  'SubMissile1',
  'SubMissile2',
  'SubMissile3',
  'HitSubMissile1',
  'HitSubMissile2',
  'HitSubMissile3',
  'HitSubMissile4',
  'CltSubMissile1',
  'CltSubMissile2',
  'CltSubMissile3',
  'CltHitSubMissile1',
  'CltHitSubMissile2',
  'CltHitSubMissile3',
  'CltHitSubMissile4',
];
const SUMMON_SKILL_COLUMNS = ['sumskill1', 'sumskill2', 'sumskill3', 'sumskill4', 'sumskill5'];
const MONSTER_SKILL_COLUMNS = ['Skill1', 'Skill2', 'Skill3', 'Skill4', 'Skill5', 'Skill6', 'Skill7', 'Skill8'];
/** The levels the value checks compare at */
const LEVELS = Array.from({ length: MAX_LEVEL }, (_, i) => i + 1);
/** Hard points a synergy gets when it is measured */
const MEASURE_POINTS = 20;
/** Skill level of the synergy measurement */
const MEASURE_LEVEL = 20;

const NAME_READ = /(?:skill|sklvl|sksrc)\('([^']+)'\.([a-z0-9]+)/gi;
const COMBO_GATE = /(?:>\s*39|==\s*20|==\s*60|>\s*59)/;
const RANDOM_ROLL = /randomgenerator'\.accr\)\s*>\s*(\d+)/g;

interface Row {
  file: string;
  key: string;
  row: TsvRow;
}

function firstBy(table: TsvTable, column: string): Map<string, TsvRow> {
  const map = new Map<string, TsvRow>();
  for (const row of table.rows) {
    const key = row.str(column);
    if (key !== '' && !map.has(key)) map.set(key, row);
  }
  return map;
}

/** A table row cut to every non-blank cell (numbers as numbers): the calculator's view of the whole row */
function calcRow(id: string, table: TsvTable, row: TsvRow): SkillCalcRow {
  const out: SkillCalcRow = { id };
  for (const column of table.columns) {
    const text = row.str(column);
    if (text === '') continue;
    const value = Number(text);
    out[column] = Number.isNaN(value) ? text : value;
  }
  return out;
}

const cell = (file: string, key: string, row: TsvRow, column: string): SkillNoteEvidence => ({
  file,
  row: key,
  column,
  value: row.has(column) ? row.str(column) : '',
});

/** A number as the tooltip would read it (one decimal at most) */
function show(value: number): string {
  return String(Math.round(value * 10) / 10);
}

/** "1 second", "8 seconds", "100%" */
function withUnit(value: number, unit: string | undefined): string {
  if (unit === undefined) return show(value);
  if (unit === '%') return `${show(value)}%`;
  return `${show(value)} ${show(value) === '1' ? unit.replace(/s$/, '') : unit}`;
}

const signed = (value: number) => `${value >= 0 ? '+' : ''}${show(value)}`;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function runSkillTextChecks(input: SkillTextCheckInput): { notes: AutoSkillNote[]; warnings: string[] } {
  const warnings: string[] = [];
  const skillRows = firstBy(input.skills, 'skill');
  const descRows = firstBy(input.skilldesc, 'skilldesc');
  const missileRows = firstBy(input.missiles, 'Missile');
  const monsterRows = input.monstats === undefined ? new Map<string, TsvRow>() : firstBy(input.monstats, 'Id');
  const lowerSkill = new Map([...skillRows].map(([id, row]) => [id.toLowerCase(), { id, row }]));
  const skillOf = (name: string) => {
    const row = skillRows.get(name);
    return row === undefined ? lowerSkill.get(name.toLowerCase()) : { id: name, row };
  };

  const calcRows = [...skillRows].map(([id, row]) => {
    const out = calcRow(id, input.skills, row);
    const desc = descRows.get(row.str('skilldesc'));
    for (const n of [1, 2, 3]) {
      const column = `descmissile${String(n)}`;
      if (desc?.has(column) === true && desc.str(column) !== '') out[column] = desc.str(column);
    }
    return out;
  });
  const source: SkillCalcSource = createSource(
    calcRows,
    [...missileRows].map(([id, row]) => calcRow(id, input.missiles, row)),
    input.calc.texts,
    input.calc.unknownStats
  );
  const records = new Map(input.calc.skills.map((record) => [record.id, record]));
  const classOf = new Map<string, string | null>();
  for (const [id, row] of skillRows) classOf.set(id, row.str('charclass') === '' ? null : row.str('charclass'));
  const notes: AutoSkillNote[] = [];

  /** The rows whose formulas can read for a skill: its row, missiles, the rows they name, its summon's skills */
  const reachable = (id: string): Row[] => {
    const out: Row[] = [];
    const seenSkills = new Set<string>();
    const seenMissiles = new Set<string>();
    const skillQueue = [id];
    const missileQueue: string[] = [];
    const addMissile = (name: string) => {
      if (name !== '' && !seenMissiles.has(name)) missileQueue.push(name);
    };
    while (skillQueue.length > 0 || missileQueue.length > 0) {
      const next = skillQueue.pop();
      if (next !== undefined) {
        const found = skillOf(next);
        if (found === undefined || seenSkills.has(found.id)) continue;
        seenSkills.add(found.id);
        const { row } = found;
        out.push({ file: FILES.skills, key: found.id, row });
        for (const column of SKILL_MISSILE_COLUMNS) if (row.has(column)) addMissile(row.str(column));
        const desc = descRows.get(row.str('skilldesc'));
        for (const n of [1, 2, 3]) if (desc?.has(`descmissile${String(n)}`) === true) addMissile(desc.str(`descmissile${String(n)}`));
        for (const column of SUMMON_SKILL_COLUMNS) if (row.has(column) && row.str(column) !== '') skillQueue.push(row.str(column));
        const monster = row.has('summon') ? monsterRows.get(row.str('summon')) : undefined;
        for (const column of MONSTER_SKILL_COLUMNS)
          if (monster?.has(column) === true && monster.str(column) !== '') skillQueue.push(monster.str(column));
        for (const text of input.skills.columns.map((column) => row.str(column))) {
          // Rows whose calcs this row reads (`skill('Fire Synergies'.clc1)`), and missiles (`miss('m'.x)`)
          for (const match of text.matchAll(NAME_READ)) {
            const name = match.at(1);
            const code = match.at(2);
            if (name !== undefined && code !== undefined && !/^b?lvl$/i.test(code)) skillQueue.push(name);
          }
          for (const match of text.matchAll(/miss\('([^']+)'/gi)) {
            const name = match.at(1);
            if (name !== undefined) addMissile(name);
          }
        }
        continue;
      }
      const missile = missileQueue.pop();
      if (missile === undefined || seenMissiles.has(missile)) continue;
      seenMissiles.add(missile);
      const row = missileRows.get(missile);
      if (row === undefined) continue;
      out.push({ file: FILES.missiles, key: missile, row });
      for (const column of MISSILE_CHAIN_COLUMNS) if (row.has(column)) addMissile(row.str(column));
      for (const text of input.missiles.columns.map((column) => row.str(column)))
        for (const match of text.matchAll(NAME_READ)) {
          const name = match.at(1);
          const code = match.at(2);
          if (name !== undefined && code !== undefined && !/^b?lvl$/i.test(code)) skillQueue.push(name);
        }
    }
    return out;
  };
  const columnsOf = (row: Row) => (row.file === FILES.skills ? input.skills.columns : input.missiles.columns);
  /** Every formula cell of the rows that names the skill (`skill('X'.…)`), with the code it reads */
  /**
   * Every cell of the rows that reads the skill: a formula naming it (`skill('X'.…)`) or a summon skill column giving it
   * to the summon (`sumskill1` = X, its level from `sumsk1calc`: the Valkyrie's Penetrate)
   */
  const readsOf = (rows: readonly Row[], name: string) => {
    const pattern = new RegExp(`(?:skill|sklvl|sksrc)\\('${escape(name)}'\\.`, 'i');
    return rows.flatMap((row) =>
      columnsOf(row)
        .filter(
          (column) =>
            pattern.test(row.row.str(column)) ||
            (SUMMON_SKILL_COLUMNS.includes(column) && row.row.str(column).toLowerCase() === name.toLowerCase())
        )
        .map((column) => ({ row, column, text: row.row.str(column) }))
    );
  };

  for (const detail of input.details.skills) {
    const record = records.get(detail.id);
    const own = skillRows.get(detail.id);
    if (record === undefined || own === undefined) continue;
    const descKey = own.str('skilldesc');
    const desc = descRows.get(descKey);
    const rows = reachable(detail.id);
    const ctx = (level: number, extra: Partial<SkillCalcContext> = {}) => ({ ...defaultContext(record, { level }), ...extra });
    const evaluate = (line: SkillCalcLine, context: SkillCalcContext) => evaluateLine(line, new CalcRun(source, record.id, context));
    const add = (note: Omit<AutoSkillNote, 'skill' | 'source'>) => {
      // A multi-line tooltip string reads as one line in the note
      notes.push({ skill: detail.id, source: 'auto', ...note, says: note.says.replace(/\s*\n\s*/g, ' ') });
    };
    /** The dsc3 line that shows a synergy ("Blade Warp: +15% …") and its skilldesc cells */
    const synergyLine = (name: string, occurrence = 0) => {
      const line = record.lines
        .filter((candidate) => candidate.key.startsWith('dsc3-') && evaluate(candidate, ctx(1)).result.text.startsWith(`${name}:`))
        .at(occurrence);
      if (desc === undefined) return null;
      // A line the calculator hides (always 0) is found by its name text
      const n =
        line?.key.slice(5) ??
        ['1', '2', '3', '4', '5', '6', '7']
          .filter((slot) =>
            ['dsc3texta', 'dsc3textb'].some(
              (column) => desc.has(`${column}${slot}`) && input.strings.get(desc.str(`${column}${slot}`)) === name
            )
          )
          .at(occurrence);
      if (n === undefined) return null;
      const evidence = ['dsc3texta', 'dsc3textb', 'dsc3calca'].map((column) => cell(FILES.skilldesc, descKey, desc, `${column}${n}`));
      return { line, text: line === undefined ? null : evaluate(line, ctx(1)).result.text, evidence };
    };

    // --- dead-synergy ------------------------------------------------------------------------------------------
    // Class skills only: an item skill sharing a class skill's skilldesc row (the Weapon Damage procs) shows that skill's
    // synergy block as it is
    const synergies = (detail.cls === null ? [] : (detail.synergies ?? [])).map((synergy, i, all) => ({
      synergy,
      occurrence: all.slice(0, i).filter((other) => other.name === synergy.name).length,
    }));
    for (const { synergy, occurrence } of synergies) {
      const target = skillOf(synergy.id ?? synergy.name);
      // A bare name (Summon Resist on the summons) claims no bonus
      if (target === undefined || /(Passive|Control)$/.test(target.id) || (synergy.text ?? '') === '') continue;
      const shown = synergyLine(synergy.name, occurrence);
      const says = shown?.text ?? `${synergy.name}: ${synergy.text ?? ''}`;
      if (target.id === detail.id) {
        // The skill names itself: its own hard points (`blvl`) must be read somewhere
        const self = new RegExp(`(?<![.\\w])blvl\\b|skill\\('${escape(target.id)}'\\.b?lvl\\)`, 'i');
        const local = rows.filter((row) => row.key === detail.id || row.file === FILES.missiles);
        if (local.some((row) => columnsOf(row).some((column) => self.test(row.row.str(column))))) continue;
        add({
          kind: 'dead-synergy',
          ref: `self:${target.id}`,
          says,
          gives: `no read of ${detail.name}'s own hard points (blvl) in the skill's or its missiles' formulas, though the tooltip names the skill itself`,
          evidence: shown?.evidence ?? [],
        });
        continue;
      }
      const reads = readsOf(rows, target.id);
      if (reads.length === 0) {
        add({
          kind: 'dead-synergy',
          ref: `synergy:${target.id}`,
          says,
          gives: `no formula that reads ${synergy.name} (in ${detail.name}'s skills.txt row, its missiles, helper rows and summon skills)`,
          evidence: shown?.evidence ?? [],
        });
        continue;
      }
      // Every read multiplies the points by a Param the reading row leaves blank: the bonus is 0
      const blank = reads.flatMap(({ row, column, text }): ({ row: Row; column: string; text: string; param: string } | null)[] => {
        if (SUMMON_SKILL_COLUMNS.includes(column)) return [null];
        const pattern = new RegExp(`(?:skill)\\('${escape(target.id)}'\\.b?lvl\\)\\s*\\*\\s*(?:par|pa)(\\d+)`, 'gi');
        const all = [...text.matchAll(new RegExp(`skill\\('${escape(target.id)}'\\.`, 'gi'))].length;
        const params = [...text.matchAll(pattern)].map((match) => `Param${match.at(1) ?? ''}`);
        if (params.length !== all) return [null];
        return params.map((param) => (row.row.has(param) && row.row.str(param) === '' ? { row, column, text, param } : null));
      });
      const hits = blank.flatMap((entry) => (entry === null ? [] : [entry]));
      const first = hits.at(0);
      if (first !== undefined && hits.length === blank.length) {
        add({
          kind: 'dead-synergy',
          ref: `synergy:${target.id}`,
          says,
          gives: `+0, since ${first.row.key} ${first.column} multiplies ${synergy.name}'s hard points by ${first.param}, which is blank`,
          evidence: [
            ...(shown?.evidence ?? []),
            ...hits.flatMap((entry) => [
              cell(entry.row.file, entry.row.key, entry.row.row, entry.column),
              cell(entry.row.file, entry.row.key, entry.row.row, entry.param),
            ]),
          ],
        });
      }
    }
    // Hard points nobody can have: another class's skill, a class-less row (the own row and its missiles only)
    const ownClass = classOf.get(detail.id) ?? null;
    if (ownClass !== null) {
      // Missiles of another skill (a shared explosion) are that skill's
      const local = rows.filter(
        (row) =>
          row.key === detail.id ||
          (row.file === FILES.missiles && ['', detail.id].includes(row.row.has('Skill') ? row.row.str('Skill') : ''))
      );
      const seen = new Set<string>();
      for (const row of local)
        for (const column of columnsOf(row)) {
          const text = row.row.str(column);
          for (const match of text.matchAll(NAME_READ)) {
            const name = match.at(1);
            if (name === undefined || match.at(2)?.toLowerCase() !== 'blvl') continue;
            const target = skillOf(name);
            if (target === undefined || BASE_SKILLS.has(target.id) || /(Passive|Control)$/.test(target.id)) continue;
            const targetClass = classOf.get(target.id) ?? null;
            if (targetClass === ownClass || seen.has(target.id)) continue;
            seen.add(target.id);
            const listed = (detail.synergies ?? []).map((synergy) => synergy.name);
            add({
              kind: 'dead-synergy',
              ref: `reads:${target.id}`,
              says: listed.length > 0 ? `${detail.name} Receives Bonuses From: ${listed.join(', ')}` : detail.name,
              gives: `a read of the hard points of ${target.id} in ${row.key} ${column}: ${
                targetClass === null ? 'a skills.txt row without a class (an item skill)' : `a ${classLabel(targetClass)} skill`
              }, which no ${classLabel(ownClass)} has points in`,
              evidence: [cell(row.file, row.key, row.row, column)],
            });
          }
        }
    }

    // --- unit ------------------------------------------------------------------------------------------------
    for (const line of record.lines) {
      if (desc === undefined) continue;
      const slot = lineSlot(line.key);
      if (line.type === 79 && line.ca !== undefined && line.cb !== undefined) {
        const format = line.a === undefined ? '' : (input.calc.texts[line.a] ?? '');
        if (!/%[+-]?d/.test(format)) continue;
        const values = LEVELS.map((level) => evaluate(line, ctx(level)).raw);
        const fraction = values.find(([a = 0, b = 0]) => b !== 0 && a !== 0 && Math.abs(a / b) < 1);
        if (fraction === undefined) continue;
        const [a = 0, b = 1] = fraction;
        add({
          kind: 'unit',
          ref: `fraction:${line.key}`,
          says: format.replace(/%s/, synergyName(line, input.calc.texts) ?? '%s'),
          gives: `${show(a / b)} (${String(a)} / ${String(b)}) for a whole-number format (%d): the game may show +0`,
          evidence: slotCells(slot, descKey, desc, ['texta', 'calca', 'calcb']),
        });
      }
      const text = evaluate(line, ctx(1)).result.text;
      if (!/yard/i.test(text) || line.ca === undefined || !/\brng\b/.test(line.ca) || line.key.startsWith('dsc3')) continue;
      const shownAt = (level: number) => {
        const { raw, result } = evaluate(line, ctx(level));
        const [a = 0, b = 1] = raw;
        return { value: line.type === 36 && b !== 0 ? a / b : a, text: result.text };
      };
      const rangeAt = (level: number) => new CalcRun(source, record.id, ctx(level)).formula('rng');
      const level = LEVELS.find((at) => Math.abs(shownAt(at).value - (rangeAt(at) * 2) / 3) > 0.051);
      if (level === undefined) continue;
      const at = shownAt(level);
      add({
        kind: 'unit',
        ref: `radius:${line.key}`,
        says: at.text,
        gives: `a radius of ${show(rangeAt(level))} range units (aurarangecalc): ${show((rangeAt(level) * 2) / 3)} yards on the ×2/3 scale of ESR's other radius lines`,
        evidence: [...slotCells(slot, descKey, desc, ['texta', 'calca', 'calcb']), cell(FILES.skills, detail.id, own, 'aurarangecalc')],
      });
    }

    // --- synergy-value ----------------------------------------------------------------------------------------
    for (const { synergy, occurrence } of synergies) {
      const target = skillOf(synergy.id ?? synergy.name);
      const shown = synergyLine(synergy.name, occurrence);
      if (target === undefined || shown?.line === undefined || shown.text === null || target.id === detail.id) continue;
      const claim = synergyClaim(shown.text.slice(synergy.name.length + 1));
      if (claim === null) continue;
      // Measured with no own hard points (level 20 from +skills): the skill's own multipliers on its hard points (Iron
      // Skin's +3% per base point, Elemental Nova counting itself through Fire Synergies) stay out of the change
      const base = { ...ctx(MEASURE_LEVEL), hardPoints: 0 };
      const withPoints = { ...base, skillHardPoints: { [target.id]: MEASURE_POINTS } };
      // Summon life (line function 13) applies the bonus to the monster's life: not a plain % of the shown value
      const matches = record.lines.filter(
        (line) => !line.key.startsWith('dsc3') && line.type !== 13 && claim.noun.test(evaluate(line, base).result.text)
      );
      if (matches.length === 0) continue;
      const measured = matches.map((line) => {
        const before = evaluate(line, base).result;
        const after = evaluate(line, withPoints).result;
        const k = Math.max(
          0,
          before.values.findIndex((value, i) => value !== after.values[i])
        );
        const from = before.values[k] ?? 0;
        const to = after.values[k] ?? 0;
        return {
          before,
          after,
          from,
          to,
          absolute: (to - from) / MEASURE_POINTS,
          relative: from === 0 ? Number.NaN : ((to / from - 1) * 100) / MEASURE_POINTS,
        };
      });
      const expected = claim.value / claim.per;
      const fits = (perPoint: number) =>
        Number.isNaN(perPoint) || Math.abs(Math.abs(perPoint) - Math.abs(expected)) <= Math.max(0.05, Math.abs(expected) * 0.06);
      // A "+N%" bonus adds N points to a line that is a % itself ("Attack Rating: +300%"), N% to a value line ("Fire
      // Damage: 118-166"); a flat bonus adds N
      const changed = measured.filter(({ from, to }) => from !== to);
      if (
        changed.length === 0 ||
        changed.some(({ before, from, absolute, relative }) =>
          fits(percentValue(before.text, from) || !claim.percent ? absolute : relative)
        )
      )
        continue;
      const best = changed.at(0);
      if (best === undefined) continue;
      add({
        kind: 'synergy-value',
        ref: `synergy:${target.id}:${shown.line.key}`,
        says: shown.text,
        gives: `${
          percentValue(best.before.text, best.from) || !claim.percent
            ? `${signed(best.absolute)} per point`
            : `${signed(best.absolute)} per point (${show(best.relative)}% of the value)`
        }: ${String(MEASURE_POINTS)} hard points in ${synergy.name} move "${best.before.text}" to "${best.after.text}" at level ${String(MEASURE_LEVEL)}`,
        evidence: shown.evidence,
      });
    }

    // --- display-formula ------------------------------------------------------------------------------------
    for (const check of DISPLAY_CHECKS.filter((entry) => entry.skill === detail.id)) {
      const line = record.lines.find((candidate) => candidate.key === check.line);
      const columnRow = check.row === undefined ? own : skillOf(check.row)?.row;
      if (line === undefined || columnRow === undefined || desc === undefined) {
        warnings.push(
          `skillnotes: display check ${check.skill} ${check.line} → ${check.row ?? check.skill}.${check.column}: no such line or row`
        );
        continue;
      }
      const column = check.column === DURATION ? durationColumn(columnRow) : check.column;
      const state = (level: number): SkillCalcContext => ({
        ...defaultContext(record, { level, synergyPoints: check.synergyPoints }),
        stats: { ...BARE_CHARACTER_STATS, ...check.stats },
      });
      const shownAt = (level: number) => {
        const { result, raw } = evaluate(line, state(level));
        const value = check.raw === true ? (raw[0] ?? 0) : (result.values[check.value ?? 0] ?? 0);
        return { text: result.text, value: check.abs === true ? Math.abs(value) : value };
      };
      const realValue = (level: number) => {
        const text = columnRow.str(column);
        return new CalcRun(source, check.row ?? record.id, state(level)).formula(text === '' ? '0' : text) / (check.scale ?? 1);
      };
      const realAt = (level: number) => (check.abs === true ? Math.abs(realValue(level)) : realValue(level));
      const level = LEVELS.find((at) => Math.abs(shownAt(at).value - realAt(at)) > 0.051);
      if (level === undefined) continue;
      const constant = LEVELS.every((at) => shownAt(at).text === shownAt(1).text && realAt(at) === realAt(1));
      const slot = lineSlot(check.line);
      // The cells of the calcs the line reads (`clc1` → calc1)
      const lineCalcs = [line.ca, line.cb].flatMap((text) => {
        const calc = /^clc(\d)$/.exec(text ?? '')?.at(1);
        return calc === undefined ? [] : [cell(FILES.skills, detail.id, own, `calc${calc}`)];
      });
      add({
        kind: 'display-formula',
        ref: `line:${check.line}`,
        says: shownAt(level).text,
        gives: `${withUnit(realValue(level), check.unit)} as ${check.label} (${column})${constant ? '' : `, at level ${String(level)}`}${
          check.raw === true ? ` (the line's calca: ${show(shownAt(level).value)})` : ''
        }`,
        evidence: [
          ...slotCells(slot, descKey, desc, ['calca', 'calcb']),
          ...lineCalcs,
          cell(FILES.skills, check.row ?? detail.id, columnRow, column),
        ],
      });
    }

    // --- combo-chance ---------------------------------------------------------------------------------------
    const gated = input.skills.columns
      .map((column) => ({ column, text: own.str(column) }))
      .filter(({ text }) => COMBO_GATE.test(text) && text.includes('randomgenerator'));
    for (const combo of detail.comboBonuses ?? []) {
      const chance = /(\d+)% chance/i.exec(combo.text.join(' '));
      if (chance?.[1] === undefined || gated.length === 0) continue;
      const percent = Number(chance[1]);
      const rolls = gated.flatMap(({ column, text }) =>
        [...text.matchAll(RANDOM_ROLL)].map((match) => ({ column, roll: Number(match[1]) }))
      );
      const comboSkills = combo.skills.flatMap((skill) => (skill.id === undefined ? [] : [skill.id]));
      const ofCombo = rolls.filter(({ column }) => comboSkills.every((id) => new RegExp(`'${escape(id)}'`, 'i').test(own.str(column))));
      if (ofCombo.length === 0 || ofCombo.some(({ roll }) => (1000 - roll) / 10 === percent)) continue;
      const roll = ofCombo.at(0);
      if (roll === undefined) continue;
      add({
        kind: 'combo-chance',
        ref: `combo:${combo.condition}`,
        says: `${combo.condition}: ${combo.text.join(' ')}`,
        gives: `a ${show((1000 - roll.roll) / 10)}% chance (${roll.column} rolls randomgenerator > ${String(roll.roll)} of 0–1000)`,
        evidence: [cell(FILES.skills, detail.id, own, roll.column)],
      });
    }

    // --- no-op ------------------------------------------------------------------------------------------------
    for (const row of rows.filter((entry) => entry.key === detail.id || entry.file === FILES.missiles)) {
      for (const column of columnsOf(row)) {
        const text = row.row.str(column);
        if (!/[(/<>=?]/.test(text) || !/[a-z]/i.test(text)) continue;
        const node = parseCalc(text);
        for (const division of truncatingDivisions(node))
          add({
            kind: 'no-op',
            ref: `division:${row.key}:${column}`,
            says: `${row.key} ${column} = ${text}`,
            gives: `${String(Math.trunc(divide(division)))} for ${division}, a division of two constants in the game's integer math`,
            evidence: [cell(row.file, row.key, row.row, column)],
          });
        if (row.file !== FILES.skills) continue;
        const calcRow = source.skill(row.key);
        if (calcRow === undefined) continue;
        for (const gate of constantGates(node, calcRow, source))
          add({
            kind: 'no-op',
            ref: `gate:${row.key}:${column}`,
            says: `${row.key} ${column} = ${text}`,
            gives: `a condition that is always ${gate.value === 0 ? 'off (0)' : 'on'} whatever the levels, hard points and stats it reads: ${gate.text}`,
            evidence: [cell(row.file, row.key, row.row, column)],
          });
      }
    }
  }
  return { notes, warnings };
}

const CLASS_LABELS: Readonly<Record<string, string>> = {
  ama: 'Amazon',
  sor: 'Sorceress',
  nec: 'Necromancer',
  pal: 'Paladin',
  bar: 'Barbarian',
  dru: 'Druid',
  ass: 'Assassin',
  war: 'Warlock',
};
const classLabel = (code: string) => CLASS_LABELS[code] ?? code;

/** skilldesc column prefix and number of a line key (`desc3` → desc, 3; `dsc2-1` → dsc2, 1) */
function lineSlot(key: string): { prefix: string; n: string } {
  const match = /^(desc|dsc2|dsc3)-?(\d)$/.exec(key);
  return { prefix: match?.[1] ?? 'desc', n: match?.[2] ?? '1' };
}

function slotCells(slot: { prefix: string; n: string }, key: string, desc: TsvRow, parts: readonly string[]): SkillNoteEvidence[] {
  return parts.map((part) => cell(FILES.skilldesc, key, desc, `${slot.prefix}${part}${slot.n}`));
}

/** The synergy skill name of a dsc3 line (its textb), for a format string with %s */
function synergyName(line: SkillCalcLine, texts: readonly string[]): string | undefined {
  return line.b === undefined ? undefined : texts[line.b];
}

interface SynergyClaim {
  value: number;
  /** "per 3 Levels" → 3 */
  per: number;
  percent: boolean;
  /** The shown line the bonus is about */
  noun: RegExp;
}

/**
 * "+5% Fire Damage per Level", "+0.5 Seconds Duration per Level", "+1 per 3 Levels": the number, the divisor, % or
 * flat and the shown lines it is about (those naming the bonus's noun: "Fire Damage", "Duration"); null when the text
 * has no number before its noun
 */
function synergyClaim(text: string): SynergyClaim | null {
  const match = /^\s*([+-]?\d+(?:\.\d+)?)(%?)\s+(.*?)\s+(?:per|every)\s+(?:(\d+)\s+)?(?:base\s+)?levels?\b/i.exec(text);
  if (match === null) return null;
  const [, value = '', percent = '', rawNoun = ''] = match;
  const per = match.at(4);
  const noun = rawNoun.replace(/^(seconds?|yards?)\s+/i, '').trim();
  if (noun === '' || /\b(level|levels)\b/i.test(noun)) return null;
  return {
    value: Number(value),
    per: per === undefined ? 1 : Number(per),
    percent: percent === '%',
    noun: /^duration$/i.test(noun) ? /\b(duration|length)\b/i : new RegExp(`\\b${escape(noun)}\\b`, 'i'),
  };
}

/** The value is printed as a percent itself ("Attack Rating: +300%", "Damage: +40%") */
function percentValue(text: string, value: number): boolean {
  return [...text.matchAll(/(\d+(?:\.\d+)?)(%?)/g)].some(([, number, percent]) => Number(number) === Math.abs(value) && percent === '%');
}

function divide(text: string): number {
  const [a = '0', b = '1'] = text.split('/');
  return Number(a) / Number(b);
}

/** Divisions of two constants that do not divide evenly (the game truncates: `16/10` = 1) */
function truncatingDivisions(node: CalcNode): string[] {
  const out: string[] = [];
  const walk = (current: CalcNode): void => {
    switch (current.kind) {
      case 'bin':
        if (
          current.op === '/' &&
          current.left.kind === 'num' &&
          current.right.kind === 'num' &&
          current.right.value !== 0 &&
          current.left.value % current.right.value !== 0
        )
          out.push(`${String(current.left.value)}/${String(current.right.value)}`);
        walk(current.left);
        walk(current.right);
        return;
      case 'neg':
        walk(current.arg);
        return;
      case 'ternary':
        walk(current.cond);
        walk(current.then);
        walk(current.else);
        return;
      case 'call':
        for (const arg of current.args) walk(arg);
        return;
      default:
        return;
    }
  };
  walk(node);
  return out;
}

const COMPARISONS = new Set(['<', '>', '<=', '>=', '==', '!=']);

/** A value range: what a formula can give over every level, hard points and stat */
interface Range {
  lo: number;
  hi: number;
  /** It depends on something that varies (level, hard points, another skill, a stat), not only on constants */
  variable: boolean;
}

const ANY: Range = { lo: -Infinity, hi: Infinity, variable: true };
const exact = (value: number): Range => ({ lo: value, hi: value, variable: false });
const span = (values: readonly number[], variable: boolean): Range =>
  values.some(Number.isNaN) ? ANY : { lo: Math.min(...values), hi: Math.max(...values), variable };
const SKILL_CODES: Readonly<Partial<Record<string, string>>> = {
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`clc${String(i + 1)}`, `calc${String(i + 1)}`])),
  clc0: 'calc10',
  ...Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`ast${String(i + 1)}`, `aurastatcalc${String(i + 1)}`])),
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`pst${String(i + 1)}`, `passivecalc${String(i + 1)}`])),
  ...Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`ps${String(i + 10)}`, `passivecalc${String(i + 10)}`])),
  len: 'auralencalc',
  rng: 'aurarangecalc',
  pets: 'petmax',
  skpt: 'skpoints',
};
const PARAM_PAIRS: Readonly<Record<string, readonly [number, number]>> = {
  '12': [1, 2],
  '34': [3, 4],
  '56': [5, 6],
  '78': [7, 8],
  '91': [9, 10],
  '21': [11, 12],
  '43': [13, 14],
  '65': [15, 16],
  '87': [17, 18],
  '92': [19, 20],
};
/** Recursion depth of calc reads in the range evaluation */
const RANGE_DEPTH = 8;

/**
 * The range a skills.txt formula can take over skill levels 1..110, every number of hard points and every stat (stats
 * and other skills' calcs are unbounded): a sound over-approximation of the game's integer math. Codes and the
 * skill() hard points / levels of other rows are bounded by their columns.
 */
function rangeOf(node: CalcNode, row: SkillCalcRow, source: SkillCalcSource, depth = 0): Range {
  const param = (n: number) => {
    const value = row[`Param${String(n)}`];
    return typeof value === 'number' ? value : 0;
  };
  const maxlvl = (target: SkillCalcRow | undefined) => {
    const value = target?.maxlvl;
    return typeof value === 'number' && value > 0 ? value : MEASURE_POINTS;
  };
  switch (node.kind) {
    case 'num':
      return exact(node.value);
    case 'neg': {
      const arg = rangeOf(node.arg, row, source, depth);
      return { lo: -arg.hi, hi: -arg.lo, variable: arg.variable };
    }
    case 'code': {
      const code = node.code.slice(0, 4);
      // A skill another one reads while the character lacks it is evaluated at level 0 (the engine)
      if (code === 'lvl') return { lo: 0, hi: MAX_LEVEL, variable: true };
      if (code === 'ulvl') return { lo: 1, hi: MAX_LEVEL, variable: true };
      if (code === 'blvl') return { lo: 0, hi: maxlvl(row), variable: true };
      const par = /^(?:par|pa)(\d+)$/.exec(node.code);
      if (par?.[1] !== undefined) return exact(param(Number(par[1])));
      const pair = /^(ln|dm)(\d\d)$/.exec(code);
      if (pair?.[2] !== undefined) {
        const [p, q] = PARAM_PAIRS[pair[2]] ?? [0, 0];
        const a = param(p);
        const b = param(q);
        return pair[1] === 'ln' ? span([a, a + (MAX_LEVEL - 1) * b], b !== 0) : span([a, b], a !== b);
      }
      const column = SKILL_CODES[code];
      if (column === undefined || depth >= RANGE_DEPTH) return ANY;
      const cellValue = row[column];
      if (typeof cellValue === 'number') return exact(cellValue);
      if (cellValue === undefined || cellValue === '') return exact(0);
      return rangeOf(parseCalc(cellValue), row, source, depth + 1);
    }
    case 'bin': {
      const left = rangeOf(node.left, row, source, depth);
      const right = rangeOf(node.right, row, source, depth);
      const variable = left.variable || right.variable;
      const truth = (value: boolean | null): Range => (value === null ? { lo: 0, hi: 1, variable } : { ...exact(Number(value)), variable });
      switch (node.op) {
        case '+':
          return span([left.lo + right.lo, left.hi + right.hi], variable);
        case '-':
          return span([left.lo - right.hi, left.hi - right.lo], variable);
        case '*': {
          if ((left.lo === 0 && left.hi === 0) || (right.lo === 0 && right.hi === 0)) return { ...exact(0), variable };
          return span([left.lo * right.lo, left.lo * right.hi, left.hi * right.lo, left.hi * right.hi], variable);
        }
        case '/': {
          if (right.lo <= 0 && right.hi >= 0) return { ...ANY, variable };
          const quotients = [left.lo / right.lo, left.lo / right.hi, left.hi / right.lo, left.hi / right.hi];
          return span([Math.trunc(Math.min(...quotients)), Math.trunc(Math.max(...quotients))], variable);
        }
        case '<':
          return truth(left.hi < right.lo ? true : left.lo >= right.hi ? false : null);
        case '>':
          return truth(left.lo > right.hi ? true : left.hi <= right.lo ? false : null);
        case '<=':
          return truth(left.hi <= right.lo ? true : left.lo > right.hi ? false : null);
        case '>=':
          return truth(left.lo >= right.hi ? true : left.hi < right.lo ? false : null);
        case '==':
          return truth(
            left.lo === left.hi && right.lo === right.hi && left.lo === right.lo
              ? true
              : left.hi < right.lo || left.lo > right.hi
                ? false
                : null
          );
        case '!=':
          return truth(
            left.lo === left.hi && right.lo === right.hi && left.lo === right.lo
              ? false
              : left.hi < right.lo || left.lo > right.hi
                ? true
                : null
          );
        default:
          return left.variable || right.variable || !Number.isFinite(left.lo) ? ANY : exact(left.lo ** right.lo);
      }
    }
    case 'ternary': {
      const cond = rangeOf(node.cond, row, source, depth);
      const then = rangeOf(node.then, row, source, depth);
      const otherwise = rangeOf(node.else, row, source, depth);
      if (cond.lo > 0 || cond.hi < 0) return { ...then, variable: then.variable || cond.variable };
      if (cond.lo === 0 && cond.hi === 0) return { ...otherwise, variable: otherwise.variable || cond.variable };
      return span([then.lo, then.hi, otherwise.lo, otherwise.hi], true);
    }
    case 'call': {
      const args = node.args.map((arg) => rangeOf(arg, row, source, depth));
      const variable = args.some((arg) => arg.variable);
      if (node.name === 'min' || node.name === 'max') {
        const pick = node.name === 'min' ? Math.min : Math.max;
        return { lo: pick(...args.map((arg) => arg.lo)), hi: pick(...args.map((arg) => arg.hi)), variable };
      }
      const link = node.args[0]?.kind === 'link' ? node.args[0].link : undefined;
      if (node.name === 'skill' && link !== undefined) {
        const field = (link.fields[0] ?? '').toLowerCase();
        if (field === 'blvl') return { lo: 0, hi: maxlvl(source.skill(link.name)), variable: true };
        if (field === 'lvl') return { lo: 0, hi: MAX_LEVEL, variable: true };
      }
      return ANY;
    }
    default:
      return ANY;
  }
}

/**
 * Comparisons and ternary conditions of a skills.txt formula whose truth value is the same for every level, hard
 * points and stat although they read something that varies: Abyss's `(1+skill('Abyss Passive'.lvl)>0)` (`+` binds
 * first: always 1), Maelstrom Cascade's `clc6?…` on a calc that is 1 or 2. Decided by value ranges (`rangeOf`), so a
 * reported gate is constant for sure; the outermost one of a formula part is reported.
 */
function constantGates(node: CalcNode, row: SkillCalcRow, source: SkillCalcSource): { text: string; value: number }[] {
  const out: { text: string; value: number }[] = [];
  const check = (candidate: CalcNode): boolean => {
    const range = rangeOf(candidate, row, source);
    if (!range.variable) return false;
    const on = range.lo > 0 || range.hi < 0;
    const off = range.lo === 0 && range.hi === 0;
    if (!on && !off) return false;
    out.push({ text: formatCalc(candidate), value: off ? 0 : 1 });
    return true;
  };
  const walk = (current: CalcNode): void => {
    switch (current.kind) {
      case 'bin':
        if (COMPARISONS.has(current.op) && check(current)) return;
        walk(current.left);
        walk(current.right);
        return;
      case 'neg':
        walk(current.arg);
        return;
      case 'ternary':
        if (!(current.cond.kind === 'bin' && COMPARISONS.has(current.cond.op)) && check(current.cond)) {
          walk(current.then);
          walk(current.else);
          return;
        }
        walk(current.cond);
        walk(current.then);
        walk(current.else);
        return;
      case 'call':
        for (const arg of current.args) walk(arg);
        return;
      default:
        return;
    }
  };
  walk(node);
  return out;
}
