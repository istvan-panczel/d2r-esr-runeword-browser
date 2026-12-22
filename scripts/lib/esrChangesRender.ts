/**
 * The page of `npm run esr:changes`: a cover with the counts per section and verdict, one table per section
 * (item, verdict, summary, old → new), the sections without changes, what was collapsed and the other changes. An A4
 * print layout with its own light colours, the same look as the earlier hand-made item change reports.
 */
import { ALL_SECTIONS, VERDICTS, type ChangeEntry, type ChangeLine, type ChangesFile, type Verdict } from './esrChanges.ts';
import { escapeHtml } from './reportPdf.ts';

const VERDICT_MEANINGS: Readonly<Record<Verdict, string>> = {
  buff: 'clearly better',
  nerf: 'clearly worse',
  mixed: 'some up, some down (or depends on build)',
  rework: 'new role or stat set — better or worse depends on your build',
  fix: 'text or bug fix, no stat change',
  new: 'added in this version',
  removed: 'taken out of the game',
};

/** The order the legend and the counts use */
const VERDICT_ORDER: readonly Verdict[] = ['nerf', 'buff', 'mixed', 'rework', 'fix', 'new', 'removed'];

const STYLE = `
@page { size: A4; margin: 12mm 10mm 14mm 10mm; }
:root { --ink:#1b1b1f; --muted:#5d5d66; --line:#d9d9de; --head:#f1f1f4;
  --buff:#1e7a34; --buff-bg:#e3f4e7; --nerf:#b3261e; --nerf-bg:#fbe6e4; --mixed:#8a5a00; --mixed-bg:#fdf0d5;
  --rework:#8a4b00; --rework-bg:#fde6cc; --fix:#3b5b8c; --fix-bg:#e4ecf7; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin:0; background:#fff; color:var(--ink); font: 8.6pt/1.32 "Helvetica Neue", Helvetica, Arial, sans-serif; }
h1 { font-size: 20pt; margin: 0 0 2mm; letter-spacing: -0.01em; }
h2 { font-size: 12.5pt; margin: 5mm 0 2mm; border-bottom: 1.5px solid var(--ink); padding-bottom: 1mm; break-after: avoid; }
.hc { font-size: 8.5pt; font-weight: normal; color: var(--muted); margin-left: 2mm; }
.src { color: var(--muted); margin: 0 0 3mm; font-size: 9.5pt; }
.summary { display:flex; gap:6mm; align-items:center; font-size:10pt; margin-bottom:2.5mm; flex-wrap: wrap; }
.cnt { border-collapse: collapse; margin: 0 0 2.5mm; font-size: 8.6pt; }
.cnt th, .cnt td { border-bottom: 1px solid var(--line); padding: 1mm 3mm 1mm 0; text-align:left; }
.cnt td:last-child { white-space: nowrap; }
.legend { font-size: 8.2pt; line-height: 1.9; margin: 1mm 0; }
.note, .intro { color: var(--muted); font-size: 8.2pt; margin: 1mm 0 2mm; }
.muted { color: var(--muted); }
.b { display:inline-block; font-size:7pt; font-weight:700; letter-spacing:.04em; padding:.3mm 1.4mm; border-radius:1mm; white-space:nowrap; }
.b-buff { color:var(--buff); background:var(--buff-bg); border:1px solid var(--buff); }
.b-nerf { color:var(--nerf); background:var(--nerf-bg); border:1px solid var(--nerf); }
.b-mixed { color:var(--mixed); background:var(--mixed-bg); border:1px solid var(--mixed); }
.b-rework { color:var(--rework); background:var(--rework-bg); border:1px solid var(--rework); }
.b-fix, .b-new, .b-removed, .b-pending { color:var(--fix); background:var(--fix-bg); border:1px solid var(--fix); }
table.t { width:100%; border-collapse: collapse; table-layout: fixed; }
table.t thead { display: table-header-group; }
table.t th { background: var(--head); text-align:left; font-size:8pt; padding:1.2mm 1.5mm; border-bottom:1px solid #b9b9c0; }
table.t td { vertical-align: top; padding:1.3mm 1.5mm; border-bottom:1px solid var(--line); overflow-wrap: anywhere; }
table.t tr { break-inside: avoid; page-break-inside: avoid; }
table.t tr.long { break-inside: auto; page-break-inside: auto; }
col.c1 { width: 17%; } col.c2 { width: 9%; } col.c3 { width: 27%; } col.c4 { width: 47%; }
.base { color: var(--muted); font-size: 7.6pt; }
.chg { font-size: 7.9pt; }
.l { margin: 0 0 .6mm; padding-left: 3mm; text-indent: -3mm; }
.pt { margin: 1mm 0 .5mm; font-size: 7.2pt; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: .03em; }
.pt:first-child { margin-top: 0; }
.lab { color: var(--muted); }
.old { color: var(--muted); text-decoration: line-through; text-decoration-color: #9a9aa3; }
.new { font-weight: 600; }
.arr { color: var(--muted); }
.mk { display:inline-block; width:3mm; text-indent:0; font-weight:700; }
.rem { color: var(--nerf); } .add { color: var(--buff); }
.rem-i { color: var(--nerf); } .add-i { color: var(--buff); }
.box { background:#fafafb; border:1px solid var(--line); border-radius:1.5mm; padding: 0 3mm 2mm; margin-top: 4mm; }
.box h2 { border-bottom-width: 1px; }
.box p, .box li { font-size: 8.4pt; }
.box ul { margin: 1mm 0; padding-left: 4.5mm; }
.box li { margin-bottom: .8mm; }
.keep { break-inside: avoid; }
`;

