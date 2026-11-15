import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Search } from 'lucide-react';
import { PageShell } from '@/components/PageShell';
import { ToolbarCard } from '@/components/ToolbarCard';
import { Input } from '@/components/ui/input';
import { GameDataError } from '@/features/game-data/components/GameDataError';
import { GameDataLoading } from '@/features/game-data/components/GameDataLoading';
import { useGameData } from '@/features/game-data/hooks/useGameData';
import { useManifest } from '@/features/game-data/hooks/useManifest';
import { useSkillRefIndex } from '@/features/skills/hooks/useSkillRefIndex';
import { HELP_CONTENT } from '../content';
import { MECHANICS_QUESTIONS } from '../mechanicsContent';
import {
  contentTabView,
  countHelpEntries,
  filterHelpView,
  hiddenLinesGroup,
  mechanicsTabView,
  skillTextTabView,
  type HelpTabView as HelpTabViewModel,
} from '../engine/helpEntries';
import { HELP_TAB_PANEL_ID, HELP_TABS, helpTabId, type HelpTab } from '../engine/helpTabs';
import { HelpIntro } from '../components/HelpIntro';
import { HelpTabBar } from '../components/HelpTabBar';
import { HelpTabView } from '../components/HelpTabView';
import { useHelpParams } from '../hooks/useHelpParams';

/** The tabs that need the skill bundles (skillnotes.json, skillquestions.json): loaded only for them or a search */
const SKILL_DATA_TABS: readonly HelpTab[] = ['skills', 'skill-text'];
const SKILL_FILES = ['skillnotes', 'skillquestions'] as const;
const NO_FILES: readonly (typeof SKILL_FILES)[number][] = [];

/**
 * /help ("Help with the app"): everything the app shows or hides that is not confirmed in game, and the open questions
 * about the game data, in tabs (`?tab=`) with one search across them (`?search=`). The hand-written lists ship with the
 * page; the skill lists come from the game-data bundles. See docs/features/HELP-WITH-THE-APP.md.
 */
export function HelpScreen() {
  const { tab, search, setTab, setSearch } = useHelpParams();
  const searching = search.trim() !== '';
  const needsSkillData = searching || SKILL_DATA_TABS.includes(tab);
  const skillData = useGameData(needsSkillData ? SKILL_FILES : NO_FILES);
  const skillIndex = useSkillRefIndex();
  const manifest = useManifest();
  const nameOf = (id: string) => skillIndex?.byId.get(id)?.name ?? id;
  const loaded = skillData.status === 'ready' && needsSkillData ? skillData.data : null;

  const viewOf = (id: HelpTab): HelpTabViewModel | null => {
    switch (id) {
      case 'skill-text':
        return loaded === null ? null : skillTextTabView(loaded.skillnotes, loaded.skillquestions, nameOf);
      case 'mechanics':
        return mechanicsTabView(MECHANICS_QUESTIONS);
      case 'skills': {
        const view = contentTabView(HELP_CONTENT.skills);
        if (loaded === null) return view;
        // The generated list of hidden lines follows the hand-written checks for them
        return {
          ...view,
          groups: [...view.groups.slice(0, 1), hiddenLinesGroup(loaded.skillquestions, nameOf), ...view.groups.slice(1)],
        };
      }
      default:
        return contentTabView(HELP_CONTENT[id]);
    }
  };

  // The skill tabs' totals come from the manifest until their bundles load (the same numbers), so every tab shows its
  // count from the start; a search counts once the bundles are in
  const counts: Partial<Record<HelpTab, number>> = {};
  for (const item of HELP_TABS) {
    if (loaded === null && SKILL_DATA_TABS.includes(item.id)) {
      if (searching || manifest === null) continue;
      const total = (key: string) => manifest.counts[key] ?? 0;
      counts[item.id] =
        item.id === 'skills'
          ? countHelpEntries(contentTabView(HELP_CONTENT.skills)) + total('skillQuestionsHiddenLines')
          : total('skillNotes') + total('skillQuestionsQuestionOnly');
      continue;
    }
    const view = viewOf(item.id);
    if (view !== null) counts[item.id] = countHelpEntries(filterHelpView(view, search));
  }
  const view = viewOf(tab);
  const viewReady = view !== null;

  // An item link (`#<id>`, the cards' copy-link button) scrolls to its card once the tab has rendered it
  const { hash } = useLocation();
  useEffect(() => {
    const id = decodeURIComponent(hash.slice(1));
    if (id === '' || !viewReady) return;
    document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, [hash, viewReady]);

  return (
    <PageShell
      title="Help with the app"
      meta="What is not confirmed in game yet, and open questions about ESR's game data. Can you check one? Tell us on Discord."
    >
      <HelpIntro />
      <ToolbarCard className="mb-6">
        <label className="relative block max-w-md">
          <span className="sr-only">Search all tabs</span>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={search}
            placeholder="Search all tabs (a skill, an item, a word)"
            className="pl-8"
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />
        </label>
        <HelpTabBar tab={tab} onChange={setTab} counts={counts} />
      </ToolbarCard>
      <div id={HELP_TAB_PANEL_ID} role="tabpanel" aria-labelledby={helpTabId(tab)}>
        {view !== null ? (
          <HelpTabView view={filterHelpView(view, search)} searching={searching} />
        ) : skillData.status === 'error' ? (
          <GameDataError error={skillData.error} onRetry={skillData.retry} />
        ) : (
          <GameDataLoading />
        )}
      </div>
    </PageShell>
  );
}
