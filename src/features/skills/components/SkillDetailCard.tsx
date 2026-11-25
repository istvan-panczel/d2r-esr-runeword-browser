import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { ExternalLink } from '@/components/ExternalLink';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ESR_SKILL_INFO_URL } from '@/core/navigation/navConfig';
import type {
  SkillCalcSkill,
  SkillDetail,
  SkillGrant,
  SkillGrantItem,
  SkillInfoText,
  SkillItemText,
  SkillMercenary,
  SkillRandomGrant,
} from '@/features/game-data/engine/schema';
import { officialDocsUrl } from '@/features/guide/engine/linkSchemes';
import {
  defaultContext,
  evaluateSkill,
  factResults,
  factTable,
  itemTriggerInfo,
  skillTable,
  synergyInputs,
  type SkillCalcIndex,
  type SkillCalcOptions,
  type SkillLineResult,
  type SkillTableRow,
} from '@/features/game-data/engine/skillCalc';
import { cn } from '@/lib/utils';
import { restoreScroll, saveScroll, scrollToTop, type SavedScroll } from '../hooks/useDetailScroll';
import { useSkillCalc } from '../hooks/useSkillCalc';
import {
  grantHeadline,
  grantHeadlines,
  grantLevel,
  headlineKeys,
  quickRows,
  resolveSynergyPoints,
  synergyLineInputs,
  synergyTexts,
  valueTableLevels,
  varyingRows,
  withSynergyPoints,
  type GrantHeadline,
  type SynergyInput,
} from '../utils/skillLevels';
import {
  dependents,
  descriptionParagraphs,
  formatMana,
  GRANT_GROUPS,
  grantText,
  ITEM_KIND_LABELS,
  itemPageUrl,
  keyed,
  mercenaryGroups,
  paragraphsAbout,
  randomGrantsOf,
  randomGrantText,
  sharedDescriptionSource,
  skillContext,
  type SkillsView,
} from '../utils/skills';
import { LevelStepper } from './LevelInput';
import { NotCheckedMark } from './NotCheckedMark';
import { SkillComboBonuses } from './SkillComboBonuses';
import { ProcTargetNote, SkillFacts } from './SkillFacts';
import { weakerWithoutHardPointsLabels } from '../utils/skillFacts';
import { SkillTextNotes } from './SkillTextNotes';
import { InfoMark } from './InfoMark';
import { SkillIcon } from './SkillIcon';
import { SkillMasteries } from './SkillMasteries';
import { SkillLevelBar, SkillLevelValues, type SkillLevelsConfig } from './SkillLevelValues';

/** Grants shown per group before "Show all" */
const GRANTS_SHOWN = 8;

const LINK = 'font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary';
const KIND_CLASS: Partial<Record<string, string>> = {
  unique: 'text-amber-700 dark:text-amber-400',
  set: 'text-green-700 dark:text-green-400',
  setBonus: 'text-green-700 dark:text-green-400',
  runeword: 'text-yellow-700 dark:text-yellow-300',
  gemword: 'text-sky-700 dark:text-sky-300',
  affix: 'text-blue-700 dark:text-blue-300',
};
/** The small muted badge of a hidden grant */
const HIDDEN_BADGE = 'rounded border px-1 text-[10px] leading-4 font-normal text-muted-foreground';
/**
 * The card is the `skillcard` size container: it takes the rest of the row beside the trees (`SkillTreesLayout`), so it
 * is 22rem wide at `lg` and well over 100rem on a Full page. Lists of entries go to 2 columns from 48rem, 3 from 72rem.
 */
const CARD_LIST_CLASS = 'grid gap-x-6 @3xl/skillcard:grid-cols-2 @6xl/skillcard:grid-cols-3';

interface SkillDetailCardProps {
  readonly view: SkillsView;
  readonly skill: SkillDetail;
  readonly mythicals: ReadonlySet<string>;
  readonly onSelect: (id: string) => void;
  readonly onClose: () => void;
  readonly className?: string;
  /** Rendered right after the header, above the tabs (the builds pages' point controls / counter) */
  readonly children?: ReactNode;
  /** The per-level values (skill calculator) and how the page drives them; omitted = only the fixed lines */
  readonly levels?: SkillLevelsConfig;
  /** A build's hard points per skill id: the combo bonuses say whether the build reaches them */
  readonly comboPoints?: (id: string) => number;
}

type CardTab = 'values' | 'items' | 'about';

function isCardTab(value: string): value is CardTab {
  return value === 'values' || value === 'items' || value === 'about';
}

