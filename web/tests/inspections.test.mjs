import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, historyOf, itemsFor, status, needsAction } from '../src/model.ts';

const round = { id: 'lab', name: 'Lab', publishedAt: null };
const entry = {
  ...blank(round),
  asset: 'D-12',
  room: 'Lab',
  width: '120',
  observedAt: '2026-10-01T10:00:00Z',
};
const receipt = {
  entry,
  acceptedVersion: 2,
  currentWidth: '1.20 m',
  photoId: null,
  receivedAt: '2026-10-01T11:00:00Z',
};

test('the original draft keeps its schema when a new version goes live', () => {
  const next = blank({ ...round, publishedAt: receipt.receivedAt });
  assert.equal(next.version, 2);
  assert.equal(next.unit, 'm');
  assert.equal(entry.version, 1);
  assert.equal(entry.unit, 'cm');
  assert.notEqual(entry.id, next.id);
});

test('a previously accepted v1 submission still needs no photo', () => {
  const row = { entry, receipt: { ...receipt, acceptedVersion: 1, currentWidth: '120 cm' } };
  assert.equal(status(row), 'Complete');
  assert.equal(needsAction(row), false);
});

test('a late upload retains the observed width and records the mapping separately', () => {
  const item = { entry, receipt };
  assert.equal(status(item), 'Photo needed');
  assert.equal(needsAction(item), true);
  const events = historyOf(item);
  assert.match(events[0].detail, /120 cm/);
  assert.equal(events[0].at, entry.observedAt);
  assert.equal(events[1].at, receipt.receivedAt);
  assert.equal(events[1].title, 'Mapped to checklist v2');
  assert.equal(status({ entry, receipt: { ...receipt, photoId: 'photo' } }), 'Complete');
});

test('a missing unit takes priority over the photo request', () => {
  assert.equal(status({ entry, receipt: { ...receipt, currentWidth: null } }), 'Check unit');
});

test('an interrupted upload appears once even if the receipt has arrived', () => {
  const local = { entry, state: 'queued' };
  const rows = itemsFor([receipt], [local], round.id);
  assert.equal(rows.length, 1);
  assert.equal(status(rows[0]), 'Queued');
  assert.equal(rows[0].receipt, receipt);
  assert.equal(rows[0].local, local);
});

test('a conflicting local answer stays accessible beside the accepted answer', () => {
  const local = { entry: { ...entry, width: '135' }, state: 'blocked' };
  const [row] = itemsFor([receipt], [local], round.id);
  assert.equal(status(row), 'Conflict');
  assert.equal(row.entry.width, '120');
  assert.equal(row.local.entry.width, '135');
});

test('only the selected round is shown, newest observations first', () => {
  const first = {
    entry: { ...entry, id: 'other', observedAt: '2026-10-01T11:51:00Z' },
    state: 'draft',
  };
  const elsewhere = { entry: { ...entry, id: 'elsewhere', roundId: 'another' }, state: 'draft' };
  const rows = itemsFor([receipt], [first, elsewhere], round.id);
  assert.deepEqual(rows.map(status), ['Draft', 'Photo needed']);
});
