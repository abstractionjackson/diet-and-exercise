import { buildForm, humanize } from '/form.js';
import { SchemaRegistry } from '/js/schema.js';

const main = document.querySelector('main');
const template = (id) => document.getElementById(id).content.cloneNode(true);
const slot = (root, name) => root.querySelector(`[data-slot="${name}"]`);

const getJSON = async (path) => {
  const response = await fetch(path, { cache: 'no-store' });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
};

/** Suggests an id when the field is left blank: a slug of the title, or the
 *  date, with a numeric suffix if that id is already taken. */
function suggestId(record, taken) {
  const base = record.title
    ? record.title.toLocaleLowerCase().normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '').slice(0, 60)
    : record.date ?? '';
  if (!base) return '';
  if (!taken.has(base)) return base;
  for (let n = 2; n < 99; n += 1) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
  return base;
}

async function openLog(log) {
  const [entitySchema, collectionSchema, document] = await Promise.all([
    getJSON(`/${log.entitySchemaPath}`),
    getJSON(`/schemas/${log.dataSchemaId}`),
    getJSON(`/${log.dataPath}`),
  ]);

  const registry = new SchemaRegistry([entitySchema, collectionSchema]);
  const fieldNames = Object.keys(entitySchema.properties ?? {});
  let items = [...document.items];
  let editing = null; // index being edited, or null for a new entry

  const root = template('tpl-log');
  const form = buildForm(entitySchema);
  slot(root, 'form').append(form.fragment);
  slot(root, 'title').textContent = log.label;
  slot(root, 'meta').textContent = `${log.dataPath} · validated against ${log.dataSchemaId}`;

  const status = slot(root, 'status');
  const errorList = slot(root, 'errors');
  const saveButton = slot(root, 'save');
  const cancelButton = slot(root, 'cancel');
  const formHeading = slot(root, 'formHeading');
  // These slot names are scoped to the table: a generated array field carries
  // a "rows" slot of its own, and the form is appended above the table.
  const head = slot(root, 'tableHead');
  const rows = slot(root, 'tableRows');

  const say = (message, errors = []) => {
    status.textContent = message;
    errorList.replaceChildren();
    errorList.toggleAttribute('hidden', errors.length === 0);
    for (const error of errors) {
      const item = window.document.createElement('li');
      item.textContent = `${error.path} — ${error.message}`;
      errorList.append(item);
    }
  };

  const startNew = () => {
    editing = null;
    form.fill({});
    formHeading.textContent = 'New entry';
    saveButton.textContent = 'Save entry';
    cancelButton.hidden = true;
  };

  const startEdit = (index) => {
    editing = index;
    form.fill(items[index]);
    formHeading.textContent = `Editing ${items[index].id}`;
    saveButton.textContent = 'Update entry';
    cancelButton.hidden = false;
    form.focusFirst();
  };

  /** Sends the whole file, so the server validates the document as a whole. */
  async function persist(next, message) {
    const body = { $schema: `../schemas/${log.dataSchemaId}`, log: log.id, items: next };
    const check = registry.validate(body, log.dataSchemaId);
    if (!check.valid) return say('Not saved — the document does not validate.', check.errors);

    const response = await fetch(`/api/data/${log.id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok) return say(`Not saved — ${result.error}`, result.errors ?? []);

    items = next;
    render();
    say(`${message} ${result.written} now holds ${result.items} entries.`);
  }

  saveButton.addEventListener('click', async () => {
    const record = form.read();
    const taken = new Set(items.map((item, index) => (index === editing ? null : item.id)));
    if (!record.id) record.id = suggestId(record, taken);

    const check = registry.validate(record, entitySchema.$id);
    if (!check.valid) return say('Not saved — this entry does not validate.', check.errors);
    if (taken.has(record.id)) return say(`Not saved — the id "${record.id}" is already used.`);

    const next = [...items];
    if (editing === null) next.unshift(record);
    else next[editing] = record;

    await persist(next, editing === null ? 'Added.' : 'Updated.');
    startNew();
  });

  cancelButton.addEventListener('click', () => { startNew(); say(''); });

  function render() {
    head.replaceChildren();
    for (const name of [...fieldNames, 'actions']) {
      const cell = window.document.createElement('th');
      cell.scope = 'col';
      cell.textContent = name === 'actions' ? '' : humanize(name);
      head.append(cell);
    }

    rows.replaceChildren();
    for (const [index, item] of items.entries()) {
      const row = window.document.createElement('tr');
      for (const name of fieldNames) {
        const cell = window.document.createElement('td');
        const value = item[name];
        cell.textContent = Array.isArray(value) ? value.join(', ') : (value ?? '—');
        row.append(cell);
      }
      const actions = window.document.createElement('td');
      const edit = window.document.createElement('button');
      edit.type = 'button';
      edit.textContent = 'Edit';
      edit.addEventListener('click', () => startEdit(index));
      const remove = window.document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Delete';
      remove.addEventListener('click', async () => {
        // No modal: the file is in git, so an unwanted delete is one checkout away.
        await persist(items.filter((_, position) => position !== index), 'Deleted.');
        startNew();
      });
      actions.append(edit, ' ', remove);
      row.append(actions);
      rows.append(row);
    }
  }

  render();
  startNew();
  main.replaceChildren(root);
}

async function boot() {
  const logs = await getJSON('/api/logs');
  const nav = window.document.querySelector('[data-nav]');

  for (const log of logs) {
    const link = window.document.createElement('a');
    link.href = `#${log.id}`;
    link.textContent = log.label;
    link.addEventListener('click', () => {
      for (const other of nav.querySelectorAll('a')) other.removeAttribute('aria-current');
      link.setAttribute('aria-current', 'page');
    });
    nav.append(link);
  }

  const show = async () => {
    const id = location.hash.slice(1) || logs[0].id;
    const log = logs.find((candidate) => candidate.id === id) ?? logs[0];
    for (const link of nav.querySelectorAll('a')) {
      link.toggleAttribute('aria-current', link.hash === `#${log.id}`);
      if (link.hash === `#${log.id}`) link.setAttribute('aria-current', 'page');
    }
    try {
      await openLog(log);
    } catch (error) {
      main.replaceChildren(Object.assign(window.document.createElement('p'), {
        textContent: `Could not open ${log.label}: ${error.message}`,
      }));
    }
  };

  addEventListener('hashchange', show);
  await show();
}

boot();
