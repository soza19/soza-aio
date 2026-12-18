import { DiscordSDK } from '@discord/embedded-app-sdk';

const $app = document.getElementById('app');
const ICON = {
  home: '<path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  heart: '<path d="M12 21s-8-5.3-8-11a5 5 0 0 1 8-3.9A5 5 0 0 1 20 10c0 5.7-8 11-8 11z"/>',
  hist: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  lib: '<path d="M4 4v16M9 4v16"/><path d="M14 5l5 15"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  loop: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  shuffle: '<path d="M16 3h5v5"/><path d="M4 20L21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v4"/>',
  plus: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  vol: '<path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  next: '<path d="M5 4l10 8-10 8z"/><path d="M19 5v14"/>',
  more: '<path d="M18 6L6 18M6 6l12 12"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'
};
const svg = (name, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24">${ICON[name]}</svg>`;
const PLAY = '<svg class="fill" viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>';
const PAUSE = '<svg class="fill" viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
const STOP = '<svg class="fill" viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>';
const HEART_FILL = '<svg class="fill" viewBox="0 0 24 24"><path d="M12 21s-8-5.3-8-11a5 5 0 0 1 8-3.9A5 5 0 0 1 20 10c0 5.7-8 11-8 11z"/></svg>';

const VERSION = '2026-12-18.3'; // naik setiap ada perubahan, untuk memastikan deploy terbaru sudah terpakai
const S = {
  token: null, guildId: null, snap: null, me: null, tab: 'home',
  data: { liked: [], history: [], playlists: [] }, recs: [], feed: [],
  query: '', results: null, searching: false, openPlaylist: null,
  volOpen: false, lastSnapAt: 0, sheet: null
};

const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'style') n.style.cssText = v;
    else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : document.createTextNode(kid));
  return n;
};
const fmt = (ms) => {
  if (!ms || ms < 0) return '0:00';
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};
const ago = (t) => {
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  return m < 1 ? 'now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};
const songs = (n) => `${n} song${n === 1 ? '' : 's'}`;
const bg = (url) => (url ? `background-image:url("${url}")` : '');

let toastTimer;
function toast(text) {
  document.querySelector('.toast')?.remove();
  const t = el('div', { class: 'toast' }, text);
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 6000);
}

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${S.token}`, 'X-Guild-Id': S.guildId || '' },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data;
}
const safe = async (fn) => { try { return await fn(); } catch (e) { toast(e.message); return null; } };

const isLiked = (uri) => S.data.liked.some((t) => t.uri === uri);
const cur = () => S.snap?.current;
const canControl = () => S.snap?.canControl && S.snap?.nodeOnline;

/* ---------- aksi ---------- */
async function control(action, value) {
  const snap = await safe(() => api('/control', { method: 'POST', body: { action, value } }));
  if (snap) { S.snap = snap; S.lastSnapAt = Date.now(); renderDock(); renderTop(); if (S.tab === 'home' && !S.results) renderMain(); }
}
async function playTracks(tracks, playNow) {
  const res = await safe(() => api('/play', { method: 'POST', body: { uris: tracks.map((t) => t.uri), playNow } }));
  if (res) { S.snap = res.state; S.lastSnapAt = Date.now(); toast(res.added > 1 ? `Added ${res.added} songs` : (playNow ? 'Playing now' : 'Added to queue')); renderAll(); }
}
async function toggleLike(track) {
  const res = await safe(() => api('/like', { method: 'POST', body: { track } }));
  if (!res) return;
  if (res.liked) S.data.liked.unshift(track); else S.data.liked = S.data.liked.filter((t) => t.uri !== track.uri);
  renderDock(); renderMain();
}
async function loadMe() {
  const d = await safe(() => api('/me'));
  if (d) S.data = d;
}

/* ---------- potongan layar ---------- */
function trackRow(t, { index, now, queue } = {}) {
  const liked = isLiked(t.uri);
  return el('div', { class: `item${now ? ' now' : ''}` },
    el('button', { class: 'art', style: bg(t.artwork), onclick: () => playTracks([t], !queue), 'aria-label': 'Play' }),
    el('div', { class: 'meta' }, el('b', {}, t.title || 'Unknown'), el('span', {}, [t.author, queue && t.requester ? `· ${t.requester}` : ''].filter(Boolean).join(' '))),
    el('span', { class: 'dur' }, t.length ? fmt(t.length) : ''),
    queue
      ? el('button', { class: 'sm', 'aria-label': 'Remove', onclick: () => control('remove', index), html: svg('more') })
      : [
        el('button', { class: `sm${liked ? ' on' : ''}`, 'aria-label': 'Like', onclick: () => toggleLike(t), html: liked ? HEART_FILL : svg('heart') }),
        el('button', { class: 'sm', 'aria-label': 'Add to queue', onclick: () => playTracks([t], false), html: svg('plus') }),
        el('button', { class: 'sm', 'aria-label': 'Add to playlist', onclick: () => openPlaylistPicker(t), html: svg('lib') })
      ]
  );
}
const listOf = (tracks, opts) => el('div', { class: 'list' }, tracks.map((t, i) => trackRow(t, { ...opts, index: i })));
const empty = (title, text) => el('div', { class: 'empty' }, el('b', {}, title), text);

function renderTop() {
  const box = document.getElementById('toprow');
  if (!box) return;
  const sn = S.snap;
  const listeners = sn?.listeners || [];
  const pill = el('button', { class: 'pill', onclick: () => openListeners() },
    el('div', { class: 'avs' }, listeners.slice(0, 3).map((m) => el('img', { src: m.avatar, alt: '' }))),
    el('div', { class: 't' },
      el('b', {}, el('i', { class: `dot${sn?.nodeOnline ? '' : ' off'}` }), sn?.connected ? `${listeners.length} listening` : (sn?.nodeOnline ? 'Not playing' : 'Music server offline')),
      el('span', {}, sn?.channelName ? `#${sn.channelName}` : 'Join a voice channel and add a song')));
  const loopOn = sn && sn.loop !== 'none';
  const row = el('div', { class: 'row' }, pill,
    el('button', { class: `ibtn${loopOn ? ' on' : ''}${canControl() ? '' : ' dis'}`, 'aria-label': 'Loop', title: `Loop: ${sn?.loop || 'none'}`, onclick: () => control('loop', sn.loop === 'none' ? 'queue' : sn.loop === 'queue' ? 'track' : 'none'), html: svg('loop') + (sn?.loop === 'track' ? '<small style="position:absolute;font-size:9px">1</small>' : '') }),
    el('button', { class: `ibtn${canControl() ? '' : ' dis'}`, 'aria-label': 'Shuffle', onclick: () => control('shuffle'), html: svg('shuffle') }),
    el('button', { class: 'ibtn', 'aria-label': 'Lyrics', onclick: openLyrics, html: svg('mic') }),
    el('button', { class: `ibtn stop${sn?.connected && canControl() ? '' : ' dis'}`, 'aria-label': 'Stop', onclick: () => control('stop'), html: STOP }));
  box.replaceChildren(row);
}

