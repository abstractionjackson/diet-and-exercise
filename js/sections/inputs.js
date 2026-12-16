import { formatLong, formatMedium, formatRelative, titleSortKey, plural, ordinal } from '../format.js';

const capitalize = (word) => word.charAt(0).toUpperCase() + word.slice(1);

/**
 * Inputs are things consumed: a title, and the dates it was taken in. Books,
 * film and television differ only in what that date field is called and which
 * verb describes it, so one factory builds all three.
 *
 * An empty date array means the title is in progress right now.
 */
function titleLog({
  id, label, entitySchema, countLabel, countPlural,
  dateField, dateNoun, datePlural, verbPast, verbNow,
}) {
  const log = {
    id,
    label,
    route: `inputs-${id}`,
    detailPrefix: `inputs-${id}-`,
    dataPath: `data/${id}.json`,
    dataSchemaId: `${id}.schema.json`,
    schemaPaths: [`schemas/${entitySchema}.schema.json`, `schemas/${id}.schema.json`],
    countLabel,
    countPlural,
    defaultSort: 'last',

    decorate(entry) {
      const dates = [...entry[dateField]].sort();
      return {
        ...entry,
        dates,
        count: dates.length,
        first: dates[0] ?? null,
        last: dates.at(-1) ?? null,
        open: dates.length === 0,
        sortKey: titleSortKey(entry.title),
        date: dates.at(-1) ?? null,
      };
    },

    summary: (entry) => entry.title,

    columns: [
      {
        key: 'title',
        label: 'Title',
        cell: (entry) => ({ text: entry.title, href: entry.href, mark: entry.open ? verbNow : null }),
      },
      {
        key: 'last',
        label: `Latest ${dateNoun}`,
        cell: (entry) => ({ text: entry.last ? formatMedium(entry.last) : '—', datetime: entry.last }),
      },
    ],

    sorts: [
      { key: 'title', label: 'Title', direction: 'asc', value: (e) => e.sortKey, missing: 'end' },
      { key: 'last', label: `Latest ${dateNoun}`, direction: 'desc', value: (e) => e.last, missing: 'now' },
      { key: 'first', label: `Earliest ${dateNoun}`, direction: 'asc', value: (e) => e.first, missing: 'end' },
    ],

    activity: (records) =>
      records.flatMap((entry) =>
        entry.dates.map((date, index) => ({
          log: id,
          kind: verbPast,
          date,
          label: entry.title,
          detail: entry.count > 1 ? `${ordinal(index + 1)} ${dateNoun}` : '',
          href: entry.href,
        })),
      ),

    digest(records) {
      const thisYear = String(new Date().getFullYear());
      const dates = records.flatMap((entry) => entry.dates);
      const open = records.filter((entry) => entry.open);
      return {
        stats: [
          { label: 'tracked', value: plural(records.length, countLabel, countPlural) },
          { label: `${verbPast} in ${thisYear}`, value: String(dates.filter((d) => d.startsWith(thisYear)).length) },
          ...(open.length ? [{ label: 'in progress', value: String(open.length) }] : []),
        ],
        current: open.map((entry) => ({ label: entry.title, href: entry.href })),
      };
    },

    detail(entry) {
      let status;
      if (entry.open) status = `${verbNow} now — nothing completed yet.`;
      else if (entry.count === 1) status = `${capitalize(verbPast)} ${formatLong(entry.first)}.`;
      else status = `${plural(entry.count, dateNoun, datePlural)} · first ${formatLong(entry.first)} · last ${formatLong(entry.last)}.`;

      return {
        title: entry.title,
        status,
        list: {
          heading: `${capitalize(dateNoun)} dates`,
          items: entry.dates.map((date) => ({
            text: formatLong(date), datetime: date, note: formatRelative(date),
          })),
          empty: 'Nothing logged yet — this one is still open.',
        },
        stored: { id: entry.id, title: entry.title, [dateField]: entry[dateField] },
      };
    },
  };
  return log;
}

const books = titleLog({
  id: 'books', label: 'Books', entitySchema: 'book',
  countLabel: 'book', dateField: 'readDates',
  dateNoun: 'read', datePlural: 'reads', verbPast: 'read', verbNow: 'Reading',
});

const films = titleLog({
  id: 'films', label: 'Film', entitySchema: 'film',
  countLabel: 'film', dateField: 'watchDates',
  dateNoun: 'watch', datePlural: 'watches', verbPast: 'watched', verbNow: 'Watching',
});

const television = titleLog({
  id: 'television', label: 'Television', entitySchema: 'television-series',
  countLabel: 'series', countPlural: 'series', dateField: 'watchDates',
  dateNoun: 'watch', datePlural: 'watches', verbPast: 'watched', verbNow: 'Watching',
});

/** Things consumed. */
export const inputsSection = {
  id: 'inputs',
  label: 'Inputs',
  route: 'inputs',
  entryColumnLabel: 'Title',
  logs: [books, films, television],
};
