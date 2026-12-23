import { describe, expect, it } from 'vitest';
import { cleanDocsHtml, docsGrids, gridRows } from './docsGrid.ts';

const PAGE = `<html><body><div class="esr-body">
<!-- <div class="dg dg-legacy dg-2"><div class="dg-r"><div class="dg-c">commented out</div><div class="dg-c">x</div></div></div> -->
<div class="dg dg-legacy dg-2" style="--cols:repeat(2,minmax(0,1fr))"><div class="dg-note">
  <font size="-1">An intro.<br>Second line.</font></span>
</div></div>
<h2 class="esr-group-t">Corruption Outcomes</h2>
<div class="dg dg-legacy dg-2"><div class="dg-h"><div class="dg-c"><div>Input(s)</div></div><div class="dg-c"><div>Outcome(s)</div></div></div><div class="dg-r"><div class="dg-c" data-label="Input(s)"><div>
  <font color="red">Shard</font>
</div></div><div class="dg-c" data-label="Outcome(s)"><div>Same Item<br>+1</div></div></div></div>
<section class="dg dg-mid esr-uniq">
<h2 class="dg-t"><a class="esr-top-link" href="#top">&#9650;</a>Mythical Unique Weapons</h2>
<div class="dg-h"><div>Name</div><div>Notes</div></div>
<div class="dg-r"><div class="dg-c k"><div><b>Mjolnir</b></div></div><div class="dg-c w" data-label="Notes"><div class="note">A <div>nested</div> note</div></div></div>
<div class="dg-r"><div class="dg-c k"><div><b>One cell</b></div></div></div>
</section>
</div></body></html>`;

describe('docsGrids', () => {
  const grids = docsGrids(PAGE);

  it('reads every grid in page order, without the commented-out one', () => {
    expect(grids.map((grid) => grid.rows.length)).toEqual([0, 1, 2]);
  });

  it('reads the note row, the header cells and the title row', () => {
    expect(grids[0].notes.map((note) => note.replace(/\s+/g, ' ').trim())).toEqual([
      '<font size="-1">An intro.<br>Second line.</font></span>',
    ]);
    expect(grids[1].header).toEqual(['<div>Input(s)</div>', '<div>Outcome(s)</div>']);
    expect(grids[2].title).toBe('<a class="esr-top-link" href="#top">&#9650;</a>Mythical Unique Weapons');
    expect(grids[2].header).toEqual(['Name', 'Notes']);
  });

  it('gives a grid the section heading in front of it, once', () => {
    expect(grids.map((grid) => grid.heading)).toEqual(['', 'Corruption Outcomes', '']);
  });

  it('returns the inner HTML of each cell, nested elements included', () => {
    expect(grids[1].rows[0].map((cell) => cell.replace(/\s+/g, ' ').trim())).toEqual([
      '<div> <font color="red">Shard</font> </div>',
      '<div>Same Item<br>+1</div>',
    ]);
    expect(grids[2].rows[0][1]).toBe('<div class="note">A <div>nested</div> note</div>');
  });

  it('gridRows keeps the rows with several cells of every grid', () => {
    expect(gridRows(PAGE)).toHaveLength(2);
    expect(gridRows('<table><tr><td>a</td><td>b</td></tr></table>')).toEqual([]);
  });

  it('survives a slice of a page: closing tags without their opening tag are skipped', () => {
    expect(docsGrids(`</div></div>${PAGE}`)).toHaveLength(3);
  });
});

describe('cleanDocsHtml', () => {
  it('removes comments, scripts and styles and keeps the rest as it is', () => {
    expect(cleanDocsHtml('<p>a</p><!-- <div class="dg"> --><script>x()</script><style>.a{}</style><p>b</p>')).toBe('<p>a</p><p>b</p>');
    expect(cleanDocsHtml('<div class="dg"><div class="dg-r">kept</div></div>')).toBe('<div class="dg"><div class="dg-r">kept</div></div>');
  });

  it('removes a block that only forms once another one is gone', () => {
    expect(cleanDocsHtml('a<scr<!-- x -->ipt>alert(1)</script>b')).toBe('ab');
    expect(cleanDocsHtml('a<!-<!-- x -->- hidden -->b')).toBe('ab');
  });

  it('removes whichever block starts first, whole', () => {
    expect(cleanDocsHtml('a<!-- <script>x()</script> -->b')).toBe('ab');
    expect(cleanDocsHtml('a<script>if (x) { /* <!-- */ }</script>b<!-- c -->d')).toBe('abd');
    expect(cleanDocsHtml('a<style>/* <script> */</style>b')).toBe('ab');
  });

  it('reads end tags and comment ends the way a browser does', () => {
    expect(cleanDocsHtml('a<script src="x.js">x()</script foo="bar">b')).toBe('ab');
    expect(cleanDocsHtml('a<STYLE>.a{}</style\n >b')).toBe('ab');
    expect(cleanDocsHtml('a<!-- x --!>b')).toBe('ab');
  });
});
