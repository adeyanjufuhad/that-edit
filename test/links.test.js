import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractLink, parseTikTok, playerProblem } from '../public/lib/links.js';
import { GET, resolveShortLink } from '../api/resolve.js';

const VIDEO = 'https://www.tiktok.com/@some.user/video/7202006587920207146';
const redirectTo = (location) => new Response(null, { status: 302, headers: location ? { location } : {} });

test('finds the link inside shared text', () => {
  assert.equal(extractLink('Check this out! https://vm.tiktok.com/ZMabc123/ #TikTok'), 'https://vm.tiktok.com/ZMabc123/');
  assert.equal(extractLink('(vt.tiktok.com/ZSabc).'), 'https://vt.tiktok.com/ZSabc');
  assert.equal(extractLink('just some words'), null);
  assert.equal(extractLink(null), null);
});

test('reads videos and photos, dropping tracking', () => {
  assert.deepEqual(parseTikTok(`${VIDEO}?_r=1&_t=abc`), { kind: 'video', id: '7202006587920207146', handle: 'some.user', url: VIDEO });
  assert.equal(parseTikTok('https://www.tiktok.com/@a/photo/123').kind, 'photo');
  assert.equal(parseTikTok('https://m.tiktok.com/v/123.html').id, '123');
});

test('reads the song name from a sound link', () => {
  const sound = parseTikTok('https://www.tiktok.com/music/Heat-Waves-Slowed-6993400');
  assert.equal(sound.name, 'Heat Waves Slowed');
  assert.equal(sound.id, '6993400');
  assert.doesNotThrow(() => parseTikTok('https://www.tiktok.com/music/%E0%A4%A-123'));
});

test('rejects lookalike and unusable links', () => {
  for (const link of [
    'https://tiktok.com.evil.example/@a/video/1', 'https://evil.example/?u=https://vm.tiktok.com/abc',
    'https://user@evil.example/@a/video/1', 'javascript:alert(1)', 'https://www.tiktok.com/?_r=1', 'https://vm.tiktok.com/', '',
  ]) assert.equal(parseTikTok(link), null, link);
});

test('follows a short link and stops at the video', async () => {
  const visited = [];
  const found = await resolveShortLink('https://vm.tiktok.com/ZMabc/', async (url) => {
    visited.push(url);
    return redirectTo(`${VIDEO}?_t=secret`);
  });
  assert.equal(found.url, VIDEO);
  assert.deepEqual(visited, ['https://vm.tiktok.com/ZMabc/']);
});

test('never follows a redirect away from TikTok, or loops forever', async () => {
  let calls = 0;
  const away = await resolveShortLink('https://vm.tiktok.com/a/', async () => { calls += 1; return redirectTo('http://169.254.169.254/'); });
  assert.equal(away, null);
  assert.equal(calls, 1);
  assert.equal(await resolveShortLink('https://vm.tiktok.com/a/', async () => redirectTo('https://vm.tiktok.com/a/')), null);
  assert.equal(await resolveShortLink('https://vm.tiktok.com/a/', async () => redirectTo()), null);
});

test('only blames the video when TikTok says it is missing', () => {
  assert.match(playerProblem(1001), /private or deleted/);
  assert.match(playerProblem(2005), /Try again later/); // too many requests
  assert.equal(playerProblem(3002), null);
});

test('the endpoint refuses anything that is not TikTok', async () => {
  const response = await GET(new Request('http://localhost/api/resolve?url=http://localhost:22/'));
  assert.equal(response.status, 400);
});
