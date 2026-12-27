import { useState, type FormEvent } from 'react';
import {
  KeyRound,
  UserRoundPlus,
  ShieldCheck,
  UserRoundX,
  ChevronDown,
  Wrench,
} from 'lucide-react';
import type { WorkspaceData, Member } from './model';
type Admin = (body: { action: string; [key: string]: unknown }) => Promise<WorkspaceData>;

export function SignIn({ admin }: { admin: Admin }) {
  const [name, setName] = useState('supervisor');
  const [key, setKey] = useState(''),
    [error, fail] = useState(''),
    [busy, saving] = useState(false);
  async function submit(ev: FormEvent) {
    ev.preventDefault();
    saving(true);
    fail('');
    try {
      await admin({ action: 'login', username: name.trim().toLowerCase(), key });
    } catch (err) {
      fail((err as Error).message);
    } finally {
      saving(false);
    }
  }
  return (
    <main className="login">
      <section className="panel">
        <div className="brand">
          <img src="/mark.svg" alt="" />
          Field Revision
        </div>
        <h1>Sign in to your workspace</h1>
        <form className="fields" onSubmit={submit}>
          <label>
            Username
            <input
              autoComplete="username"
              autoCapitalize="none"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={32}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="current-password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              maxLength={100}
              required
            />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
          <p className="muted">
            The workspace owner signs in as <b>supervisor</b>. Inspectors use the username assigned
            to them.
          </p>
        </form>
      </section>
    </main>
  );
}
export function Team({
  data,
  admin,
  active,
}: {
  data: WorkspaceData;
  admin: Admin;
  active: string;
}) {
  const [person, setPerson] = useState<Member | null>(null);
  const [mode, change] = useState<'list' | 'invite' | 'reset' | 'disable'>('list');
  const [name, rename] = useState(''),
    [round, assign] = useState(active);
  const [key, password] = useState(''),
    [repeat, confirm] = useState('');
  const [busy, saving] = useState(false),
    [error, fail] = useState(''),
    [message, say] = useState('');
  function open(next: typeof mode, member?: Member) {
    setPerson(member ?? null);
    rename(member?.username || '');
    assign(member?.roundId || active);
    password('');
    confirm('');
    change(next);
    fail('');
    say('');
  }
  async function submit(ev: FormEvent) {
    ev.preventDefault();
    fail('');
    if (!data.configured && key !== repeat) return fail('Passwords do not match.');
    saving(true);
    try {
      const action = data.configured ? mode : 'setup';
      await admin({ action, username: name, id: round, key });
      open('list');
      say(
        action === 'setup'
          ? 'Supervisor account ready. Your username is supervisor.'
          : action === 'disable'
            ? 'Inspector access disabled.'
            : action === 'reset'
              ? 'Assignment updated. Sign in again with the new password.'
              : 'Inspector account created.',
      );
    } catch (e) {
      fail((e as Error).message);
    } finally {
      saving(false);
    }
  }
  if (!data.configured || mode !== 'list')
    return (
      <form className="fields" onSubmit={submit}>
        {!data.configured ? (
          <>
            <h3>
              <ShieldCheck />
              Protect the supervisor account
            </h3>
            <p>
              Choose a password for <b>supervisor</b> before adding inspectors. Keep it safe. You
              will need it to sign in and approve changes.
            </p>
          </>
        ) : mode === 'disable' ? (
          <p>
            Disable <b>{person?.username}</b> and end their sessions? All received inspections will
            stay available to the supervisor.
          </p>
        ) : (
          <>
            <label>
              Inspector username
              <input
                placeholder="e.g. arun"
                autoComplete="off"
                autoCapitalize="none"
                value={name}
                disabled={mode === 'reset'}
                maxLength={32}
                minLength={3}
                required
                onChange={(e) => rename(e.target.value.toLowerCase())}
              />
            </label>
            <label>
              Assigned round
              <span className="select">
                <select value={round} onChange={(e) => assign(e.target.value)}>
                  {data.rounds.map((r) => (
                    <option value={r.id} key={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </span>
            </label>
            {mode === 'reset' && (
              <p>
                Saving re-enables this account and ends its current sessions. Sync any drafts before
                changing rounds.
              </p>
            )}
          </>
        )}
        {mode !== 'disable' && (
          <label>
            {data.configured ? 'New inspector password' : 'Create supervisor password'}
            <input
              autoComplete="new-password"
              type="password"
              minLength={8}
              maxLength={100}
              placeholder="At least 8 characters"
              value={key}
              onChange={(e) => password(e.target.value)}
              required
            />
          </label>
        )}
        {!data.configured && (
          <label>
            Confirm password
            <input
              autoComplete="new-password"
              type="password"
              value={repeat}
              onChange={(e) => confirm(e.target.value)}
              required
            />
          </label>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          {data.configured && (
            <button type="button" className="secondary" onClick={() => open('list')}>
              Cancel
            </button>
          )}
          <button className="primary" disabled={busy}>
            {!data.configured
              ? 'Create supervisor account'
              : mode === 'invite'
                ? 'Create account'
                : mode === 'disable'
                  ? 'Disable access'
                  : 'Save assignment'}
          </button>
        </div>
      </form>
    );
  return (
    <section className="fields">
      <p>
        Inspectors see their own submissions in one assigned round. You can review all records and
        close repairs.
      </p>
      {message && (
        <p className="tip" role="status">
          {message}
        </p>
      )}
      {data.staff.map((m) => (
        <div key={m.username} className="member">
          <div>
            <strong>{m.username}</strong>
            <p className="muted">
              {m.enabled ? data.rounds.find((r) => r.id === m.roundId)?.name : 'Access disabled'}
            </p>
          </div>
          <button className="secondary" onClick={() => open('reset', m)}>
            <KeyRound />
            Edit
          </button>
          {m.enabled && (
            <button
              className="ghost icon danger"
              onClick={() => open('disable', m)}
              aria-label={'Disable ' + m.username}
            >
              <UserRoundX />
            </button>
          )}
        </div>
      ))}
      <button className="primary" onClick={() => open('invite')}>
        <UserRoundPlus />
        Add inspector
      </button>
    </section>
  );
}
export function Repair({ id, admin, done }: { id: string; admin: Admin; done: () => void }) {
  const [note, write] = useState(''),
    [error, fail] = useState(''),
    [busy, saving] = useState(false);
  return (
    <form
      className="fields"
      onSubmit={async (ev) => {
        ev.preventDefault();
        saving(true);
        try {
          await admin({ action: 'repair', id, note });
          done();
        } catch (e) {
          fail((e as Error).message);
          saving(false);
        }
      }}
    >
      <p>The initial condition stays in the inspection history. Describe the work completed.</p>
      <label>
        Repair note
        <textarea
          autoFocus
          rows={3}
          value={note}
          onChange={(e) => write(e.target.value)}
          placeholder="e.g. Tightened the loose support and checked stability."
          maxLength={600}
          required
        />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="primary" disabled={!note.trim() || busy}>
        <Wrench />
        Mark repaired
      </button>
    </form>
  );
}
