// Totals about a whole class for one week: check-in answers, most-missed questions and tutor topics.
//
// A total that moves when one person acts gives that person away to anyone who looks before and after. So a week's totals are
// worked out once, after the week has closed, and saved. A late answer, a deleted account or a new deadline never changes them.
// They hold bands and steps of 10, never an exact number, and nothing about fewer than minCell people.

/** How many people, as a band: "10 to 19". */
export const answersBand = (n) => (n >= 100 ? '100 or more' : `${Math.floor(n / 10) * 10} to ${Math.floor(n / 10) * 10 + 9}`);
/** The bottom of that band. */
export const leastOf = (n) => Math.min(100, Math.floor(n / 10) * 10);
/** A share in steps of 10. Near either end it is words, so a single person who differs doesn't stand out. */
export function share(part, all) {
  const step = Math.round((part * 10) / all) * 10;
  return step >= 90 ? 'almost everyone' : step <= 10 ? 'almost no one' : `${step}%`;
}

export function weekTotals({ store, clock, dueAt, withLock }) {
  const idOf = (cls, week, kind) => `${cls.id}:w${week}:${kind}`;
  /** Is the week over? A class without dates never closes a week, so it never has totals. */
  const closed = (cls, week) => { const due = dueAt(cls, week); return due != null && clock() > due; };
  const saved = (cls, week, kind) => store.get('weektotals', idOf(cls, week, kind));
  /**
   * The saved total, worked out now if the week has closed and nobody has yet. Null while the week is open.
   * make({ until }) returns the bands to keep, or null for too few people.
   */
  async function total(cls, week, kind, minCell, make) {
    const was = await saved(cls, week, kind);
    if (was || !closed(cls, week)) return was;
    return withLock('totals:' + cls.id, async () => {
      const again = await saved(cls, week, kind);
      if (again) return again;
      const data = await make({ until: new Date(dueAt(cls, week)).toISOString() });
      const doc = { classId: cls.id, week, kind, minCell, ...(data ? { data } : { few: true }) };
      return (await store.create('weektotals', idOf(cls, week, kind), doc)) ? doc : saved(cls, week, kind);
    });
  }
  /** May this part of a saved total be shown? least is the bottom of its band, so a stricter setting hides it again. */
  const showable = (doc, least, minCell) => minCell <= doc.minCell || least >= minCell;
  return { closed, saved, total, showable };
}
