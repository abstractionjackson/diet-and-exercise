# Diet & Exercise — personal activity site

A static, build-free site that renders personal activity from JSON data.

## Shape

```
index.html          app shell + every <template> the components render from
admin/              the local admin console (npm run admin)
  server.js         localhost server: reads the registry, writes data/*.json
  public/           the console's UI; forms generated from the schemas
test/               schema, route and sort checks (npm test)
js/                 source (never contains content)
  app.js            boot, routes derived from the registry, render loop
  router.js         hash router
  store.js          cached JSON loading
  schema.js         JSON Schema validator (draft 2020-12 subset)
  format.js         dates, durations, weights, pluralisation
  sections/
    index.js        the registry: sections, logs, aggregation
    log.js          the shared loader every log goes through
    inputs.js       the inputs section: books, film, television
    outputs.js      the outputs section: burpees, ruck, grip
    status.js       the status section, which owns no log of its own
  views/
    pages.js        page builders
    log-table.js    <log-table>, drives every table
    entry-detail.js <entry-detail>, drives every entry page
    activity-feed.js, cell.js, dom.js
data/               content (never contains source)
  site.json
  books.json  films.json  television.json
  burpees.json  rucks.json  grips.json
schemas/            JSON Schema for everything in data/
```

Source and content never mix: `js/` reads `data/`, and nothing in `data/`
is executable.