let searchTimer;
function onSearchInput(e) {
  S.query = e.target.value;
  clearTimeout(searchTimer);
  if (!S.query.trim()) { S.results = null; renderMain(); return; }
  searchTimer = setTimeout(async () => {
    S.searching = true; renderMain();
    const r = await safe(() => api(`/search?q=${encodeURIComponent(S.query.trim())}`));
    S.searching = false;
    S.results = r ? r.tracks : [];
    renderMain();
  }, 450);
}

function renderMain() {
  const box = document.getElementById('main');
  if (!box) return;
  const top = box.scrollTop;
  const sn = S.snap;
  const out = [];
  if (sn && !sn.nodeOnline) out.push(el('div', { class: 'warn' }, 'The music server (Lavalink) is offline right now. Playback will work again when it reconnects.'));
  if (sn && !sn.inVoice) out.push(el('div', { class: 'warn' }, 'Join a voice channel to control the music.'));
  else if (sn && sn.connected && !sn.canControl) out.push(el('div', { class: 'warn' }, 'You are not in the bot’s voice channel, so you can only watch.'));

  if (S.query.trim()) {
    out.push(el('h2', {}, 'Results'));
    if (S.searching) out.push(empty('Searching…', ''));
    else if (!S.results?.length) out.push(empty('No results', 'Try different words or add the artist name.'));
    else out.push(listOf(S.results));
  } else if (S.tab === 'home') {
    out.push(el('h2', {}, 'Recommended for you', el('small', {}, S.recs.length ? `${S.recs.length} tracks` : '')));
    if (!S.recs.length) out.push(empty('Nothing here yet', 'Songs played in this server will show up here.'));
    else out.push(el('div', { class: 'carousel' }, S.recs.map((t) => el('button', { class: 'card', onclick: () => playTracks([t], false) },
      el('div', { class: 'art', style: bg(t.artwork) }, el('i', { html: PLAY.replace('class="fill"', 'class="fill" style="width:16px;height:16px"') })),
      el('b', {}, t.title), el('span', {}, t.author), el('span', {}, 'Popular in this server')))));
    out.push(el('h2', {}, 'Up next', el('small', {}, sn?.queueLength ? `${sn.queueLength} tracks` : '')));
    if (!sn?.queue?.length) out.push(empty('Your queue is empty', 'Search for a song or pick one from your recommendations.'));
    else {
      out.push(listOf(sn.queue, { queue: true }));
      if (canControl()) out.push(el('div', { class: 'btns' }, el('button', { class: 'btn', onclick: () => control('clear') }, 'Clear queue')));
    }
  } else if (S.tab === 'liked') {
    out.push(el('h2', {}, 'Liked Songs', el('small', {}, songs(S.data.liked.length))));
    out.push(el('div', { class: 'btns' },
      el('button', { class: 'btn pri', onclick: () => S.data.liked.length && playTracks(shuffled(S.data.liked), false) }, 'Play'),
      el('button', { class: 'btn', onclick: () => S.data.liked.length && playTracks(S.data.liked, false) }, 'Add all to queue')));
    out.push(S.data.liked.length ? listOf(S.data.liked) : empty('No liked songs', 'Tap the heart on a song you love and it lands here.'));
  } else if (S.tab === 'history') {
    out.push(el('h2', {}, 'History'));
    out.push(el('p', { class: 'sub' }, 'Play it again, queue it, or save it before you forget what it was.'));
    out.push(S.data.history.length ? listOf(S.data.history) : empty('Nothing here yet', 'Songs you play show up in this list.'));
  } else if (S.tab === 'library') {
    if (S.openPlaylist) {
      const pl = S.data.playlists.find((p) => p.id === S.openPlaylist);
      if (!pl) S.openPlaylist = null;
      else {
        out.push(el('button', { class: 'btn', onclick: () => { S.openPlaylist = null; renderMain(); } }, '← Back'));
        out.push(el('h2', {}, pl.name, el('small', {}, songs(pl.count))));
        out.push(el('div', { class: 'btns' },
          el('button', { class: 'btn pri', onclick: () => pl.tracks.length && playTracks(pl.tracks, false) }, 'Play'),
          el('button', { class: 'btn', onclick: () => deletePlaylist(pl) }, 'Delete')));
        out.push(pl.tracks.length ? listOf(pl.tracks) : empty('Empty playlist', 'Use the library icon on any song to add it here.'));
      }
    }
    if (!S.openPlaylist) {
      out.push(el('div', { class: 'row', style: 'justify-content:space-between' }, el('h2', {}, 'Library'), el('button', { class: 'btn', onclick: newPlaylist }, '+ New playlist')));
      out.push(el('button', { class: 'pl', onclick: () => { S.tab = 'liked'; renderAll(); } }, el('div', { class: 'art', html: HEART_FILL }), el('div', {}, el('b', {}, 'Liked songs'), el('span', {}, songs(S.data.liked.length)))));
      out.push(el('h2', {}, 'Playlists'));
      if (!S.data.playlists.length) out.push(empty('No playlists yet', 'Make one, then save songs to it with the library icon on any song.'));
      for (const p of S.data.playlists) out.push(el('button', { class: 'pl', onclick: () => { S.openPlaylist = p.id; renderMain(); } },
        el('div', { class: 'art', style: bg(p.artwork) }), el('div', {}, el('b', {}, p.name), el('span', {}, songs(p.count)))));
      out.push(el('div', { class: 'feed' }, el('h3', {}, 'Activity'),
        !S.feed.length ? el('div', { class: 'f' }, 'Nothing yet.') : S.feed.slice(0, 12).map((f) => el('div', { class: 'f' },
          el('img', { src: f.avatar, alt: '' }), el('div', {}, el('b', {}, f.username), ' ', describeFeed(f), el('time', {}, ago(f.at)))))));
    }
  } else if (S.tab === 'you') {
    const me = S.snap?.me;
    out.push(el('h2', {}, 'You'));
    out.push(el('p', { class: 'sub' }, `Activity version ${VERSION}`));
    out.push(el('div', { class: 'me' }, el('img', { src: me?.avatar, alt: '' }), el('div', {}, el('b', {}, me?.name || ''), el('div', { class: 'sub', style: 'color:var(--dim)' }, S.snap?.channelName ? `Connected to #${S.snap.channelName}` : 'Not connected'))));
    out.push(el('div', { class: 'list', style: 'margin-top:12px' },
      el('div', { class: 'item' }, el('div', { class: 'meta' }, el('b', {}, 'Liked songs'), el('span', {}, `${S.data.liked.length}`))),
      el('div', { class: 'item' }, el('div', { class: 'meta' }, el('b', {}, 'Playlists'), el('span', {}, `${S.data.playlists.length}`))),
      el('div', { class: 'item' }, el('div', { class: 'meta' }, el('b', {}, 'History'), el('span', {}, songs(S.data.history.length))))));
  }
  box.replaceChildren(...out);
  box.scrollTop = top;
}
const describeFeed = (f) => ({ queue: `added ${f.title || 'a song'} to the queue`, pause: 'paused the music', resume: 'resumed the music', skip: 'skipped a song', stop: 'stopped the music', shuffle: 'shuffled the queue', loop: 'changed loop mode', volume: 'changed the volume', clear: 'cleared the queue', remove: 'removed a song' }[f.action] || f.action);
const shuffled = (list) => [...list].sort(() => Math.random() - 0.5);

