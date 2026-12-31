// The long quest: a notebook that passes from one life to the next. Clues fill it, enough
// of them open the next step, and the last step is a choice that marks the lineage for good.
//
//   life.lineage.notebook: { clues: [{ id, by, year }], step, ending: { id, by, year } | null }
//
// `step` counts the steps already taken. What they are is written in data/quest.json.

const byId = (list, id) => list.find((item) => item.id === id);
const note = (text) => ({ text, delta: null, good: true });

export const newNotebook = () => ({ clues: [], step: 0, ending: null });

const signature = (life) => ({ by: life.character.name.split(' ')[0], year: life.born + life.age });

export const hasClue = (life, id) => life.lineage.notebook.clues.some((clue) => clue.id === id);

// How the story ended, and what it changes for everyone born after.
export const endingOf = (life, content) => byId(content.quest.endings, life.lineage.notebook.ending?.id) ?? null;

// The clues that some choice of an event may bring.
export function cluesIn(event) {
  const outcomes = event.choices.flatMap(({ outcome, success, failure }) => [outcome, success, failure]).filter(Boolean);
  return outcomes.flatMap((outcome) => [outcome.clue, outcome.fight?.win.clue]).filter(Boolean);
}

export const bringsClue = (life, event) => !life.lineage.notebook.ending && event.clues.some((id) => !hasClue(life, id));

// ---------------------------------------------------------------- what outcomes do to it

// Nothing happens for a clue the family already has.
export function writeClue(life, id) {
  const { notebook } = life.lineage;
  if (notebook.ending || hasClue(life, id)) return null;
  notebook.clues.push({ id, ...signature(life) });
  return note('Un indice pour le carnet');
}

export function takeStep(life, content) {
  const { notebook } = life.lineage;
  notebook.step = Math.min(notebook.step + 1, content.quest.steps.length - 1);
  return note("L'enquête avance");
}

export function closeQuest(life, content, id) {
  life.lineage.notebook.ending = { id, ...signature(life) };
  const { mark, good = true } = byId(content.quest.endings, id);
  return { ...note(mark), good };
}

// ---------------------------------------------------------------- what comes next

// The step waiting in the notebook, or null once the story is over.
export function nextStep(life, content) {
  const { clues, step, ending } = life.lineage.notebook;
  if (ending) return null;
  const info = content.quest.steps[step];
  const missing = Math.max(0, info.needs - clues.length);
  const tooYoung = life.age < content.quest.minAge;
  return { ...info, missing, tooYoung, enabled: life.phase === 'actions' && !missing && !tooYoung };
}

// What a choice has just added, for the screen: { clue, step, ending }, or null.
export function newPages(before, after) {
  const [old, now] = [before, after].map((life) => life.lineage.notebook);
  const clue = now.clues.length > old.clues.length ? now.clues.at(-1).id : null;
  const step = now.step > old.step ? now.step : null;
  const ending = Boolean(now.ending) && !old.ending;
  return clue || step || ending ? { clue, step, ending } : null;
}
