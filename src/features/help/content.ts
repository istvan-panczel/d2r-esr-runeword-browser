/**
 * The hand-written lists (content/help/*.md), bundled into the page chunk as text and parsed once. Replacing a file with a
 * re-checked one is all an update takes; helpContent.test.ts checks the format, the ids, the skill links and that nothing
 * private ships (docs/features/HELP-WITH-THE-APP.md "Content").
 */
import skillsText from '../../../content/help/skills.md?raw';
import factsText from '../../../content/help/facts.md?raw';
import characterText from '../../../content/help/character.md?raw';
import itemsText from '../../../content/help/items.md?raw';
import lootFilterText from '../../../content/help/loot-filter.md?raw';
import endgameText from '../../../content/help/endgame.md?raw';
import dataText from '../../../content/help/data.md?raw';
import otherText from '../../../content/help/other.md?raw';
import { parseHelpContent, type HelpContent } from './engine/helpContent';
import type { HelpContentTab } from './engine/helpTabs';

const TEXTS: Readonly<Record<HelpContentTab, string>> = {
  skills: skillsText,
  facts: factsText,
  character: characterText,
  items: itemsText,
  'loot-filter': lootFilterText,
  endgame: endgameText,
  data: dataText,
  other: otherText,
};

export const HELP_CONTENT: Readonly<Record<HelpContentTab, HelpContent>> = {
  skills: parseHelpContent(TEXTS.skills).content,
  facts: parseHelpContent(TEXTS.facts).content,
  character: parseHelpContent(TEXTS.character).content,
  items: parseHelpContent(TEXTS.items).content,
  'loot-filter': parseHelpContent(TEXTS['loot-filter']).content,
  endgame: parseHelpContent(TEXTS.endgame).content,
  data: parseHelpContent(TEXTS.data).content,
  other: parseHelpContent(TEXTS.other).content,
};