The site ships no stylesheet of its own. It links
[simple.css](https://simplecss.org) (`simpledotcss@2.3.7`, from jsDelivr),
which is classless, so appearance follows from semantic markup: there are no
class attributes anywhere, and new markup is styled by using the right
element. Sort direction is written into the button label as an arrow rather
than drawn with CSS, for the same reason.

## Sections and logs

A **log** is one dated series with a schema, a data file and a page. A
**section** is one or more logs under a single route. The top level splits
the site by what the activity *is*: things consumed, and things produced.

| Section | Logs                        | Section page                      |
|---------|-----------------------------|-----------------------------------|
| Inputs  | books, films, television    | all three, one chronological list |
| Outputs | burpees, ruck, grip         | all three, one chronological list |
| Status  | none                        | headline numbers from every log   |

A section of several logs gets an aggregate page and each log gets a page
underneath it. A section of one log instead shares that log's route and
page, skipping an aggregate that would list a single item. A section of no
logs renders the view named by its `view` field — Status reads every other
log's digest, so it gains a row the moment a log is registered.

The home page is the **feed**: every log's activity in one list, newest
first, and nothing else. Anything standing — counts, totals, what is open
right now — lives on **Status**.

## Routes

The host preserves only flat hash names, so routes are bare names:

| Route                          | Page                          |
|--------------------------------|-------------------------------|
| `#home`, ``                    | the feed                      |
| `#status`                      | headline numbers, in progress |
| `#inputs`                      | everything consumed, newest first |
| `#inputs-books`                | the books log, sortable       |
| `#inputs-books-<id>`           | one book                      |
| `#inputs-films`, `#inputs-television` and their `-<id>` entries | |
| `#outputs`                     | everything produced, newest first |
| `#outputs-burpees`             | the burpees log               |
| `#outputs-burpees-<id>`        | one burpee session            |
| `#outputs-ruck`, `#outputs-grip` and their `-<id>` entries | |

Exact routes are registered before prefix routes, so `#outputs-burpees`
reaches the log rather than being read as an entry of `#outputs`. `<id>` is
the record's `id`, so ids must stay stable: they are the permalinks.

## The admin console

```
npm run admin     # console at localhost:4000, site preview at /site/
npm run dev       # the same, restarting when admin/server.js changes
npm test          # schema, route and sort checks
```

Everything runs from the working copy, so this is the development loop:
edit, refresh. Front-end changes to `admin/public/` or `js/` need only a
browser reload — responses are sent `no-store`. Changes to
`admin/server.js` need the process restarting, which `npm run dev` does for
you. Nothing has to be committed or pushed to be run.

The same server also serves the site itself at
`http://localhost:4000/site/`, so an entry saved in the console shows up in
the local site on reload, before anything is committed or republished.

A local server in `admin/` with a browser UI. It writes `data/*.json` and
nothing else; the site's source is never touched. Two things keep it honest:

- It **imports the site's own section registry**, so the list of logs, their
  data files and their schemas have exactly one definition. Add a log to
  `js/sections/` and it appears in the console with no admin code to write.
- It **validates with the site's own validator**, so the console cannot
  accept a record the site would reject — and it validates twice, in the
  browser before sending and on the server before writing. If the schemas
  outgrow that validator's subset (`allOf`, `oneOf`, `if`/`then`), swap Ajv
  in at `admin/server.js` and the site keeps its own.

Entry forms are generated from the JSON Schemas, so a new field is a schema
edit: a `format: "date"` string becomes a date picker, an integer with
`minimum`/`maximum` becomes a bounded number input, and an array becomes a
repeatable control that preserves order. Leaving the id blank derives one
from the title or the date. Writes go through a temporary file and a rename,
so a failure cannot leave half a file, and the id-uniqueness rule that no
schema can express is enforced on the server.

The console has no undo, by design: every file it writes is in git.

## The data contract

The admin console's only job is to write files in `data/` that validate
against the matching schema in `schemas/`. It never touches `js/`.

| Data file           | Schema                      |
|---------------------|-----------------------------|
| `data/site.json`    | `site.schema.json`          |
| `data/books.json`   | `books.schema.json`         |
| `data/films.json`   | `films.schema.json`         |
| `data/television.json` | `television.schema.json` |
| `data/burpees.json` | `burpees.schema.json`       |
| `data/rucks.json`   | `rucks.schema.json`         |
| `data/grips.json`   | `grips.schema.json`         |

Every log's data file is `{ "log": "<log id>", "items": [ … ] }`.
`data/site.json` holds the title, the subtitle and the owner's `handle`,
which is kept as its own field so the data stays plain text and still
renders in monospace.

```json
{ "id": "piranesi",   "title": "Piranesi", "readDates": ["2026-03-30"] }
{ "id": "arrival",    "title": "Arrival",  "watchDates": ["2026-10-03"] }
{ "id": "the-bear",   "title": "The Bear", "watchDates": ["2026-12-05"] }
{ "id": "2026-12-14", "date": "2026-12-14", "repsPerSet": [20, 20, 15] }
{ "id": "2026-12-13", "date": "2026-12-13", "weight": 35, "duration": 4320 }
{ "id": "2026-12-15", "date": "2026-12-15", "weight": 53, "durationPerSet": [45, 40] }
```

Units are fixed by the schemas and never stored next to the number:

- **weight** is in **pounds** (ruck pack weight, grip load).
- **duration** and **durationPerSet** are in **seconds**, including rucks —
  one unit everywhere, formatted for display as `1h 12m` or `2m 30s`.
- **dates** are ISO `YYYY-MM-DD`.
- `repsPerSet` and `durationPerSet` hold one entry per set, in the order
  performed.

Everything the site shows beyond those fields is derived at render time and
must not be stored: read counts, earliest and latest read, "currently
reading", total reps, set counts, total hold time, best hold, relative dates,
title sort keys.

An empty date array means the title is in progress now: `readDates` for a
book being read, `watchDates` for a film or series being watched. Television
is modelled at the series level — seasons and episodes are deliberately not
modelled yet.

The site validates on load and logs failures to the console rather than
refusing to render. The admin application should validate on **write**, with
a full validator such as Ajv, and reject invalid records there.

## Adding a log

1. Write `schemas/<entity>.schema.json` and `schemas/<log>.schema.json`.
2. Write `data/<log>.json`.
3. Add a log object declaring `decorate`, `summary`, `columns`, `sorts`,
   `activity`, `digest` and `detail` — see `js/sections/outputs.js`. Columns
   return declarative cells (`{ text, href, datetime, mark }`), so sections
   never touch the DOM. A log that is a title plus a list of dates needs none
   of that: call `titleLog()` in `js/sections/inputs.js`, which builds books,
   film and television from one definition.
4. Add it to a section's `logs`, and the section to `sections` in
   `js/sections/index.js`.

Routes, navigation, the landing page and the tables all follow from the
registry; none of them knows what a book or a ruck is.
