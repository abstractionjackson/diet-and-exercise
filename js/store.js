/**
 * Loads the site's own JSON files. Requests are de-duplicated and cached for
 * the life of the page, so several sections asking for the same schema only
 * fetch it once.
 */
const inFlight = new Map();

export function loadJSON(path) {
  if (!inFlight.has(path)) {
    const request = fetch(new URL(path, document.baseURI)).then(async (response) => {
      if (!response.ok) {
        throw new Error(`could not load ${path} (${response.status} ${response.statusText})`);
      }
      return response.json();
    });
    inFlight.set(path, request);
  }
  return inFlight.get(path);
}

/** Loads a data file and validates it against a schema already in the registry. */
export async function loadValidated(dataPath, registry, schemaId) {
  const data = await loadJSON(dataPath);
  const { valid, errors } = registry.validate(data, schemaId);
  if (!valid) {
    console.warn(`[${dataPath}] failed validation against ${schemaId}`, errors);
  }
  return { data, valid, errors };
}
