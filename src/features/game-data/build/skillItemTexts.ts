/**
 * Official texts that explain an item skill without a description of its own: the granting item's tooltip string (the
 * `mythicaldesc` text the item shows in game) or the note ESR's item page (docs/unique_mythicals.htm, last column)
 * writes about it. Which text explains which skill is a reviewed list (audit 2026-11-14, ESR 3.3.04); the text itself
 * always comes from the files, so a changed string or note shows up, and a missing one is a manifest warning.
 * See docs/features/SKILLS.md ("itemText").
 */
import { gridRows } from './docsGrid.ts';
import { cellParagraphs } from './skillInfoPage.ts';

/** The docs page with the item notes */
export const ITEM_NOTES_PAGE = 'unique_mythicals.htm';
export const ITEM_NOTES_FILE = `docs/${ITEM_NOTES_PAGE}`;

/**
 * skills.txt id → the strings that explain it: a granting item's mythicaldesc text (the item is found by the key), or
 * another text the game shows, named by `label` (Djinn Slayer's attunement skill tooltip, Lilith's Crystallized Tear's
 * misc.txt description). Item tooltip strings are stored bottom-up; `skillTooltip` marks the tooltip of a skill the item
 * gives (skilldesc str long, top-down), shown as "From <item>'s skill tooltip". The skill scrolls' own misc.txt
 * descriptions (spelldescstr) need no entry: bundleSkillDetails reads them from the scroll sources.
 */
export const ITEM_TEXT_STRINGS: Readonly<Partial<Record<string, readonly { key: string; label?: string; skillTooltip?: true }[]>>> = {
  'Blood Empowerment': [{ key: 'rathmaendlesslybleedingspinedesc' }],
  'Celestial Empowerment': [{ key: 'celestialempowermentdesc' }],
  // The Djinn Slayer's attunement skill tooltip (skilldesc str long: top-down, not an item tooltip)
  'Chain Lightning Djinn': [{ key: 'djinnattunement23', label: 'Djinn Slayer', skillTooltip: true }],
  'Fire Swarm': [{ key: 'djinnattunement23', label: 'Djinn Slayer', skillTooltip: true }],
  'Stormshield Chain Lightning': [{ key: 'stormshielddesc' }],
  'Thor Hammer Chain Lightning': [{ key: 'thorhammerdesc' }],
  'Spell Mastery': [{ key: 'lilithteardesc', label: "Lilith's Crystallized Tear" }],
  'Marrow Walking': [{ key: 'marrowwalkdesc' }],
  'Wyrm Wrap Chain Lightning': [{ key: 'wyrmwrapdesc' }],
  'Bloodraven Charge Raven': [{ key: 'bloodravenchargedesc' }],
  'Scosglen Resonance': [{ key: 'scosglenresonancedesc' }],
  'Spectral Maim': [{ key: 'voidcrescentdesc' }],
  'Underworld Empowerment': [{ key: 'orpheusdesc' }],
  'Wild Airs of the Elements': [{ key: 'wildairsdesc' }],
  'Word of God': [{ key: 'workofgoddesc' }],
  'Wraithstep Damage': [{ key: 'wraithstepdesc' }],
  // Redemption's mythicaldesc 1149: the buff it casts on every skill cast
  'Redemption Buff': [{ key: 'redemptiondesc' }],
};

/** skills.txt id → the unique whose note on ITEM_NOTES_PAGE explains it */
export const ITEM_TEXT_NOTES: Readonly<Partial<Record<string, string>>> = {
  'Blizzard Cannon': 'Buriza-Do Kyanon',
  'Bloody Spear': "Rathma's Endlessly Bleeding Spine",
  'Eternal Winter': 'Frostmourne',
  'Monkey King Slam': "Monkey King's Bar",
  'Mjolnir Chaos Lightning': 'Mjolnir',
  'Mythical Decrepify': "Baal's Vile Whisper",
  'Scosglen Resonance': 'Ancient Totem of Scosglen',
  'Spectral Maim': 'Void Crescent of a Thousand Cuts',
};

/**
 * The notes column of a docs item page: item name (the first `<b>` line of the row's first cell) → the last cell's
 * paragraphs, for rows with a notes cell that has text.
 */
export function readItemNotes(html: string): Map<string, string[]> {
  const notes = new Map<string, string[]>();
  for (const cells of gridRows(html)) {
    const first = cells.at(0);
    const last = cells.at(-1);
    if (first === undefined || last === undefined || cells.length < 4) continue;
    const bold = /<b>([\s\S]*?)(?:<br\s*\/?>|<\/b>)/i.exec(first)?.[1];
    if (bold === undefined) continue;
    const name = cellParagraphs(bold).join(' ');
    const text = cellParagraphs(last).map((line) => line.replace(/^\*+\s*/, ''));
    if (name !== '' && text.length > 0 && !notes.has(name)) notes.set(name, text);
  }
  return notes;
}

/** The paragraphs of a note that name the skill (the whole note when none does: it is about that skill only) */
export function notesAbout(text: readonly string[], skillName: string): string[] {
  const named = text.filter((line) => line.toLowerCase().includes(skillName.toLowerCase()));
  return named.length > 0 ? named : [...text];
}
