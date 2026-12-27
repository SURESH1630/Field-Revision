import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const html = await readFile('dist/index.html', 'utf8');
const serviceWorker = await readFile('dist/sw.js', 'utf8');
const revision = createHash('sha256').update(html).update(serviceWorker).digest('hex').slice(0, 12);
await writeFile('dist/offline.html', html);
await writeFile(
  'dist/sw.js',
  serviceWorker.replace('field-revision-v1', 'field-revision-' + revision),
);