/** Rows with more lines than this may break across pages (a row taller than a page cannot be kept whole) */
const LONG_ROW_LINES = 40;

function pill(verdict: ChangeEntry['verdict']): string {
  return `<span class="b b-${verdict}">${verdict.toUpperCase()}</span>`;
}

function verdictCounts(entries: readonly ChangeEntry[]): string {
  return VERDICT_ORDER.map((verdict) => ({ verdict, count: entries.filter((entry) => entry.verdict === verdict).length }))
    .filter(({ count }) => count > 0)
    .map(({ verdict, count }) => `${pill(verdict)}&nbsp;${String(count)}`)
    .join(' ');
}

function renderLine(line: ChangeLine): string {
  const label = line.label === undefined ? '' : `<span class="lab">${escapeHtml(line.label)}:</span> `;
  if (line.kind === 'changed')
    return `<div class="l">${label}<span class="old">${escapeHtml(line.old ?? '')}</span> <span class="arr">→</span> <span class="new">${escapeHtml(line.new ?? '')}</span></div>`;
  if (line.kind === 'added') return `<div class="l"><span class="mk add">+</span>${label}${escapeHtml(line.text ?? '')}</div>`;
  if (line.kind === 'removed') return `<div class="l"><span class="mk rem">−</span>${label}${escapeHtml(line.text ?? '')}</div>`;
  return `<div class="l">${label}${escapeHtml(line.text ?? '')}</div>`;
}

function renderLines(lines: readonly ChangeLine[]): string {
  let part = '';
  return lines
    .map((line) => {
      const heading = (line.part ?? '') !== part && (line.part ?? '') !== '' ? `<div class="pt">${escapeHtml(line.part ?? '')}</div>` : '';
      part = line.part ?? '';
      return heading + renderLine(line);
    })
    .join('');
}

function renderEntry(entry: ChangeEntry): string {
  const renamed =
    entry.status === 'renamed' && entry.oldName !== undefined ? `<div class="base">was “${escapeHtml(entry.oldName)}”</div>` : '';
  const sub = entry.sub === '' ? '' : `<div class="base">${escapeHtml(entry.sub)}</div>`;
  return `<tr${entry.lines.length > LONG_ROW_LINES ? ' class="long"' : ''}><td><b>${escapeHtml(entry.name)}</b>${renamed}${sub}</td><td>${pill(entry.verdict)}</td><td>${escapeHtml(entry.summary)}</td><td class="chg">${renderLines(entry.lines)}</td></tr>`;
}

