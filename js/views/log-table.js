import { fromTemplate, slot, upgradeProperties } from './dom.js';
import { cellNode } from './cell.js';

const absent = (value) => value === null || value === undefined;

/**
 * Orders two records by one sort descriptor.
 *
 * A record with no value for the column is handled by that descriptor's
 * `missing` policy: "now" treats it as the newest value, so it follows the
 * direction (a book being read now has its latest activity happening now);
 * "end" parks it at the bottom whichever way the column points.
 */
export function compare(a, b, sort, direction) {
  const tiebreak = (x, y) => String(x.sortKey ?? x.id).localeCompare(String(y.sortKey ?? y.id));
  const left = sort.value(a);
  const right = sort.value(b);

  if (absent(left) || absent(right)) {
    if (absent(left) && absent(right)) return tiebreak(a, b);
    const lastPlace = absent(left) ? 1 : -1;
    if (sort.missing === 'end') return lastPlace;
    return direction === 'asc' ? lastPlace : -lastPlace;
  }

  const ordered = typeof left === 'number' && typeof right === 'number'
    ? Math.sign(left - right)
    : String(left).localeCompare(String(right));

  if (ordered === 0) return tiebreak(a, b);
  return direction === 'asc' ? ordered : -ordered;
}

/**
 * <log-table> renders any log — books, burpees, rucks, grips, or a whole
 * section flattened into one — from its column and sort descriptors.
 */
export class LogTable extends HTMLElement {
  #log = null;
  #sort = null;
  #direction = 'desc';

  set log(log) {
    this.#log = log;
    const opening = log?.sorts.find((sort) => sort.key === log.defaultSort) ?? log?.sorts[0];
    this.#sort = opening?.key ?? null;
    this.#direction = opening?.direction ?? 'desc';
    this.#render();
  }

  get log() {
    return this.#log;
  }

  connectedCallback() {
    upgradeProperties(this, ['log']);
    this.#render();
  }

  sortBy(key) {
    const sort = this.#log?.sorts.find((candidate) => candidate.key === key);
    if (!sort) return;
    this.#direction = this.#sort === key
      ? (this.#direction === 'asc' ? 'desc' : 'asc')
      : sort.direction;
    this.#sort = key;
    this.#render();
  }

  #render() {
    if (!this.#log) return;
    const { columns, sorts, records, caption } = this.#log;
    const root = fromTemplate('tpl-log-table');

    const bar = slot(root, 'sorts');
    for (const sort of sorts) {
      const active = sort.key === this.#sort;
      const button = document.createElement('button');
      button.type = 'button';
      // The direction is written into the label rather than drawn with CSS,
      // so the control needs no styles of its own.
      button.textContent = active
        ? `${sort.label} ${this.#direction === 'asc' ? '↑' : '↓'}`
        : sort.label;
      button.setAttribute('aria-pressed', String(active));
      button.addEventListener('click', () => this.sortBy(sort.key));
      bar.append(button, ' ');
    }

    if (caption) slot(root, 'caption').textContent = caption;
    else slot(root, 'caption').remove();

    const head = slot(root, 'head');
    for (const column of columns) {
      const cell = document.createElement('th');
      cell.scope = 'col';
      cell.textContent = column.label;
      const active = column.key === this.#sort;
      cell.setAttribute('aria-sort', active
        ? (this.#direction === 'asc' ? 'ascending' : 'descending')
        : 'none');
      head.append(cell);
    }

    const sort = sorts.find((candidate) => candidate.key === this.#sort);
    const ordered = sort
      ? [...records].sort((a, b) => compare(a, b, sort, this.#direction))
      : records;

    const body = slot(root, 'rows');
    for (const record of ordered) {
      const row = document.createElement('tr');
      for (const column of columns) {
        const cell = document.createElement('td');
        cell.append(cellNode(column.cell(record)));
        row.append(cell);
      }
      body.append(row);
    }

    this.replaceChildren(root);
  }
}

customElements.define('log-table', LogTable);
