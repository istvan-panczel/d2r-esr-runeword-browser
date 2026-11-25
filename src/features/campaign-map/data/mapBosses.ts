/**
 * Hand-written facts about the endgame map bosses, keyed by monstats Id (areas.json `mapBosses`). Only what the game
 * files cannot give: how each fight plays, how to hurt the invincible bosses, the players-8 (uber) variants, and the
 * rewards the official Endgame Maps page lists, kept to show where the files differ. The rewards themselves come from
 * the files (areas.json `mapBosses[].rewards`).
 *
 * Written in our own words from docs/endgame_maps.htm (source 'endgame'). A fact also visible in the txt tables (a
 * monprop property, a skill on hit, a cube recipe, a kill flag) is tagged 'tables'. The integrity test checks that
 * every map boss of the bundle has an entry here and every entry is a map boss.
 */
import type { CampaignNote, FactSource } from '../engine/types';

/** What the official Endgame Maps page lists as a boss's rewards (percent chances, "on average") */
export interface OfficialBossRewards {
  readonly orb?: number;
  readonly map?: { readonly tier: number; readonly chance: number };
  /** `set`: the page says a whole Pandemonium Key Set */
  readonly key?: { readonly chance: number; readonly set?: true };
  /** Named drops, as the page names them */
  readonly items?: readonly string[];
}

/**
 * The boss's ability names as the official Endgame Maps page writes them: the coloured names that start the lines of
 * its entry ("Eternal Fires - …"), also the ways to hurt it (Heaven's Light, Timeless…), in the page's order. Names
 * only: the page's descriptions are not copied; the fight notes say what we know. Two page typos are fixed ("Meteor
 * Spirtal", "Withering Efigies"). Left out: the page's "Passives" lines (a sentence each, no name) and its "Uber
 * Variant" lines (headed by the monster they empower, not by a name: restated in `uber` instead).
 */
export interface OfficialAbilities {
  readonly names: readonly string[];
  /** The minions and companions the page gives named abilities, under its heading for each, in the page's order */
  readonly minions?: readonly OfficialMinion[];
  readonly source: FactSource;
}

/**
 * A minion's ability names: the coloured names that start its lines, also the empowerment its death or its light gives
 * (the Lich King's valkyries and abominations name only that). Minions with no named ability (ghouls) are left out.
 */
export interface OfficialMinion {
  /** The page's heading, shortened ("Kor'nac, The Hollow Apostle" → "Kor’nac") */
  readonly name: string;
  readonly names: readonly string[];
}

export interface MapBossFacts {
  /** Ability names from the official Endgame Maps page (the "All map bosses" list); the integrity test requires them */
  readonly abilities?: OfficialAbilities;
  /** A few words on how the fight plays, each with its source */
  readonly fight: readonly CampaignNote[];
  /** How to make an invincible boss take damage */
  readonly damage?: CampaignNote;
  /**
   * The uber variant (the page: playing the fight on /players 8 activates it): one note per line of the page's "Uber
   * Variant" block (what each monster gains, numbers as the page gives them), then its "Rewards (uber variant)". Shown
   * in the "All map bosses" list and the boss's panel
   */
  readonly uber?: readonly CampaignNote[];
  readonly page: OfficialBossRewards;
}

/**
 * Drops another official page makes a perk, keyed by the files' item label, with the note shown on that reward of every
 * map boss. The Specializations page (docs/specializations.htm) lists "Alien Artefacts" as an Archaeologist perk ("Every
 * rare monster and boss you kill has a 2% chance to drop a very powerful ancient artefact"). treasureclassex.txt gives
 * every map boss a 2% Alien Artefact (`Artefact Chance`), gated by the perk one class down (the `Artefacts` class has
 * the ConditionCalc since ESR 3.3.02), so the map boss table still prints the 2% for everyone. The Endgame Maps page
 * never names these, so they stay out of its item-name pairing.
 */
export const PERK_DROPS: Readonly<Record<string, string>> = {
  'Alien Artefact': 'Archaeologist perk only (Specializations page, perk “Alien Artefacts”)',
};

const PIERCE: CampaignNote = { text: 'pierces your elemental resistances: overcap them', source: 'tables' };