/** A "Granted by" level shown in the Values tab: where it came from and where the Items tab was scrolled */
interface GrantJump {
  readonly name: string;
  readonly level: number;
  readonly scroll: SavedScroll | null;
  /** The card has shown that level (until then the page's level may still be the old one) */
  readonly reached: boolean;
}

/** A calculator tag with its explanation */
interface FactTag {
  readonly label: string;
  readonly title: string;
}

/** The calculator's results for the card's skill at the page's level state */
interface CalcResults {
  readonly record: SkillCalcSkill;
  readonly index: SkillCalcIndex;
  readonly config: SkillLevelsConfig;
  readonly inputs: readonly SynergyInput[];
  readonly synergyPoints: Readonly<Record<string, number>>;
  readonly results: readonly SkillLineResult[];
  /** Every line at the quick levels (plus the selected level when it is not one of them) */
  readonly rows: readonly SkillTableRow[];
  /** The per-level facts (values the tooltip does not show) at the selected level and as rows at the same levels */
  readonly factResults: readonly SkillLineResult[];
  readonly factRows: readonly SkillTableRow[];
  readonly tableOptions: Omit<SkillCalcOptions, 'level'>;
  /** The skill's headline lines at an item's level (no hard points: items never give any) */
  readonly headline: (level: number) => GrantHeadline;
}

function evaluateCalc(record: SkillCalcSkill, index: SkillCalcIndex, config: SkillLevelsConfig): CalcResults {
  const { level, charLevel, synergy } = config.state;
  const inputs = synergyInputs(record, index);
  const synergyPoints = resolveSynergyPoints(inputs, synergy);
  const tableOptions = {
    charLevel,
    synergyPoints,
    hardPoints: config.hardPoints,
    skillBonus: config.skillBonus,
    skillLevels: config.skillLevels,
  };
  const results = evaluateSkill(record, index, defaultContext(record, { ...tableOptions, level }));
  const rows = skillTable(record, index, valueTableLevels(level), tableOptions);
  const keys = headlineKeys(quickRows(rows));
  const headline = (at: number) => grantHeadline(record, index, keys, at, { charLevel, synergyPoints });
  return {
    record,
    index,
    config,
    inputs,
    synergyPoints,
    results,
    rows,
    factResults: factResults(record, index, { ...tableOptions, level }),
    factRows: factTable(record, index, valueTableLevels(level), tableOptions),
    tableOptions,
    headline,
  };
}

/** The scaling tags (About tab); `rows` (the Values table) name the lines of "Weaker without hard points" */
function scalingTags(record: SkillCalcSkill, rows: readonly SkillTableRow[]): FactTag[] {
  const tags: FactTag[] = [];
  if (record.scalesWithCharLevel === true)
    tags.push({ label: 'Scales with character level', title: 'Some values grow with the character level, not only the skill level' });
  if (record.scalesWithHardPointsOnly === true)
    tags.push({
      label: 'Scales with hard points only',
      title: 'Part of the effect grows only with points you put into the skill: +skills from items do not raise that part',
    });
  if (record.weakerWithoutHardPoints === true) {
    const labels = weakerWithoutHardPointsLabels(record, rows);
    tags.push({
      label: 'Weaker without hard points',
      title: `${labels.length === 0 ? 'Some values are' : `${labels.join(', ')} ${labels.length === 1 ? 'is' : 'are'}`} lower with 0 points in the skill (levels only from items or an oskill) than with 1 or more`,
    });
  }
  return tags;
}

/**
 * Everything the files say about one skill, in three tabs: Values (the level bar pinned under the tabs, synergies,
 * the lines at the level), Items (what grants it) and About (facts, requirements, notes). The tooltip's combo bonuses
 * ("If both A and B have 20 levels") sit above the tabs, under the description.
 */
