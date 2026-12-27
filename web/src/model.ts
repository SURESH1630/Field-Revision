export type Unit = 'cm' | 'm' | 'unknown';
export type Condition = 'Good' | 'Fair' | 'Needs repair';
export type Entry = {
  id: string;
  roundId: string;
  version: 1 | 2;
  observedAt: string;
  asset: string;
  room: string;
  width: string;
  unit: Unit;
  condition: Condition;
  notes: string;
};
export type Kind = 'Desk' | 'Cabinet' | 'Workbench';
export type Viewer = { username: string; roundId: string | null };
export type Member = { username: string; roundId: string; enabled: boolean };
export type Round = {
  kind?: Kind;
  id: string;
  name: string;
  createdAt: string;
  publishedAt: string | null;
};
export type Photo = {
  origin?: 'camera' | 'upload';
  photoId: string;
  photoAt: string;
  data: string;
};
export type Local = {
  entry: Entry;
  state: 'draft' | 'queued' | 'blocked';
  photo?: Photo;
  error?: string;
};
export type Receipt = {
  entry: Entry;
  receivedAt: string;
  origin?: 'camera' | 'upload';
  inspector: string;
  repairNote: string | null;
  repairedAt: string | null;
  acceptedVersion: number;
  resolvedUnit: Unit | null;
  resolvedAt: string | null;
  currentWidth: string | null;
  photoAt: string | null;
  photoId: string | null;
  photoReceivedAt: string | null;
};
export type WorkspaceData = {
  rounds: Round[];
  records: Receipt[];
  configured: boolean;
  viewer: Viewer;
  staff: Member[];
};
export type Item = { entry: Entry; receipt?: Receipt; local?: Local };
export const exampleId = '00000000-0000-4000-8000-000000000001';
export const makeId = () => crypto.randomUUID();
export const stamp = () => new Date().toISOString();
export function blank(round: Round): Entry {
  return {
    id: makeId(),
    roundId: round.id,
    version: round.publishedAt ? 2 : 1,
    observedAt: stamp(),
    asset: '',
    room: '',
    width: '',
    unit: round.publishedAt ? 'm' : 'cm',
    condition: 'Good',
    notes: '',
  };
}
export function itemsFor(records: Receipt[], local: Local[], roundId: string): Item[] {
  const items = new Map<string, Item>();
  for (const r of records)
    if (r.entry.roundId === roundId) items.set(r.entry.id, { entry: r.entry, receipt: r });
  for (const d of local)
    if (d.entry.roundId === roundId) {
      const saved = items.get(d.entry.id);
      items.set(d.entry.id, { entry: saved?.entry ?? d.entry, receipt: saved?.receipt, local: d });
    }
  return [...items.values()].sort(
    (a, b) => Date.parse(b.entry.observedAt) - Date.parse(a.entry.observedAt),
  );
}
export function status(item: Item) {
  if (item.local?.state === 'blocked') return 'Conflict';
  if (item.local?.state === 'draft') return 'Draft';
  if (item.local?.state === 'queued') return 'Queued';
  if (!item.receipt?.currentWidth) return 'Check unit';
  if (item.receipt.acceptedVersion === 2 && !item.receipt.photoId) return 'Photo needed';
  if (item.entry.condition === 'Needs repair' && !item.receipt.repairedAt) return 'Repair open';
  return 'Complete';
}
export const needsAction = (row: Item) =>
  ['Conflict', 'Check unit', 'Photo needed', 'Repair open'].includes(status(row));
export function dateText(s: string, long = false) {
  const d = new Date(s);
  return (
    d.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      ...(long ? { year: 'numeric' } : {}),
    }) +
    ' · ' +
    d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
  );
}
export function assetName(e: Entry, kind: Kind = 'Desk') {
  if (!e.asset) return 'Untitled inspection';
  return e.asset.toLowerCase().startsWith(kind.toLowerCase() + ' ')
    ? e.asset
    : kind + ' ' + e.asset;
}
export function describe(e: Entry) {
  return (e.width || '—') + (e.unit === 'unknown' ? ' (unit unknown)' : ' ' + e.unit);
}
export function historyOf(item: Item) {
  const e = item.entry,
    r = item.receipt;
  const events = [
    {
      at: e.observedAt,
      title: item.local?.state === 'draft' ? 'Draft created' : 'Inspection recorded',
      detail: 'Checklist v' + e.version + ' · ' + describe(e),
    },
  ];
  if (r) {
    events.push({
      at: r.receivedAt,
      title: r.acceptedVersion > e.version ? 'Mapped to checklist v2' : 'Submission received',
      detail:
        r.acceptedVersion > e.version
          ? 'The original was retained. Photo required under v2.'
          : 'Accepted on checklist v' + r.acceptedVersion + '.',
    });
    if (r.resolvedAt)
      events.push({
        at: r.resolvedAt,
        title: 'Unit confirmed',
        detail: 'Supervisor confirmed ' + r.resolvedUnit + '.',
      });
    if (r.photoAt)
      events.push({
        at: r.photoAt,
        title: 'Evidence added',
        detail:
          r.origin === 'camera'
            ? 'Captured with the device camera.'
            : 'Photo selected on the device.',
      });
    if (r.photoReceivedAt)
      events.push({
        at: r.photoReceivedAt,
        title: 'Photo received',
        detail: 'Attached to this inspection.',
      });
  }
  if (r?.repairedAt)
    events.push({
      at: r.repairedAt,
      title: 'Repair completed',
      detail: r.repairNote || 'Closed by supervisor.',
    });
  return events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