const T1_PAGE: OfficialBossRewards = { orb: 5, map: { tier: 2, chance: 25 }, key: { chance: 25 } };
const T2_PAGE: OfficialBossRewards = { orb: 10, map: { tier: 3, chance: 25 }, key: { chance: 35 } };
const T3_PAGE: OfficialBossRewards = { orb: 15, map: { tier: 4, chance: 25 }, key: { chance: 50 } };
const T4_PAGE: OfficialBossRewards = { orb: 20, map: { tier: 5, chance: 25 }, key: { chance: 100 } };
const EYE_PAGE = (item: string): OfficialBossRewards => ({
  orb: 25,
  map: { tier: 5, chance: 25 },
  key: { chance: 50, set: true },
  items: [item],
});
const ANCIENT_PAGE: OfficialBossRewards = { orb: 16.67, map: { tier: 5, chance: 17 }, key: { chance: 100 } };
const T5_FINAL_PAGE = (items: readonly string[] = []): OfficialBossRewards => ({
  orb: 50,
  map: { tier: 5, chance: 50 },
  key: { chance: 100, set: true },
  items,
});

const abilities = (...names: string[]): OfficialAbilities => ({ names, source: 'endgame' });
const minion = (name: string, ...names: string[]): OfficialMinion => ({ name, names });
/** The Guardians of Time entry: "Invincibility" heads it and "Timeless" closes it, for all three */
const ANCIENTS = (...names: string[]): OfficialAbilities => abilities('Invincibility', ...names, 'Timeless');

const ANCIENTS_DAMAGE: CampaignNote = {
  text: 'Immune until you carry two buffs at once: Heaven’s Light (touch the light orbs that hitting Korlic can call down) and the Eternal Pendulum’s (destroy a pendulum Talic summons).',
  source: 'endgame',
};

