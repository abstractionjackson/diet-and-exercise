import { fromTemplate, fill, slot, element } from './dom.js';
import {
  loadLogs, loadedLog, loadedSection, recentActivity,
  sections, sectionOf, isAggregate, aggregateLog,
} from '../sections/index.js';
import { plural } from '../format.js';
import './activity-feed.js';
import './log-table.js';
import './entry-detail.js';

const statLine = (stats, separator) =>
  stats.map((stat) => `${stat.value} ${stat.label}`.trim()).join(separator);

/** The feed: every log's activity in one list, newest first. Nothing else. */
export async function homePage() {
  const root = fromTemplate('tpl-home');
  slot(root, 'feed').items = await recentActivity(20);
  return root;
}

/** Status: the headline numbers from every log, and what is open right now. */
export async function statusPage() {
  const loaded = await loadLogs();
  const root = fromTemplate('tpl-status');

  const entries = loaded.reduce((total, { records }) => total + records.length, 0);
  const events = loaded.reduce((total, { log, records }) => total + log.activity(records).length, 0);
  fill(root, {
    title: 'Status',
    meta: [
      plural(loaded.length, 'log'),
      plural(entries, 'entry', 'entries'),
      `${plural(events, 'event')} logged`,
    ].join(' · '),
  });

  const groups = slot(root, 'groups');
  for (const section of sections.filter((candidate) => candidate.logs.length)) {
    groups.append(element('h3', { text: section.label }));
    const list = element('ul');
    for (const log of section.logs) {
      const entry = loaded.find((candidate) => candidate.log === log);
      list.append(element('li', {}, [
        element('a', { href: `#${log.route}`, text: log.label }),
        element('span', { text: ` — ${statLine(log.digest(entry.records).stats, ' · ')}` }),
      ]));
    }
    groups.append(list);
  }

  // Several logs can have something open, so each item says which.
  const current = loaded.flatMap(({ log, records }) =>
    (log.digest(records).current ?? []).map((item) => ({ ...item, note: log.label })));

  if (current.length === 0) {
    slot(root, 'progressPanel').setAttribute('hidden', '');
  } else {
    const list = slot(root, 'current');
    for (const item of current) {
      list.append(element('li', {}, [
        element('a', { href: item.href, text: item.label }),
        element('small', { text: ` ${item.note}` }),
      ]));
    }
  }

  return root;
}

/**
 * A section page. One log (books) renders that log directly; several
 * (workouts) render one chronological log of everything in the section, with
 * links down to each subsection.
 */
export async function sectionPage(id) {
  const loaded = await loadedSection(id);
  if (!loaded) return notFoundPage();
  const { section, entries } = loaded;
  if (section.view === 'status') return statusPage();
  if (!isAggregate(section)) return logPage(section.logs[0].id);

  const combined = aggregateLog(section, entries);
  const root = fromTemplate('tpl-section');
  fill(root, {
    title: section.label,
    meta: entries
      .map(({ log, records }) => plural(records.length, log.countLabel, log.countPlural))
      .join(' · '),
  });

  const links = slot(root, 'sublogs');
  section.logs.forEach((log, index) => {
    if (index > 0) links.append(' · ');
    links.append(element('a', { href: `#${log.route}`, text: log.label }));
  });

  slot(root, 'table').log = {
    ...combined,
    caption: `All ${section.label.toLowerCase()}, newest first`,
  };
  return root;
}

/** One log, as a sortable table. */
export async function logPage(id) {
  const loaded = await loadedLog(id);
  if (!loaded) return notFoundPage();
  const { log, records, errors } = loaded;

  const section = sectionOf(log);
  const root = fromTemplate('tpl-log');

  // In a section of one log the log's page is the section's page, so it takes
  // the section's name; the log names itself in the table caption.
  fill(root, {
    title: isAggregate(section) ? log.label : section.label,
    meta: statLine(log.digest(records).stats, ' · '),
  });
  slot(root, 'table').log = { ...log, records, caption: `${log.label}, every entry` };

  const back = slot(root, 'back');
  if (isAggregate(section)) {
    back.href = `#${section.route}`;
    back.textContent = section.label;
  } else {
    back.closest('p').remove();
  }

  if (errors?.length) {
    const note = slot(root, 'note');
    note.textContent = `${plural(errors.length, 'record fails', 'records fail')} the schema — see the browser console.`;
    note.removeAttribute('hidden');
  }

  return root;
}

/** One entry of one log, rendered by the <entry-detail> component. */
export async function entryPage(logId, id) {
  const loaded = await loadedLog(logId);
  const record = loaded?.records.find((candidate) => candidate.id === id);

  if (!record) {
    return messagePage('Not found', `No ${loaded?.log.label.toLowerCase() ?? logId} entry is stored with the id “${id}”.`);
  }

  // The back link names the page it returns to, which in a section of one log
  // is the section rather than the log.
  const section = sectionOf(loaded.log);
  const host = document.createElement('entry-detail');
  host.entry = {
    detail: loaded.log.detail(record),
    backHref: `#${loaded.log.route}`,
    backLabel: isAggregate(section) ? loaded.log.label : section.label,
  };
  return host;
}

export function messagePage(title, body) {
  const root = fromTemplate('tpl-message');
  fill(root, { title, body });
  return root;
}

export const notFoundPage = () =>
  messagePage('Not found', 'That page does not exist on this site.');

export const errorPage = (error) =>
  messagePage('Something went wrong', error?.message ?? String(error));
