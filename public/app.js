import { extractLink, parseTikTok, playerUrl } from './lib/links.js';
import { VERSIONS, buildQuery, detectVersion, findTracks, searchLinks } from './lib/search.js';
import { createStore } from './lib/store.js';

const $ = (selector) => document.querySelector(selector);
const store = createStore(localStorage);
const audio = new Audio();
const TIKTOK = 'https://www.tiktok.com';
const PLAYING = 1;
const AUTOPLAY_BLOCKED = 3002;
let slowPlayer;
let openKey = null;
let search = null;

/** Small DOM helper. Text always goes in as text, never as HTML. */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const nameOf = (sound) => sound.name || (sound.handle ? `Sound from @${sound.handle}` : 'Unnamed sound');

// Library

function showLibrary() {
  $('#sounds').replaceChildren(...store.all().map((sound) => {
    const link = el('a', { className: 'spine', href: `#${sound.key}` },
      el('span', { className: 'stretch', textContent: nameOf(sound) }),
      el('span', { className: 'about' },
        el('span', { textContent: sound.handle && sound.name ? `@${sound.handle}` : '' }),
        el('span', { textContent: VERSIONS[sound.version]?.label ?? '' })));
    link.dataset.version = sound.version;
    return el('li', {}, link);
  }));
  $('#empty').hidden = store.all().length > 0;
}

/** Save whatever was shared or pasted. Returns the saved sound, or null after showing why not. */
function save(text) {
  const link = parseTikTok(extractLink(text) ?? '');
  $('#add-error').textContent = link ? '' : 'That isn’t a TikTok video or sound link. In TikTok, tap Share, then Copy link.';
  if (!link) return null;
  try {
    const { sound, isNew } = store.add(link, detectVersion(link.name ?? ''));
    toast(isNew ? 'Saved' : 'Already saved, moved to the top');
    navigator.storage?.persist?.();
    return sound;
  } catch {
    $('#add-error').textContent = 'This phone’s storage for the app is full. Remove a sound, then try again.';
    return null;
  }
}

$('#add').addEventListener('submit', (event) => {
  event.preventDefault();
  const sound = save($('#link').value);
  if (!sound) return;
  $('#link').value = '';
  location.hash = sound.key;
});

// One sound

function showSound(sound) {
  search?.abort();
  $('#results').replaceChildren();
  $('#name').value = sound.name;
  $('#versions').replaceChildren(...Object.entries(VERSIONS).map(([value, { label }]) =>
    el('label', {},
      el('input', { type: 'radio', name: 'version', value, checked: value === sound.version }),
      el('span', { textContent: label }))));
  showTitle(sound);
  showPlayer(sound);
}

function showTitle(sound) {
  $('#sound-title .stretch').textContent = nameOf(sound);
  $('#sound-title').dataset.version = sound.version;
  document.title = `${nameOf(sound)} - That Edit`;
}

function showPlayer(sound) {
  const openLink = () => el('a', { className: 'button', href: sound.url, target: '_blank', rel: 'noopener', textContent: 'Open in TikTok' });
  if (sound.kind === 'short') {
    $('#player').replaceChildren(el('p', { textContent: 'Getting the video from TikTok…' }), openLink());
    resolveShort(sound);
  } else if (sound.kind === 'sound') {
    $('#player').replaceChildren(el('p', { textContent: 'TikTok only plays sound pages in its own app.' }), openLink());
  } else {
    $('#player').replaceChildren(
      el('p', { textContent: 'Loading TikTok’s player…' }),
      el('iframe', { src: playerUrl(sound.id), title: 'TikTok player', allow: 'autoplay; encrypted-media; fullscreen' }),
      openLink(),
    );
    clearTimeout(slowPlayer);
    slowPlayer = setTimeout(() => playerStatus('TikTok’s player isn’t answering yet. You can open the video in TikTok instead.'), 10000);
  }
}

function playerStatus(text) {
  const status = $('#player iframe') && $('#player p');
  if (!status) return;
  status.textContent = text;
  status.hidden = !text;
}

// TikTok's player reports back through messages.
addEventListener('message', ({ origin, source, data }) => {
  if (origin !== TIKTOK || source !== $('#player iframe')?.contentWindow || !data?.['x-tiktok-player']) return;
  if (data.type === 'onPlayerReady') {
    clearTimeout(slowPlayer);
    playerStatus('');
  } else if (data.type === 'onPlayerError' && data.value?.errorCode !== AUTOPLAY_BLOCKED) {
    clearTimeout(slowPlayer);
    playerStatus('TikTok can’t play this video here. It may be private or deleted.');
  } else if (data.type === 'onStateChange' && data.value === PLAYING) {
    stopPreview();
  }
});

async function resolveShort(sound) {
  let message = 'Can’t reach TikTok. The link is saved, so open it again when you’re back online.';
  try {
    const response = await fetch(`/api/resolve?${new URLSearchParams({ url: sound.url })}`);
    if (response.ok) {
      const resolved = store.resolve(sound.key, await response.json());
      if (!resolved) return; // removed while we waited
      if (openKey !== sound.key) return showLibrary();
      openKey = resolved.key;
      history.replaceState(null, '', `#${resolved.key}`);
      showTitle(resolved);
      return showPlayer(resolved);
    }
    if (response.status === 404) message = 'TikTok couldn’t find this video. It may be private or deleted.';
  } catch {
    // Offline: keep the default message.
  }
  if (openKey === sound.key) $('#player p').textContent = message;
}

