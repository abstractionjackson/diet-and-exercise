globalThis.HTMLElement = class {};
globalThis.customElements = { define() {} };
globalThis.document = { getElementById: () => null };

const { compare } = await import('../js/views/log-table.js');
const { sections, logs, sectionOf, isAggregate } = await import('../js/sections/index.js');
const { titleSortKey } = await import('../js/format.js');
const { readFileSync } = await import('node:fs');

let failures = 0;
const expect = (label, pass, extra = '') => {
  if (!pass) failures++;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${label}${!pass && extra ? ' — ' + extra : ''}`);
};

// ── Routes ─────────────────────────────────────────────────────────────
const sectionRoutes = sections.map((s) => s.route);
const logRoutes = logs.map((l) => l.route);
const prefixes = logs.map((l) => l.detailPrefix);
const allRoutes = [...new Set([...sectionRoutes, ...logRoutes])];

expect('section routes are unique', new Set(sectionRoutes).size === sectionRoutes.length);
expect('log routes are unique', new Set(logRoutes).size === logRoutes.length);
expect('detail prefixes are unique', new Set(prefixes).size === prefixes.length);
expect('every route is a flat hash name', allRoutes.every((r) => /^[a-z0-9-]+$/.test(r)), allRoutes.join());
expect('no detail prefix swallows an exact route',
  !allRoutes.some((route) => prefixes.some((p) => route.startsWith(p) && route.length > p.length)),
  allRoutes.join());
expect('a single-log section shares its log route',
  sections.filter((s) => s.logs.length === 1).every((s) => s.route === s.logs[0].route));
expect('a section with no logs declares the view it renders',
  sections.filter((s) => s.logs.length === 0).every((s) => typeof s.view === 'string'),
  sections.filter((s) => s.logs.length === 0).map((s) => s.id).join());
expect('every log in an aggregate section has its own route',
  sections.filter(isAggregate).every((s) => s.logs.every((l) => l.route !== s.route)));
expect('every log declares its sorts and columns',
  logs.every((l) => l.sorts?.length && l.columns?.length && l.sorts.some((s) => s.key === l.defaultSort)),
  logs.map((l) => `${l.id}:${l.defaultSort}`).join());

// ── Sorting ────────────────────────────────────────────────────────────
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const books = read('../data/books.json').items.map((b) => {
  const reads = [...b.readDates].sort();
  return { title: b.title, reads, first: reads[0] ?? null, last: reads.at(-1) ?? null,
           reading: reads.length === 0, sortKey: titleSortKey(b.title), id: b.id };
});
const booksLog = logs.find((l) => l.id === 'books');
const sortFor = (log, key) => log.sorts.find((s) => s.key === key);
const order = (log, records, key, dir) =>
  [...records].sort((a, b) => compare(a, b, sortFor(log, key), dir));

const lastDesc = order(booksLog, books, 'last', 'desc');
const lastAsc = order(booksLog, books, 'last', 'asc');
const reading = books.filter((b) => b.reading).length;

expect('latest desc: currently-reading books at the top',
  lastDesc.slice(0, reading).every((b) => b.reading), lastDesc.slice(0, 3).map((b) => b.title).join());
expect('latest asc: currently-reading books at the bottom',
  lastAsc.slice(-reading).every((b) => b.reading));
expect('earliest sort parks undated at the bottom in both directions',
  order(booksLog, books, 'first', 'asc').slice(-reading).every((b) => b.reading)
  && order(booksLog, books, 'first', 'desc').slice(-reading).every((b) => b.reading));

// Numeric sorts must compare as numbers, not as strings: 9 vs 10 is the trap.
const burpees = read('../data/burpees.json').items.map((e) => ({
  id: e.id, date: e.date, reps: e.repsPerSet.reduce((t, n) => t + n, 0),
}));
const burpeesLog = logs.find((l) => l.id === 'burpees');
const byReps = order(burpeesLog, burpees, 'reps', 'desc').map((e) => e.reps);
expect('numeric column sorts numerically',
  byReps.every((v, i) => i === 0 || byReps[i - 1] >= v), byReps.join());
expect('numeric sort is not lexicographic',
  compare({ reps: 9, id: 'a' }, { reps: 10, id: 'b' }, sortFor(burpeesLog, 'reps'), 'asc') < 0);

const byDate = order(burpeesLog, burpees, 'date', 'desc').map((e) => e.date);
expect('date column sorts newest first by default',
  byDate.every((v, i) => i === 0 || byDate[i - 1] >= v), byDate.join());

console.log(failures === 0 ? '\nAll sort and route checks passed.' : `\n${failures} failed.`);
process.exit(failures ? 1 : 0);
