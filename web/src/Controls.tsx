import { Camera as LiveCamera } from './Camera';
import type { Kind } from './model';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode, FormEvent } from 'react';
import { Check, Camera, X, ChevronDown, ClipboardList, LockKeyhole, ImagePlus } from 'lucide-react';
import type { Entry, Photo, Local, Unit, Condition } from './model';
import { capture } from './photo';

export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !ref.current.querySelector('form')) onClose();
      }}
    >
      <div className="paper">
        <div className="dialoghead">
          <h2>{title}</h2>
          <button aria-label="Close" className="ghost icon" onClick={onClose}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Pop({
  trigger,
  label,
  children,
  side = 'right',
  extra = '',
}: {
  trigger: ReactNode;
  label: string;
  children: ReactNode;
  side?: string;
  extra?: string;
}) {
  const [open, show] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const hide = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) show(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') show(false);
    };
    window.addEventListener('pointerdown', hide);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', hide);
      window.removeEventListener('keydown', esc);
    };
  }, []);
  return (
    <div className={'popup ' + extra} ref={ref}>
      <button
        className="trigger ghost"
        aria-label={label}
        aria-expanded={open}
        onClick={() => show(!open)}
      >
        {trigger}
      </button>
      {open && (
        <div
          className={'menu ' + side}
          onClick={(e) => {
            if ((e.target as Element).closest('button')) show(false);
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
export function PhotoField({
  value,
  onChange,
  onBusy,
}: {
  value?: Photo;
  onChange: (p?: Photo) => void;
  onBusy: (b: boolean) => void;
}) {
  const [error, fail] = useState('');
  const [reading, setReading] = useState(false);
  async function read(file: File) {
    onBusy(true);
    fail('');
    setReading(true);
    try {
      onChange(await capture(file));
    } catch (e) {
      fail((e as Error).message);
    } finally {
      onBusy(false);
      setReading(false);
    }
  }
  return (
    <>
      {value ? (
        <div className="photoChosen">
          <img src={'data:image/jpeg;base64,' + value.data} alt="Selected evidence" />
          <button type="button" className="secondary" onClick={() => onChange(undefined)}>
            Remove
          </button>
        </div>
      ) : (
        <label className="upload">
          <ImagePlus />
          {reading ? 'Preparing image…' : 'Choose a photo'}
          <input
            type="file"
            aria-label="Photo evidence"
            accept="image/*"
            disabled={reading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void read(f);
              e.target.value = '';
            }}
          />
        </label>
      )}
      {!value && !reading && <LiveCamera fail={fail} onChange={onChange} onBusy={onBusy} />}
      {error && <p className="error">{error}</p>}
    </>
  );
}
export function PhotoForm({ save }: { save: (photo: Photo) => Promise<void> }) {
  const [photo, change] = useState<Photo>();
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState('');
  return (
    <div className="fields">
      <p>Attach one photo. Its upload time is recorded separately from the inspection.</p>
      <PhotoField value={photo} onChange={change} onBusy={setBusy} />
      {error && <p className="error">{error}</p>}
      <button
        className="primary"
        disabled={busy || !photo}
        onClick={async () => {
          if (!photo) return;
          setBusy(true);
          try {
            await save(photo);
          } catch (e) {
            fail((e as Error).message);
            setBusy(false);
          }
        }}
      >
        <Camera />
        Save evidence
      </button>
    </div>
  );
}
type EditorProps = {
  kind: Kind;
  initial: Entry;
  photo?: Photo;
  save: (item: Local) => Promise<void>;
  discard: () => Promise<void>;
  keepLocal: boolean;
};
export function Editor({
  kind,
  initial,
  photo: initialPhoto,
  save,
  discard,
  keepLocal,
}: EditorProps) {
  const [entry, setEntry] = useState(initial);
  const [photo, setPhoto] = useState(initialPhoto);
  const [busy, setBusy] = useState(false);
  const [err, fail] = useState('');
  function field<K extends keyof Entry>(name: K, value: Entry[K]) {
    setEntry({ ...entry, [name]: value });
    fail('');
  }
  async function finish(submit: boolean) {
    if (submit) {
      if (!entry.asset.trim() || !entry.room.trim()) return fail('Add the asset ID and room.');
      if (!/^[0-9]{1,5}([.][0-9]{1,3})?$/.test(entry.width) || Number(entry.width) <= 0)
        return fail('Enter a positive width with up to three decimal places.');
    }
    setBusy(true);
    try {
      await save({
        entry: { ...entry, room: entry.room.trim(), asset: entry.asset.trim() },
        state: submit ? 'queued' : 'draft',
        photo,
      });
    } catch (e) {
      fail((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <form
      className="fields"
      onSubmit={(e) => {
        e.preventDefault();
        void finish(true);
      }}
    >
      <div className="subtle">
        <ClipboardList />
        {kind} inspection · Checklist v{entry.version}
      </div>
      <div className="two">
        <label>
          {kind} ID
          <input
            required
            autoFocus
            placeholder={kind === 'Cabinet' ? 'C-205' : kind === 'Workbench' ? 'W-205' : 'D-205'}
            maxLength={60}
            value={entry.asset}
            onChange={(e) => field('asset', e.target.value)}
          />
        </label>
        <label>
          Room
          <input
            required
            placeholder="Computer Lab 2"
            maxLength={90}
            value={entry.room}
            onChange={(e) => field('room', e.target.value)}
          />
        </label>
      </div>
      <div className="two">
        <label>
          {kind} width
          <input
            inputMode="decimal"
            required
            maxLength={9}
            placeholder={entry.version === 1 ? '120' : '1.20'}
            value={entry.width}
            onChange={(e) => field('width', e.target.value)}
          />
        </label>
        <label>
          Unit
          <span className="select">
            <select
              value={entry.unit}
              disabled={entry.version === 2}
              onChange={(e) => field('unit', e.target.value as Unit)}
            >
              <option value="cm">Centimetres</option>
              <option value="m">Metres</option>
              <option value="unknown">Unknown</option>
            </select>
            <ChevronDown />
          </span>
        </label>
      </div>
      <fieldset>
        <legend>Condition</legend>
        <div className="choices">
          {(['Good', 'Fair', 'Needs repair'] as Condition[]).map((c) => (
            <button
              type="button"
              key={c}
              aria-pressed={entry.condition === c}
              onClick={() => field('condition', c)}
            >
              {entry.condition === c && <Check />}
              {c}
            </button>
          ))}
        </div>
      </fieldset>
      <label>
        Notes <span className="muted">(optional)</span>
        <textarea
          rows={2}
          placeholder="Anything to flag?"
          value={entry.notes}
          maxLength={1000}
          onChange={(e) => field('notes', e.target.value)}
        />
      </label>
      <div>
        <span className="label">Photo evidence</span>{' '}
        <span className="muted">{entry.version === 2 ? 'Required to complete' : 'Optional'}</span>
        <PhotoField value={photo} onChange={setPhoto} onBusy={setBusy} />
      </div>
      {err && (
        <p role="alert" className="error">
          {err}
        </p>
      )}
      <div className="actions">
        <button type="button" className="ghost danger" disabled={busy} onClick={discard}>
          Discard
        </button>
        <button type="button" className="secondary" disabled={busy} onClick={() => finish(false)}>
          Save draft
        </button>
        <button className="primary" disabled={busy}>
          {keepLocal ? 'Queue' : 'Submit'}
        </button>
      </div>
    </form>
  );
}
type ApprovalProps = {
  configured: boolean;
  mode: 'publish' | 'resolve';
  approve: (password: string, unit: string) => Promise<void>;
  measurement: string;
};
export function ApprovalForm({ configured, mode, approve, measurement }: ApprovalProps) {
  const [pass, setPass] = useState(''),
    [repeat, setRepeat] = useState(''),
    [unit, choose] = useState('');
  const [error, fail] = useState(''),
    [busy, setBusy] = useState(false);
  async function go(e: FormEvent) {
    e.preventDefault();
    if (!configured && repeat !== pass) return fail('The passwords do not match.');
    if (!pass.trim()) return fail('Enter a password.');
    setBusy(true);
    try {
      await approve(pass, unit);
    } catch (e) {
      fail((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <form className="fields" onSubmit={go}>
      {mode === 'publish' ? (
        <p>
          New submissions will use metres and require a photo. Pending v1 submissions will keep the
          original answers. This change is permanent for this round.
        </p>
      ) : (
        <label>
          Original reading of {measurement}
          <span className="select">
            <select required value={unit} onChange={(e) => choose(e.target.value)}>
              <option value="">Confirm the source unit</option>
              <option value="cm">Centimetres</option>
              <option value="m">Metres</option>
            </select>
            <ChevronDown />
          </span>
        </label>
      )}
      {!configured && (
        <p className="tip">
          <LockKeyhole />
          Set the password for the supervisor username and all future approvals. Keep a copy
          somewhere safe.
        </p>
      )}
      <label>
        {configured ? 'Supervisor password' : 'Create supervisor password'}
        <input
          type="password"
          autoComplete={configured ? 'current-password' : 'new-password'}
          minLength={8}
          maxLength={100}
          placeholder="At least 8 characters"
          value={pass}
          onChange={(e) => setPass(e.target.value)}
          required
        />
      </label>
      {!configured && (
        <label>
          Confirm password
          <input
            type="password"
            autoComplete="new-password"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            required
          />
        </label>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="primary" disabled={busy}>
        {busy ? 'Saving…' : mode === 'publish' ? 'Approve and publish v2' : 'Confirm unit'}
      </button>
    </form>
  );
}
