import { loadJSON, loadValidated } from '../store.js';
import { SchemaRegistry } from '../schema.js';

/**
 * A "log" is one dated series with a schema, a data file and a page: books,
 * burpees, rucks, grips. A "section" is one or more logs under a single route;
 * a section of several logs also gets an aggregate page.
 *
 * Every log declares:
 *   id, label, route, detailPrefix   where it lives
 *   dataPath, schemaPaths, dataSchemaId   what to load and validate against
 *   decorate(record)   derived fields, which are never stored
 *   summary(record)    one line describing the entry
 *   columns[]          { key, label, cell(record) } for the table
 *   sorts[]            { key, label, direction, value(record), missing }
 *   activity(records)  normalised items for the landing page
 *   digest(records)    { stats, current } for section summaries
 *   detail(record)     { title, status, list } for the entry page
 *
 * A cell is declarative — { text, href, datetime, mark } — so that nothing in
 * this folder has to touch the DOM.
 */
export async function loadLog(log) {
  const schemas = await Promise.all(log.schemaPaths.map(loadJSON));
  const registry = new SchemaRegistry(schemas);
  const { data, errors } = await loadValidated(log.dataPath, registry, log.dataSchemaId);
  const records = data.items.map((item) => ({
    ...log.decorate(item),
    id: item.id,
    href: `#${log.detailPrefix}${item.id}`,
  }));
  return { records, errors };
}

/** Sort key shared by every dated log. */
export const byDate = {
  key: 'date',
  label: 'Date',
  direction: 'desc',
  value: (record) => record.date,
  missing: 'end',
};
