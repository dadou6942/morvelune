// Trades: what one does with a year of work, how one rises, and what each trade
// brings the rest of the time.
//
//   life.job: { id, grade, years } | null
//
// `years` counts the years worked since the last grade. Enough of them, and the next
// year of work brings an exam: an event of stage 'exam'.

import { effectiveStat } from './stats.js';
import { fillText } from './text.js';

const byId = (list, id) => list.find((item) => item.id === id);

export const jobOf = (life, content) => byId(content.jobs, life.job?.id) ?? null;

// What the trade changes outside of work: cheaper gear, safer relatives, better fights.
export const perkOf = (life, content) => jobOf(life, content)?.perk ?? {};

// "Compagnonne", for the character or for an ancestor.
export const gradeName = (content, { id, grade }, gender) => fillText(byId(content.jobs, id).grades[grade].name, gender);

const TOP = 2;

export function yearsLeft(life, content) {
  const { job } = life;
  return !job || job.grade === TOP ? null : Math.max(1, content.balance.jobs.yearsToExam[job.grade] - job.years);
}

export const examDue = (life, content) => yearsLeft(life, content) === 1;

// "Working" means something else for someone who has a trade.
export function atWork(life, content, action) {
  const job = jobOf(life, content);
  if (!job) return action;
  const { effects } = job.grades[life.job.grade];
  return {
    ...action,
    name: job.work,
    icon: job.icon,
    effects,
    texts: job.texts,
    ...(examDue(life, content) && { opens: 'exam' }),
  };
}

export function countWork(life) {
  if (life.job) life.job.years += 1;
}

// ---------------------------------------------------------------- choosing a trade

// Where one was born and what one learned both save time.
const knows = ({ helps = [] }, { origin, school }) => helps.includes(origin) || helps.includes(school);

export function listJobs(life, content) {
  return content.jobs.map((job) => {
    const has = job.needs ? effectiveStat(life, content, job.needs.stat) : null; // the number shown on the sheet
    return {
      job,
      current: life.job?.id === job.id,
      has,
      enabled: life.phase === 'actions' && life.job?.id !== job.id && (!job.needs || has >= job.needs.value),
      headStart: knows(job, life.character) ? content.balance.jobs.headStart : 0,
    };
  });
}

export function takeJob(previous, content, id, tell) {
  const offer = listJobs(previous, content).find(({ job }) => job.id === id);
  if (!offer?.enabled) return previous;
  const life = structuredClone(previous);
  life.job = { id, grade: 0, years: offer.headStart };
  life.log.push({ age: life.age, title: null, text: tell(life, content, offer.job.hired) });
  return life;
}

// ---------------------------------------------------------------- what events do to it

// 'promoted', 'failed' (one more year before trying again) or 'lost'.
export function changeJob(life, content, change) {
  const job = jobOf(life, content);
  if (change === 'lost') {
    life.job = null;
    return { text: 'Tu perds ton métier', delta: null, good: false };
  }
  if (change === 'failed') {
    life.job.years = Math.min(life.job.years, content.balance.jobs.yearsToExam[life.job.grade] - 2);
    return { text: 'Épreuve à repasser après un an de travail', delta: null, good: false };
  }
  life.job.grade += 1;
  life.job.years = 0;
  return { text: `Tu deviens ${job.grades[life.job.grade].name.toLowerCase()}`, delta: null, good: true };
}
