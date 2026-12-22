import type { Ascendancy, AscendancyChallenge, AscendancySection, AscendancyTier } from '@/core/db';
import { stripHtmlTags } from '@/lib/html';
import { decodeHtmlEntities, extractCellLines, mergeWrappedLines } from './shared/parserUtils';

/**
 * Cleans a text string: strips HTML tags, decodes entities, normalizes whitespace, trims.
 */
function cleanText(html: string): string {
  return decodeHtmlEntities(stripHtmlTags(html)).replace(/\s+/g, ' ').trim();
}

/**
 * Extracts the ascendancy name from the picture block: its text,
 * `<font color="orange" size="4">NAME Ascendancy</font>`, without the trailing "Ascendancy".
 */
function extractName(imageDiv: Element): string {
  return cleanText(imageDiv.textContent).replace(/\s*Ascendancy\s*$/, '');
}

/**
 * Extracts the image URL from the picture block.
 */
function extractImageUrl(imageDiv: Element): string {
  const img = imageDiv.querySelector('img');
  return img?.getAttribute('src') ?? '';
}

/**
 * Extracts tiers and bonuses from the text block.
 * Splits on <font color="orange">Tier N</font> labels in the innerHTML.
 */
function extractTiers(textDiv: Element): AscendancyTier[] {
  // Find the font element that contains the tier data (the one with size="-1")
  const contentFont = textDiv.querySelector('font[size="-1"]');
  if (!contentFont) return [];

  const html = contentFont.innerHTML;

  // Split on tier labels: <font color="orange">Tier N</font>, optionally with a
  // footnote marker ("Tier 3*", since ESR 3.2). The regex captures the tier number
  const tierRegex = /<font\s+color="orange"\s*>\s*Tier\s+(\d+)\s*\**\s*<\/font>/gi;

  const tiers: AscendancyTier[] = [];
  const matches: Array<{ tierNum: number; index: number; matchLength: number }> = [];

  let match: RegExpExecArray | null;
  while ((match = tierRegex.exec(html)) !== null) {
    matches.push({
      tierNum: parseInt(match[1], 10),
      index: match.index,
      matchLength: match[0].length,
    });
  }

  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index + matches[i].matchLength;
    const end = i + 1 < matches.length ? matches[i + 1].index : html.length;
    const segment = html.slice(start, end);

    // Split on <br> tags
    const lines = segment.split(/<br\s*\/?>/i);

    // Re-join hard-wrapped bonuses (empty lines act as separators and are dropped)
    const bonuses = mergeWrappedLines(lines.map((line) => cleanText(line)));

    tiers.push({
      tier: matches[i].tierNum,
      bonuses,
    });
  }

  return tiers;
}

/**
 * The two blocks of an ascendancy card (`.esr-asc`), in either order on the page: the picture block (`.esr-asc-pic`:
 * name + image) and the text block (`.esr-asc-text`: tiers + bonuses).
 */
function identifyDivs(card: Element): { imageDiv: Element; textDiv: Element } | null {
  const imageDiv = card.querySelector('.esr-asc-pic');
  const textDiv = card.querySelector('.esr-asc-text');

  if (!imageDiv || !textDiv) return null;
  return { imageDiv, textDiv };
}

// ─── Challenges ──────────────────────────────────────────────────────────────

/** The heading of a challenge section: `<h3>Tier 1 Challenge</h3>` */
const CHALLENGE_HEADING = /^Tier\s+(\d+)\s+Challenge$/i;

/** A heading that looks like a challenge but is not a readable one ("Tier X Challenge"): never an extra section */
const CHALLENGE_LIKE_HEADING = /\bchallenge\b/i;

/** Elements that end a challenge section: the next heading */
const SECTION_END_TAGS: ReadonlySet<string> = new Set(['H1', 'H2', 'H3']);

/** A section's description block: `<div class="dg ..."><div class="dg-note"><font>text<br>text</font></div></div>` */
const DESCRIPTION_SELECTOR = '.dg-note';

/** The first description block between a heading and the next heading (the block itself or inside a wrapper) */
function sectionDescription(heading: Element): Element | null {
  for (let el = heading.nextElementSibling; el && !SECTION_END_TAGS.has(el.tagName); el = el.nextElementSibling) {
    if (el.matches(DESCRIPTION_SELECTOR)) return el;
    if (el.querySelector('h1, h2, h3')) return null;
    const description = el.querySelector(DESCRIPTION_SELECTOR);
    if (description) return description;
  }
  return null;
}

/** The paragraphs of the description block under a heading: one per line, hard-wrapped lines re-joined; empty when there is none */
function headingDescription(heading: Element): string[] {
  const description = sectionDescription(heading);
  return description ? mergeWrappedLines(extractCellLines(description).map((line) => line.text)) : [];
}