/** The complete page, styled for printing */
export function renderChanges(file: ChangesFile): string {
  const bySection = (id: string) => file.entries.filter((entry) => entry.section === id);
  const changedSections = file.sections.filter((section) => bySection(section.id).length > 0);
  const quietSections = file.sections.filter((section) => bySection(section.id).length === 0);

  const countRows = file.sections
    .map((section) => {
      const entries = bySection(section.id);
      const skipped = file.inputs.skipped[section.id];
      const verdicts =
        entries.length > 0 ? verdictCounts(entries) : `<span class="muted">${skipped === undefined ? 'no changes' : 'not compared'}</span>`;
      return `<tr><td>${escapeHtml(section.label)}</td><td>${skipped !== undefined && entries.length === 0 ? '–' : String(entries.length)}</td><td>${verdicts}</td></tr>`;
    })
    .join('\n');

  const used = new Set(file.entries.map((entry) => entry.verdict));
  const legend = VERDICTS.filter((verdict) => used.has(verdict))
    .sort((a, b) => VERDICT_ORDER.indexOf(a) - VERDICT_ORDER.indexOf(b))
    .map((verdict) => `${pill(verdict)} ${VERDICT_MEANINGS[verdict]}`)
    .join(' &nbsp; ');

  const tables = changedSections
    .map((section) => {
      const hint = section.hint === undefined ? '' : ` <span class="hc">${escapeHtml(section.hint)}</span>`;
      const intro = section.intro === undefined || section.intro === '' ? '' : `<p class="intro">${escapeHtml(section.intro)}</p>`;
      return `<section><h2>${escapeHtml(section.label)}${hint}</h2>${intro}<table class="t"><colgroup><col class="c1"><col class="c2"><col class="c3"><col class="c4"></colgroup><thead><tr><th>Item</th><th>Verdict</th><th>Summary</th><th>Old → New</th></tr></thead><tbody>${bySection(section.id).map(renderEntry).join('')}</tbody></table></section>`;
    })
    .join('\n');

  const quiet =
    quietSections.length === 0
      ? ''
      : `<section class="keep"><h2>No changes</h2><ul class="note">${quietSections
          .map((section) => {
            const skipped = file.inputs.skipped[section.id];
            const text = file.noChanges[section.id] ?? (skipped === undefined ? 'No changes.' : `Not compared: ${skipped}`);
            return `<li><b>${escapeHtml(section.label)}:</b> ${escapeHtml(text)}</li>`;
          })
          .join('')}</ul></section>`;

  const labels = new Map(file.sections.map((section) => [section.id, section.label]));
  const collapsed =
    file.collapsed.length === 0
      ? ''
      : `<section class="keep box"><h2>Not listed one by one</h2><ul>${file.collapsed
          .map((note) => {
            const label = note.section === ALL_SECTIONS ? 'Everywhere' : (labels.get(note.section) ?? note.section);
            return `<li><b>${escapeHtml(label)}:</b> ${escapeHtml(note.text)}</li>`;
          })
          .join('')}</ul></section>`;

  const other =
    file.other.length === 0
      ? ''
      : `<section class="keep box"><h2>Other changes</h2><ul>${file.other
          .map((item) => `<li><b>${escapeHtml(item.title)}:</b> ${escapeHtml(item.text)}</li>`)
          .join('')}</ul></section>`;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(file.title)}</title><style>
${STYLE}
</style></head><body><header class="cover">
<h1>${escapeHtml(file.title)}</h1>
<p class="src">${escapeHtml(file.source)}</p>
<div class="summary"><div><b>${String(file.entries.length)}</b> changes in <b>${String(changedSections.length)}</b> sections</div><div>${verdictCounts(file.entries)}</div></div>
<table class="cnt"><thead><tr><th>Section</th><th>Changed</th><th>By verdict</th></tr></thead><tbody>
${countRows}
</tbody></table>
<p class="legend">${legend}</p>
<p class="note">Lines marked <span class="old">old</span> → <span class="new">new</span> changed value; <span class="rem-i">− removed</span>; <span class="add-i">+ added</span>. ${escapeHtml(file.note)}</p>
</header>
${tables}
${quiet}
${collapsed}
${other}
</body></html>
`;
}
