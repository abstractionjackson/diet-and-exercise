/**
 * The admin console's local server.
 *
 * It writes data/*.json and nothing else: the site's source is never touched.
 * Two deliberate choices:
 *
 *  - It imports the site's own section registry, so the list of logs, their
 *    data files and their schemas have exactly one definition. Add a log to
 *    js/sections and it appears here with no admin code to write.
 *  - It validates with the site's own validator (js/schema.js) rather than a
 *    second one, so the console can never accept a record the site would
 *    reject. If the schemas grow beyond that validator's subset — allOf,
 *    oneOf, if/then — swap in Ajv here and the site keeps its own.
 */
import { createServer } from 'node:http';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { logs } from '../js/sections/index.js';
import { SchemaRegistry } from '../js/schema.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PUBLIC = join(ROOT, 'admin', 'public');
const PORT = Number(process.env.PORT ?? 4000);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

const logById = (id) => logs.find((log) => log.id === id) ?? null;

/** By convention a log's first schema is its entity and its second the file. */
const entitySchemaPath = (log) => log.schemaPaths[0];

const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
};
const sendJSON = (res, status, value) => send(res, status, JSON.stringify(value, null, 2));

/** Serves a file from inside the repo, refusing anything that escapes it. */
async function sendFile(res, base, relative) {
  const target = resolve(base, '.' + relative);
  if (target !== base && !target.startsWith(base + sep)) return sendJSON(res, 403, { error: 'outside the repository' });
  try {
    const body = await readFile(target);
    send(res, 200, body, TYPES[extname(target)] ?? 'application/octet-stream');
  } catch {
    sendJSON(res, 404, { error: `no such file: ${relative}` });
  }
}

const readBody = (req) => new Promise((done, fail) => {
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > 5_000_000) fail(new Error('body too large'));
  });
  req.on('end', () => done(body));
  req.on('error', fail);
});

/** Validates a whole data file, plus the one rule no schema can express. */
async function validateDocument(log, document) {
  const schemas = await Promise.all(
    log.schemaPaths.map(async (path) => JSON.parse(await readFile(join(ROOT, path), 'utf8'))),
  );
  const registry = new SchemaRegistry(schemas);
  const { errors } = registry.validate(document, log.dataSchemaId);

  const ids = (document?.items ?? []).map((item) => item?.id);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  for (const id of new Set(duplicates)) {
    errors.push({ path: '$.items', message: `id "${id}" is used more than once` });
  }
  return errors;
}

/** Writes through a temporary file so a failure cannot leave a half file. */
async function writeDataFile(log, document) {
  const target = join(ROOT, log.dataPath);
  const ordered = {
    $schema: `../schemas/${log.dataSchemaId}`,
    log: log.id,
    items: document.items,
  };
  const temporary = `${target}.tmp`;
  await writeFile(temporary, JSON.stringify(ordered, null, 2) + '\n', 'utf8');
  await rename(temporary, target);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const path = decodeURIComponent(url.pathname);

  try {
    if (path === '/api/logs' && req.method === 'GET') {
      return sendJSON(res, 200, logs.map((log) => ({
        id: log.id,
        label: log.label,
        dataPath: log.dataPath,
        dataSchemaId: log.dataSchemaId,
        entitySchemaPath: entitySchemaPath(log),
        countLabel: log.countLabel,
      })));
    }

    const write = /^\/api\/data\/([a-z0-9-]+)$/.exec(path);
    if (write && req.method === 'PUT') {
      const log = logById(write[1]);
      if (!log) return sendJSON(res, 404, { error: `no log called "${write[1]}"` });

      let document;
      try {
        document = JSON.parse(await readBody(req));
      } catch (error) {
        return sendJSON(res, 400, { error: `could not parse the body: ${error.message}` });
      }

      const errors = await validateDocument(log, document);
      if (errors.length) return sendJSON(res, 422, { error: 'the document does not validate', errors });

      await writeDataFile(log, document);
      console.log(`wrote ${log.dataPath} (${document.items.length} items)`);
      return sendJSON(res, 200, { ok: true, written: log.dataPath, items: document.items.length });
    }

    if (req.method !== 'GET') return sendJSON(res, 405, { error: 'method not allowed' });

    // The site itself, so the whole project can be previewed locally and not
    // just the console. The page's own relative URLs — js/app.js,
    // data/books.json — resolve under /site/, so the prefix is stripped and
    // the repo file served as-is.
    if (path === '/site') {
      res.writeHead(302, { location: '/site/' });
      return res.end();
    }
    if (path.startsWith('/site/')) {
      const relative = path.slice('/site'.length);
      return sendFile(res, ROOT, relative === '/' ? '/index.html' : relative);
    }

    // Everything the console itself needs, then the repo files it reads.
    if (path === '/' || path === '/index.html') return sendFile(res, PUBLIC, '/index.html');
    if (/^\/(app|form|dom)\.js$/.test(path)) return sendFile(res, PUBLIC, path);
    if (/^\/(js|schemas|data)\//.test(path)) return sendFile(res, ROOT, path);

    return sendJSON(res, 404, { error: `nothing at ${path}` });
  } catch (error) {
    console.error(error);
    sendJSON(res, 500, { error: error.message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`admin console  →  http://localhost:${PORT}`);
  console.log(`site preview   →  http://localhost:${PORT}/site/`);
  console.log(`writing into   →  ${join(ROOT, 'data')}`);
  console.log(`logs           →  ${logs.map((log) => log.id).join(', ')}\n`);
});
