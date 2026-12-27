'use client';
import { useEffect, useState } from 'react';
import {
  Plus,
  ClipboardList,
  Layers,
  History,
  ChevronDown,
  CloudCheck,
  CloudOff,
  CloudUpload,
  RefreshCw,
  MapPin,
  Search,
  SlidersHorizontal,
  Check,
  Ellipsis,
  Clock3,
  CalendarDays,
  FileText,
  CheckCircle2,
  ImagePlus,
  Printer,
  Copy,
  ChevronLeft,
  Pause,
  Play,
  FolderPlus,
  LockKeyhole,
  ShieldCheck,
  Download,
  FileClock,
  TriangleAlert,
  Info,
  CircleDashed,
  BookOpen,
  Trash2,
  ScanLine,
  CheckCheck,
  Ruler,
  ArrowDownWideNarrow,
} from 'lucide-react';
import {
  blank,
  dateText,
  describe,
  assetName,
  exampleId,
  historyOf,
  itemsFor,
  makeId,
  needsAction,
  status,
} from './model';
import type { Entry, Item, Local, Round } from './model';
import { useRegistry } from './useRegistry';
import { Modal, Editor, ApprovalForm, PhotoForm, Pop } from './Controls';
import Equipment from './Equipment';
import { SignIn, Team, Repair } from './Team';
import { Users, LogOut, UserRound, Wrench } from 'lucide-react';
import type { Kind } from './model';

type Page = 'Inspections' | 'Checklist' | 'Activity';
type Dialog =
  | 'edit'
  | 'photo'
  | 'resolve'
  | 'publish'
  | 'start'
  | 'about'
  | 'preview'
  | 'discard'
  | 'help'
  | 'team'
  | 'repair'
  | 'logout'
  | null;
