import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildQuery, detectVersion, rankTracks, searchLinks } from '../public/lib/search.js';

test('recognises the kind of edit', () => {
  const cases = {
    'Heat Waves (Sped Up)': 'sped', 'song speed up': 'sped', 'Nightcore - Angel': 'sped', 'after dark slowed + reverb': 'slowed',
    'A x B mashup': 'mashup', 'Song (Remix)': 'remix', 'Heat Waves': 'other', 'Slowdive - Alison': 'other',
  };
  for (const [text, version] of Object.entries(cases)) assert.equal(detectVersion(text), version, text);
});

test('adds the edit to the search only once', () => {
  assert.equal(buildQuery('  heat   waves ', 'slowed'), 'heat waves slowed');
  assert.equal(buildQuery('heat waves slowed', 'slowed'), 'heat waves slowed');
  assert.equal(buildQuery('heat waves', 'other'), 'heat waves');
});

test('puts matching edits first and keeps the rest in order', () => {
  const tracks = ['One', 'Two (Slowed)', 'Three'].map((trackName) => ({ trackName, artistName: 'A' }));
  assert.deepEqual(rankTracks(tracks, 'slowed').map((t) => t.title), ['Two (Slowed)', 'One', 'Three']);
  assert.equal(rankTracks(tracks, 'other').some((t) => t.isMatch), false);
  assert.deepEqual(rankTracks(undefined, 'sped'), []);
  assert.equal(rankTracks([...tracks, ...tracks], 'slowed').length, 3);
});

test('escapes awkward names in search links', () => {
  for (const { url } of searchLinks('a/b & c?#')) assert.match(url, /a%2Fb%20%26%20c%3F%23$/);
});