function renderDock() {
  const box = document.getElementById('dock');
  if (!box) return;
  const sn = S.snap, c = cur();
  const liked = c && isLiked(c.uri);
  const np = el('div', { class: 'np' },
    el('div', { class: 'r1' },
      el('div', { class: 'art', style: bg(c?.artwork), html: c?.artwork ? '' : '<svg class="fill" viewBox="0 0 24 24" style="width:26px;height:26px;color:var(--dim)"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3" fill="#0a0e14"/></svg>' }),
      el('div', { class: 'meta' }, el('b', {}, c ? c.title : 'No track playing'), el('span', {}, c ? c.author : 'Add a song to get started')),
      el('button', { class: `sm${liked ? ' on' : ''}`, 'aria-label': 'Like', onclick: () => (c ? toggleLike(c) : toast('Nothing is playing yet.')), html: liked ? HEART_FILL : svg('heart') }),
      el('button', { class: 'sm', 'aria-label': 'Add to playlist', onclick: () => (c ? openPlaylistPicker(c) : toast('Nothing is playing yet. Use the + on a song to queue it.')), html: svg('plus') }),
      el('button', { class: `sm${S.volOpen ? ' on' : ''}`, 'aria-label': 'Volume', onclick: () => { S.volOpen = !S.volOpen; renderDock(); }, html: svg('vol') }),
      el('button', { class: `play${canControl() && c ? '' : ' dis'}`, 'aria-label': 'Play/Pause', onclick: () => control(sn.paused ? 'resume' : 'pause'), html: sn?.paused || !c ? PLAY : PAUSE }),
      el('button', { class: `sm${canControl() && c ? '' : ' dis'}`, 'aria-label': 'Skip', onclick: () => control('skip'), html: svg('next') })));
  if (S.volOpen) np.append(el('div', { class: 'vol' }, el('span', { html: svg('vol') }),
    el('input', { type: 'range', min: 0, max: 100, value: sn?.volume ?? 100, onchange: (e) => control('volume', Number(e.target.value)) }),
    el('span', { id: 'volv' }, `${sn?.volume ?? 100}%`)));
  if (c && c.length) np.append(el('div', { class: 'bar' }, el('span', { id: 'pos' }, '0:00'),
    el('input', { id: 'seek', type: 'range', min: 0, max: c.length, value: 0, step: 1000, onchange: (e) => canControl() && control('seek', Number(e.target.value)) }),
    el('span', {}, fmt(c.length))));
  const nav = el('div', { class: 'nav' }, [['home', 'Home', svg('home')], ['liked', 'Liked', svg('heart')], ['history', 'History', svg('hist')], ['library', 'Library', svg('lib')], ['you', 'You', S.snap?.me ? `<img src="${S.snap.me.avatar}" alt="">` : svg('home')]]
    .map(([id, label, icon]) => el('button', { class: S.tab === id ? 'on' : '', onclick: () => { S.tab = id; S.query = ''; S.results = null; S.openPlaylist = null; document.getElementById('q') && (document.getElementById('q').value = ''); if (id === 'library' || id === 'home') loadExtras(); if (id === 'liked' || id === 'history' || id === 'you') loadMe().then(renderMain); renderAll(); } }, el('span', { html: icon }), label)));
  box.replaceChildren(np, nav);
  tickProgress();
}