interface ParsedSections {
  readonly challenges: AscendancyChallenge[];
  readonly sections: AscendancySection[];
}

/**
 * The `<h3>` sections with a description block: "Tier N Challenge" ones become challenges, any other one (the
 * "Lich King Bonus", ESR 3.3.04) an extra section in page order. A heading with nothing readable under it is skipped,
 * as is the cards' "Ascendancies" heading (the cards follow it, no description).
 */
function extractSections(doc: Document): ParsedSections {
  const challenges = new Map<number, AscendancyChallenge>();
  const sections = new Map<string, AscendancySection>();
  for (const heading of Array.from(doc.querySelectorAll('h3'))) {
    const title = cleanText(heading.textContent);
    const match = CHALLENGE_HEADING.exec(title);
    if (match) {
      const tier = parseInt(match[1], 10);
      if (challenges.has(tier)) continue;
      const description = headingDescription(heading);
      if (description.length > 0) challenges.set(tier, { tier, description });
    } else if (title.length > 0 && !CHALLENGE_LIKE_HEADING.test(title) && !sections.has(title)) {
      const description = headingDescription(heading);
      if (description.length > 0) sections.set(title, { title, order: sections.size, description });
    }
  }
  return {
    challenges: Array.from(challenges.values()).sort((a, b) => a.tier - b.tier),
    sections: Array.from(sections.values()),
  };
}

// ─── Page ────────────────────────────────────────────────────────────────────

export interface ParsedAscendanciesPage {
  readonly ascendancies: Ascendancy[];
  /** Empty when the page has no recognisable challenge section */
  readonly challenges: AscendancyChallenge[];
  /** The other sections of the challenge part (the Lich King Bonus); empty when there are none */
  readonly sections: AscendancySection[];
}

const CARD_SELECTOR = '.esr-asc';

/** A footnote line: `<font size="-2">*text</font>` */
const FOOTNOTE_SELECTOR = 'font[size="-2"]';

/**
 * The footnotes of a card: the small-font lines between it and the next card. Most cards have them in a
 * `<div class="esr-asc-note">` block after the card; Stance Dancer's are loose `<font size="-2">` siblings.
 */
function extractFootnotes(card: Element): string[] {
  const footnotes: string[] = [];
  for (let sibling = card.nextElementSibling; sibling; sibling = sibling.nextElementSibling) {
    // The next card (or its wrapper) ends this one's footnotes
    if (sibling.matches(CARD_SELECTOR) || sibling.querySelector(CARD_SELECTOR)) break;

    const lines = sibling.matches(FOOTNOTE_SELECTOR) ? [sibling] : Array.from(sibling.querySelectorAll(FOOTNOTE_SELECTOR));
    for (const line of lines) {
      const text = line.textContent.replace(/\s+/g, ' ').trim();
      if (text.length > 0) footnotes.push(text);
    }
  }
  return footnotes;
}

/**
 * Parses the ascendancy cards and footnotes of a parsed page: one `<div class="esr-asc">` per ascendancy.
 */
function extractAscendancies(doc: Document): Ascendancy[] {
  const ascendancies: Ascendancy[] = [];

  for (const card of Array.from(doc.querySelectorAll(CARD_SELECTOR))) {
    const divs = identifyDivs(card);
    if (!divs) continue;

    const name = extractName(divs.imageDiv);
    if (!name) continue;

    const imageUrl = extractImageUrl(divs.imageDiv);
    const tiers = extractTiers(divs.textDiv);
    const footnotes = extractFootnotes(card);

    ascendancies.push({ name, imageUrl, tiers, footnotes });
  }

  return ascendancies;
}

/**
 * Parses ascendancies.htm: the ascendancy cards, the Tier 1–5 challenges and the other sections of the challenge part
 * (the Lich King Bonus).
 */
export function parseAscendanciesPage(html: string): ParsedAscendanciesPage {
  if (!html) return { ascendancies: [], challenges: [], sections: [] };

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  let parsed: ParsedSections = { challenges: [], sections: [] };
  try {
    parsed = extractSections(doc);
  } catch (error) {
    // The challenges are an extra: a page whose challenge section breaks the parser still yields the cards
    console.warn('[HTML] Could not parse the ascendancy challenges:', error);
  }
  return { ascendancies: extractAscendancies(doc), ...parsed };
}

/**
 * Parses the ascendancies.htm HTML and returns an array of Ascendancy objects.
 */
export function parseAscendancies(html: string): Ascendancy[] {
  return parseAscendanciesPage(html).ascendancies;
}