export const MAP_BOSS_FACTS: Readonly<Record<string, MapBossFacts>> = {
  // --- Tier 1 ------------------------------------------------------------------------------------------------------
  lucionwhisper: {
    abilities: abilities('Eternal Fires', 'Weakening Curse', 'Teleport'),
    fight: [
      {
        text: 'fire on the ground that burns for a long time; a ground curse that petrifies you and cuts your fire resistance',
        source: 'endgame',
      },
      { text: 'teleports away when hit', source: 'tables' },
    ],
    page: T1_PAGE,
  },
  diablohellhound: {
    abilities: abilities('Frenzy', 'Spell on Attack'),
    fight: [
      { text: 'frenzies, faster with every attack', source: 'endgame' },
      {
        text: 'its attacks can fire Meteor, Frozen Orb, Bone Spirit or a curse that slows you and cuts your resistances',
        source: 'tables',
      },
    ],
    page: T1_PAGE,
  },
  ancientfallenangel: {
    abilities: abilities('Obliterate Nova', 'Ball Lightning Storm', 'Enrage'),
    fight: [
      {
        text: 'a slow, expanding physical and magic nova: get a wall between you and it; lightning-ball storms; brief attack-speed rage when hit',
        source: 'endgame',
      },
    ],
    page: T1_PAGE,
  },

  // --- Tier 2 ------------------------------------------------------------------------------------------------------
  terrorintheshadows: {
    abilities: abilities('Leap Attack', 'Throw Spiderlings', 'Web Spit'),
    fight: [
      {
        text: 'leaps onto you; throws poisonous spiderlings; spits a web ball every few seconds that slows you and cuts your poison resistance',
        source: 'endgame',
      },
    ],
    page: T2_PAGE,
  },
  avatarofthenight: {
    abilities: abilities('Pounce', 'Flurry of Javelins', 'Converging Cold Nova'),
    fight: [
      {
        text: 'pounces with a madness debuff (less physical and cold resistance, but faster you); bouncing javelins; ice bolts that stick to walls, then home in',
        source: 'endgame',
      },
      { text: 'crushing blow', source: 'tables' },
    ],
    page: T2_PAGE,
  },

  // --- Tier 3 ------------------------------------------------------------------------------------------------------
  heraldofdoom: {
    abilities: abilities('Rain of Doom', 'Thunder Storm', 'Flurry of Ice', 'Meteor Spiral'),
    fight: [
      {
        text: 'meteor rain; a ring of lightning that turns into homing bolts (run); ice bolts that stick, then home in; a meteor spiral if you stand close',
        source: 'endgame',
      },
      PIERCE,
    ],
    page: T3_PAGE,
  },
  glacialbehemoth: {
    abilities: abilities('Permafrost', 'Perma Freeze', 'Charge', 'Disrupt'),
    fight: [
      {
        text: 'an ice avalanche up close that leaves freezing fire behind; when hit, a petrifying curse (cold resistance, speed) and a charge',
        source: 'endgame',
      },
    ],
    page: T3_PAGE,
  },
  thetaskmaster: {
    abilities: abilities('Summon Bloodthirsty Slaves', 'Bloodrage', 'Suicidal Slaves', 'Disrupt'),
    fight: [
      {
        text: 'keeps summoning slaves that are immune until you break the immunity; enrages them, or turns them into suicide runners whose death blast and homing skull hit hard',
        source: 'endgame',
      },
    ],
    page: T3_PAGE,
  },

  // --- Tier 4 ------------------------------------------------------------------------------------------------------
  baaldisfiguredharbinger: {
    abilities: abilities('Homing Cold Novas of Destruction', 'Baal Lightning Storm', 'Summon Instruments of Destruction', 'Meteor Spiral'),
    fight: [
      {
        text: 'homing cold novas; lightning-ball storms; beasts every 30 seconds that heal his side when they die (kill them away from him); a meteor spiral up close',
        source: 'endgame',
      },
      PIERCE,
    ],
    page: T4_PAGE,
  },
  arbiterofsouls: {
    abilities: abilities('Bone Spirit', 'Bone Spear Flurry', 'Soulstorm', 'Weakening Curse'),
    fight: [
      {
        text: 'a bone spirit that can hit more than once; homing bone-spear volleys; a rare soul storm; when hit, a curse that slows you and cuts your magic resistance',
        source: 'endgame',
      },
    ],
    page: T4_PAGE,
  },

  // --- Tier 5: Eye of the Storm -------------------------------------------------------------------------------------
  mephistotheinvincible: {
    abilities: abilities(
      'Invincibility',
      'Poison Bomb',
      'Flurry of Charged Bolts',
      'Flurry of Ice Orbs',
      'Cold Wave Prison',
      'Heaven’s Light'
    ),
    fight: [
      { text: 'poison bombs; homing charged bolts; ice orbs that keep seeking you (run); converging cold waves', source: 'endgame' },
      PIERCE,
    ],
    damage: {
      text: 'Immune until you pick up one of the light orbs that sometimes appear when he is hit: you and your summons can then hurt him for a short while.',
      source: 'endgame',
    },
    page: EYE_PAGE("Mephisto's Demonic Brain"),
  },
  diablotheinvincible: {
    abilities: abilities('Invincibility', 'Meteor Shower', 'Fire Nova', 'Flurry of Destruction', 'Stream of Lightning', 'Doomsday Angels'),
    fight: [
      {
        text: 'meteor lines; a huge, slow fire nova announced by a sound (run when you hear it); homing fireballs; a lightning stream every few seconds',
        source: 'endgame',
      },
      PIERCE,
    ],
    damage: {
      text: 'Immune until the angels that hitting him sometimes calls (at most every 10 seconds) are killed by him: they empower the players and minions near them, who can then hurt him for a short while.',
      source: 'endgame',
    },
    page: EYE_PAGE("Diablo's Demonic Horn"),
  },
  baaltheinvincible: {
    abilities: abilities('Invincibility', 'Chain Lightning', 'Cold Wave', 'Meteor Prison', 'Weakening Tower'),
    fight: [
      { text: 'chain lightning; a cold wave with echoes; a ring of meteors closing in on you every few seconds', source: 'endgame' },
      PIERCE,
    ],
    damage: {
      text: 'Immune until you destroy one of the towers he raises every 13 seconds or so: it empowers the players and minions near it.',
      source: 'endgame',
    },
    page: EYE_PAGE("Baal's Demonic Eye"),
  },

  // --- Tier 5: Icecrown Citadel -------------------------------------------------------------------------------------
  talictheeternal: {
    abilities: ANCIENTS('Axe Prison', 'Eternal Pendulum'),
    fight: [{ text: 'axe novas; summons Eternal Pendulums whose sands home in and stun', source: 'endgame' }],
    damage: ANCIENTS_DAMAGE,
    page: ANCIENT_PAGE,
  },
  madawctheeternal: {
    abilities: ANCIENTS('Magic Axe', 'Magic Axe Flurry', 'Magic Axe Nova'),
    fight: [{ text: 'homing magic axes, an axe frenzy when enraged, a rare nova of axes that stick in walls', source: 'endgame' }],
    damage: ANCIENTS_DAMAGE,
    page: ANCIENT_PAGE,
  },
  korlictheeternal: {
    abilities: ANCIENTS('Cataclysm', 'Converging Axes', 'Heaven’s Light'),
    fight: [
      { text: 'a rain of rocks; axes that converge on you', source: 'endgame' },
      { text: 'charges when hit', source: 'tables' },
    ],
    damage: ANCIENTS_DAMAGE,
    page: ANCIENT_PAGE,
  },
  thelichking: {
    abilities: {
      ...abilities('Converging Cold', 'Cold Nova', 'Pounce', 'Eternal Winter', 'Summon Undead', 'Shadow Trap', 'Timeless'),
      minions: [minion('Abominations', 'Heaven’s Light'), minion('Valkyries', 'Light’s Hope')],
    },
    fight: [
      {
        text: 'converging cold spikes; a cold wave that leaves exploding orbs; a pounce with Eternal Winter (cuts cold and physical resistance; sound cue); ghouls and an immune abomination every 20 seconds or so; shadow traps when hit',
        source: 'endgame',
      },
    ],
    damage: {
      text: 'Immune until you carry two buffs at once: Light’s Hope (kill the valkyries his pounce brings) and Heaven’s Light (the light an abomination sometimes calls when hit).',
      source: 'endgame',
    },
    uber: [
      {
        text: 'The Lich King calls up 3 times more ghouls and abominations.',
        source: 'endgame',
      },
      { text: 'Ghouls enrage on every hit, each stack adding 25% physical and cold damage.', source: 'endgame' },
      { text: 'He summons 6 valkyries instead of 2, and they deal two times more damage.', source: 'endgame' },
      {
        text: 'Kill him on players 8: your ascendancy’s tier 3 and 4 scaling bonuses grow by 10%, once.',
        source: 'endgame',
      },
      {
        // ESR 3.3.04: no cube step any more (celestialrayone.ascendancies.toml `lich_king` trigger, monster 980 above
        // 2,000,000,000 max life, credited to every living player in the level; skills.txt reads lichkingbonus × 10%)
        text: 'Since 3.3.04 the kill gives it by itself to everyone in the level, with no cube recipe.',
        source: 'tables',
      },
    ],
    page: T5_FINAL_PAGE(),
  },

  // --- Tier 5: Sanctum of the Dead and the Reliquary of False Light -------------------------------------------------
  rathma: {
    abilities: {
      ...abilities(
        'Veil of the Dead',
        'Bone Spear Flurry / Poison Wraths',
        'Bone Spirit',
        'Bone Prison',
        'Summon Withering Effigies',
        'Timeless'
      ),
      minions: [minion('Kor’nac', 'Devastating Slam', 'Rising Hatred'), minion('Living Dead', 'Burning Soul')],
    },
    fight: [
      {
        text: 'bone spears and poison in turn; a bone spirit that speeds up; every 20 seconds or so a bone maze that detonates (get out); withering effigies; Kor’nac fights at his side and grows stronger over time (he drops nothing)',
        source: 'endgame',
      },
    ],
    damage: {
      text: 'Immune (Kor’nac too) until you carry two buffs at once: the effigies’ (kill them before they crumble) and a Burning Soul (left by the dead he raises after the maze).',
      source: 'endgame',
    },
    uber: [
      {
        text: 'At 25% of his life Rathma enrages: area-wide shockwaves, faster casting and meteors that deal physical and fire damage.',
        source: 'endgame',
      },
      {
        text: 'The Living Dead get 500% bonus damage while charging, and their charge lasts three times longer.',
        source: 'endgame',
      },
      { text: 'Kor’nac enrages twice as fast.', source: 'endgame' },
      {
        text: 'Kill Rathma and Kor’nac on players 8 within 60 seconds of each other, then cube Rathma’s Eternal Skull by itself before that minute runs out: +5% magic resist, +5% to maximum poison resist and +10–20 to Raise Kor’nac, once per skull.',
        source: 'tables',
      },
    ],
    page: T5_FINAL_PAGE(["Rathma's Eternal Skull"]),
  },
  lucion: {
    abilities: {
      ...abilities(
        'Firestorm',
        'Meteor Line',
        'Fiery Pounce',
        'Fire Stampede',
        'Summon Religious Fanatics',
        'Cleansing Flames',
        'Timeless'
      ),
      minions: [
        minion('High Priests', 'Fiery Ball', 'Demonic Empowerment', 'Light Empowerment'),
        minion('Religious Fanatics', 'Glacial Spike/Lightning'),
      ],
    },
    fight: [
      {
        text: 'a delayed firestorm and a meteor line in turn; a pounce with a converging fire nova that also calls high priests; fanatics that make you take more damage; cleansing flames around him',
        source: 'endgame',
      },
    ],
    damage: {
      text: 'Immune until you carry two buffs at once: the one high priests give when they die, and a few seconds inside his cleansing flames.',
      source: 'endgame',
    },
    uber: [
      {
        text: 'Every 20 seconds his demonic aura gives him and his allies 5% more damage and 2% more attack and cast speed, stacking with no limit.',
        source: 'endgame',
      },
      { text: 'The high priests’ buff doubles: 6% damage and attack/cast speed instead of 3%.', source: 'endgame' },
      { text: 'He summons 20 religious fanatics instead of 10.', source: 'endgame' },
      { text: 'Killed on players 8, he also drops Lucion’s Essence, a stronger socketing consumable.', source: 'tables' },
    ],
    page: T5_FINAL_PAGE(["Lucion's Relic of Sanctification"]),
  },
};