function tickProgress() {
  const c = cur(), sn = S.snap;
  const seek = document.getElementById('seek'), pos = document.getElementById('pos');
  if (!c || !seek) return;
  if (document.activeElement === seek) return;
  const p = Math.min(c.length, sn.position + (sn.paused ? 0 : Date.now() - S.lastSnapAt));
  seek.value = p;
  if (pos) pos.textContent = fmt(p);
}

/* ---------- sheet / modal ---------- */
function openSheet(content) {
  closeSheet();
  const bgEl = el('div', { class: 'sheet-bg', id: 'sheet', onclick: (e) => e.target === bgEl && closeSheet() }, el('div', { class: 'sheet' }, content));
  document.body.append(bgEl);
  S.sheet = bgEl;
}
function closeSheet() { document.getElementById('sheet')?.remove(); S.sheet = null; S.lyricsOpen = false; }

function copyText(text) {
  const done = () => toast('Copied');
  try { navigator.clipboard.writeText(text).then(done, () => toast(text)); } catch { toast(text); }
}
function closePopover() { document.getElementById('pop')?.remove(); document.getElementById('pop-bg')?.remove(); S.popOpen = false; }
function openListeners() {
  if (S.popOpen) return closePopover();
  S.popOpen = true;
  document.body.append(el('div', { id: 'pop-bg', class: 'pop-bg', onclick: closePopover }), el('div', { id: 'pop', class: 'pop' }));
  renderPopover();
}
function renderPopover() {
  const box = document.getElementById('pop');
  if (!box) return;
  const sn = S.snap || {}, info = sn.info || {}, l = sn.listeners || [];
  const row = (label, value, copy) => el('div', { class: 'prow' }, el('span', {}, label), el('b', {}, value, copy ? el('button', { class: 'cp', 'aria-label': 'Copy', onclick: () => copyText(String(value)), html: svg('copy') }) : null));
  const ping = info.ping != null ? `${info.ping} ms` : '';
  const anchor = document.getElementById('toprow');
  if (anchor) box.style.top = `${anchor.getBoundingClientRect().bottom + 6}px`;
  box.replaceChildren(
    el('div', { class: 'phead' }, el('span', {}, el('i', { class: `dot${sn.nodeOnline ? '' : ' off'}` }), sn.nodeOnline ? (sn.connected ? 'Connected' : 'Ready') : 'Offline'), el('b', { class: 'ok' }, ping)),
    el('div', { class: 'ptitle' }, `Listening · ${l.length}`),
    ...(l.length ? l.map((m) => el('div', { class: 'pl-row' }, el('img', { src: m.avatar, alt: '' }), m.name)) : [el('div', { class: 'sub', style: 'color:var(--dim);padding:4px 0' }, 'Nobody yet.')]),
    el('div', { class: 'psep' }),
    row('Discord voice region', info.region || '-'),
    row('Shard', String(info.shard ?? '-')),
    row('Audio server', info.node || '-', true),
    row('Server ID', info.guildId || '-', true),
    row('Your ID', sn.me?.id || '-', true),
    el('div', { class: 'ptitle' }, 'Fix audio issues'),
    el('button', { class: `pbtn danger${canControl() && sn.connected ? '' : ' dis'}`, onclick: async () => { closePopover(); await control('recreate'); toast('Player recreated'); } }, el('span', { html: svg('bolt') }), 'Recreate player'));
}

