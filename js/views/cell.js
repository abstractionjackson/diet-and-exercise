/**
 * Sections describe a table cell declaratively — { text, href, datetime, mark }
 * — so that nothing under js/sections has to touch the DOM. This turns one
 * into nodes.
 */
export function cellNode({ text = '', href = null, datetime = null, mark = null } = {}) {
  const fragment = document.createDocumentFragment();

  let content;
  if (datetime) {
    content = document.createElement('time');
    content.dateTime = datetime;
    content.textContent = text;
  } else {
    content = document.createTextNode(text);
  }

  if (href) {
    const link = document.createElement('a');
    link.href = href;
    link.append(content);
    fragment.append(link);
  } else {
    fragment.append(content);
  }

  if (mark) {
    const flag = document.createElement('mark');
    flag.textContent = mark;
    fragment.append(' ', flag);
  }

  return fragment;
}
