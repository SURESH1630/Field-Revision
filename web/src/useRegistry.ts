import { useState, useRef, useCallback, useEffect } from 'react';
import { type Local, type WorkspaceData } from './model';
import {
  readLocal,
  writeLocal,
  removeLocal,
  readSnapshot,
  saveSnapshot,
  clearSnapshot,
} from './storage';

class Rejection extends Error {
  code: number;
  constructor(message: string, code: number) {
    super(message);
    this.code = code;
  }
}
async function request(action?: object, account?: string): Promise<WorkspaceData> {
  const res = await fetch('/api/workspace', {
    method: action ? 'POST' : 'GET',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'X-Field-Revision': '1',
      ...(account ? { 'X-Field-User': account } : {}),
    },
    body: action ? JSON.stringify(action) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  if (!res.headers.get('content-type')?.includes('json'))
    throw new Error('Workspace unavailable. Check the connection.');
  const body = (await res.json()) as WorkspaceData & { error?: string };
  if (!res.ok)
    throw new Rejection(body.error || 'The server could not save this request.', res.status);
  return body;
}
export function useRegistry() {
  const [data, setData] = useState<WorkspaceData>();
  const [local, setLocal] = useState<Local[]>([]);
  const [offline, setOffline] = useState(false),
    [paused, setPaused] = useState(false);
  const [issue, setIssue] = useState(''),
    [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false),
    [shell, setShell] = useState(false),
    [locked, setLocked] = useState(false);
  const pause = useRef(false),
    current = useRef<WorkspaceData | undefined>(undefined);
  const chain = useRef(Promise.resolve());
  const serial = useCallback(<T>(work: () => Promise<T>) => {
    const result = chain.current.then(work);
    chain.current = result.then(
      () => {},
      () => {},
    );
    return result;
  }, []);
  const refresh = useCallback(async () => {
    const viewer = current.current?.viewer;
    const rows = viewer ? await readLocal(viewer) : [];
    if (viewer === current.current?.viewer) setLocal(rows);
    return rows;
  }, []);
  const lock = useCallback(async () => {
    current.current = undefined;
    setData(undefined);
    setLocal([]);
    setLocked(true);
    await clearSnapshot();
  }, []);
  const remember = useCallback(
    async (state: WorkspaceData) => {
      const changed = state.viewer.username !== current.current?.viewer.username;
      if (changed) setLocal([]);
      current.current = state;
      await saveSnapshot(state);
      setLocked(false);
      setData(state);
      setOffline(false);
      setIssue('');
      if (changed) await refresh();
    },
    [refresh],
  );
  const restore = useCallback(async () => {
    const saved = await readSnapshot();
    if (saved?.viewer) {
      current.current = saved;
      setData(saved);
      await refresh();
    } else if (localStorage.getItem('access') === 'locked') setLocked(true);
  }, [refresh]);
  const sync = useCallback(
    (show = false) =>
      serial(async () => {
        if (show) setBusy(true);
        try {
          if (!navigator.onLine) {
            if (!current.current) await restore();
            setOffline(true);
            return;
          }
          const state = await request();
          await remember(state);
          const pending = await refresh();
          if (pause.current) return;
          const account = state.viewer.username;
          for (const row of pending) {
            if (row.state !== 'queued' || pause.current) continue;
            try {
              await remember(await request({ action: 'submit', entry: row.entry }, account));
              if (row.photo)
                await remember(
                  await request({ action: 'photo', id: row.entry.id, ...row.photo }, account),
                );
              await removeLocal(row.entry.id, account);
            } catch (e) {
              if (e instanceof Rejection && [400, 404, 409, 413, 422].includes(e.code)) {
                await writeLocal({ ...row, state: 'blocked', error: e.message }, account);
              } else throw e;
            }
            await refresh();
          }
        } catch (e) {
          if (e instanceof Rejection && e.code === 401) {
            await lock();
            return;
          }
          if (!current.current) await restore();
          setOffline(true);
          setIssue(
            e instanceof Rejection
              ? e.message
              : 'Unable to reach the server. Saved work stays on this device.',
          );
        } finally {
          setBusy(false);
          setReady(true);
        }
      }),
    [serial, remember, refresh, lock, restore],
  );
  useEffect(() => {
    let alive = true;
    pause.current = localStorage.getItem('pause') === 'yes';
    setPaused(pause.current);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then(() => navigator.serviceWorker.ready)
        .then(() => {
          if (alive) setShell(true);
        })
        .catch(() => setShell(false));
    }
    void sync().catch(() => {
      setIssue('Enable site storage and reload.');
      setReady(true);
    });
    const reconnect = () => void sync(true);
    const disconnect = () => setOffline(true);
    const change = (e: StorageEvent) => {
      if (e.key === 'access') location.reload();
    };
    const interval = setInterval(() => {
      if (!document.hidden) void sync();
    }, 20000);
    window.addEventListener('online', reconnect);
    window.addEventListener('offline', disconnect);
    window.addEventListener('storage', change);
    return () => {
      alive = false;
      clearInterval(interval);
      window.removeEventListener('online', reconnect);
      window.removeEventListener('offline', disconnect);
      window.removeEventListener('storage', change);
    };
  }, [sync]);
  async function edit(row: Local) {
    const account = current.current?.viewer.username;
    if (!account) throw Error('Sign in again before saving.');
    await writeLocal(row, account);
    await refresh();
    if (row.state === 'queued' && !pause.current) void sync(true);
  }
  async function discard(id: string) {
    if (!current.current) return;
    await removeLocal(id, current.current.viewer.username);
    await refresh();
  }
  function admin(body: { action: string; [key: string]: unknown }) {
    return serial(async () => {
      if (!navigator.onLine) throw Error('Reconnect to manage this workspace.');
      try {
        const result = await request(body, current.current?.viewer.username);
        if (body.action === 'logout') {
          await lock();
          localStorage.setItem('access', 'locked');
          localStorage.removeItem('pause');
          pause.current = false;
          setPaused(false);
        } else {
          await remember(result);
          if (body.action === 'login' || body.action === 'setup')
            localStorage.setItem('access', result.viewer.username);
        }
        return result;
      } catch (e) {
        if (e instanceof Rejection && e.code === 401 && body.action !== 'login') await lock();
        throw e;
      }
    });
  }
  function toggle() {
    pause.current = !pause.current;
    setPaused(pause.current);
    localStorage.setItem('pause', pause.current ? 'yes' : 'no');
    if (!pause.current) void sync(true);
  }
  return {
    data,
    local,
    offline,
    paused,
    busy,
    issue,
    ready,
    shell,
    locked,
    sync,
    edit,
    discard,
    admin,
    toggle,
  };
}
