import { readFile } from 'node:fs/promises';
import { loadContent } from '../js/content.js';
import { createLife } from '../js/engine/life.js';

const dataFolder = new URL('../data/', import.meta.url);

export const content = await loadContent(
  async (file) => JSON.parse(await readFile(new URL(file, dataFolder), 'utf8')),
);

export const someone = {
  name: 'Aldric Morne', gender: 'male', race: 'human', origin: 'peasant', quality: 'tongue', flaw: 'frail',
};

export function newLife(overrides = {}, seed = 1) {
  return createLife(content, { ...someone, ...overrides }, seed);
}