const nav = [
  { title: 'Inspections', icon: ClipboardList },
  { title: 'Checklist', icon: Layers },
  { title: 'Activity', icon: History },
] as const;
function State({ item }: { item: Item }) {
  const title = status(item);
  const kind =
    title === 'Complete'
      ? 'done'
      : title === 'Conflict'
        ? 'bad'
        : needsAction(item)
          ? 'warn'
          : title === 'Queued'
            ? 'queue'
            : 'draft';
  return (
    <span className={'state ' + kind}>
      <i />
      {title}
    </span>
  );
}
function labelTime(value: string) {
  const date = new Date(value);
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
    : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
function originalWidth(e: Entry) {
  return e.unit === 'unknown' ? 'Unit unknown' : describe(e);
}
function downloadRows(items: Item[]) {
  const escape = (value: unknown) => {
    let v = String(value ?? '');
    if (/^[\s]*[=+@-]/.test(v)) v = "'" + v;
    return '"' + v.replaceAll('"', '""') + '"';
  };
  const lines = [
    [
      'Inspection ID',
      'Asset ID',
      'Inspector',
      'Room',
      'Original time',
      'Original version',
      'Width',
      'Unit',
      'Condition',
      'Notes',
      'Accepted version',
      'Current width',
      'Status',
      'Photo source',
      'Photo selected or captured',
      'Photo received',
      'Repair note',
      'Repair completed',
    ],
    ...items.map(({ entry: e, receipt: r, ...rest }) => [
      e.id,
      e.asset,
      r?.inspector,
      e.room,
      e.observedAt,
      e.version,
      e.width,
      e.unit,
      e.condition,
      e.notes,
      r?.acceptedVersion,
      r?.currentWidth,
      status({ entry: e, receipt: r, ...rest }),
      r?.photoId ? r.origin : undefined,
      r?.photoAt,
      r?.photoReceivedAt,
      r?.repairNote,
      r?.repairedAt,
    ]),
  ];
  const href = URL.createObjectURL(
    new Blob(['\uFEFF' + lines.map((row) => row.map(escape).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  );
  const a = document.createElement('a');
  a.href = href;
  a.download = 'inspections.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 500);
}

export default function Workspace() {
  const reg = useRegistry();
  if (reg.locked) return <SignIn admin={reg.admin} />;
  return <WorkspacePanel key={reg.data?.viewer.username || 'loading'} reg={reg} />;
}
function WorkspacePanel({ reg }: { reg: ReturnType<typeof useRegistry> }) {
  const [template, chooseTemplate] = useState<Kind>('Desk');
  const [roundId, setRound] = useState(''),
    [selected, select] = useState(''),
    [query, search] = useState('');
  const [name, rename] = useState(''),
    [filter, setFilter] = useState('All'),
    [order, sort] = useState('Newest first');
  const [modal, open] = useState<Dialog>(null),
    [editing, edit] = useState<Local>(),
    [page, go] = useState<Page>('Inspections');
  const [mobile, detail] = useState(false),
    [notified, say] = useState(''),
    [error, fail] = useState(''),
    [pending, saving] = useState(false);
  const [log, viewLog] = useState(false);
  const [pictureError, showError] = useState(false);
  const data = reg.data;
  const round = data?.rounds.find((r) => r.id === roundId) ?? data?.rounds[0];
  const kind = round?.kind || 'Desk';
  const labelAsset = (e: Entry) => assetName(e, kind);
  const supervisor = data?.viewer.username === 'supervisor';
  const work = round ? itemsFor(data!.records, reg.local, round.id) : [];
  const blocked = reg.local.filter((i) => i.state === 'blocked').length;
  const queued = reg.local.filter((i) => i.state === 'queued').length;
  useEffect(() => {
    setRound(localStorage.getItem('round') || '');
  }, []);
  useEffect(() => {
    if (notified) {
      const timeout = setTimeout(() => say(''), 3600);
      return () => clearTimeout(timeout);
    }
  }, [notified]);
  const tabs = ['All', 'Follow-ups', 'Drafts'];
  function matches(row: Item, value: string) {
    return (
      value === 'All' ||
      (value === 'Drafts' && status(row) === 'Draft') ||
      (value === 'Follow-ups' && needsAction(row))
    );
  }
  const rows = work.filter(
    (i) =>
      matches(i, filter) &&
      [
        labelAsset(i.entry),
        i.receipt?.inspector || '',
        i.receipt?.repairNote || '',
        i.entry.room,
        i.entry.condition,
        i.entry.notes,
        status(i),
        i.entry.id,
      ]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (order === 'Oldest first') rows.reverse();
  if (order === 'Asset ID')
    rows.sort((a, b) => a.entry.asset.localeCompare(b.entry.asset, undefined, { numeric: true }));
  const item = rows.find((i) => i.entry.id === selected) ?? rows[0];
  useEffect(() => {
    showError(false);
  }, [item?.entry.id, item?.receipt?.photoId, reg.offline]);
  function reset() {
    search('');
    setFilter('All');
    sort('Newest first');
    detail(false);
    select('');
  }
  function move(next: Page) {
    go(next);
    detail(false);
    viewLog(false);
  }
  function switchRound(id: string) {
    setRound(id);
    localStorage.setItem('round', id);
    reset();
    move('Inspections');
  }
  function choose(id: string) {
    select(id);
    go('Inspections');
    detail(true);
    viewLog(false);
  }
  function showEditor(row?: Local) {
    edit(row ?? { entry: blank(round!), state: 'draft' });
    open('edit');
  }
  function close() {
    open(null);
    fail('');
    edit(undefined);
  }
  async function save(row: Local) {
    await reg.edit(row);
    reset();
    choose(row.entry.id);
    close();
    say(
      row.state === 'draft'
        ? 'Draft saved on this device.'
        : reg.offline || reg.paused
          ? 'Queued on this device.'
          : 'Saved. Check the sync status for delivery.',
    );
  }
  async function approval(key: string, unit: string) {
    if (!data!.configured) await reg.admin({ action: 'setup', key });
    if (modal === 'resolve') {
      await reg.admin({ action: 'resolve', id: item.entry.id, key, unit });
      say('Unit confirmed. Original retained.');
      reset();
      choose(item.entry.id);
    } else {
      await reg.admin({ action: 'publish', id: round!.id, key });
      say('Checklist v2 is live.');
    }
    close();
  }
  if (!data || !round)
    return (
      <main className="boot">
        <img src="/mark.svg" alt="" />
        <h1>Field Revision</h1>
        {reg.issue || (reg.ready && reg.offline) ? (
          <>
            <p>{reg.issue || 'Connect once to load your workspace.'}</p>
            <button className="primary" onClick={() => reg.sync(true)}>
              <RefreshCw />
              Try again
            </button>
          </>
        ) : (
          <p>Opening workspace…</p>
        )}
      </main>
    );
  const e = item?.entry,
    r = item?.receipt;
  const photoURI = item?.local?.photo
    ? 'data:image/jpeg;base64,' + item.local.photo.data
    : r?.photoId
      ? '/api/evidence/' + e.id + '?v=' + r.photoId
      : '';
  const current = r?.currentWidth || (e ? originalWidth(e) : '');
  const needsUnit = r?.currentWidth === null;
  const unclear = needsUnit || (!r && e?.unit === 'unknown');
  const photoNeeded = r?.acceptedVersion === 2 && !r.photoId;
  const connection = reg.offline
    ? 'Offline'
    : reg.busy
      ? 'Syncing'
      : reg.paused
        ? 'Paused'
        : queued
          ? queued + ' queued'
          : blocked
            ? 'Conflict'
            : 'Synced';
  const CloudIcon = reg.offline
    ? CloudOff
    : reg.paused
      ? Pause
      : reg.busy
        ? RefreshCw
        : queued
          ? CloudUpload
          : blocked
            ? TriangleAlert
            : CloudCheck;
  return (
    <>
      <header className="top">
        <div className="bar frame">
          <button
            className="brand"
            onClick={() => {
              move('Inspections');
              reset();
            }}
          >
            <img src="/mark.svg" alt="" />
            Field Revision
          </button>
          <nav>
            {nav.map(({ title, icon: Icon }) => (
              <button
                key={title}
                aria-current={page === title ? 'page' : undefined}
                onClick={() => move(title)}
              >
                <Icon />
                {title}
              </button>
            ))}
          </nav>
          <div className="tools">
            <Pop
              label="Sync options"
              extra="sync"
              trigger={
                <>
                  <CloudIcon className={reg.busy ? 'spin' : ''} />
                  {connection}
                  <ChevronDown size={14} />
                </>
              }
            >
              <b>{reg.offline ? 'Working offline' : reg.paused ? 'Uploads paused' : 'Connected'}</b>
              <p>
                {queued
                  ? queued + ' waiting to upload.'
                  : blocked
                    ? 'Some uploads need review. Check Follow-ups.'
                    : 'No pending uploads.'}{' '}
                {reg.shell ? 'Offline access ready.' : 'Offline access is not ready yet.'}
              </p>
              {reg.issue && <p>{reg.issue}</p>}
              <button disabled={reg.busy || reg.paused} onClick={() => reg.sync(true)}>
                <RefreshCw />
                Sync now
              </button>
              <button onClick={reg.toggle}>
                {reg.paused ? <Play /> : <Pause />}
                {reg.paused ? 'Resume uploads' : 'Pause uploads'}
              </button>
            </Pop>
            <span className="divider" />
            <Pop
              label="Workspace menu"
              extra="account"
              trigger={
                <span className="avatar">
                  {data.configured ? data.viewer.username.slice(0, 2).toUpperCase() : <UserRound />}
                </span>
              }
            >
              <b>{data.configured ? data.viewer.username : 'Workspace owner'}</b>
              <p>
                {!data.configured ? 'Personal workspace' : supervisor ? 'Supervisor' : 'Inspector'}
              </p>
              {supervisor && (
                <button onClick={() => open('team')}>
                  <Users />
                  Team access
                </button>
              )}
              {supervisor && (
                <button onClick={() => open('help')}>
                  <BookOpen />
                  Try an offline revision
                </button>
              )}
              {supervisor && (
                <button
                  onClick={() => {
                    rename('');
                    open('start');
                  }}
                >
                  <FolderPlus />
                  Start a new round
                </button>
              )}
              <button onClick={() => open('about')}>
                <Info />
                About this workspace
              </button>
              {data.configured && (
                <button onClick={() => open('logout')}>
                  <LogOut />
                  Sign out
                </button>
              )}
            </Pop>
          </div>
        </div>
      </header>
      <main
        className={'frame content ' + (page === 'Inspections' && mobile && item ? 'focused' : '')}
      >
        {(reg.offline || reg.paused || queued > 0) && (
          <div className="notice">
            <CloudIcon />
            <span>
              {reg.offline
                ? 'Offline. Work is saved on this device.'
                : reg.paused
                  ? 'Uploads paused. Checklist updates still arrive.'
                  : queued + ' waiting to sync.'}
            </span>
            {reg.paused ? (
              <button onClick={reg.toggle}>Resume uploads</button>
            ) : (
              <button onClick={() => reg.sync(true)}>Retry</button>
            )}
          </div>
        )}
        <section className="heading">
          <div>
            <h1>{page}</h1>
            <div className="roundline">
              <Pop
                side="left"
                extra="round"
                label="Choose inspection round"
                trigger={
                  <>
                    <MapPin />
                    {round.name}
                    <ChevronDown />
                  </>
                }
              >
                <b>Inspection rounds</b>
                {data.rounds.map((rd) => (
                  <button key={rd.id} onClick={() => switchRound(rd.id)}>
                    <span>{rd.name}</span>
                    {rd.id === round.id && <Check />}
                  </button>
                ))}
                {supervisor && (
                  <>
                    <hr />
                    <button
                      onClick={() => {
                        rename('');
                        open('start');
                      }}
                    >
                      <Plus />
                      New round
                    </button>
                  </>
                )}
              </Pop>
              {round.id === exampleId && <span className="sample">Sample round</span>}
            </div>
          </div>
          {page === 'Inspections' ? (
            <button className="primary new" onClick={() => showEditor()}>
              <Plus />
              New inspection
            </button>
          ) : page === 'Activity' ? (
            <button
              className="secondary"
              disabled={!work.length}
              onClick={() => downloadRows(work)}
            >
              <Download />
              Export CSV
            </button>
          ) : (
            <button className="secondary" onClick={() => open(supervisor ? 'help' : 'about')}>
              <BookOpen />
              How it works
            </button>
          )}
        </section>
        {page === 'Inspections' && (
          <div className="split">
            <section className="panel inbox" aria-label="Inspection list">
              <div className="searchbar">
                <label className="search">
                  <Search />
                  <input
                    type="search"
                    placeholder="Search inspections"
                    aria-label="Search inspections"
                    value={query}
                    onChange={(ev) => {
                      search(ev.target.value);
                      viewLog(false);
                    }}
                  />
                </label>
                <Pop label="Sort inspections" extra="sort" trigger={<SlidersHorizontal />}>
                  <b>Sort inspections</b>
                  {['Newest first', 'Oldest first', 'Asset ID'].map((k) => (
                    <button key={k} onClick={() => sort(k)}>
                      <ArrowDownWideNarrow />
                      {k}
                      {order === k && <Check />}
                    </button>
                  ))}
                </Pop>
              </div>
              <div className="tabs">
                {tabs.map((key) => (
                  <button
                    key={key}
                    onClick={() => {
                      setFilter(key);
                      select('');
                      viewLog(false);
                    }}
                    aria-pressed={filter === key}
                  >
                    {key}
                    <span>{work.filter((i) => matches(i, key)).length}</span>
                  </button>
                ))}
              </div>
              <div className="records">
                {rows.map((row) => {
                  const entry = row.entry;
                  return (
                    <button
                      key={entry.id}
                      className="record"
                      aria-current={entry.id === e?.id}
                      onClick={() => choose(entry.id)}
                    >
                      <span className="tile">
                        {status(row) === 'Draft' ? (
                          <FileClock />
                        ) : needsAction(row) ? (
                          <ScanLine />
                        ) : (
                          <ClipboardList />
                        )}
                      </span>
                      <span className="meta">
                        <strong>{labelAsset(entry)}</strong>
                        <span>{entry.room || 'Room pending'}</span>
                      </span>
                      <span className="end">
                        <State item={row} />
                        <time>{labelTime(entry.observedAt)}</time>
                      </span>
                    </button>
                  );
                })}
                {!rows.length && (
                  <div className="empty">
                    <ClipboardList />
                    <h3>
                      {!work.length
                        ? 'Start this round'
                        : query
                          ? 'No matches'
                          : filter === 'Drafts'
                            ? 'No drafts'
                            : 'All caught up'}
                    </h3>
                    <button
                      className="secondary"
                      onClick={() => (work.length ? reset() : showEditor())}
                    >
                      {work.length ? 'Show all' : 'New inspection'}
                    </button>
                  </div>
                )}
              </div>
            </section>
            <section className="panel detail" aria-label="Inspection details">
              {!item ? (
                <div className="empty">
                  <CircleDashed />
                  <h3>No inspection selected</h3>
                  <p>Choose a record or start a new inspection.</p>
                </div>
              ) : (
                <>
                  <button className="ghost back" onClick={() => detail(false)}>
                    <ChevronLeft />
                    Inspections
                  </button>
                  <div className="detailtop">
                    <div className="titleline">
                      <h2>{labelAsset(e)}</h2>
                      <State item={item} />
                    </div>
                    <Pop label="Record options" extra="more" trigger={<Ellipsis />}>
                      <button
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(e.id);
                            say('Inspection ID copied.');
                          } catch {
                            say(e.id);
                          }
                        }}
                      >
                        <Copy />
                        Copy inspection ID
                      </button>
                      <button onClick={() => window.print()}>
                        <Printer />
                        Print inspection
                      </button>
                      <button onClick={() => downloadRows([item])}>
                        <Download />
                        Export CSV
                      </button>
                      {item.local && item.local.state !== 'queued' && (
                        <button className="danger" onClick={() => open('discard')}>
                          <Trash2 />
                          Discard local copy
                        </button>
                      )}
                    </Pop>
                  </div>
                  <div className="context">
                    <span>
                      <MapPin />
                      {e.room || 'No room yet'}
                    </span>
                    <span>
                      <CalendarDays />
                      {dateText(e.observedAt, true)}
                    </span>
                    {data.configured && (
                      <span>
                        <UserRound />
                        {r?.inspector || data.viewer.username}
                      </span>
                    )}
                  </div>
                  <div className="tabs detailtabs">
                    <button aria-pressed={!log} onClick={() => viewLog(false)}>
                      Overview
                    </button>
                    <button aria-pressed={log} onClick={() => viewLog(true)}>
                      History
                    </button>
                  </div>
                  {log ? (
                    <div className="log">
                      {historyOf(item)
                        .reverse()
                        .map((event) => (
                          <div key={event.title} className="event">
                            <Clock3 />
                            <div>
                              <strong>{event.title}</strong>
                              <p>{event.detail}</p>
                              <time>{dateText(event.at, true)}</time>
                            </div>
                          </div>
                        ))}
                      <p className="muted">Inspection ID</p>
                      <code>{e.id}</code>
                    </div>
                  ) : (
                    <div className="overview">
                      {item.local?.state === 'draft' && (
                        <div className="prompt">
                          <FileClock />
                          <span>Saved on this device</span>
                          <button onClick={() => showEditor(item.local)}>Edit draft</button>
                        </div>
                      )}
                      {item.local?.state === 'blocked' && (
                        <div className="prompt">
                          <TriangleAlert />
                          <span>
                            {item.local.error} {describe(item.local.entry)} ·{' '}
                            {item.local.entry.asset}
                          </span>
                          <button
                            onClick={() =>
                              showEditor({
                                ...item.local!,
                                entry: { ...item.local!.entry, id: makeId() },
                              })
                            }
                          >
                            Make a copy
                          </button>
                        </div>
                      )}
                      {needsUnit && (
                        <div className="prompt">
                          <TriangleAlert />
                          <span>
                            {supervisor ? 'Confirm the unit for ' + e.width + '.' : 'Unknown unit'}
                          </span>
                          {supervisor ? (
                            <button onClick={() => open('resolve')}>Review unit</button>
                          ) : (
                            <b>Supervisor review</b>
                          )}
                        </div>
                      )}
                      {r &&
                        e.condition === 'Needs repair' &&
                        (r.repairedAt ? (
                          <p className="fixed">
                            <CheckCircle2 />
                            <span>
                              <b>Repair completed</b> · {r.repairNote}
                            </span>
                          </p>
                        ) : (
                          <div className="prompt">
                            <Wrench />
                            <span>Repair requested</span>
                            {supervisor ? (
                              <button onClick={() => open('repair')}>Close repair</button>
                            ) : (
                              <b>Awaiting maintenance</b>
                            )}
                          </div>
                        ))}
                      <div className="diagram">
                        <div className="measures">
                          <span>{kind} width</span>
                          <div className="measure">
                            {unclear ? e.width || '—' : current.split(' ')[0]}{' '}
                            <small>{unclear ? '?' : current.split(' ')[1]}</small>
                          </div>
                          <span>{r?.repairedAt ? 'Original condition' : 'Condition'}</span>
                          <div className="quality">
                            {e.condition === 'Good' ? <CheckCircle2 /> : <TriangleAlert />}
                            {e.condition}
                          </div>
                        </div>
                        <Equipment kind={kind} width={unclear ? '?' : current} />
                      </div>
                      {r && r.acceptedVersion > e.version && (
                        <p className="mapped">
                          <Layers />
                          v1 to v2 · Original reading {describe(e)}
                        </p>
                      )}
                      <section className="notes">
                        <h3>Inspection notes</h3>
                        <p>{e.notes || 'No notes added.'}</p>
                      </section>
                      <section className="evidence">
                        <h3>
                          Photo evidence{' '}
                          {photoNeeded && <span className="req">Required by v2</span>}
                        </h3>
                        {photoURI ? (
                          <button
                            className="photo"
                            onClick={() => open('preview')}
                            disabled={pictureError}
                          >
                            {!pictureError && (
                              <img
                                alt="Inspection evidence"
                                src={photoURI}
                                onError={() => showError(true)}
                              />
                            )}
                            <span>
                              {pictureError
                                ? 'Photo offline or unavailable'
                                : 'View attached photo'}
                              <time>
                                {dateText(item.local?.photo?.photoAt || r!.photoAt!, true)}
                              </time>
                            </span>
                          </button>
                        ) : (
                          <button
                            className="addPhoto"
                            disabled={status(item) === 'Queued' || status(item) === 'Conflict'}
                            onClick={() =>
                              item.local?.state === 'draft' ? showEditor(item.local) : open('photo')
                            }
                          >
                            <ImagePlus />
                            Add photo
                          </button>
                        )}
                      </section>
                      <footer>
                        <FileText />
                        {kind} inspection <span>v{r?.acceptedVersion || e.version}</span>
                        <b>·</b>
                        {r ? 'Received' : 'On device'} {labelTime(r?.receivedAt || e.observedAt)}
                      </footer>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}
        {page === 'Checklist' && (
          <Checklist
            supervisor={supervisor}
            pendingPhoto={
              reg.local.filter(
                (i) => i.entry.roundId === round.id && i.entry.version === 1 && !i.photo,
              ).length
            }
            round={round}
            pending={
              reg.local.filter((i) => i.entry.roundId === round.id && i.entry.version === 1).length
            }
            publish={() => open('publish')}
            start={() => {
              rename('');
              open('start');
            }}
          />
        )}
        {page === 'Activity' && (
          <section className="panel activity">
            <h2>Round activity</h2>
            {!work.length && <p>No inspections in this round yet.</p>}
            {work
              .flatMap((i) => historyOf(i).map((h) => ({ ...h, row: i })))
              .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
              .map((h) => (
                <button
                  key={h.row.entry.id + h.title}
                  className="event"
                  onClick={() => {
                    reset();
                    choose(h.row.entry.id);
                    viewLog(true);
                  }}
                >
                  <Clock3 />
                  <span>
                    <strong>
                      {labelAsset(h.row.entry)} · {h.title}
                    </strong>
                    <span>{h.detail}</span>
                  </span>
                  <time>{dateText(h.at)}</time>
                </button>
              ))}
          </section>
        )}
      </main>
      {modal === 'edit' && editing && (
        <Modal title={editing.entry.asset ? 'Edit inspection' : 'New inspection'} onClose={close}>
          <Editor
            kind={kind}
            initial={editing.entry}
            photo={editing.photo}
            keepLocal={reg.offline || reg.paused}
            save={save}
            discard={async () => {
              if (reg.local.some((i) => i.entry.id === editing.entry.id)) {
                open('discard');
              } else {
                close();
              }
            }}
          />
        </Modal>
      )}
      {modal === 'photo' && e && (
        <Modal title="Add photo evidence" onClose={close}>
          <PhotoForm save={(photo) => save({ entry: e, state: 'queued', photo })} />
        </Modal>
      )}
      {modal === 'preview' && (
        <Modal title="Photo evidence" onClose={close}>
          <img className="fullimage" src={photoURI} alt="Photo evidence" />
        </Modal>
      )}
      {(modal === 'publish' || modal === 'resolve') && (
        <Modal
          title={modal === 'publish' ? 'Publish checklist v2' : 'Confirm measurement'}
          onClose={close}
        >
          <ApprovalForm
            mode={modal}
            measurement={e?.width || ''}
            configured={data.configured}
            approve={approval}
          />
        </Modal>
      )}
      {modal === 'team' && supervisor && (
        <Modal title="Team access" onClose={close}>
          <Team data={data} admin={reg.admin} active={round.id} />
        </Modal>
      )}
      {modal === 'repair' && supervisor && e && (
        <Modal title="Close repair" onClose={close}>
          <Repair
            id={e.id}
            admin={reg.admin}
            done={() => {
              close();
              say('Repair recorded.');
            }}
          />
        </Modal>
      )}
      {modal === 'logout' && (
        <Modal title="Sign out" onClose={close}>
          <div className="fields">
            <p>
              Sign out of {data.viewer.username}? Saved drafts and queued photos will remain on this
              device for the next sign-in to this account.
            </p>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button
              className="primary"
              disabled={pending}
              onClick={async () => {
                saving(true);
                try {
                  await reg.admin({ action: 'logout' });
                } catch (e) {
                  fail((e as Error).message);
                  saving(false);
                }
              }}
            >
              Confirm sign out
            </button>
          </div>
        </Modal>
      )}
      {modal === 'start' && (
        <Modal title="New inspection round" onClose={close}>
          <form
            className="fields"
            onSubmit={async (ev) => {
              ev.preventDefault();
              saving(true);
              try {
                const id = makeId();
                await reg.admin({ action: 'start', id, name, kind: template });
                switchRound(id);
                close();
                say('New round ready.');
              } catch (e) {
                fail((e as Error).message);
              } finally {
                saving(false);
              }
            }}
          >
            <label>
              Round name
              <input
                autoFocus
                value={name}
                onChange={(e) => rename(e.target.value)}
                placeholder="e.g. Science Block"
                maxLength={90}
                required
              />
            </label>
            <label>
              Equipment template
              <span className="select">
                <select value={template} onChange={(ev) => chooseTemplate(ev.target.value as Kind)}>
                  {['Desk', 'Cabinet', 'Workbench'].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                <ChevronDown />
              </span>
            </label>
            <p>Start an empty round with checklist v1. Previous rounds remain available.</p>
            {error && <p className="error">{error}</p>}
            <button className="primary" disabled={pending || !name.trim()}>
              Create round
            </button>
          </form>
        </Modal>
      )}
      {modal === 'discard' && item && (
        <Modal title="Discard local copy?" onClose={close}>
          <div className="fields">
            <p>This removes the local draft or conflict. Submitted records will stay intact.</p>
            <button
              className="secondary danger"
              onClick={async () => {
                await reg.discard(editing?.entry.id || e.id);
                detail(false);
                close();
              }}
            >
              Discard local copy
            </button>
          </div>
        </Modal>
      )}
      {modal === 'about' && (
        <Modal title="About Field Revision" onClose={close}>
          <div className="fields">
            <p>
              Inspect desks, cabinets and workbenches. The Engineering Block round starts with six
              example records.
            </p>
            <p>
              The owner sets the supervisor password under Team access. Inspectors see only their
              own work in their assigned round.
            </p>
            <p>
              Drafts and the outbox stay in this browser. Keep its site data until uploads finish.
            </p>
            {supervisor && (
              <button className="secondary" onClick={() => open('help')}>
                Try a revision
              </button>
            )}
          </div>
        </Modal>
      )}
      {modal === 'help' && (
        <Modal title="Try an offline revision" onClose={close}>
          <div className="fields help">
            <p>Use a round with checklist v1. Create a new round if v2 is already live.</p>
            <ol>
              <li>
                Open the cloud menu and choose <b>Pause uploads</b>. This simulates a delay while
                leaving supervisor actions online.
              </li>
              <li>
                Create an inspection with a width of <b>120 cm</b>. Skip the photo and choose{' '}
                <b>Queue</b>.
              </li>
              <li>
                Open <b>Checklist</b> and publish v2. On first use, set a password for the username{' '}
                <b>supervisor</b>.
              </li>
              <li>
                Resume uploads. Open the inspection to see <b>1.20 m</b>. Add a photo, then check
                History for the original.
              </li>
            </ol>
            <button className="primary" onClick={close}>
              Got it
            </button>
          </div>
        </Modal>
      )}
      {notified && (
        <div className="toast" role="status">
          <CheckCheck />
          {notified}
        </div>
      )}
    </>
  );
}
function Checklist({
  round,
  pending,
  supervisor,
  pendingPhoto,
  publish,
  start,
}: {
  round: Round;
  pending: number;
  supervisor: boolean;
  pendingPhoto: number;
  publish: () => void;
  start: () => void;
}) {
  return (
    <section className="panel checklist">
      <div className="titleline">
        <h2>{round.kind || 'Desk'} inspection</h2>
        <span className="state done">
          <i />
          Live v{round.publishedAt ? 2 : 1}
        </span>
      </div>
      <p>
        {round.publishedAt
          ? 'Published ' + dateText(round.publishedAt, true)
          : 'Review how pending submissions will change before publishing.'}
      </p>
      <table>
        <thead>
          <tr>
            <th>Field</th>
            <th>Version 1</th>
            <th>Version 2</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>{round.kind || 'Desk'} ID and room</th>
            <td>Required</td>
            <td>Required</td>
          </tr>
          <tr>
            <th>Width</th>
            <td>cm or m</td>
            <td>Metres</td>
          </tr>
          <tr>
            <th>Condition</th>
            <td>Required</td>
            <td>Required</td>
          </tr>
          <tr>
            <th>Notes</th>
            <td>Optional</td>
            <td>Optional</td>
          </tr>
          <tr>
            <th>Photo</th>
            <td>Optional</td>
            <td>Required</td>
          </tr>
        </tbody>
      </table>
      <h3>
        <Ruler />
        Conversion rule
      </h3>
      <p>
        Divide centimetres by 100. Keep metre values unchanged. An unknown unit goes to a supervisor
        for confirmation.
      </p>
      <p>
        Submissions received before publication stay on v1. Later uploads keep the original and
        require a photo before completion.
      </p>
      <div className="policy">
        <span>
          <ShieldCheck />
          {pending} pending v1 {pending === 1 ? 'record' : 'records'} on this device{' '}
          {pending > 0 && ' · ' + pendingPhoto + ' without a photo'}
        </span>
        {!supervisor ? (
          <small>Only a supervisor can publish changes.</small>
        ) : round.publishedAt ? (
          <button className="secondary" onClick={start}>
            <Plus />
            New round
          </button>
        ) : (
          <button className="primary" onClick={publish}>
            <LockKeyhole />
            Publish v2
          </button>
        )}
      </div>
    </section>
  );
}
