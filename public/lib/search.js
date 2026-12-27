// Works out which edit someone means, and where to look for it.

export const VERSIONS = {
  sped: { label: 'Sped up', term: 'sped up', match: /\b(sped|speed|spee?d)[\s-]*up\b|\bnightcore\b/i },
  slowed: { label: 'Slowed', term: 'slowed', match: /\bslow(ed)?([\s-]*down)?\b|\breverb\b/i },
  mashup: { label: 'Mashup', term: 'mashup', match: /\bmash[\s-]*up\b/i },
  remix: { label: 'Remix', term: 'remix', match: /\bremix(ed)?\b|\bbootleg\b/i },
  other: { label: 'Not sure', term: '', match: null },
};

export function detectVersion(text) {
  for (const [key, version] of Object.entries(VERSIONS)) {
    if (version.match?.test(text)) return key;
  }
  return 'other';
}

/** "heat waves" + slowed becomes "heat waves slowed", without doubling up. */
export function buildQuery(name, version) {
  const clean = String(name ?? '').replace(/\s+/g, ' ').trim();
  const { term, match } = VERSIONS[version] ?? VERSIONS.other;
  return !term || match.test(clean) ? clean : `${clean} ${term}`.trim();
}

export function searchLinks(query) {
  const q = encodeURIComponent(query);
  return [
    { name: 'Spotify', url: `https://open.spotify.com/search/${q}` },
    { name: 'YouTube', url: `https://www.youtube.com/results?search_query=${q}` },
    { name: 'SoundCloud', url: `https://soundcloud.com/search?q=${q}` },
  ];
}

/** Put tracks that are the right kind of edit first, keeping Apple's order otherwise. */
export function rankTracks(results, version) {
  const seen = new Set(); // the same track is often on several albums
  return (results ?? [])
    .filter((track) => {
      const id = `${track.trackName}|${track.artistName}`.toLowerCase();
      if (!track.trackName || !track.artistName || seen.has(id)) return false;
      return seen.add(id);
    })
    .map((track) => {
      const found = detectVersion(`${track.trackName} ${track.collectionName ?? ''}`);
      return {
        title: track.trackName,
        artist: track.artistName,
        preview: track.previewUrl ?? null,
        apple: track.trackViewUrl ?? null,
        version: found,
        isMatch: version !== 'other' && found === version,
      };
    })
    .sort((a, b) => Number(b.isMatch) - Number(a.isMatch));
}

export async function findTracks(name, version, signal) {
  const params = new URLSearchParams({ term: buildQuery(name, version), media: 'music', entity: 'song', limit: '15' });
  const response = await fetch(`https://itunes.apple.com/search?${params}`, { signal });
  if (!response.ok) throw new Error(`Search failed with ${response.status}`);
  return rankTracks((await response.json()).results, version).slice(0, 6);
}
