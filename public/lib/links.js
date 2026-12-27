// Understands every shape of TikTok link the share menu hands out.
// Shared by the app and by api/resolve.js.

const SHORT_HOSTS = new Set(['vm.tiktok.com', 'vt.tiktok.com']);
const FULL_HOSTS = new Set(['www.tiktok.com', 'tiktok.com', 'm.tiktok.com']);

/** Pull the first TikTok link out of whatever text was shared or pasted. */
export function extractLink(text) {
  const match = String(text ?? '').match(/(?:https?:\/\/)?(?:[a-z]+\.)?tiktok\.com\/[^\s"'<>]+/i);
  if (!match) return null;
  const link = match[0].replace(/[.,!?)\]]+$/, '');
  return /^https?:/i.test(link) ? link : `https://${link}`;
}

/**
 * Returns one of:
 *   { kind: 'video' | 'photo', id, handle, url }
 *   { kind: 'sound', id, name, url }
 *   { kind: 'short', url }   needs api/resolve.js to find the real link
 *   null                     not a TikTok link we can use
 * Tracking parameters, which can identify who shared a link, are dropped.
 */
export function parseTikTok(link) {
  let url;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase();
  const path = url.pathname;

  if (SHORT_HOSTS.has(host)) {
    const code = path.match(/^\/([\w-]+)\/?$/)?.[1];
    return code ? { kind: 'short', url: `https://${host}/${code}/` } : null;
  }
  if (!FULL_HOSTS.has(host)) return null;

  const post = path.match(/^\/@([\w.-]*)\/(video|photo)\/(\d+)/);
  if (post) {
    const [, handle, kind, id] = post;
    return { kind, id, handle, url: `https://www.tiktok.com/@${handle}/${kind}/${id}` };
  }

  const legacy = path.match(/^\/v\/(\d+)/);
  if (legacy) {
    return { kind: 'video', id: legacy[1], handle: '', url: `https://www.tiktok.com/@/video/${legacy[1]}` };
  }

  const sound = path.match(/^\/music\/(.*?)-?(\d+)\/?$/);
  if (sound) {
    const [, slug, id] = sound;
    return { kind: 'sound', id, name: readSlug(slug), url: `https://www.tiktok.com/music/${slug || 'sound'}-${id}` };
  }

  const short = path.match(/^\/t\/([\w-]+)\/?$/);
  return short ? { kind: 'short', url: `https://www.tiktok.com/t/${short[1]}/` } : null;
}

function readSlug(slug) {
  try {
    return decodeURIComponent(slug).replace(/-+/g, ' ').trim();
  } catch {
    return slug.replace(/-+/g, ' ').trim();
  }
}

export function playerUrl(id) {
  return `https://www.tiktok.com/player/v1/${id}?music_info=1&description=1&loop=1&rel=0`;
}

/** What to say when TikTok's player reports a problem. Null means carry on. */
export function playerProblem(errorCode) {
  if (errorCode === 3002) return null; // autoplay was blocked: tapping play still works
  if (errorCode === 1001) return 'TikTok can’t find this video. It may be private or deleted.';
  return 'TikTok’s player is having trouble. Try again later, or open the video in TikTok.';
}
