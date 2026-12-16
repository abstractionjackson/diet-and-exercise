import { inputsSection } from './inputs.js';
import { outputsSection } from './outputs.js';
import { statusSection } from './status.js';
import { loadLog } from './log.js';
import { formatMedium } from '../format.js';

/**
 * The site is split into what is consumed and what is produced, plus a
 * status roll-up. A section holding several logs (outputs → burpees, ruck,
 * grip) gets an aggregate page of its own, and each log gets a page
 * underneath it; a section holding one shares that log's route and page.
 * A section holding none renders the view named by its `view` field.
 *
 * Adding a section here is all the landing page, the navigation and the
 * router need: none of them knows what a book or a ruck is.
 */
export const sections = [inputsSection, outputsSection, statusSection];

export const logs = sections.flatMap((section) => section.logs);

export const sectionById = (id) => sections.find((section) => section.id === id) ?? null;
export const logById = (id) => logs.find((log) => log.id === id) ?? null;
export const sectionOf = (log) => sections.find((section) => section.logs.includes(log));
export const isAggregate = (section) => section.logs.length > 1;

let loaded = null;

/** Loads and validates every log once, for the life of the page. */
export function loadLogs() {
  loaded ??= Promise.all(logs.map(async (log) => ({ log, ...(await loadLog(log)) })));
  return loaded;
}

export async function loadedLog(id) {
  return (await loadLogs()).find((entry) => entry.log.id === id) ?? null;
}

export async function loadedSection(id) {
  const section = sectionById(id);
  if (!section) return null;
  const all = await loadLogs();
  return { section, entries: all.filter(({ log }) => section.logs.includes(log)) };
}

/** The landing page's feed: every log's activity, newest first. */
export async function recentActivity(limit = 8) {
  const all = await loadLogs();
  return all
    .flatMap(({ log, records }) =>
      log.activity(records).map((item) => ({ ...item, section: sectionOf(log).id })))
    .sort((a, b) => b.date.localeCompare(a.date) || a.label.localeCompare(b.label))
    .slice(0, limit);
}

/**
 * Flattens a multi-log section into one chronological table by presenting it
 * as a log in its own right, so the same table component renders it.
 */
export function aggregateLog(section, entries) {
  const records = entries.flatMap(({ log, records: rows }) =>
    rows.map((record) => ({
      ...record,
      logLabel: log.label,
      logHref: `#${log.route}`,
      summaryText: log.summary(record),
      logSortKey: log.label.toLocaleLowerCase(),
    })),
  );

  return {
    id: `${section.id}-all`,
    label: section.label,
    records,
    defaultSort: 'date',
    columns: [
      {
        key: 'date',
        label: 'Date',
        // An entry still in progress has no date yet, so this column can be empty.
        cell: (row) => ({
          text: row.date ? formatMedium(row.date) : '—',
          href: row.href,
          datetime: row.date,
        }),
      },
      { key: 'activity', label: 'Activity', cell: (row) => ({ text: row.logLabel, href: row.logHref }) },
      {
        key: 'summary',
        label: section.entryColumnLabel ?? 'Entry',
        cell: (row) => ({ text: row.summaryText }),
      },
    ],
    sorts: [
      { key: 'date', label: 'Date', direction: 'desc', value: (row) => row.date, missing: 'end' },
      { key: 'activity', label: 'Activity', direction: 'asc', value: (row) => row.logSortKey, missing: 'end' },
    ],
  };
}