function openPlaylistPicker(track) {
  const list = S.data.playlists;
  openSheet([el('h3', {}, 'Save to playlist'),
    el('button', { class: 'opt', onclick: async () => { const p = await newPlaylist(); if (p) addToPlaylist(p.id, track); } }, '+ New playlist'),
    list.map((p) => el('button', { class: 'opt', onclick: () => addToPlaylist(p.id, track) }, p.name, el('span', { style: 'margin-left:auto;color:var(--dim)' }, `${p.count}`)))]);
}
async function addToPlaylist(id, track) {
  const r = await safe(() => api(`/playlists/${id}/add`, { method: 'POST', body: { track } }));
  closeSheet();
  if (r) { toast(r.added ? 'Saved to playlist' : 'Already in that playlist'); loadMe().then(renderMain); }
}
async function newPlaylist() {
  return new Promise((resolve) => {
    const input = el('input', { type: 'text', placeholder: 'Playlist name', maxlength: 40 });
    openSheet([el('h3', {}, 'New playlist'), input, el('button', { class: 'btn pri', onclick: async () => {
      const name = input.value.trim();
      if (!name) return;
      const r = await safe(() => api('/playlists', { method: 'POST', body: { name } }));
      closeSheet();
      if (r) { await loadMe(); renderMain(); }
      resolve(r);
    } }, 'Create')]);
    input.focus();
  });
}
async function deletePlaylist(pl) {
  await safe(() => api(`/playlists/${pl.id}`, { method: 'DELETE' }));
  S.openPlaylist = null; await loadMe(); renderMain();
}

