#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = join(__dirname, '..', 'test-fixtures');

const gemsHtml = readFileSync(join(FIXTURES_DIR, 'gems.htm'), 'utf-8');
const dom = new JSDOM(gemsHtml);
const doc = dom.window.document;

// Every socketable is one `.esr-gem` grid; its name sits in `.esr-gem-name` (ESR 3.4 markup, see
// src/features/data-sync/parsers/shared/socketableBlocks.ts)
const nameElements = doc.querySelectorAll('.esr-gem .esr-gem-name');
if (nameElements.length === 0) {
  console.error('No socketables found in test-fixtures/gems.htm: has the page layout changed?');
  process.exit(1);
}

const runes = [];
const nonRunes = [];

for (const nameElement of nameElements) {
  const name = nameElement.textContent?.replace(/\s+/g, ' ').trim();
  if (!name) continue;

  // The colour of the name: `<span class="esr-gem-name"><FONT COLOR="PURPLE">Name</FONT></span>`; LoD runes (and
  // diamonds) are printed without a font
  const color = nameElement.querySelector('font[color]')?.getAttribute('color') ?? null;

  if (name.endsWith(' Rune')) {
    runes.push({ name, color });
  } else {
    nonRunes.push({ name, color });
  }
}

// Group runes by color
const runesByColor = new Map();
for (const rune of runes) {
  const key = rune.color || 'NO_COLOR';
  if (!runesByColor.has(key)) {
    runesByColor.set(key, []);
  }
  runesByColor.get(key).push(rune.name);
}

// Output runes by color
console.log(`=== RUNES (${runes.length} total) ===`);
console.log('');

// LoD runes (no color)
const lodRunes = runesByColor.get('NO_COLOR') || [];
if (lodRunes.length > 0) {
  console.log(`LoD Runes (no color): ${lodRunes.length}`);
  console.log(lodRunes.join(', '));
  console.log('');
}

// Colored runes, grouped by color (dynamically discovered).
// ESR runes use the 7 tier colors (WHITE ... PURPLE); Kanji runes use another color (BLUE until ESR 3.12, #EED68D since 3.2).
const coloredRunes = [];
for (const [color, names] of runesByColor) {
  if (color !== 'NO_COLOR') {
    coloredRunes.push(...names);
    console.log(`Colored Runes (${color}): ${names.length}`);
    console.log(names.join(', '));
    console.log('');
  }
}

// Output non-runes (gems, crystals, etc.)
console.log(`=== NON-RUNES (${nonRunes.length} total) ===`);
console.log(nonRunes.map((item) => item.name).join(', '));
console.log('');

// Summary
console.log('=== SUMMARY ===');
console.log(`LoD Runes: ${lodRunes.length}`);
console.log(`Colored Runes (ESR + Kanji): ${coloredRunes.length}`);
console.log(`Non-Runes (gems/crystals): ${nonRunes.length}`);
console.log(`Total: ${runes.length + nonRunes.length} socketables`);
