import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import type { SkillDetailsBundle, SkillsBundle } from '@/features/game-data/engine/schema';
import { buildSkillsView } from '../utils/skills';
import { SkillDetailCard } from './SkillDetailCard';
import type { SkillLevelsConfig } from './SkillLevelValues';

const bundle = <T,>(name: string): T =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, `../../../../public/game-data/${name}.json`), 'utf8')) as T;

// The calculator loads from the committed bundle; the weapon masteries stay unloaded
vi.mock('@/features/game-data/engine/browser/loadGameData', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadGameDataFile: (name: string) => Promise.resolve(bundle(name)),
}));
vi.mock('@/features/game-data/hooks/useMasteries', () => ({ useMasteries: () => undefined }));

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

const view = buildSkillsView(bundle<SkillsBundle>('skills'), bundle<SkillDetailsBundle>('skilldetails'));
const levels: SkillLevelsConfig = { state: { level: 20, charLevel: 110, synergy: [] }, onChange: () => undefined };

describe('SkillDetailCard: the per-level facts in the Values tab', () => {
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
    const skill = view.byId.get(id);
    if (skill === undefined) throw new Error(`no skill ${id}`);
    await act(async () => {
      root.render(
        <MemoryRouter>
          <SkillDetailCard
            view={view}
            skill={skill}
            mythicals={new Set()}
            onSelect={() => undefined}
            onClose={() => undefined}
            levels={levels}
          />
        </MemoryRouter>
      );
      await Promise.resolve();
    });
    return container.textContent;
  };

  it('gives a skill without tooltip lines a Values tab with its facts (Fire Mastery)', async () => {
    const text = await render('Fire Mastery');
    expect([...container.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent)).toContain('Values');
    expect(text).toContain('From the game files (not in the tooltip)');
    expect(text).toContain('+60%');
    expect(text).not.toContain('No values at this level.');
  });

  it('lists the facts under the tooltip lines (Fire Ball), with the not-checked mark', async () => {
    const text = await render('Fire Ball');
    expect(text).toContain('Fire Damage');
    expect(text).toContain('From the game files (not in the tooltip)');
    expect(text).toContain('Effect duration');
    expect(text.indexOf('Fire Damage')).toBeLessThan(text.indexOf('From the game files (not in the tooltip)'));
    expect(text).toContain('Not checked in game yet');
  });
});
