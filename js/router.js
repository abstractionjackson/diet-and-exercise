/**
 * Hash router. The host only preserves flat hash names (#books, #book-dune),
 * never #/paths or query strings, so routes are matched on a bare name.
 */
export const currentName = () => decodeURIComponent(location.hash.replace(/^#/, ''));

export function createRouter(routes, onChange) {
  const resolve = () => {
    const name = currentName();
    for (const route of routes) {
      if (route.match(name)) {
        return { route, params: route.params ? route.params(name) : {}, name };
      }
    }
    return { route: routes.at(-1), params: {}, name };
  };

  const handle = () => onChange(resolve());
  addEventListener('hashchange', handle);
  return { start: handle, resolve };
}
