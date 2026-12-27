import type { Local, WorkspaceData, Viewer } from './model';

let opening: Promise<IDBDatabase> | undefined;
function open() {
  if (!opening)
    opening = new Promise((resolve, reject) => {
      const req = indexedDB.open('field-revision', 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('work');
        req.result.createObjectStore('snapshot');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  return opening;
}
async function transaction<T>(
  store: string,
  mode: IDBTransactionMode,
  run: (table: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = run(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}
// Legacy supervisor drafts keep their original keys across the v1 upgrade.
const key = (id: string, account: string) => (account === 'supervisor' ? id : account + '/' + id);
export async function readLocal(viewer: Viewer) {
  const rows = await transaction<(Local & { owner?: string })[]>('work', 'readonly', (s) =>
    s.getAll(),
  );
  return rows.filter(
    (row) =>
      (row.owner ?? 'supervisor') === viewer.username &&
      (!viewer.roundId || row.entry.roundId === viewer.roundId),
  );
}
export const writeLocal = (row: Local, account: string) =>
  transaction('work', 'readwrite', (s) =>
    s.put({ ...row, owner: account }, key(row.entry.id, account)),
  );
export const removeLocal = (id: string, account: string) =>
  transaction('work', 'readwrite', (s) => s.delete(key(id, account)));
export const clearSnapshot = () => transaction('snapshot', 'readwrite', (s) => s.delete('latest'));
export const readSnapshot = () =>
  transaction<WorkspaceData | undefined>('snapshot', 'readonly', (s) => s.get('latest'));
export const saveSnapshot = (state: WorkspaceData) =>
  transaction('snapshot', 'readwrite', (s) => s.put(state, 'latest'));
