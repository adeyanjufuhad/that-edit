import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../public/lib/store.js';

const memory = (data = {}) => ({ getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } });
const video = (id) => ({ kind: 'video', id, handle: 'a', url: `https://www.tiktok.com/@a/video/${id}` });
const short = { kind: 'short', url: 'https://vm.tiktok.com/ZMabc/' };

test('saves survive reopening the app', () => {
  const storage = memory();
  createStore(storage).add(video('1'));
  assert.equal(createStore(storage).all().length, 1);
});

test('unreadable data starts an empty library', () => {
  assert.deepEqual(createStore(memory({ 'that-edit:v1': '{oops' })).all(), []);
});

test('saving twice keeps one copy, its name, and moves it up', () => {
  const store = createStore(memory());
  const { sound, isNew } = store.add(video('1'));
  assert.equal(isNew, true);
  store.update(sound.key, { name: 'Heat Waves', version: 'slowed' });
  store.add(video('2'));
  assert.equal(store.add(video('1')).isNew, false);
  assert.deepEqual(store.all().map((s) => s.name), ['Heat Waves', '']);
});

test('a resolved short link keeps its details and merges with a copy', () => {
  const store = createStore(memory());
  const old = store.add(video('1')).sound;
  store.update(old.key, { name: 'Heat Waves', version: 'slowed' });
  const { sound } = store.add(short);
  const resolved = store.resolve(sound.key, video('1'));
  assert.equal(store.all().length, 1);
  assert.equal(resolved.kind, 'video');
  assert.equal(resolved.name, 'Heat Waves');
  assert.equal(resolved.version, 'slowed');
  assert.equal(store.resolve('gone', video('9')), undefined);
});

test('undo puts a removed sound back where it was', () => {
  const store = createStore(memory());
  ['1', '2', '3'].forEach((id) => store.add(video(id)));
  const undo = store.remove('post-2');
  assert.equal(store.all().length, 2);
  undo();
  assert.deepEqual(store.all().map((s) => s.id), ['3', '2', '1']);
});

test('a full phone does not lose what is already saved', () => {
  const storage = memory();
  const store = createStore(storage);
  store.add(video('1'));
  storage.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.throws(() => store.add(video('2')));
  assert.equal(store.all().length, 1);
});
