// What several choices have in common, so that it is shown once and not on every button.

const sameChange = (a) => (b) => a.stat === b.stat && a.delta === b.delta;
const sameNote = (a) => (b) => a.text === b.text && a.delta === b.delta;

function common(lists, same) {
  const [first, ...others] = lists;
  return first.filter((item) => others.every((list) => list.some(same(item))));
}

// options: [{ branches: [{ changes, notes, foe }] }], as given by listChoices.
// Returns what happens whatever one picks, and the same options without it.
export function shareEffects(options) {
  const branches = options.flatMap((option) => option.branches);
  const nothing = { changes: [], notes: [] };
  if (options.length < 2 || branches.some((branch) => branch.foe)) return { shared: nothing, options };
  const changes = common(branches.map((branch) => branch.changes), sameChange);
  const notes = common(branches.map((branch) => branch.notes), sameNote);
  if (!changes.length && !notes.length) return { shared: nothing, options };
  const without = (branch) => ({
    ...branch,
    changes: branch.changes.filter((change) => !changes.some(sameChange(change))),
    notes: branch.notes.filter((item) => !notes.some(sameNote(item))),
    shared: true,
  });
  return { shared: { changes, notes }, options: options.map((option) => ({ ...option, branches: option.branches.map(without) })) };
}
