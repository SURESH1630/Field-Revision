import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readLocal,
  writeLocal,
  removeLocal,
  saveSnapshot,
  readSnapshot,
  clearSnapshot,
} from '../src/storage.ts';
import { assetName, historyOf, needsAction, status } from '../src/model.ts';

const sam = { username: 'sam', roundId: 'A' };
const ava = { username: 'ava', roundId: 'A' };
const owner = { username: 'supervisor', roundId: null };
const entry = {
  id: 'id-1',
  roundId: 'A',
  asset: 'C-4',
  condition: 'Needs repair',
  observedAt: '2026-01-02T12:00:00Z',
  version: 1,
  width: '120',
  unit: 'cm',
};
const receipt = {
  entry,
  currentWidth: '120 cm',
  acceptedVersion: 1,
  receivedAt: '2026-01-02T12:01:00Z',
};

test('the device outbox isolates accounts and assignments, including the same record ID', async () => {
  await writeLocal({ entry, state: 'draft' }, sam.username);
  await writeLocal({ entry: { ...entry, width: '125' }, state: 'queued' }, ava.username);
  assert.equal((await readLocal(sam))[0].entry.width, '120');
  assert.equal((await readLocal(ava))[0].entry.width, '125');
  assert.deepEqual(await readLocal(owner), []);
  assert.deepEqual(await readLocal({ ...sam, roundId: 'B' }), []);
  await removeLocal(entry.id, ava.username);
  assert.equal((await readLocal(sam)).length, 1);
  assert.deepEqual(await readLocal(ava), []);
});
test('signing out clears the visible snapshot but preserves the private outbox', async () => {
  await saveSnapshot({ viewer: sam, records: [receipt] });
  assert.equal((await readSnapshot()).records[0].entry.id, entry.id);
  await clearSnapshot();
  assert.equal(await readSnapshot(), undefined);
  assert.equal((await readLocal(sam))[0].state, 'draft');
});
test('repairs stay in follow-ups until a supervisor records the work', () => {
  const row = { entry, receipt };
  assert.equal(status(row), 'Repair open');
  assert.ok(needsAction(row));
  const done = {
    entry,
    receipt: { ...receipt, repairNote: 'Fixed hinge', repairedAt: '2026-01-02T13:00:00Z' },
  };
  assert.equal(status(done), 'Complete');
  assert.equal(historyOf(done).at(-1).detail, 'Fixed hinge');
  assert.equal(done.entry.condition, 'Needs repair');
});
test('a late v1 repair keeps the maintenance task after photo evidence arrives', () => {
  const updated = { ...receipt, acceptedVersion: 2, currentWidth: '1.20 m' };
  assert.equal(status({ entry, receipt: updated }), 'Photo needed');
  assert.equal(status({ entry, receipt: { ...updated, photoId: 'p' } }), 'Repair open');
});
test('capture and upload are separate events with distinct timestamps', () => {
  const events = historyOf({
    entry,
    receipt: {
      ...receipt,
      origin: 'camera',
      photoAt: '2026-01-02T12:00:15Z',
      photoReceivedAt: '2026-01-02T12:06:00Z',
    },
  });
  assert.equal(events[1].detail, 'Captured with the device camera.');
  assert.equal(events[3].title, 'Photo received');
});
test('asset templates label records without duplicating a prefix', () => {
  assert.equal(assetName(entry, 'Cabinet'), 'Cabinet C-4');
  assert.equal(assetName({ ...entry, asset: 'Workbench B-2' }, 'Workbench'), 'Workbench B-2');
});