export function SkillDetailCard({
  view,
  skill,
  mythicals,
  onSelect,
  onClose,
  className,
  children,
  levels,
  comboPoints,
}: SkillDetailCardProps) {
  const unlocks = dependents(view, skill.id);
  const calc = useSkillCalc();
  const articleRef = useRef<HTMLElement>(null);
  const record = levels === undefined ? undefined : calc.index?.record(skill.id);
  const active =
    levels !== undefined && calc.index !== undefined && record !== undefined && (record.lines.length > 0 || record.facts !== undefined)
      ? evaluateCalc(record, calc.index, levels)
      : null;
  const synergyValues = active === null || skill.synergies === undefined ? [] : synergyTexts(skill.synergies, active.results);
  const unlisted = active === null ? [] : active.inputs.filter((input) => input.listed === false);
  const lineInputs = active === null || skill.synergies === undefined ? [] : synergyLineInputs(skill.synergies, active.inputs);
  const calcPending = levels !== undefined && calc.status !== 'ready';
  const hasValues = active !== null || calcPending || skill.lines !== undefined || skill.synergies !== undefined;
  const grants = skill.grantedBy ?? [];
  const randomGrants = randomGrantsOf(view, skill);
  const sharedFrom = sharedDescriptionSource(view, skill);

  const [tab, setTab] = useState<CardTab>('values');
  const shownTab: CardTab = tab === 'values' && !hasValues ? 'items' : tab;
  const [jump, setJump] = useState<GrantJump | null>(null);
  // Once the picked level is shown, a level picked elsewhere ends the "from <item>" link (adjusted during render, no
  // effect; the page's level arrives a render after the pick, through the URL)
  if (jump !== null && active !== null) {
    const shownLevel = active.config.state.level;
    if (!jump.reached && shownLevel === jump.level) setJump({ ...jump, reached: true });
    else if (jump.reached && shownLevel !== jump.level) setJump(null);
  }
  // The Items tab's scroll position to restore once it is shown again ("Back to items")
  const restore = useRef<SavedScroll | null>(null);
  useEffect(() => {
    if (shownTab !== 'items' || restore.current === null) return;
    restoreScroll(restore.current);
    restore.current = null;
  }, [shownTab]);

  const pickLevel =
    active === null
      ? undefined
      : (level: number, from: string) => {
          const article = articleRef.current;
          setJump({ name: from, level, scroll: article === null ? null : saveScroll(article), reached: false });
          active.config.onChange({ level });
          setTab('values');
          if (article !== null) scrollToTop(article);
        };
  const backToItems = (target: GrantJump) => {
    restore.current = target.scroll;
    setJump(null);
    setTab('items');
  };

  const synergyPointsInput = (input: SynergyInput, name: string) =>
    active === null ? null : (
      <LevelStepper
        label={`hard points in ${name}`}
        aria-label={`Hard points in ${name} (0 to ${String(input.max)})`}
        value={active.synergyPoints[input.id] ?? 0}
        min={0}
        max={input.max}
        inputClassName="w-10"
        onCommit={(points) => {
          active.config.onChange({
            synergy: withSynergyPoints(active.inputs, active.config.state.synergy, input.id, points),
          });
        }}
      />
    );
  const skillButton = (id: string, name: string) => {
    const target = view.byId.get(id);
    return target === undefined ? (
      <span className="font-medium">{name}</span>
    ) : (
      <button
        type="button"
        className={LINK}
        onClick={() => {
          onSelect(target.id);
        }}
      >
        {name}
      </button>
    );
  };
  const synergyRows =
    skill.synergies === undefined && unlisted.length === 0 ? null : (
      <div className="space-y-1.5">
        {skill.synergies !== undefined && (
          <ul className="space-y-1">
            {keyed(
              skill.synergies.map((synergy, i) => ({ synergy, text: synergyValues[i] ?? synergy.text, input: lineInputs[i] })),
              ({ synergy }) => `${synergy.name}:${synergy.text ?? ''}`
            ).map(({ key, value: { synergy, text, input } }) => (
              <li key={key} className="flex items-center gap-2">
                <div className="min-w-0 flex-1 leading-snug">
                  {skillButton(synergy.id ?? synergy.name, synergy.name)}
                  {text !== undefined && <span className="text-muted-foreground">: {text}</span>}
                </div>
                {input !== undefined && synergyPointsInput(input, synergy.name)}
              </li>
            ))}
          </ul>
        )}
        {unlisted.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">
              {skill.synergies === undefined
                ? 'Not listed in the tooltip: the formulas read these skills\u2019 hard points.'
                : 'Also affected by (not listed in the tooltip):'}
            </p>
            <ul className="space-y-1">
              {unlisted.map((input) => {
                const name = view.byId.get(input.id)?.name ?? input.id;
                return (
                  <li key={input.id} className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">{skillButton(input.id, name)}</div>
                    {synergyPointsInput(input, name)}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    );

  const facts = [
    skill.cls === null ? null : `Req ${String(skill.reqLevel)}`,
    // Kick, Throw and Unsummon have maxlvl 0 (no levels)
    skill.maxLevel > 0 ? `Max ${String(skill.maxLevel)}` : null,
    skill.mana === undefined ? null : `Mana ${formatMana(skill.mana)}`,
    skill.element ?? null,
    skill.type === 'aura' ? 'Aura' : skill.type === 'passive' ? 'Passive' : null,
  ].filter((fact) => fact !== null);
  const jumpNote =
    jump?.reached === true ? (
      <p className="text-xs text-muted-foreground">
        Level {jump.level} from {jump.name} ·{' '}
        <button
          type="button"
          className={LINK}
          onClick={() => {
            backToItems(jump);
          }}
        >
          Back to items
        </button>
      </p>
    ) : undefined;
  const levelBar =
    shownTab === 'values' && active !== null ? (
      <SkillLevelBar
        config={active.config}
        showLevel={varyingRows(quickRows([...active.rows, ...active.factRows])).length > 0}
        extra={jumpNote}
      />
    ) : null;

  return (
    <article
      ref={articleRef}
      aria-label={skill.name}
      className={cn('@container/skillcard space-y-3 rounded-lg border bg-card p-4 text-sm', className)}
    >
      <header className="flex items-start gap-3">
        <SkillIcon icon={skill.icon} size={48} />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight font-semibold">
            {skill.name}
            {skill.internalName === true && (
              <InfoMark label="(internal name)" className="ml-1.5 align-middle text-xs">
                The game files give this skill no name: this is its skills.txt id.
              </InfoMark>
            )}
          </h2>
          <p className="text-xs text-muted-foreground">{skillContext(view, skill)}</p>
          <p className="text-xs text-muted-foreground">{facts.join(' · ')}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close skill details"
          className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </header>

      {/* The text above the tabs keeps a readable measure on a wide card */}
      <div className="max-w-3xl space-y-3">
        {children}

        {skill.description.length > 0 && (
          <div className="space-y-0.5">
            {sharedFrom !== undefined && (
              <p className="text-xs text-muted-foreground">Description of {sharedFrom.name} (the class skill):</p>
            )}
            {keyed(descriptionParagraphs(skill.description), String).map(({ key, value }) => (
              <p key={key}>{value}</p>
            ))}
          </div>
        )}
        {skill.infoPage !== undefined && skill.description.length === 0 && <InfoPageText info={skill.infoPage} name={skill.name} main />}
        {skill.itemText !== undefined && skill.description.length === 0 && (
          <ItemTexts view={view} texts={skill.itemText} mythicals={mythicals} />
        )}
        {skill.description.length === 0 && skill.infoPage === undefined && skill.itemText === undefined && (
          <p className="text-xs text-muted-foreground">No description in the game files.</p>
        )}
        {skill.comboBonuses !== undefined && (
          <SkillComboBonuses
            combos={skill.comboBonuses}
            skillId={skill.id}
            renderSkill={(target) => skillButton(target.id, target.name)}
            pointsOf={comboPoints}
          />
        )}
        <SkillTextNotes key={skill.id} skillId={skill.id} />
      </div>

      <Tabs
        value={shownTab}
        onValueChange={(value) => {
          if (isCardTab(value)) setTab(value);
        }}
        className="gap-3"
      >
        {/* The tabs and the level bar stay in view while the tab scrolls (the detail column from lg, the page below) */}
        <div className="sticky top-0 z-20 -mx-4 space-y-2 border-b bg-card px-4 py-2">
          <TabsList className="w-full">
            {hasValues && <TabsTrigger value="values">Values</TabsTrigger>}
            <TabsTrigger value="items">
              Items <span className="text-xs font-normal text-muted-foreground tabular-nums">{grants.length + randomGrants.length}</span>
            </TabsTrigger>
            <TabsTrigger value="about">About</TabsTrigger>
          </TabsList>
          {levelBar}
        </div>

        {hasValues && (
          <TabsContent value="values" className="space-y-3">
            {calcPending && calc.status === 'loading' && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Spinner className="size-3" />
                Loading the values per level…
              </p>
            )}
            {calcPending && calc.status === 'error' && (
              <p className="text-xs text-muted-foreground">The values per level could not be loaded; reload the page to try again.</p>
            )}
            {active !== null ? (
              <SkillLevelValues
                config={active.config}
                record={active.record}
                index={active.index}
                results={active.results}
                rows={active.rows}
                factResults={active.factResults}
                factRows={active.factRows}
                tableOptions={active.tableOptions}
                skillName={skill.name}
                synergies={synergyRows}
                hasSynergyInputs={active.inputs.length > 0}
              />
            ) : (
              <>
                {skill.lines !== undefined && (
                  <ul className="space-y-0.5 text-blue-700 dark:text-blue-300">
                    {keyed(skill.lines, String).map(({ key, value }) => (
                      <li key={key} className="whitespace-pre-line">
                        {value}
                      </li>
                    ))}
                  </ul>
                )}
                {synergyRows !== null && (
                  <section className="space-y-1.5">
                    <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Receives bonuses from</h3>
                    {synergyRows}
                  </section>
                )}
              </>
            )}
          </TabsContent>
        )}

        {/* Kept mounted while hidden: its "Show all" groups and scroll position survive a visit to Values */}
        <TabsContent value="items" forceMount className="space-y-3 data-[state=inactive]:hidden">
          {record !== undefined && <ProcNote record={record} />}
          <ProcTargetNote skill={skill} />
          <GrantedBy
            view={view}
            grants={grants}
            randomGrants={randomGrants}
            mythicals={mythicals}
            headline={active?.headline}
            onPickLevel={pickLevel}
            minPickLevel={active?.config.minPickLevel}
          />
          {randomGrants.length > 0 && <RandomGrants view={view} grants={randomGrants} mythicals={mythicals} />}
          {skill.modifiedBy !== undefined && <ModifiedBy view={view} skill={skill} mythicals={mythicals} />}
        </TabsContent>

        {/* On a wide card the game-file facts and the skill's own facts sit side by side, the rest spans both */}
        <TabsContent value="about" className="grid items-start gap-3 @3xl/skillcard:grid-cols-2 @3xl/skillcard:gap-x-6">
          <SkillFacts skill={skill} restrictedForms={view.restrictedForms} />
          <div className="space-y-3">
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5">
              <AboutFact label="Skill">{skillContext(view, skill)}</AboutFact>
              {skill.cls !== null && <AboutFact label="Required level">{skill.reqLevel}</AboutFact>}
              {skill.maxLevel > 0 && <AboutFact label="Max level">{skill.maxLevel}</AboutFact>}
              {skill.mana !== undefined && <AboutFact label="Mana">{formatMana(skill.mana)}</AboutFact>}
              {skill.element !== undefined && <AboutFact label="Damage">{skill.element}</AboutFact>}
              {skill.type === 'aura' && <AboutFact label="Type">Aura</AboutFact>}
              {skill.type === 'passive' && <AboutFact label="Type">Passive</AboutFact>}
              {skill.reqSkills !== undefined && (
                <AboutFact label="Requires">
                  <SkillLinks view={view} ids={skill.reqSkills} onSelect={onSelect} />
                </AboutFact>
              )}
              {unlocks.length > 0 && (
                <AboutFact label="Unlocks">
                  <SkillLinks view={view} ids={unlocks.map((entry) => entry.id)} onSelect={onSelect} />
                </AboutFact>
              )}
              {skill.variantOf !== undefined && (
                <AboutFact label={skill.origin === 'mercenary' ? 'Hireling copy of' : 'Tooltip of'}>
                  <SkillLinks view={view} ids={[skill.variantOf]} onSelect={onSelect} />
                </AboutFact>
              )}
              {skill.id !== skill.name && <AboutFact label="skills.txt">{skill.id}</AboutFact>}
            </dl>
            {record !== undefined && scalingTags(record, active?.rows ?? []).length > 0 && (
              <ul className="space-y-0.5">
                {scalingTags(record, active?.rows ?? []).map((tag) => (
                  <li key={tag.label}>
                    <span className="font-medium">{tag.label}</span>
                    <span className="text-muted-foreground">: {tag.title}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="space-y-3 @3xl/skillcard:col-span-full empty:hidden">
            {skill.infoPage !== undefined && skill.description.length > 0 && (
              <InfoPageText info={skill.infoPage} name={skill.name} main={false} />
            )}
            {skill.mercenaries !== undefined && <Mercenaries mercenaries={skill.mercenaries} />}
            {skill.notes !== undefined && (
              <ul className="space-y-1 text-xs text-muted-foreground">
                {keyed(skill.notes, String).map(({ key, value }) => (
                  <li key={key} className="whitespace-pre-line">
                    {value}
                  </li>
                ))}
              </ul>
            )}
            <SkillMasteries skillId={skill.id} skillName={skill.name} />
          </div>
        </TabsContent>
      </Tabs>
    </article>
  );
}

function AboutFact({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </>
  );
}

/** Whether chance-to-cast items can cast the skill (skills.txt ItemEffect) */
function ProcNote({ record }: { readonly record: SkillCalcSkill }) {
  const trigger = itemTriggerInfo(record);
  return (
    <p className="text-xs text-muted-foreground">
      <span className="font-medium text-foreground">
        {trigger.value === 'yes' ? 'Item procs can cast this skill.' : 'Unknown whether item procs can cast this skill.'}
      </span>{' '}
      {trigger.reason}.
    </p>
  );
}

const INFO_LINK = 'inline-flex items-center gap-0.5 text-primary hover:underline';

/**
 * The skill's entry of ESR's skill information page: the main description when the game files have none, else a
 * labelled block under it. The entry's heading is shown when it names more skills than this one.
 */
function InfoPageText({ info, name, main }: { readonly info: SkillInfoText; readonly name: string; readonly main: boolean }) {
  const source = (
    <>
      <ExternalLink href={`${ESR_SKILL_INFO_URL}#oskills`} className={INFO_LINK} iconClassName="size-3">
        ESR skill information page
      </ExternalLink>
      {comparableName(info.heading) !== comparableName(name) && <> · {info.heading}</>}
    </>
  );
  const paragraphs = keyed(info.text, String).map(({ key, value }) => <p key={key}>{value}</p>);
  if (main) {
    return (
      <div className="space-y-1">
        <div className="space-y-0.5">{paragraphs}</div>
        <p className="text-xs text-muted-foreground">From the {source}</p>
      </div>
    );
  }
  return (
    <div className="space-y-0.5 border-l-2 pl-3">
      <p className="text-xs text-muted-foreground">{source}</p>
      {paragraphs}
    </div>
  );
}

/** A heading that differs from the skill name only by case or spacing ("Super Nova" / Supernova) is not shown */
function comparableName(name: string): string {
  return name.replace(/\s+/g, '').toLowerCase();
}

/** "Used by mercenaries": the hirelings that use the skill (ESR's skill information page) */
function Mercenaries({ mercenaries }: { readonly mercenaries: readonly SkillMercenary[] }) {
  return (
    <p>
      <span className="text-muted-foreground">Used by mercenaries: </span>
      {mercenaryGroups(mercenaries).map(({ hireling, href, subtypes }, i) => (
        <span key={hireling}>
          {i > 0 && ', '}
          <Link to={href} className={INFO_LINK}>
            {hireling}
          </Link>
          {subtypes.length > 0 && (
            <span className="text-muted-foreground">
              {' ('}
              {subtypes.map((subtype, index) => (
                <span key={subtype.href}>
                  {index > 0 && ', '}
                  <Link to={subtype.href} className={INFO_LINK}>
                    {subtype.label}
                  </Link>
                </span>
              ))}
              {')'}
            </span>
          )}
        </span>
      ))}{' '}
      <ExternalLink href={`${ESR_SKILL_INFO_URL}#mercenaries`} className={cn(INFO_LINK, 'text-xs')} iconClassName="size-3">
        Source
      </ExternalLink>
    </p>
  );
}

function SkillLinks({
  view,
  ids,
  onSelect,
}: {
  readonly view: SkillsView;
  readonly ids: readonly string[];
  readonly onSelect: (id: string) => void;
}) {
  return (
    <>
      {ids.map((id, i) => {
        const target = view.byId.get(id);
        return (
          <span key={id}>
            {i > 0 && ', '}
            {target === undefined ? (
              id
            ) : (
              <button
                type="button"
                className={LINK}
                onClick={() => {
                  onSelect(id);
                }}
              >
                {target.name}
              </button>
            )}
          </span>
        );
      })}
    </>
  );
}

interface GrantValuesProps {
  /** The skill's headline values at a level (the calculator); omitted while it is not available */
  readonly headline?: (level: number) => GrantHeadline;
  /** Sets the calculator's level (and names the item it came from) */
  readonly onPickLevel?: (level: number, from: string) => void;
  /** Levels below this are not offered as buttons (builds: the allocated points) */
  readonly minPickLevel?: number;
}

function GrantedBy({
  view,
  grants,
  randomGrants,
  mythicals,
  headline,
  onPickLevel,
  minPickLevel,
}: {
  readonly view: SkillsView;
  readonly grants: readonly SkillGrant[];
  readonly randomGrants: readonly SkillRandomGrant[];
  readonly mythicals: ReadonlySet<string>;
} & GrantValuesProps) {
  if (grants.length === 0) {
    return randomGrants.length > 0 ? null : <p className="text-xs text-muted-foreground">Nothing in the game files grants this skill.</p>;
  }
  return (
    <section aria-label="Granted by" className="space-y-3">
      {GRANT_GROUPS.map((group) => {
        const hows: readonly string[] = group.hows;
        const entries = grants.filter((grant) => hows.includes(grant.how));
        if (entries.length === 0) return null;
        return (
          <GrantGroup
            key={group.key}
            label={group.label}
            view={view}
            grants={entries}
            mythicals={mythicals}
            headline={headline}
            onPickLevel={onPickLevel}
            minPickLevel={minPickLevel}
          />
        );
      })}
    </section>
  );
}

function GrantGroup({
  label,
  view,
  grants,
  mythicals,
  headline,
  onPickLevel,
  minPickLevel,
}: {
  readonly label: string;
  readonly view: SkillsView;
  readonly grants: readonly SkillGrant[];
  readonly mythicals: ReadonlySet<string>;
} & GrantValuesProps) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? grants : grants.slice(0, GRANTS_SHOWN);
  // Many grants share a level: each level is evaluated once, from the current inputs (no cache across renders: the
  // values follow the synergy points and character level)
  const headlines = grantHeadlines(
    shown.flatMap((grant) => grantLevel(grant) ?? []),
    headline
  );
  return (
    <div className="space-y-1">
      <h4 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {label} ({String(grants.length)})
      </h4>
      <ul className={cn(CARD_LIST_CLASS, 'gap-y-1')}>
        {keyed(shown, (grant) => JSON.stringify(grant)).map(({ key, value: grant }) => {
          const item = view.items.at(grant.item);
          if (item === undefined) return null;
          return (
            <li key={key} className="leading-snug">
              <GrantItem item={item} mythicals={mythicals} />
              {grant.hidden === true && (
                <InfoMark label="hidden" className={cn(HIDDEN_BADGE, 'ml-1.5 no-underline')}>
                  A hidden property: the item&apos;s tooltip does not show it, the game applies it all the same.
                </InfoMark>
              )}
              <div className="text-xs">{grantText(grant)}</div>
              {grant.slots !== undefined && <div className="text-xs text-muted-foreground">On: {grant.slots.join(', ')}</div>}
              <GrantValues
                grant={grant}
                headlines={headlines}
                onPickLevel={
                  onPickLevel === undefined
                    ? undefined
                    : (level) => {
                        onPickLevel(level, item.name);
                      }
                }
                minPickLevel={minPickLevel}
              />
            </li>
          );
        })}
      </ul>
      {grants.length > GRANTS_SHOWN && (
        <button
          type="button"
          className={cn(LINK, 'text-xs')}
          onClick={() => {
            setExpanded((value) => !value);
          }}
        >
          {expanded ? 'Show fewer' : `Show all ${String(grants.length)}`}
        </button>
      )}
    </div>
  );
}

/** A grant source: its name (a link to its page when there is one), kind and detail */
function GrantItem({ item, mythicals }: { readonly item: SkillGrantItem; readonly mythicals: ReadonlySet<string> }) {
  const href = itemPageUrl(item, mythicals);
  const nameClass = cn('font-medium', KIND_CLASS[item.kind]);
  return (
    <>
      {href === null ? (
        <span className={nameClass}>{item.name}</span>
      ) : (
        <Link to={href} className={cn(nameClass, 'underline-offset-2 hover:underline')}>
          {item.name}
        </Link>
      )}
      <span className="text-xs text-muted-foreground">
        {' '}
        · {ITEM_KIND_LABELS[item.kind]}
        {item.detail === undefined ? '' : ` · ${item.detail}`}
      </span>
    </>
  );
}

/** Random skill properties that can roll this skill (any skill of the class tree) */
function RandomGrants({
  view,
  grants,
  mythicals,
}: {
  readonly view: SkillsView;
  readonly grants: readonly SkillRandomGrant[];
  readonly mythicals: ReadonlySet<string>;
}) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? grants : grants.slice(0, GRANTS_SHOWN);
  return (
    <section aria-label="Random skill" className="space-y-1">
      <h4 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Random skill ({String(grants.length)})</h4>
      <p className="text-xs text-muted-foreground">The item rolls one skill of the class tree: this one is one of them.</p>
      <ul className={cn(CARD_LIST_CLASS, 'gap-y-1')}>
        {keyed(shown, (grant) => JSON.stringify(grant)).map(({ key, value: grant }) => {
          const item = view.items.at(grant.item);
          if (item === undefined) return null;
          return (
            <li key={key} className="leading-snug">
              <GrantItem item={item} mythicals={mythicals} />
              <div className="text-xs">{randomGrantText(view, grant)}</div>
            </li>
          );
        })}
      </ul>
      {grants.length > GRANTS_SHOWN && (
        <button
          type="button"
          className={cn(LINK, 'text-xs')}
          onClick={() => {
            setExpanded((value) => !value);
          }}
        >
          {expanded ? 'Show fewer' : `Show all ${String(grants.length)}`}
        </button>
      )}
    </section>
  );
}

/** Hidden item powers that the skill's formulas read, with the granting items' own text */
function ModifiedBy({
  view,
  skill,
  mythicals,
}: {
  readonly view: SkillsView;
  readonly skill: SkillDetail;
  readonly mythicals: ReadonlySet<string>;
}) {
  const powers = (skill.modifiedBy ?? []).flatMap((id) => view.powers.get(id) ?? []);
  if (powers.length === 0) return null;
  return (
    <section aria-label="Modified by" className="space-y-1.5">
      <h4 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Modified by ({String(powers.length)})</h4>
      <p className="text-xs text-muted-foreground">
        Hidden item powers this skill&apos;s formulas read. The texts are the items&apos; own descriptions.
      </p>
      <ul className={cn(CARD_LIST_CLASS, 'gap-y-2')}>
        {powers.map((power) => (
          <li key={power.id} className="space-y-1 leading-snug">
            {power.sources.map((source) => {
              const item = view.items.at(source.item);
              const paragraphs = paragraphsAbout(source.text, skill.name);
              return (
                <div key={`${power.id}:${String(source.item)}`}>
                  {item !== undefined && <GrantItem item={item} mythicals={mythicals} />}
                  <InfoMark label={power.id} className={cn(HIDDEN_BADGE, 'ml-1.5 no-underline')}>
                    The skills.txt row {power.id}: the item grants it through a hidden property, and this skill&apos;s formulas read its
                    level.
                  </InfoMark>
                  {paragraphs.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No text in the game files explains it.</p>
                  ) : (
                    keyed(paragraphs, (paragraph) => paragraph.join('\n')).map(({ key, value }) => (
                      <p key={key} className="text-xs">
                        {descriptionParagraphs(value).join(' ')}
                      </p>
                    ))
                  )}
                </div>
              );
            })}
          </li>
        ))}
      </ul>
    </section>
  );
}

const ITEM_NOTES_SOURCE = 'ESR item page';

/** The granting items' official text about a skill without a description of its own */
function ItemTexts({
  view,
  texts,
  mythicals,
}: {
  readonly view: SkillsView;
  readonly texts: readonly SkillItemText[];
  readonly mythicals: ReadonlySet<string>;
}) {
  return (
    <div className="space-y-2">
      {keyed(texts, (text) => `${text.name}:${text.source}`).map(({ key, value: text }) => {
        const item = text.item === undefined ? undefined : view.items.at(text.item);
        const href = item === undefined ? null : itemPageUrl(item, mythicals);
        const name =
          href === null ? (
            <span className="font-medium">{text.name}</span>
          ) : (
            <Link to={href} className={LINK}>
              {text.name}
            </Link>
          );
        return (
          <div key={key} className="space-y-0.5">
            <p className="text-xs text-muted-foreground">
              {text.source === 'docs' ? (
                <>
                  From the note on {name} (
                  <ExternalLink href={officialDocsUrl(text.page ?? '')} className={INFO_LINK} iconClassName="size-3">
                    {ITEM_NOTES_SOURCE}
                  </ExternalLink>
                  ):
                </>
              ) : (
                <>
                  From {name}&apos;s {text.source === 'skill' ? 'skill tooltip' : 'description'}:
                </>
              )}
            </p>
            {keyed(descriptionParagraphs(text.text), String).map(({ key: line, value }) => (
              <p key={line}>{value}</p>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/** The skill's headline values at a grant's level, with the level as a button that sets the calculator */
function GrantValues({
  grant,
  headlines,
  onPickLevel,
  minPickLevel,
}: {
  readonly grant: SkillGrant;
  readonly headlines: ReadonlyMap<number, GrantHeadline>;
  readonly onPickLevel?: (level: number) => void;
  readonly minPickLevel?: number;
}) {
  const level = grantLevel(grant);
  if (level === null) return null;
  const values = headlines.get(level);
  if (values === undefined || values.entries.length === 0) return null;
  const { entries, noHardPoints } = values;
  const belowBuild = minPickLevel !== undefined && level < minPickLevel;
  const suffix = noHardPoints ? ' (no hard points)' : '';
  return (
    <div className="text-xs text-muted-foreground">
      {onPickLevel === undefined || belowBuild ? (
        <span title={belowBuild ? `Below this build's ${String(minPickLevel)} points` : undefined}>Lvl {level}</span>
      ) : (
        <button
          type="button"
          className="font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
          title={`Show the values at level ${String(level)}${noHardPoints ? ' (the inline values here use no hard points)' : ''}`}
          onClick={() => {
            onPickLevel(level);
          }}
        >
          Lvl {level}
        </button>
      )}
      {' – '}
      {entries.map((entry, i) => (
        <Fragment key={`${String(i)}:${entry.text}`}>
          {i > 0 && ' · '}
          {entry.text}
          {entry.check !== undefined && <NotCheckedMark reason={entry.check} className="ml-1" />}
        </Fragment>
      ))}
      {suffix}
    </div>
  );
}
