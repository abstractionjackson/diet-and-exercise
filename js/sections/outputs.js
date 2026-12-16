import { loadLog, byDate } from './log.js';
import { formatLong, formatMedium, formatDuration, formatWeight, plural, sum } from '../format.js';

/** Fields every output log shares. `file` is the plural used for its data
 *  file and collection schema; `id` is the singular used in routes. */
const base = (id, label, file) => ({
  id,
  label,
  route: `outputs-${id}`,
  detailPrefix: `outputs-${id}-`,
  dataPath: `data/${file}.json`,
  dataSchemaId: `${file}.schema.json`,
  defaultSort: 'date',
});

/** Every output log opens with the same date column. */
const dateColumn = {
  key: 'date',
  label: 'Date',
  cell: (record) => ({ text: formatMedium(record.date), href: record.href, datetime: record.date }),
};

const burpees = {
  ...base('burpees', 'Burpees', 'burpees'),
  schemaPaths: ['schemas/burpee-session.schema.json', 'schemas/burpees.schema.json'],
  countLabel: 'burpee session',

  decorate: (entry) => ({ ...entry, sets: entry.repsPerSet.length, reps: sum(entry.repsPerSet) }),
  summary: (entry) => `${plural(entry.reps, 'rep')} across ${plural(entry.sets, 'set')}`,

  columns: [
    dateColumn,
    { key: 'reps', label: 'Reps', cell: (e) => ({ text: String(e.reps) }) },
    { key: 'sets', label: 'Sets', cell: (e) => ({ text: String(e.sets) }) },
  ],
  sorts: [byDate, { key: 'reps', label: 'Reps', direction: 'desc', value: (e) => e.reps, missing: 'end' }],

  activity: (records) => records.map((entry) => ({
    log: 'burpees', kind: 'burpees', date: entry.date,
    label: burpees.summary(entry), detail: '', href: entry.href,
  })),

  digest: (records) => ({
    stats: [
      { label: 'sessions', value: String(records.length) },
      { label: 'reps logged', value: String(sum(records.map((e) => e.reps))) },
    ],
    current: [],
  }),

  detail: (entry) => ({
    title: formatLong(entry.date),
    status: `${plural(entry.reps, 'rep')} across ${plural(entry.sets, 'set')}.`,
    list: {
      heading: 'Sets',
      items: entry.repsPerSet.map((reps) => ({ text: plural(reps, 'rep') })),
      empty: 'No sets recorded.',
    },
    stored: { id: entry.id, date: entry.date, repsPerSet: entry.repsPerSet },
  }),
};

const ruck = {
  ...base('ruck', 'Ruck', 'rucks'),
  schemaPaths: ['schemas/ruck-session.schema.json', 'schemas/rucks.schema.json'],
  countLabel: 'ruck',

  decorate: (entry) => ({ ...entry }),
  summary: (entry) => `${formatWeight(entry.weight)} for ${formatDuration(entry.duration)}`,

  columns: [
    dateColumn,
    { key: 'weight', label: 'Weight', cell: (e) => ({ text: formatWeight(e.weight) }) },
    { key: 'duration', label: 'Duration', cell: (e) => ({ text: formatDuration(e.duration) }) },
  ],
  sorts: [
    byDate,
    { key: 'weight', label: 'Weight', direction: 'desc', value: (e) => e.weight, missing: 'end' },
    { key: 'duration', label: 'Duration', direction: 'desc', value: (e) => e.duration, missing: 'end' },
  ],

  activity: (records) => records.map((entry) => ({
    log: 'ruck', kind: 'ruck', date: entry.date,
    label: ruck.summary(entry), detail: '', href: entry.href,
  })),

  digest: (records) => ({
    stats: [
      { label: 'rucks', value: String(records.length) },
      { label: 'under load', value: formatDuration(sum(records.map((e) => e.duration))) },
    ],
    current: [],
  }),

  detail: (entry) => ({
    title: formatLong(entry.date),
    status: `${formatWeight(entry.weight)} carried for ${formatDuration(entry.duration)}.`,
    list: null,
    stored: { id: entry.id, date: entry.date, weight: entry.weight, duration: entry.duration },
  }),
};

const grip = {
  ...base('grip', 'Grip', 'grips'),
  schemaPaths: ['schemas/grip-session.schema.json', 'schemas/grips.schema.json'],
  countLabel: 'grip session',

  decorate: (entry) => ({
    ...entry,
    sets: entry.durationPerSet.length,
    totalSeconds: sum(entry.durationPerSet),
    bestSeconds: Math.max(...entry.durationPerSet),
  }),
  summary: (entry) =>
    `${formatWeight(entry.weight)} · ${plural(entry.sets, 'set')} · ${formatDuration(entry.totalSeconds)} total`,

  columns: [
    dateColumn,
    { key: 'weight', label: 'Weight', cell: (e) => ({ text: formatWeight(e.weight) }) },
    { key: 'sets', label: 'Sets', cell: (e) => ({ text: String(e.sets) }) },
    { key: 'total', label: 'Total hold', cell: (e) => ({ text: formatDuration(e.totalSeconds) }) },
  ],
  sorts: [
    byDate,
    { key: 'weight', label: 'Weight', direction: 'desc', value: (e) => e.weight, missing: 'end' },
    { key: 'total', label: 'Total hold', direction: 'desc', value: (e) => e.totalSeconds, missing: 'end' },
  ],

  activity: (records) => records.map((entry) => ({
    log: 'grip', kind: 'grip', date: entry.date,
    label: grip.summary(entry), detail: '', href: entry.href,
  })),

  digest: (records) => ({
    stats: [
      { label: 'sessions', value: String(records.length) },
      { label: 'under tension', value: formatDuration(sum(records.map((e) => e.totalSeconds))) },
    ],
    current: [],
  }),

  detail: (entry) => ({
    title: formatLong(entry.date),
    status: `${formatWeight(entry.weight)} · ${plural(entry.sets, 'set')} · ${formatDuration(entry.totalSeconds)} under tension, best hold ${formatDuration(entry.bestSeconds)}.`,
    list: {
      heading: 'Sets',
      items: entry.durationPerSet.map((seconds) => ({ text: formatDuration(seconds) })),
      empty: 'No sets recorded.',
    },
    stored: { id: entry.id, date: entry.date, weight: entry.weight, durationPerSet: entry.durationPerSet },
  }),
};

/** Things produced: the physical work done, one log per movement. */
export const outputsSection = {
  id: 'outputs',
  label: 'Outputs',
  route: 'outputs',
  entryColumnLabel: 'Session',
  logs: [burpees, ruck, grip],
};

