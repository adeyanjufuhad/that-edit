// The library: a list of saved sounds, kept on this device only.

const KEY = 'that-edit:v1';

export function createStore(storage) {
  let sounds = [];
  try {
    const saved = JSON.parse(storage.getItem(KEY) ?? '[]');
    if (Array.isArray(saved)) sounds = saved;
  } catch {
    // Unreadable data: start empty rather than refusing to open.
  }

  const write = (next) => {
    storage.setItem(KEY, JSON.stringify(next)); // throws when full, before memory changes
    sounds = next;
  };
  const get = (key) => sounds.find((sound) => sound.key === key);

  return {
    all: () => sounds,
    get,

    /** Saving something twice moves it to the top and keeps the name you gave it. */
    add(link, version = 'other') {
      const key = keyFor(link);
      const sound = get(key) ?? { ...link, key, name: link.name ?? '', version };
      write([{ ...sound, addedAt: Date.now() }, ...sounds.filter((other) => other.key !== key)]);
      return { sound: get(key), isNew: sound.addedAt === undefined };
    },

    update(key, changes) {
      write(sounds.map((sound) => (sound.key === key ? { ...sound, ...changes } : sound)));
      return get(key);
    },

    /** Swap a short link for the real one once we know it. */
    resolve(key, link) {
      const old = get(key);
      if (!old) return undefined;
      const nextKey = keyFor(link);
      const twin = get(nextKey);
      const merged = {
        ...old,
        ...link,
        key: nextKey,
        name: old.name || twin?.name || link.name || '',
        version: old.version !== 'other' ? old.version : (twin?.version ?? 'other'),
      };
      write(sounds.filter((s) => s.key !== nextKey || s.key === key).map((s) => (s.key === key ? merged : s)));
      return get(nextKey);
    },

    remove(key) {
      const index = sounds.findIndex((sound) => sound.key === key);
      if (index < 0) return () => {};
      const [removed] = sounds.slice(index, index + 1);
      write(sounds.filter((sound) => sound.key !== key));
      return () => {
        if (!get(key)) write(sounds.toSpliced(index, 0, removed));
      };
    },
  };
}

export function keyFor(link) {
  if (link.kind === 'short') return `short-${new URL(link.url).pathname.replace(/\W/g, '')}`;
  return `${link.kind === 'sound' ? 'sound' : 'post'}-${link.id}`;
}
