import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import type { SkillDetailsBundle, SkillsBundle } from '@/features/game-data/engine/schema';
import { buildSkillsView } from '../utils/skills';
import { SkillDetailCard } from './SkillDetailCard';

// The card's lazy bundles (the calculator, the weapon masteries) stay unloaded: the card shows the fixed parts
vi.mock('@/features/game-data/engine/browser/loadGameData', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadGameDataFile: () => new Promise(() => undefined),
}));
vi.mock('@/features/game-data/hooks/useMasteries', () => ({ useMasteries: () => undefined }));

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

const bundle = <T,>(name: string): T =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, `../../../../public/game-data/${name}.json`), 'utf8')) as T;
const view = buildSkillsView(bundle<SkillsBundle>('skills'), bundle<SkillDetailsBundle>('skilldetails'));

describe('SkillDetailCard with the committed bundles', () => {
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

  const render = (id: string) => {
    const skill = view.byId.get(id);
    if (skill === undefined) throw new Error(`no skill ${id}`);
    act(() => {
      root.render(
        <MemoryRouter>
          <SkillDetailCard view={view} skill={skill} mythicals={new Set()} onSelect={() => undefined} onClose={() => undefined} />
        </MemoryRouter>
      );
    });
    return container.textContent;
  };

  it('says when the game files have no description', () => {
    expect(render('Annihilation')).toContain('No description in the game files.');
    expect(render('Fire Bolt')).not.toContain('No description in the game files.');
  });

  it("shows the granting item's official text when the skill has none", () => {
    const text = render('Blizzard Cannon');
    expect(text).toContain('From the note on Buriza-Do Kyanon');
    expect(text).toContain('Blizzard Cannon is a special attack');
    expect(render('Stormshield Chain Lightning')).toContain("From Stormshield's description:");
  });

  it('lists the new grant kinds, the random skill properties and the hidden item powers', () => {
    expect(render('Venom Veil')).toContain('Affix');
    expect(render('Judgement Proc')).toContain('(full set)');
    expect(render('Annihilation')).toContain('(tier 5)');
    const fireBolt = render('Fire Bolt');
    expect(fireBolt).toContain('Random skill');
    expect(fireBolt).toContain('to a random Sorceress skill');
    const amplify = render('Amplify Damage');
    expect(amplify).toContain('Modified by');
    expect(amplify).toContain('The Curses you inflict');
  });

  it('shows mercenary copies, basic skills and internal names', () => {
    const conduit = render('Conduit Hireling');
    expect(conduit).toContain('Mercenary skill');
    expect(conduit).toContain('Eastern Sorcerer');
    // The shared skilldesc text is the class skill's: labelled, since the copy fires a fixed 5 bolts
    expect(conduit).toContain('Description of Conduit (the class skill):');
    expect(render('Conduit')).not.toContain('(the class skill)');
    expect(render('Kick')).toContain('Every character has this skill');
    expect(render('Alien Artefact 1')).toContain('(internal name)');
    expect(render('Kick')).not.toContain('Max 0');
  });

  it("shows the scrolls' and Redemption's own texts", () => {
    const artefact = render('Alien Artefact 1');
    expect(artefact).toContain("From Alien Artefact's description:");
    expect(artefact).toContain('Freezes all nearby enemies');
    expect(artefact).toContain('Alien Artefact 1');
    expect(render('Redemption Buff')).toContain('You gain 10% magic damage on casting a skill');
    expect(render('Fire Swarm')).toContain("From Djinn Slayer's skill tooltip:");
  });

  it('lists the fixed facts from the game files first in About, and the proc target in Items', () => {
    expect(render('Teleport')).toContain('Item procs target: A random location within a radius of 20');
    render('Fire Ball');
    const about = [...container.querySelectorAll('[role="tab"]')].find((tab) => tab.textContent === 'About');
    act(() => {
      about?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
    });
    const text = container.textContent;
    expect(text).toContain('From the game files');
    expect(text).toContain('SpeedCast rate (FCR)');
    expect(text).toContain('Frame Table');
    expect(text).toContain('Usable in townNo');
    expect(text.indexOf('From the game files')).toBeLessThan(text.indexOf('Required level'));
  });

  it('opens the explanations of the small marks on click (touch and keyboard reach a button)', () => {
    render('Alien Artefact 1');
    const mark = [...container.querySelectorAll('button')].find((button) => button.textContent === '(internal name)');
    expect(mark).toBeDefined();
    act(() => {
      mark?.click();
    });
    expect(document.body.textContent).toContain('The game files give this skill no name');
    render('Marrow Walking');
    expect([...container.querySelectorAll('button')].some((button) => button.textContent === 'hidden')).toBe(true);
  });
});
