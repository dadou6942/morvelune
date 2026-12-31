// Lists every data file and assembles the `content` object used by the engine.
// `readJson` is `fetch` in the browser and the file system in tests and tools.

import { cluesIn } from './engine/quest.js';

const FILES = {
  stats: 'stats.json',
  balance: 'balance.json',
  races: 'races.json',
  origins: 'origins.json',
  traits: 'traits.json',
  names: 'names.json',
  actions: 'actions.json',
  quietYears: 'quiet-years.json',
  narration: 'narration.json',
  epitaphs: 'epitaphs.json',
  childhood: 'events/childhood.json',
  adult: 'events/adult.json',
  sequels: 'events/sequels.json',
  family: 'events/family.json',
  milestones: 'events/milestones.json',
  hunts: 'events/hunts.json',
  scenes: 'events/scenes.json',
  jobEvents: 'events/jobs.json',
  tradeEvents: 'events/trade.json',
  guildEvents: 'events/guild.json',
  questEvents: 'events/quest.json',
  schools: 'schools.json',
  jobs: 'jobs.json',
  trade: 'trade.json',
  guild: 'guild.json',
  quest: 'quest.json',
  combat: 'combat.json',
  foes: 'foes.json',
  weapons: 'weapons.json',
  armours: 'armours.json',
  familyStories: 'family-stories.json',
};

export async function loadContent(readJson) {
  const names = Object.keys(FILES);
  const files = await Promise.all(names.map((name) => readJson(FILES[name])));
  const { traits, childhood, adult, sequels, family, milestones, hunts, scenes, jobEvents, tradeEvents, guildEvents, questEvents, ...rest } =
    Object.fromEntries(names.map((name, index) => [name, files[index]]));
  return {
    ...rest,
    qualities: traits.qualities,
    flaws: traits.flaws,
    events: [
      ...childhood.map((event) => ({ ...event, stage: 'childhood' })),
      ...adult.map((event) => ({ ...event, stage: 'adult' })),
      ...family.map((event) => ({ ...event, stage: 'adult' })),
      ...sequels.map((event) => ({ ...event, stage: 'adult', sequel: true })),
      // Small ones, for the years when nothing else happens.
      ...scenes.map((event) => ({ ...event, stage: 'scene' })),
      // These come at their own time: each one says its stage.
      ...milestones,
      ...hunts,
      ...jobEvents,
      ...tradeEvents,
      ...guildEvents,
      ...questEvents,
    ].map((event) => ({ ...event, clues: cluesIn(event) })),
  };
}
