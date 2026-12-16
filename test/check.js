import { readFileSync } from 'node:fs';
import { SchemaRegistry } from '../js/schema.js';
import { titleSortKey, formatDuration, formatMedium, plural, sum } from '../js/format.js';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const SCHEMAS = ['book', 'books', 'film', 'films', 'television-series', 'television',
                 'burpee-session', 'burpees', 'ruck-session', 'rucks',
                 'grip-session', 'grips', 'activity-item', 'site'];
const registry = new SchemaRegistry(SCHEMAS.map((n) => read(`../schemas/${n}.schema.json`)));

let failures = 0;
const expect = (label, pass, extra = '') => {
  if (!pass) failures++;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${label}${!pass && extra ? ' — ' + extra : ''}`);
};

// 1. Every data file validates against its collection schema.
for (const [file, schema] of [['books', 'books'], ['films', 'films'], ['television', 'television'],
                              ['burpees', 'burpees'], ['rucks', 'rucks'], ['grips', 'grips'],
                              ['site', 'site']]) {
  const data = read(`../data/${file}.json`);
  const result = registry.validate(data, `${schema}.schema.json`);
  expect(`data/${file}.json validates`, result.valid, JSON.stringify(result.errors));
}

// 2. Ids are unique and route-safe within each log.
for (const file of ['books', 'films', 'television', 'burpees', 'rucks', 'grips']) {
  const ids = read(`../data/${file}.json`).items.map((i) => i.id);
  expect(`${file}: ids unique and hash-safe`,
    new Set(ids).size === ids.length && ids.every((id) => /^[a-z0-9-]+$/.test(id)), ids.join());
}

// 3. The validator rejects malformed records for each new schema.
const bad = [
  ['burpee-session', { id: 'x', date: '2026-12-14' }, 'burpees without repsPerSet'],
  ['burpee-session', { id: 'x', date: '2026-12-14', repsPerSet: [] }, 'burpees with no sets'],
  ['burpee-session', { id: 'x', date: '2026-12-14', repsPerSet: [0] }, 'a set of zero reps'],
  ['burpee-session', { id: 'x', date: '2026-12-14', repsPerSet: [10.5] }, 'fractional reps'],
  ['burpee-session', { id: 'x', date: '2026-02-30', repsPerSet: [10] }, 'an impossible date'],
  ['ruck-session', { id: 'x', date: '2026-12-13', weight: 35 }, 'a ruck without duration'],
  ['ruck-session', { id: 'x', date: '2026-12-13', weight: -5, duration: 60 }, 'negative weight'],
  ['ruck-session', { id: 'x', date: '2026-12-13', weight: 35, duration: 0 }, 'zero duration'],
  ['ruck-session', { id: 'x', date: '2026-12-13', weight: 35, duration: 90000 }, 'a ruck over 24h'],
  ['ruck-session', { id: 'x', date: '2026-12-13', weight: 35, duration: 60.5 }, 'fractional seconds'],
  ['grip-session', { id: 'x', date: '2026-12-15', weight: 53, durationPerSet: [] }, 'grip with no sets'],
  ['grip-session', { id: 'x', date: '2026-12-15', weight: 53, durationPerSet: [45], note: 'hi' }, 'an undeclared property'],
  ['film', { id: 'heat', title: 'Heat' }, 'a film without watchDates'],
  ['film', { id: 'heat', title: 'Heat', readDates: [] }, 'a film using the book date field'],
  ['film', { id: 'heat', title: 'Heat', watchDates: ['2026-11-15', '2026-11-15'] }, 'duplicate watch dates'],
  ['television-series', { id: 'the-bear', title: '', watchDates: [] }, 'a series with an empty title'],
  ['book', { id: 'heat', title: 'Heat', watchDates: [] }, 'a book using the film date field'],
];
for (const [schema, record, why] of bad) {
  expect(`rejects: ${why}`, !registry.validate(record, `${schema}.schema.json`).valid);
}

// 4. Good records of each kind are accepted.
for (const [schema, record] of [
  ['burpee-session', { id: '2026-12-14', date: '2026-12-14', repsPerSet: [20, 15] }],
  ['ruck-session', { id: '2026-12-13', date: '2026-12-13', weight: 35, duration: 4320 }],
  ['grip-session', { id: '2026-12-15', date: '2026-12-15', weight: 53, durationPerSet: [45, 40] }],
  ['film', { id: 'arrival', title: 'Arrival', watchDates: ['2026-10-03', '2026-12-07'] }],
  ['television-series', { id: 'shogun', title: 'Shōgun', watchDates: [] }],
]) {
  const r = registry.validate(record, `${schema}.schema.json`);
  expect(`accepts a good ${schema}`, r.valid, JSON.stringify(r.errors));
}

// 5. Activity items from every log validate against the shared shape.
const items = [];
for (const book of read('../data/books.json').items) {
  const reads = [...book.readDates].sort();
  reads.forEach((date, i) => items.push({
    section: 'inputs', log: 'books', kind: 'read', date, label: book.title,
    ...(reads.length > 1 ? { detail: `${i + 1}` } : {}), href: `#inputs-books-${book.id}`,
  }));
}
for (const [file, log] of [['films', 'films'], ['television', 'television']]) {
  for (const e of read(`../data/${file}.json`).items) {
    for (const date of e.watchDates) {
      items.push({ section: 'inputs', log, kind: 'watched', date, label: e.title,
                   href: `#inputs-${log}-${e.id}` });
    }
  }
}
for (const [file, log, kind] of [['burpees', 'burpees', 'burpees'], ['rucks', 'ruck', 'ruck'], ['grips', 'grip', 'grip']]) {
  for (const e of read(`../data/${file}.json`).items) {
    items.push({ section: 'outputs', log, kind, date: e.date, label: 'summary',
                 href: `#outputs-${log}-${e.id}` });
  }
}
const itemErrors = items.flatMap((i) => registry.validate(i, 'activity-item.schema.json').errors);
expect(`activity items validate (${items.length})`, itemErrors.length === 0, JSON.stringify(itemErrors.slice(0, 3)));

// 6. Derived values and formatting.
expect('title sort drops a leading article', titleSortKey('The Power Broker') === 'power broker');
expect('durations format by magnitude',
  formatDuration(45) === '45s' && formatDuration(150) === '2m 30s'
  && formatDuration(3600) === '1h' && formatDuration(4320) === '1h 12m',
  [45, 150, 3600, 4320].map(formatDuration).join(' '));
expect('dates do not drift across timezones', formatMedium('2026-03-30').includes('30'));
expect('plural agrees', plural(1, 'rep') === '1 rep' && plural(3, 'rep') === '3 reps');
expect('burpee totals add up',
  sum(read('../data/burpees.json').items[0].repsPerSet) === 90);

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures ? 1 : 0);
