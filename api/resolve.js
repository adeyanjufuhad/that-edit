// Turns a short TikTok share link (vm.tiktok.com/...) into the real one.
// Browsers aren't allowed to read that redirect themselves, so this does it.
// It only ever contacts TikTok, reads the redirect address, and stops there.

import { parseTikTok } from '../public/lib/links.js';

const MAX_HOPS = 4;

export async function resolveShortLink(link, fetcher = fetch) {
  let current = parseTikTok(link);
  const signal = AbortSignal.timeout(8000);
  for (let hop = 0; hop < MAX_HOPS && current?.kind === 'short'; hop += 1) {
    const response = await fetcher(current.url, {
      redirect: 'manual',
      signal,
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; that-edit)' },
    });
    await response.body?.cancel();
    const next = response.headers.get('location');
    current = next ? parseTikTok(new URL(next, current.url).href) : null;
  }
  return current && current.kind !== 'short' ? current : null;
}

const json = (body, status, cache = 'no-store') =>
  Response.json(body, { status, headers: { 'cache-control': cache } });

export async function GET(request) {
  const link = new URL(request.url, 'http://localhost').searchParams.get('url') ?? '';
  if (!parseTikTok(link)) return json({ error: 'not-tiktok' }, 400);
  try {
    const found = await resolveShortLink(link);
    return found ? json(found, 200, 'public, s-maxage=86400') : json({ error: 'not-found' }, 404);
  } catch {
    return json({ error: 'tiktok-unreachable' }, 502);
  }
}
