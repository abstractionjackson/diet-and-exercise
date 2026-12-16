import { fromTemplate, fill, slot, upgradeProperties } from './dom.js';
import { formatMedium, formatRelative } from '../format.js';

/**
 * <activity-feed> renders normalised activity items (see
 * schemas/activity-item.schema.json) from whichever sections produced them.
 */
export class ActivityFeed extends HTMLElement {
  #items = [];

  set items(items) {
    this.#items = items ?? [];
    this.#render();
  }

  get items() {
    return this.#items;
  }

  connectedCallback() {
    upgradeProperties(this, ['items']);
    this.#render();
  }

  #render() {
    if (this.#items.length === 0) {
      const empty = document.createElement('p');
      empty.textContent = 'Nothing logged yet.';
      this.replaceChildren(empty);
      return;
    }

    const list = document.createElement('ul');

    for (const item of this.#items) {
      const row = fromTemplate('tpl-activity-row');
      fill(row, {
        date: formatMedium(item.date),
        kind: item.kind ?? '',
        meta: [item.detail, formatRelative(item.date)].filter(Boolean).join(' · '),
      });
      slot(row, 'date').dateTime = item.date;
      const link = slot(row, 'link');
      link.textContent = item.label;
      link.href = item.href;
      list.append(row);
    }

    this.replaceChildren(list);
  }
}

customElements.define('activity-feed', ActivityFeed);
