/**
 * Builds a form from a JSON Schema. Every log's entry form comes from here,
 * so adding a log — or a field to one — needs no admin code: write the
 * schema and the control appears.
 */

const template = (id) => document.getElementById(id).content.cloneNode(true);
const slot = (root, name) => root.querySelector(`[data-slot="${name}"]`);

function humanize(name) {
  if (name === 'id') return 'ID';
  const spaced = name.replace(/([A-Z])/g, ' $1').toLowerCase().trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** One input, shaped by what the schema says the value may be. */
function control(schema) {
  const input = document.createElement('input');
  if (schema.format === 'date') {
    input.type = 'date';
  } else if (schema.type === 'integer' || schema.type === 'number') {
    input.type = 'number';
    input.step = schema.type === 'integer' ? '1' : 'any';
    if (schema.minimum !== undefined) input.min = String(schema.minimum);
    if (schema.maximum !== undefined) input.max = String(schema.maximum);
  } else {
    input.type = 'text';
    if (schema.pattern) input.pattern = schema.pattern;
    if (schema.maxLength) input.maxLength = schema.maxLength;
  }
  return input;
}

/** Reads one input back as the type the schema asked for; blank means absent. */
function readControl(input, schema) {
  const raw = input.value.trim();
  if (raw === '') return undefined;
  if (schema.type === 'integer' || schema.type === 'number') {
    const value = Number(raw);
    return Number.isNaN(value) ? raw : value;
  }
  return raw;
}

function scalarField(name, schema, required) {
  const root = template('tpl-field');
  const input = control(schema);
  input.id = `field-${name}`;
  if (required) input.required = true;

  const label = slot(root, 'label');
  label.textContent = humanize(name) + (required ? ' *' : '');
  label.htmlFor = input.id;
  slot(root, 'control').replaceWith(input);
  slot(root, 'help').textContent = schema.description ?? '';

  return {
    element: root,
    set: (value) => { input.value = value ?? ''; },
    read: () => readControl(input, schema),
    focus: () => input.focus(),
  };
}

function arrayField(name, schema, required) {
  const root = template('tpl-array-field');
  const itemSchema = schema.items ?? {};
  const rows = slot(root, 'rows');

  const addRow = (value) => {
    const row = template('tpl-array-row');
    const input = control(itemSchema);
    slot(row, 'control').replaceWith(input);
    const container = row.firstElementChild;
    slot(row, 'remove').addEventListener('click', () => container.remove());
    rows.append(row);
    if (value !== undefined) input.value = value;
    return input;
  };

  slot(root, 'legend').textContent = humanize(name) + (required ? ' *' : '');
  slot(root, 'help').textContent = schema.description ?? '';
  slot(root, 'add').addEventListener('click', () => addRow().focus());

  return {
    element: root,
    set: (values) => {
      rows.replaceChildren();
      for (const value of values ?? []) addRow(value);
    },
    // Order is meaningful — sets are "in the order performed" — so the rows
    // are read top to bottom and blanks are dropped rather than sent as nulls.
    read: () => [...rows.querySelectorAll('input')]
      .map((input) => readControl(input, itemSchema))
      .filter((value) => value !== undefined),
    focus: () => rows.querySelector('input')?.focus(),
  };
}

export function buildForm(schema) {
  const required = new Set(schema.required ?? []);
  const fields = new Map();
  const fragment = document.createDocumentFragment();

  for (const [name, property] of Object.entries(schema.properties ?? {})) {
    if (name === '$schema') continue;
    const field = property.type === 'array'
      ? arrayField(name, property, required.has(name))
      : scalarField(name, property, required.has(name));
    fields.set(name, field);
    fragment.append(field.element);
  }

  return {
    fragment,
    fill(record = {}) {
      for (const [name, field] of fields) field.set(record[name]);
    },
    read() {
      const record = {};
      for (const [name, field] of fields) {
        const value = field.read();
        // An empty array is meaningful here: it is how a title in progress
        // and a book with no completed read are both recorded.
        if (value !== undefined) record[name] = value;
      }
      return record;
    },
    focusFirst() {
      fields.values().next().value?.focus();
    },
  };
}

export { humanize };
