import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import type { SkillNotesBundle, SkillQuestionsBundle } from '@/features/game-data/engine/schema';
import { settingsReducer } from '@/features/settings';
import { DISCORD_URL } from '@/core/navigation/navConfig';
import { HELP_TABS, helpTabUrl } from '../engine/helpTabs';
import { HelpScreen } from './HelpScreen';

const read = (file: string) =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, `../../../../public/game-data/${file}.json`), 'utf8')) as unknown;
const BUNDLES: Readonly<Record<string, unknown>> = { skillnotes: read('skillnotes'), skillquestions: read('skillquestions') };
const loaded: string[] = [];

vi.mock('@/features/game-data/engine/browser/loadGameData', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadManifest: () => Promise.resolve(read('manifest')),
  loadGameDataFile: (file: string) => {
    loaded.push(file);
    // skilldetails.json (the skill names of the links) stays unloaded: links render as plain text
    return file in BUNDLES ? Promise.resolve(BUNDLES[file]) : new Promise(() => undefined);
  },
}));

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

describe('HelpScreen', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    loaded.length = 0;
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  async function renderAt(url: string) {
    const store = configureStore({ reducer: { settings: settingsReducer } });
    await act(async () => {
      root.render(
        <Provider store={store}>
          <MemoryRouter initialEntries={[url]}>
            <HelpScreen />
          </MemoryRouter>
        </Provider>
      );
      await Promise.resolve();
    });
    await act(async () => {
      await Promise.resolve();
    });
  }

  const cards = () => container.querySelectorAll('[role="tabpanel"] article');
  const selectedTab = () => container.querySelector('[role="tab"][aria-selected="true"]')?.textContent ?? '';

  it('explains the page and links the Discord', async () => {
    await renderAt('/help');
    expect(container.querySelector('h1')?.textContent).toBe('Help with the app');
    expect(container.querySelector(`a[href="${DISCORD_URL}"]`)?.textContent).toContain('Report on Discord');
    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(HELP_TABS.length);
  });

  it.each(HELP_TABS.map((tab) => [tab.id, tab.label] as const))('renders the %s tab with its items', async (id, label) => {
    await renderAt(helpTabUrl(id));
    expect(selectedTab()).toContain(label);
    expect(cards().length).toBeGreaterThan(0);
    for (const card of cards()) {
      expect(card.querySelector('h3')?.textContent).not.toBe('');
      expect(card.textContent).toMatch(/open|partly answered/i);
    }
  });

  it('adds the generated hidden lines to the skill tooltips', async () => {
    await renderAt('/help');
    expect(container.textContent).toContain('Every hidden tooltip line');
  });

  it('lists both note lists on the skill text tab', async () => {
    await renderAt(helpTabUrl('skill-text'));
    const headings = [...container.querySelectorAll('[role="tabpanel"] h2')].map((heading) => heading.textContent);
    const notes = BUNDLES.skillnotes as SkillNotesBundle;
    const questions = BUNDLES.skillquestions as SkillQuestionsBundle;
    expect(headings).toEqual([
      `Shown on the skill cards${String(Object.values(notes.skills).flat().length)}`,
      `Not shown in the app${String(questions.questionOnly.length)}`,
    ]);
  });

  it('loads no skill bundle on a hand-written tab, yet counts every tab (the skill tabs from the manifest)', async () => {
    await renderAt(helpTabUrl('loot-filter'));
    expect(loaded.filter((file) => file === 'skillnotes' || file === 'skillquestions')).toEqual([]);
    const label = (id: string) => container.querySelector(`#help-tab-${id}`)?.textContent ?? '';
    const notes = BUNDLES.skillnotes as SkillNotesBundle;
    const questions = BUNDLES.skillquestions as SkillQuestionsBundle;
    expect(label('skill-text')).toContain(`, ${String(Object.values(notes.skills).flat().length + questions.questionOnly.length)} items`);
    expect(label('skills')).toMatch(/^Skill tooltips, \d+ items\d+$/);
  });

  it('counts the skill tooltips the same before and after its bundles load', async () => {
    await renderAt(helpTabUrl('loot-filter'));
    const before = container.querySelector('#help-tab-skills')?.textContent;
    act(() => {
      root.unmount();
    });
    root = createRoot(container);
    await renderAt('/help');
    expect(container.querySelector('#help-tab-skills')?.textContent).toBe(before);
    expect(cards().length).toBe(Number(/, (\d+) items/.exec(before ?? '')?.[1]));
  });

  it('switches from a skill tab to a hand-written tab and back without reading the empty bundle state', async () => {
    // Skill tooltips → Skill facts → Skill tooltips crashed ("reading 'hiddenLines'"): useGameData returned the empty
    // list's `{}` for one render after the file list changed back
    await renderAt('/help');
    const click = async (id: string) => {
      await act(async () => {
        container.querySelector<HTMLButtonElement>(`#help-tab-${id}`)?.click();
        await Promise.resolve();
      });
    };
    for (const id of ['facts', 'skills', 'skill-text', 'facts', 'skill-text', 'skills']) {
      await click(id);
      expect(selectedTab()).toContain(HELP_TABS.find((tab) => tab.id === id)?.label ?? id);
      expect(cards().length).toBeGreaterThan(0);
    }
  });

  it('searches across the tabs and counts the matches per tab', async () => {
    await renderAt('/help?tab=facts&search=Bind%20Demon');
    expect(cards().length).toBeGreaterThan(0);
    for (const card of cards()) expect(card.textContent.toLowerCase()).toContain('bind demon');
    const skillsTab = container.querySelector('#help-tab-skills');
    expect(Number(skillsTab?.textContent.replace(/\D/g, ''))).toBeGreaterThan(0);
  });
});
