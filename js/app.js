import { createRouter } from './router.js';
import { loadJSON } from './store.js';
import { sections, logs, sectionOf } from './sections/index.js';
import { homePage, sectionPage, logPage, entryPage, notFoundPage, errorPage } from './views/pages.js';

/**
 * Routes are derived from the section registry, so adding a log adds its
 * pages. The host preserves only flat hash names, so every route is one:
 *
 *   #books                       a section of one log is its log
 *   #book-dune                   an entry of it
 *   #workouts                    a section of several logs, aggregated
 *   #workouts-burpees            one log inside it
 *   #workouts-burpees-2026-12-14 an entry of that log
 *
 * Exact matches are registered before prefix matches, so #workouts-burpees
 * reaches the log rather than being read as an entry of #workouts.
 */
function buildRoutes() {
  const routes = [{ name: 'home', match: (name) => name === '' || name === 'home', view: homePage }];

  for (const section of sections) {
    routes.push({
      name: section.id,
      match: (name) => name === section.route,
      view: () => sectionPage(section.id),
    });
  }

  for (const log of logs) {
    if (log.route === sectionOf(log).route) continue; // the section page is this log
    routes.push({
      name: sectionOf(log).id,
      match: (name) => name === log.route,
      view: () => logPage(log.id),
    });
  }

  for (const log of logs) {
    routes.push({
      name: sectionOf(log).id,
      match: (name) => name.startsWith(log.detailPrefix) && name.length > log.detailPrefix.length,
      params: (name) => ({ logId: log.id, id: name.slice(log.detailPrefix.length) }),
      view: ({ logId, id }) => entryPage(logId, id),
    });
  }

  routes.push({ name: 'not-found', match: () => true, view: notFoundPage });
  return routes;
}

const main = document.getElementById('main');
let siteTitle = document.title;
let renderToken = 0;
let navigated = false; // the first render is a page load, not a navigation

function buildNav() {
  const nav = document.querySelector('[data-nav-root]');
  if (!nav) return;
  for (const section of sections) {
    const link = document.createElement('a');
    link.href = `#${section.route}`;
    link.textContent = section.label;
    link.dataset.nav = section.id;
    nav.append(link);
  }
}

function markNav(name) {
  for (const link of document.querySelectorAll('[data-nav]')) {
    if (link.dataset.nav === name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

async function render({ route, params }) {
  const token = ++renderToken;
  main.setAttribute('aria-busy', 'true');

  let node;
  try {
    node = await route.view(params);
  } catch (error) {
    console.error(error);
    node = errorPage(error);
  }

  if (token !== renderToken) return; // a newer navigation won

  main.replaceChildren(node);
  main.removeAttribute('aria-busy');
  markNav(route.name);

  const heading = main.querySelector('h2');
  document.title = heading && route.name !== 'home'
    ? `${heading.textContent} · ${siteTitle}`
    : siteTitle;

  // Move focus to the new heading so keyboard and screen-reader users land on
  // the new view — but not on the first paint, where nothing was navigated to
  // and a focus ring on the heading would just look like a stray box.
  if (navigated) heading?.focus({ preventScroll: true });
  navigated = true;
  scrollTo({ top: 0 });
}

async function boot() {
  try {
    const site = await loadJSON('data/site.json');
    siteTitle = site.title;
    document.title = site.title;
    const wordmark = document.querySelector('[data-site-title]');
    if (wordmark) wordmark.textContent = site.title;
    const tagline = document.querySelector('[data-site-tagline]');
    if (tagline) {
      // The handle is its own field rather than markup inside the tagline, so
      // the data file stays plain text and still renders in monospace.
      tagline.replaceChildren(site.tagline ?? '');
      if (site.handle) {
        const handle = document.createElement('code');
        handle.textContent = site.handle;
        tagline.append(' ', handle);
      }
    }
  } catch (error) {
    console.warn('site configuration failed to load', error);
  }
  buildNav();
  createRouter(buildRoutes(), render).start();
}

boot();
