import { fromTemplate, fill, slot, upgradeProperties } from './dom.js';
import { cellNode } from './cell.js';

/**
 * <entry-detail> renders one entry of any log from the detail descriptor its
 * section produced: { title, status, list, stored }.
 */
export class EntryDetail extends HTMLElement {
  #entry = null;

  set entry(entry) {
    this.#entry = entry;
    this.#render();
  }

  get entry() {
    return this.#entry;
  }

  connectedCallback() {
    upgradeProperties(this, ['entry']);
    this.#render();
  }

  #render() {
    if (!this.#entry) return;
    const { detail, backHref, backLabel } = this.#entry;
    const root = fromTemplate('tpl-entry-detail');

    fill(root, { title: detail.title, status: detail.status, back: backLabel });
    slot(root, 'back').href = backHref;
    slot(root, 'json').textContent = JSON.stringify(detail.stored, null, 2);

    if (!detail.list) {
      slot(root, 'listHeading').remove();
      slot(root, 'items').remove();
      slot(root, 'empty').remove();
    } else {
      slot(root, 'listHeading').textContent = detail.list.heading;
      const list = slot(root, 'items');
      // The entries are an <ol>, so the list numbers the sets or the reads.
      for (const item of detail.list.items) {
        const row = fromTemplate('tpl-detail-item');
        fill(row, { note: item.note ?? '' });
        // cellNode gives a <time> only where the item really is a date, so a
        // set of 20 reps does not get marked up as one.
        slot(row, 'text').append(cellNode({ text: item.text, datetime: item.datetime }));
        list.append(row);
      }
      if (detail.list.items.length === 0) {
        list.remove();
        slot(root, 'empty').textContent = detail.list.empty;
      } else {
        slot(root, 'empty').remove();
      }
    }

    this.replaceChildren(root);
  }
}

customElements.define('entry-detail', EntryDetail);
