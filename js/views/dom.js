/** Helpers for rendering from <template> elements declared in index.html. */

export function fromTemplate(id) {
  const node = document.getElementById(id);
  if (!(node instanceof HTMLTemplateElement)) {
    throw new Error(`missing <template id="${id}">`);
  }
  return node.content.cloneNode(true);
}

export const slot = (root, name) => root.querySelector(`[data-slot="${name}"]`);

/** Writes text into the named slots, skipping any the template does not have. */
export function fill(root, values) {
  for (const [name, text] of Object.entries(values)) {
    const node = slot(root, name);
    if (node) node.textContent = text;
  }
  return root;
}

export function element(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (value === true) node.setAttribute(key, '');
    else if (value !== false && value != null) node.setAttribute(key, String(value));
  }
  node.append(...children);
  return node;
}

/**
 * Elements cloned from a <template> live in an inert document, so the browser
 * does not upgrade them into their custom-element class until they are
 * inserted. A property assigned before that moment becomes an own property
 * that shadows the class accessor and is never seen by the component. Each
 * component calls this on connect to hand those values back to its setters.
 */
export function upgradeProperties(node, names) {
  for (const name of names) {
    if (Object.hasOwn(node, name)) {
      const value = node[name];
      delete node[name];
      node[name] = value;
    }
  }
}
