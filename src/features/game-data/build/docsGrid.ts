/**
 * Reader for the grids of ESR's official docs pages (since ESR 3.4), shared by every page reader of the generator.
 *
 * ESR 3.4 rebuilt the pages: a `<table>` became a grid element (`<div class="dg …">` or `<section class="dg …">`) whose
 * children are the old rows:
 * - `.dg-t`: the title row (the old one-cell `colspan` row; a `div`, or an `h2` / `h3` on the item pages),
 * - `.dg-note`: a one-cell text row (the intro),
 * - `.dg-h`: the header row,
 * - `.dg-r`: a data row whose `.dg-c` children are the old cells.
 * A section title that used to be a table of its own is an `<h2 class="esr-group-t">` in front of the grid.
 *
 * The reader has no DOM (it runs in Node and in the tests): it walks the `div` / `section` / heading tags, keeps their
 * nesting and returns the inner HTML of titles and cells, the shape the page readers already worked with. Other tags
 * (the old `<font>` runs, stray `</span>`) are left inside the cell HTML untouched.
 */

export interface DocsGrid {
  /** Text HTML of the `<h2 class="esr-group-t">` between the previous grid and this one; '' when there is none */
  heading: string;
  /** Inner HTML of the grid's title row (`.dg-t`); '' when the grid has none */
  title: string;
  /** Inner HTML of the grid's one-cell text rows (`.dg-note`) */
  notes: string[];
  /** Inner HTML of the header cells (`.dg-h`); empty when the grid has no header row */
  header: string[];
  /** Inner HTML of the cells of every data row (`.dg-r`), in page order */
  rows: string[][];
  /** Offset of the grid's opening tag in the cleaned page (comments, scripts and styles removed: `cleanDocsHtml`) */
  start: number;
}

interface GridNode {
  classes: string[];
  /** Offset of the opening tag */
  start: number;
  innerStart: number;
  innerEnd: number;
  children: GridNode[];
}

const TRACKED_TAG = /<(\/?)(div|section|h[1-6])\b([^>]*)>/gi;
const CLASS_ATTRIBUTE = /\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i;

/**
 * The page without comments, scripts and styles (a commented-out block must not open or close a grid). Whichever of
 * the three starts first is removed, as a browser reads the page, and the one replace is repeated until nothing is
 * left, so a block that only forms once another is gone goes too. One replace whose result goes straight back into
 * the loop is what CodeQL js/incomplete-multi-character-sanitization accepts (a chain of three was still reported);
 * an end tag may hold anything before its `>` and a comment may end in `--!>` (js/bad-tag-filter).
 */
export function cleanDocsHtml(html: string): string {
  let current = html;
  let previous: string;
  do {
    previous = current;
    current = current.replace(/<!--[\s\S]*?--!?>|<script\b[\s\S]*?<\/script\b[^>]*>|<style\b[\s\S]*?<\/style\b[^>]*>/gi, '');
  } while (current !== previous);
  return current;
}

/** The nesting of the page's `div`, `section` and heading elements. Unmatched closing tags are skipped. */
function readNodes(html: string): GridNode[] {
  const roots: GridNode[] = [];
  const open: { tag: string; node: GridNode }[] = [];
  for (const match of html.matchAll(TRACKED_TAG)) {
    const tag = match[2].toLowerCase();
    if (match[1] === '') {
      const classMatch = CLASS_ATTRIBUTE.exec(match[3]);
      const classes = (classMatch?.[1] ?? classMatch?.[2] ?? '').split(/\s+/).filter((name) => name !== '');
      const node: GridNode = {
        classes,
        start: match.index,
        innerStart: match.index + match[0].length,
        innerEnd: html.length,
        children: [],
      };
      (open.at(-1)?.node.children ?? roots).push(node);
      open.push({ tag, node });
      continue;
    }
    const at = open.map((entry) => entry.tag).lastIndexOf(tag);
    if (at === -1) continue;
    // Elements left open inside the closed one end where it ends
    for (const entry of open.splice(at)) entry.node.innerEnd = match.index;
  }
  return roots;
}

function* walk(nodes: readonly GridNode[]): Generator<GridNode> {
  for (const node of nodes) {
    yield node;
    // A grid's own rows are read from the grid; grids are not nested on the ESR pages
    if (!node.classes.includes('dg')) yield* walk(node.children);
  }
}

/** Every grid of a docs page, in page order. */
export function docsGrids(pageHtml: string): DocsGrid[] {
  const html = cleanDocsHtml(pageHtml);
  const inner = (node: GridNode) => html.slice(node.innerStart, node.innerEnd);
  const grids: DocsGrid[] = [];
  let heading = '';
  for (const node of walk(readNodes(html))) {
    if (node.classes.includes('esr-group-t')) {
      heading = inner(node);
      continue;
    }
    if (!node.classes.includes('dg')) continue;
    const grid: DocsGrid = { heading, title: '', notes: [], header: [], rows: [], start: node.start };
    heading = '';
    for (const child of node.children) {
      if (child.classes.includes('dg-t')) grid.title = inner(child);
      else if (child.classes.includes('dg-note')) grid.notes.push(inner(child));
      else if (child.classes.includes('dg-h')) grid.header = child.children.map(inner);
      else if (child.classes.includes('dg-r')) grid.rows.push(child.children.filter((cell) => cell.classes.includes('dg-c')).map(inner));
    }
    grids.push(grid);
  }
  return grids;
}

/** The data rows of every grid of a page with more than one cell, in page order (the old "every `<tr>` of the page"). */
export function gridRows(pageHtml: string): string[][] {
  return docsGrids(pageHtml).flatMap((grid) => grid.rows.filter((cells) => cells.length > 1));
}