let lyricsTimer;
async function openLyrics() {
  const c = cur();
  if (!c) return toast('Nothing is playing.');
  const box = el('div', { class: 'lyrics' }, 'Loading lyrics…');
  openSheet([el('h3', {}, `${c.title}`), box]);
  S.lyricsOpen = true;
  const data = await safe(() => api('/lyrics'));
  if (!data || !S.lyricsOpen) return;
  if (data.lines?.length) {
    const lines = data.lines.map((l) => el('div', {}, l.text));
    box.replaceChildren(...lines);
    clearInterval(lyricsTimer);
    lyricsTimer = setInterval(() => {
      if (!S.lyricsOpen) return clearInterval(lyricsTimer);
      const sn = S.snap; if (!sn) return;
      // +700 ms: baris tampil sedikit lebih awal (sama seperti lirik live di embed now playing)
      const p = sn.position + (sn.paused ? 0 : Date.now() - S.lastSnapAt) + 700;
      let idx = -1;
      data.lines.forEach((l, i) => { if (l.time <= p) idx = i; });
      lines.forEach((n, i) => n.classList.toggle('cur', i === idx));
      lines[idx]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 400);
  } else if (data.plain) box.textContent = data.plain;
  else box.textContent = 'No lyrics found for this song.';
}

/* ---------- siklus ---------- */
function renderAll() { renderTop(); renderMain(); renderDock(); }

async function poll() {
  if (document.hidden) return;
  const sn = await api('/state').catch(() => null);
  if (!sn) return;
  const before = JSON.stringify([S.snap?.current?.uri, S.snap?.queueLength, S.snap?.paused, S.snap?.connected, S.snap?.listeners?.length, S.snap?.loop, S.snap?.nodeOnline, S.snap?.canControl, S.snap?.volume]);
  S.snap = sn; S.lastSnapAt = Date.now();
  const after = JSON.stringify([sn.current?.uri, sn.queueLength, sn.paused, sn.connected, sn.listeners?.length, sn.loop, sn.nodeOnline, sn.canControl, sn.volume]);
  if (before !== after) {
    if (S.tab === 'home' && !S.query) renderMain();
    renderTop(); renderDock();
  }
  if (S.popOpen) renderPopover();
}
async function loadExtras() {
  const [r, f] = await Promise.all([api('/recommended').catch(() => null), api('/feed').catch(() => null)]);
  if (r) S.recs = r.tracks;
  if (f) S.feed = f.items;
  renderMain();
}

function fatal(title, text) {
  $app.replaceChildren(el('div', { class: 'fatal' }, el('div', {}, el('b', {}, title), text)));
}

async function boot() {
  let cfg;
  try { cfg = await (await fetch('/api/config')).json(); } catch { return fatal('Cannot reach the server', 'Try closing and reopening the activity.'); }
  if (!cfg.clientId) return fatal('Bot is starting', 'Please try again in a few seconds.');
  const sdk = new DiscordSDK(cfg.clientId);
  try {
    await sdk.ready();
    const { code } = await sdk.commands.authorize({ client_id: cfg.clientId, response_type: 'code', state: '', prompt: 'none', scope: ['identify', 'guilds'] });
    const res = await fetch('/api/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
    const tok = await res.json();
    if (!res.ok) throw new Error(tok.error || 'Login failed');
    S.token = tok.access_token;
    await sdk.commands.authenticate({ access_token: tok.access_token });
  } catch (e) {
    return fatal('Login failed', String(e.message || e));
  }
  S.guildId = sdk.guildId;
  if (!S.guildId) return fatal('Open this in a server', 'Start the activity from a server voice channel.');

  const searchBox = el('div', { class: 'search' }, el('span', { html: svg('search') }),
    el('input', { id: 'q', type: 'search', placeholder: 'Search for music…', autocomplete: 'off', oninput: onSearchInput }));
  $app.replaceChildren(el('div', { class: 'top', id: 'top' }, searchBox, el('div', { id: 'toprow' })), el('div', { class: 'main', id: 'main' }), el('div', { class: 'dock', id: 'dock' }));
  const first = await api('/state').catch((e) => { toast(e.message); return null; });
  if (first) { S.snap = first; S.lastSnapAt = Date.now(); }
  renderAll();
  await Promise.all([loadMe(), loadExtras()]);
  renderAll();
  setInterval(poll, 2500);
  setInterval(tickProgress, 500);
  setInterval(() => { if (!document.hidden && S.tab === 'home') loadExtras(); }, 30000);
}
boot();