$('#find').addEventListener('input', (event) => {
  const changes = event.target.name === 'version' ? { version: event.target.value } : { name: event.target.value.trim() };
  // Typing "sped up" picks that edit, until you choose one yourself.
  if ('name' in changes && store.get(openKey).version === 'other') {
    changes.version = detectVersion(changes.name);
    $(`#versions [value="${changes.version}"]`).checked = true;
  }
  showTitle(store.update(openKey, changes));
});

$('#find').addEventListener('submit', async (event) => {
  event.preventDefault();
  const { name, version } = store.get(openKey);
  const results = $('#results');
  if (!name) {
    results.replaceChildren(el('p', { className: 'error', textContent: 'Type the song name first.' }));
    $('#name').focus();
    return;
  }
  document.activeElement?.blur(); // puts the keyboard away
  search?.abort();
  search = new AbortController();
  const { signal } = search;
  const elsewhere = [
    el('h2', { textContent: 'Search everywhere' }),
    el('p', { className: 'hint', textContent: `Looks for “${buildQuery(name, version)}”. Fan edits are often only on YouTube or SoundCloud.` }),
    el('div', { className: 'actions' }, ...searchLinks(buildQuery(name, version)).map(outLink)),
  ];
  results.replaceChildren(el('p', { textContent: 'Looking for official releases…' }), ...elsewhere);
  results.scrollIntoView({ block: 'start' });
  let official;
  try {
    const tracks = await findTracks(name, version, AbortSignal.any([signal, AbortSignal.timeout(10000)]));
    official = showTracks(tracks, version);
  } catch {
    official = [el('p', { textContent: 'Couldn’t load official releases. The searches below still work.' })];
  }
  if (!signal.aborted) results.replaceChildren(...official, ...elsewhere);
});

const outLink = ({ name, url }) => el('a', { className: 'button', href: url, target: '_blank', rel: 'noopener', textContent: name });

function showTracks(tracks, version) {
  if (!tracks.length) return [el('p', { textContent: 'No official release found.' })];
  const matches = tracks.filter((track) => track.isMatch);
  const label = VERSIONS[version].label.toLowerCase();
  const heading = matches.length ? `Official ${label} releases` : 'Closest official releases';
  const hint = matches.length || version === 'other'
    ? 'Play a preview to check it’s the one you heard.'
    : `None of these are marked ${label}, so this edit may be fan-made.`;
  return [
    el('h2', { textContent: heading }),
    el('p', { className: 'hint', textContent: hint }),
    el('ul', { className: 'tracks' }, ...(matches.length ? matches : tracks).map(showTrack)),
  ];
}

function showTrack(track) {
  const actions = el('div', { className: 'actions' });
  if (track.preview) {
    const play = el('button', { className: 'button', type: 'button', textContent: 'Play preview' });
    play.addEventListener('click', () => togglePreview(play, track.preview));
    actions.append(play);
  }
  actions.append(outLink(searchLinks(`${track.title} ${track.artist}`)[0]));
  if (track.apple) actions.append(outLink({ name: 'Apple Music', url: track.apple }));
  return el('li', {}, el('strong', { textContent: track.title }), el('span', { textContent: track.artist }), actions);
}

let playing = null;
function stopPreview() {
  audio.pause();
  if (playing) playing.textContent = 'Play preview';
  playing = null;
}
function togglePreview(button, url) {
  const wasPlaying = playing === button;
  stopPreview();
  if (wasPlaying) return;
  playing = button;
  button.textContent = 'Stop preview';
  $('#player iframe')?.contentWindow.postMessage({ type: 'pause', 'x-tiktok-player': true }, TIKTOK);
  audio.src = url;
  audio.play().catch((error) => {
    if (error.name === 'AbortError' || playing !== button) return;
    stopPreview();
    button.textContent = 'Preview unavailable';
  });
}
audio.addEventListener('ended', stopPreview);

$('#remove').addEventListener('click', () => {
  const undo = store.remove(openKey);
  location.hash = '';
  toast('Removed', () => {
    undo();
    showLibrary();
  });
});

// Message at the bottom of the screen

let toastTimer;
function toast(text, undo) {
  const box = $('#toast');
  const button = box.querySelector('button');
  clearTimeout(toastTimer);
  box.querySelector('span').textContent = text;
  button.hidden = !undo;
  button.onclick = () => {
    box.hidden = true;
    undo?.();
  };
  box.hidden = false;
  toastTimer = setTimeout(() => { box.hidden = true; }, undo ? 7000 : 2500);
}

// Moving between the two screens, so the phone's Back button works

function route(event) {
  const sound = store.get(decodeURIComponent(location.hash.slice(1)));
  stopPreview();
  openKey = sound?.key ?? null;
  $('#library').hidden = Boolean(sound);
  $('#sound').hidden = !sound;
  if (sound) {
    showSound(sound);
  } else {
    search?.abort();
    clearTimeout(slowPlayer);
    $('#player').replaceChildren(); // stops the TikTok player
    document.title = 'That Edit';
    showLibrary();
  }
  scrollTo(0, 0);
  if (event) $(sound ? '#sound-title' : '#library h1').focus({ preventScroll: true });
}
addEventListener('hashchange', route);

// Arriving from the phone's share menu

const params = new URLSearchParams(location.search);
const shared = ['share_url', 'share_text', 'share_title'].map((key) => params.get(key)).filter(Boolean).join(' ');
if (shared) {
  history.replaceState(null, '', '/');
  const sound = save(shared);
  if (sound) history.pushState(null, '', `#${sound.key}`);
}
route();

// Installing, which is what adds the app to the share menu

let installPrompt;
addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  $('#install').hidden = false;
});
$('#install').addEventListener('click', () => {
  installPrompt?.prompt();
  $('#install').hidden = true;
});

navigator.serviceWorker?.register('/sw.js');
