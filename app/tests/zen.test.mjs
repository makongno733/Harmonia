import test from 'node:test';
import assert from 'node:assert/strict';
import { ZEN_SLOTS, ZEN_ACTIONS, DEFAULT_ZEN_KEYMAP, normalizeZenKeymap, loadZenKeymap, saveZenKeymap, zenSlotFor, slotLabel, actionLabel, actionIcon } from '../src/zen.mjs';

function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (key) => (data.has(key) ? data.get(key) : null), setItem: (key, value) => data.set(key, String(value)), data };
}

test('十一个槽位覆盖 ⌘` 与 ⌘1–⌘0', () => {
  assert.deepEqual(ZEN_SLOTS, ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0']);
  assert.equal(new Set(ZEN_SLOTS).size, 11);
  assert.equal(slotLabel('`'), '⌘`');
  assert.equal(slotLabel('7'), '⌘7');
});

test('默认映射：⌘` 写入、⌘1 删除，每个动作都在动作表里', () => {
  assert.equal(DEFAULT_ZEN_KEYMAP['`'], 'write');
  assert.equal(DEFAULT_ZEN_KEYMAP['1'], 'delete');
  const ids = new Set(ZEN_ACTIONS.map((action) => action.id));
  for (const slot of ZEN_SLOTS) assert.ok(ids.has(DEFAULT_ZEN_KEYMAP[slot]), slot + ' 映射到未知动作');
  assert.equal(ZEN_ACTIONS.length, 11);
  assert.equal(actionLabel('write'), '写入音符');
  assert.equal(actionIcon('delete'), 'trash');
});

test('只认 ⌘/Ctrl + 反引号或数字，且不会被 Alt 抢走', () => {
  assert.equal(zenSlotFor({ key: '`', metaKey: true }), '`');
  assert.equal(zenSlotFor({ key: '~', metaKey: true }), '`');
  assert.equal(zenSlotFor({ key: '3', metaKey: true }), '3');
  assert.equal(zenSlotFor({ key: '3', ctrlKey: true }), '3');
  assert.equal(zenSlotFor({ key: '3' }), null);
  assert.equal(zenSlotFor({ key: '3', metaKey: true, altKey: true }), null);
  assert.equal(zenSlotFor({ key: 'q', metaKey: true }), null);
  assert.equal(zenSlotFor({ key: 'Backspace', metaKey: true }), null);
});

test('损坏或越界的映射会退回默认值，不会留空槽', () => {
  const map = normalizeZenKeymap({ '`': 'nope', 1: 'bogus', 2: 42, 3: null, 4: 'quantize' });
  assert.equal(map['`'], DEFAULT_ZEN_KEYMAP['`']);
  assert.equal(map['1'], DEFAULT_ZEN_KEYMAP['1']);
  assert.equal(map['2'], DEFAULT_ZEN_KEYMAP['2']);
  assert.equal(map['4'], 'quantize');
  for (const slot of ZEN_SLOTS) assert.equal(typeof map[slot], 'string');
});

test('保存后可读回，恢复默认也写得回去', () => {
  const storage = fakeStorage();
  const saved = saveZenKeymap({ '`': 'delete', 1: 'write' }, storage);
  assert.equal(saved['`'], 'delete');
  assert.equal(loadZenKeymap(storage)['1'], 'write');
  saveZenKeymap(DEFAULT_ZEN_KEYMAP, storage);
  assert.deepEqual(loadZenKeymap(storage), DEFAULT_ZEN_KEYMAP);
});

test('存储损坏时不抛错，直接给默认值', () => {
  const storage = fakeStorage({ 'kithara.zen.keymap.v1': '{not json' });
  assert.deepEqual(loadZenKeymap(storage), DEFAULT_ZEN_KEYMAP);
  assert.deepEqual(loadZenKeymap(null), DEFAULT_ZEN_KEYMAP);
});
