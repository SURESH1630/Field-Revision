import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const script = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');

function installWorker() {
  const listeners = new Map();
  const files = new Map();
  const origin = 'https://example.test';
  const cache = {
    addAll: async (keys) => keys.forEach((k) => files.set(k, k)),
    put: async (k, res) => files.set(k, res),
  };
  const caches = {
    open: async () => cache,
    match: async (k) => files.get(k),
    keys: async () => [],
  };
  const fetch = async (url) => {
    if (url !== '/offline.html') throw new Error('No connection');
    return new Response('<link href="/assets/style.css"><script src="/assets/app.js"></script>');
  };
  const self = {
    location: { origin },
    addEventListener: (type, cb) => listeners.set(type, cb),
    skipWaiting: async () => {},
  };
  vm.runInNewContext(script, { URL, fetch, caches, self });
  return {
    files,
    install: () => new Promise((resolve) => listeners.get('install')({ waitUntil: resolve })),
    navigate(path, method = 'GET') {
      let response;
      listeners.get('fetch')({
        request: { method, mode: 'navigate', url: origin + path },
        respondWith: (p) => (response = p),
      });
      return response;
    },
  };
}

test('the offline shell includes both bundles and reopens after a network failure', async () => {
  const worker = installWorker();
  await worker.install();
  assert.ok(worker.files.has('/assets/style.css'));
  assert.ok(worker.files.has('/assets/app.js'));
  assert.match(await (await worker.navigate('/')).text(), /app.js/);
});

test('API responses, photos and writes never fall back to the HTML cache', async () => {
  const worker = installWorker();
  await worker.install();
  assert.equal(worker.navigate('/api/workspace'), undefined);
  assert.equal(worker.navigate('/api/evidence/123'), undefined);
  assert.equal(worker.navigate('/api/workspace', 'POST'), undefined);
});
