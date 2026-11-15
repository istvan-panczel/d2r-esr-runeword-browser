import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { SkillNotesBundle } from '@/features/game-data/engine/schema';
import { SkillTextNotes } from './SkillTextNotes';

const notes = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../../../../public/game-data/skillnotes.json'), 'utf8')
) as SkillNotesBundle;
// A made-up skill with four notes for the fold (ESR's skills have at most three on the card)
const FOLD_ID = 'Fold test';
const first = Object.values(notes.skills).flat()[0];
if (first !== undefined) notes.skills[FOLD_ID] = [1, 2, 3, 4].map((n) => ({ ...first, says: `${first.says} ${String(n)}` }));
vi.mock('@/features/game-data/engine/browser/loadGameData', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadGameDataFile: () => Promise.resolve(notes),
}));

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

describe('SkillTextNotes with the committed skillnotes.json', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  const render = async (id: string) => {
    await act(async () => {
      root.render(<SkillTextNotes skillId={id} />);
      await Promise.resolve();
    });
    return container;
  };

  it('shows one line per note with the cells and the not-checked mark', async () => {
    const shown = await render('Mirrored Blades');
    expect(shown.querySelector('h3')?.textContent).toBe('Tooltip vs game files');
    expect(shown.textContent).toContain('The tooltip says Blade Warp: +15% Attack Speed per Level; the game files give +0');
    expect([...shown.querySelectorAll('button')].map((button) => button.textContent)).toEqual(['Cells', 'Not checked in game yet']);
  });

  it('folds more than three notes behind "Show all"', async () => {
    const shown = await render(FOLD_ID);
    expect(shown.querySelectorAll('li')).toHaveLength(3);
    const toggle = [...shown.querySelectorAll('button')].find((button) => button.textContent.startsWith('Show all'));
    act(() => {
      toggle?.click();
    });
    expect(shown.querySelectorAll('li')).toHaveLength(4);
  });

  it('frames a no-op note as a formula of the game files, not a tooltip quote', async () => {
    const text = (await render('Hailstorm')).textContent;
    expect(text).toContain('In the game files, Hailstorm calc5 = clc6?(16/10):1 gives 1 for 16/10');
    expect(text).not.toContain('The tooltip says Hailstorm calc5');
  });

  it('renders nothing for a skill without notes', async () => {
    expect((await render('Fire Ball')).textContent).toBe('');
  });
});
