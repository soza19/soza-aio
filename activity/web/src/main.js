import { DiscordSDK } from '@discord/embedded-app-sdk';
import { createHub, createLudo } from './ludoui.js';
import { t } from './i18n.js';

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
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  qadd: '<path d="M3 6h12M3 12h12M3 18h8"/><path d="M18 14v6M15 17h6"/>',
  prev: '<path d="M19 4L9 12l10 8z"/><path d="M5 5v14"/>',
  rew: '<path d="M11 5L2 12l9 7z"/><path d="M21 5l-9 7 9 7z"/>',
  ffw: '<path d="M13 5l9 7-9 7z"/><path d="M3 5l9 7-9 7z"/>',
  vlow: '<path d="M11 5L6 9H3v6h3l5 4z"/>'
};
// Emoji custom yang sama dengan tombol panel musik di bot
const EMOJI = { vdown: '1559504542037573662', resume: '1559504547079127050', pause: '1559504549394382920', skip: '1559504551608983643', loop: '1559504557917216878', shuffle: '1559504559838339073', stop: '1559504562187145237', lyrics: '1559504556017324112' };
const emo = (name, size = 24) => `<img class="emo" style="width:${size}px;height:${size}px" alt="" src="/api/img?u=${encodeURIComponent(`https://cdn.discordapp.com/emojis/${EMOJI[name]}.png?size=96`)}">`;
// Judul panjang berjalan pelan (marquee) seperti Diva
const titleEl = (text) => el('b', { class: 'mq', 'data-t': text }, el('span', {}, text));
function armMarquee() {
  requestAnimationFrame(() => document.querySelectorAll('.mq').forEach((b) => {
    const sp = b.firstElementChild, t = b.dataset.t || '';
    if (!sp || b.classList.contains('run')) return;
    if (sp.scrollWidth <= b.clientWidth + 2) return;
    const gap = '\u2003\u2003\u2003';
    sp.textContent = (t + gap).repeat(2);
    const half = sp.scrollWidth / 2;
    b.style.setProperty('--dur', `${Math.max(6, half / 38)}s`);
    b.classList.add('run');
  }));
}
const svg = (name, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24">${ICON[name]}</svg>`;
const PLAY = '<svg class="fill" viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>';
const PAUSE = '<svg class="fill" viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
const STOP = '<svg class="fill" viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>';
const HEART_FILL = '<svg class="fill" viewBox="0 0 24 24"><path d="M12 21s-8-5.3-8-11a5 5 0 0 1 8-3.9A5 5 0 0 1 20 10c0 5.7-8 11-8 11z"/></svg>';

const VERSION = '2026-12-21.1'; // naik setiap ada perubahan, untuk memastikan deploy terbaru sudah terpakai
const S = {
  token: null, guildId: null, snap: null, me: null, tab: 'home',
  data: { liked: [], history: [], playlists: [] }, recs: [], feed: [],
  query: '', results: null, searching: false, openPlaylist: null,
  volOpen: false, lastSnapAt: 0, sheet: null, player: null, lyr: null, tints: {}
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
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${S.token}`, 'X-Guild-Id': S.guildId || '', 'X-Instance-Id': S.instanceId || '' },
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
// Pakai posisi lama kalau selisihnya kecil, supaya lirik tidak maju-mundur tiap polling
function setSnap(sn, rtt = 0) {
  if (S.snap?.at && sn?.at && sn.at < S.snap.at) return false; // respons lama (terlambat tiba) tidak boleh menimpa yang lebih baru
  if (rtt && !sn.paused && sn.position) sn.position += Math.round(rtt / 2); // jawaban sudah tua separuh waktu bolak-balik jaringan
  const old = S.snap, was = old && !old.paused && old.current ? curPos() : null;
  S.snap = sn;
  if (was != null && !sn.paused && sn.current?.uri === old.current.uri && Math.abs(sn.position - was) < 700) sn.position = Math.round(was);
  S.lastSnapAt = Date.now();
  return true;
}
async function control(action, value) {
  const t0 = Date.now();
  const snap = await safe(() => api('/control', { method: 'POST', body: { action, value } }));
  if (snap) { setSnap(snap, Date.now() - t0); renderDock(); renderTop(); if (S.player) renderPlayer(); if (S.tab === 'home') renderMain(); }
}
async function playTracks(tracks, playNow) {
  const playing = Boolean(S.snap?.current);
  const res = await safe(() => api('/play', { method: 'POST', body: { uris: tracks.map((t) => t.uri), tracks: tracks.map((t) => ({ uri: t.uri, title: t.title, author: t.author })), playNow } }));
  if (res) { setSnap(res.state); toast(res.added > 1 ? `Added ${res.added} songs` : (playing ? 'Added to queue' : 'Playing now')); renderAll(); }
}
async function toggleLike(track) {
  const res = await safe(() => api('/like', { method: 'POST', body: { track } }));
  if (!res) return;
  if (res.liked) S.data.liked.unshift(track); else S.data.liked = S.data.liked.filter((t) => t.uri !== track.uri);
  renderDock(); renderMain(); if (S.player) renderPlayer();
}
async function loadMe() {
  const d = await safe(() => api('/me'));
  if (!d) return false;
  const k = JSON.stringify(d), changed = k !== S.meSig;
  S.meSig = k; S.data = d;
  return changed; // false = tidak ada yang berubah, tidak perlu gambar ulang (supaya tidak berkedip)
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
    el('button', { class: 'ibtn', 'aria-label': 'Lyrics', onclick: () => openPlayer('lyrics'), html: svg('mic') }),
    el('button', { class: `ibtn stop${sn?.connected && canControl() ? '' : ' dis'}`, 'aria-label': 'Stop', onclick: (e) => openStop(e.currentTarget), html: STOP }));
  box.replaceChildren(row);
}

let searchTimer;
function onSearchInput(e) {
  S.query = e.target.value;
  clearTimeout(searchTimer);
  if (!S.query.trim()) { S.results = null; renderResults(); return; }
  searchTimer = setTimeout(async () => {
    S.searching = true; renderResults();
    const r = await safe(() => api(`/search?q=${encodeURIComponent(S.query.trim())}`));
    S.searching = false;
    S.results = r ? r.tracks : [];
    renderResults();
  }, 450);
}
function resultRow(t) {
  return el('div', { class: 'rrow' },
    el('div', { class: 'art', style: bg(t.artwork) }),
    el('div', { class: 'meta' }, el('b', {}, t.title || 'Unknown'), el('span', {}, [t.author, t.length ? fmt(t.length) : ''].filter(Boolean).join(' · '))),
    el('button', { class: 'rb', 'aria-label': 'Play now', onclick: () => playTracks([t], true), html: PLAY }),
    el('button', { class: 'rb', 'aria-label': 'Add to queue', onclick: () => playTracks([t], false), html: svg('qadd') }),
    el('button', { class: 'rb', 'aria-label': 'Add to playlist', onclick: () => openPlaylistPicker(t), html: svg('plus') }));
}
function renderResults() {
  let box = document.getElementById('results');
  if (!S.query.trim()) { box?.remove(); return; }
  if (!box) { box = el('div', { id: 'results', class: 'results' }); $app.append(box); }
  const sr = document.querySelector('.search')?.getBoundingClientRect();
  const dk = document.getElementById('dock');
  if (sr) box.style.top = `${sr.bottom + 8}px`;
  const dkH = isWide() ? (document.querySelector('.np')?.offsetHeight || 80) + 26 : (dk?.offsetHeight || 150);
  box.style.maxHeight = `${Math.max(160, window.innerHeight - (sr ? sr.bottom + 8 : 120) - dkH - 14)}px`;
  box.replaceChildren(...(S.searching ? [el('div', { class: 'rempty' }, 'Searching…')]
    : !S.results?.length ? [el('div', { class: 'rempty' }, el('b', {}, 'No results'), 'Try different words or add the artist name.')]
      : S.results.map(resultRow)));
}

// Baris kartu yang bisa digeser: tombol < > (desktop), roda mouse, tanpa scrollbar.
function carousel(cards) {
  const track = el('div', { class: 'carousel' }, cards);
  const prev = el('button', { class: 'car-btn prev', 'aria-label': 'Previous', html: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>' });
  const next = el('button', { class: 'car-btn next', 'aria-label': 'Next', html: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>' });
  const wrap = el('div', { class: `carwrap${S.carP ? ' has-prev' : ''}${S.carN === false ? '' : ' has-next'}` }, track, prev, next);
  const upd = () => {
    const max = track.scrollWidth - track.clientWidth;
    S.carX = track.scrollLeft;
    S.carP = track.scrollLeft > 4;
    S.carN = max > 4 && track.scrollLeft < max - 4;
    wrap.classList.toggle('has-prev', S.carP);
    wrap.classList.toggle('has-next', S.carN);
  };
  const go = (dir) => track.scrollBy({ left: dir * Math.max(200, track.clientWidth * 0.8), behavior: 'smooth' });
  prev.onclick = () => go(-1);
  next.onclick = () => go(1);
  track.addEventListener('scroll', upd, { passive: true });
  track.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    const max = track.scrollWidth - track.clientWidth;
    if (max <= 0) return;
    e.preventDefault();
    track.scrollLeft += e.deltaY;
  }, { passive: false });
  requestAnimationFrame(() => { track.scrollLeft = S.carX || 0; upd(); });
  return wrap;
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

  if (S.tab === 'home') {
    out.push(el('h2', {}, 'Recommended for you', el('small', {}, S.recs.length ? `${S.recs.length} tracks` : '')));
    if (!S.recs.length) out.push(empty('Nothing here yet', 'Songs played in this server will show up here.'));
    else out.push(carousel(S.recs.map((t) => el('button', { class: 'card', onclick: () => playTracks([t], true) },
      el('div', { class: 'art', style: bg(t.artwork) }, el('i', { html: PLAY.replace('class="fill"', 'class="fill" style="width:16px;height:16px"') })),
      el('b', {}, t.title), el('span', {}, t.author), el('span', {}, 'Popular in this server')))));
    out.push(el('h2', {}, 'Up next', el('small', {}, sn?.queueLength ? `${sn.queueLength} tracks` : '')));
    if (!sn?.queue?.length) out.push(el('div', { class: 'qempty' }, [1, 2, 3].map(() => el('div', { class: 'sk' }, el('i'), el('div', {}, el('u'), el('u')))), el('div', { class: 'qmsg' }, el('b', {}, 'Your queue is empty'), 'Search for a song or pick one from your recommendations.')));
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
    out.push(el('p', { class: 'sub' }, `Activity version ${VERSION} · server ${S.snap?.v || 'old'}`));
    out.push(el('div', { class: 'me' }, el('img', { src: me?.avatar, alt: '' }), el('div', {}, el('b', {}, me?.name || ''), el('div', { class: 'sub', style: 'color:var(--dim)' }, S.snap?.channelName ? `Connected to #${S.snap.channelName}` : 'Not connected'))));
    out.push(el('div', { class: 'list', style: 'margin-top:12px' },
      el('div', { class: 'item' }, el('div', { class: 'meta' }, el('b', {}, 'Liked songs'), el('span', {}, `${S.data.liked.length}`))),
      el('div', { class: 'item' }, el('div', { class: 'meta' }, el('b', {}, 'Playlists'), el('span', {}, `${S.data.playlists.length}`))),
      el('div', { class: 'item' }, el('div', { class: 'meta' }, el('b', {}, 'History'), el('span', {}, songs(S.data.history.length))))));
  }
  if (!S.enter && box.classList.contains('enter')) box.classList.add('still'); // gambar ulang biasa: jangan putar animasi masuk lagi
  box.replaceChildren(...out);
  box.scrollTop = top;
  const car = box.querySelector('.carousel');
  if (car && S.carX) car.scrollLeft = S.carX;
  if (S.enter) {
    S.enter = false; box.classList.remove('enter', 'still'); void box.offsetWidth; box.classList.add('enter');
    clearTimeout(S.enterT); S.enterT = setTimeout(() => box.classList.remove('enter', 'still'), 900);
  }
}
const describeFeed = (f) => ({ queue: `added ${f.title || 'a song'} to the queue`, pause: 'paused the music', resume: 'resumed the music', skip: 'skipped a song', stop: 'stopped the music', shuffle: 'shuffled the queue', loop: 'changed loop mode', volume: 'changed the volume', clear: 'cleared the queue', remove: 'removed a song' }[f.action] || f.action);
const shuffled = (list) => [...list].sort(() => Math.random() - 0.5);

function wideNp(sn, c, liked, vinyl) {
  const ok = canControl() && c;
  return el('div', { class: 'np wide' },
    el('div', { class: 'nl' },
      el('button', { class: 'open', 'aria-label': 'Open player', onclick: () => openPlayer('player') },
        el('div', { class: 'art', style: bg(c?.artwork), html: c?.artwork ? '' : vinyl }),
        el('div', { class: 'meta' }, titleEl(c ? c.title : 'No track playing'), el('span', {}, c ? c.author : 'Add a song to get started'))),
      el('button', { class: `sm${liked ? ' on' : ''}`, 'aria-label': 'Like', onclick: () => (c ? toggleLike(c) : toast('Nothing is playing yet.')), html: liked ? HEART_FILL : svg('heart') }),
      el('button', { class: 'sm', 'aria-label': 'Add to playlist', onclick: () => (c ? openPlaylistPicker(c) : toast('Nothing is playing yet.')), html: svg('plus') })),
    el('div', { class: 'nc' }, transEl(sn, c, ok, false), progEl(c, ok, true)),
    el('div', { class: 'nr' }, volEl(sn, 'pvol')));
}
// Tab bawah gaya iOS: pil kaca + "lensa" yang bergeser dan membesar saat ditekan/digeser.
const NAV_TABS = [['home', 'Home', 'home'], ['liked', 'Liked', 'heart'], ['history', 'History', 'hist'], ['library', 'Library', 'lib'], ['you', 'You', null]];
function goTab(id) {
  if (S.tab !== id) S.enter = true;
  S.tab = id; S.query = ''; S.results = null; S.openPlaylist = null;
  const q = document.getElementById('q'); if (q) q.value = '';
  if (id === 'library' || id === 'home') loadExtras();
  if (id === 'liked' || id === 'history' || id === 'you') loadMe().then((ch) => { if (ch) renderMain(); });
  renderAll();
}
function navBar() {
  let nav = S.navEl;
  if (!nav) {
    const lens = el('i', { class: 'lens' });
    nav = el('div', { class: 'nav' }, lens, NAV_TABS.map(([id, label, ic]) => {
      const b = el('button', { 'data-id': id, onclick: () => { if (!S.navT || Date.now() - S.navT > 500) goTab(id); } }, el('span', {}), el('em', {}, label));
      return b;
    }));
    S.navEl = nav;
    // Posisi jari dihitung ke koordinat lokal bar (tahan terhadap animasi membesar), supaya lensa tidak bergetar.
    const geo = () => { const r = nav.getBoundingClientRect(), W = nav.offsetWidth, sc = r.width / W || 1; return { W, sc, cx: r.left + r.width / 2, w: (W - 10) / NAV_TABS.length }; };
    const localX = (x, g) => g.W / 2 + (x - g.cx) / g.sc;
    const idxAt = (x) => { const g = geo(); return Math.max(0, Math.min(NAV_TABS.length - 1, Math.floor((localX(x, g) - 5) / g.w))); };
    const setHi = (i) => { nav.style.setProperty('--hi', i); [...nav.querySelectorAll('button')].forEach((b, n) => b.classList.toggle('hi', n === i)); };
    let down = null, cx = 0, tx = 0, raf = 0;
    const loop = () => {
      cx += (tx - cx) * 0.38;
      if (Math.abs(tx - cx) < 0.15) cx = tx;
      nav.style.setProperty('--lx', `${cx.toFixed(2)}px`);
      raf = down ? requestAnimationFrame(loop) : 0;
    };
    const follow = (x) => { const g = geo(); tx = Math.max(0, Math.min(g.W - 10 - g.w, localX(x, g) - 5 - g.w / 2)); };
    nav.addEventListener('pointerdown', (e) => {
      if (isWide() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const g = geo(), cur0 = Math.max(0, NAV_TABS.findIndex(([id]) => id === S.tab));
      down = { x: e.clientX, id: e.pointerId, moved: false };
      try { nav.setPointerCapture(e.pointerId); } catch {}
      const i = idxAt(e.clientX);
      cx = cur0 * g.w; tx = i * g.w;
      nav.style.setProperty('--lx', `${cx}px`);
      nav.classList.add('press', 'drag');
      setHi(i);
      if (!raf) raf = requestAnimationFrame(loop);
    });
    nav.addEventListener('pointermove', (e) => {
      if (!down || e.pointerId !== down.id) return;
      if (!down.moved && Math.abs(e.clientX - down.x) > 3) down.moved = true;
      if (down.moved) follow(e.clientX);
      setHi(idxAt(e.clientX));
    });
    const end = (e, cancel) => {
      if (!down || e.pointerId !== down.id) return;
      const i = idxAt(e.clientX);
      down = null;
      nav.classList.remove('press', 'drag'); nav.querySelectorAll('button.hi').forEach((b) => b.classList.remove('hi'));
      if (!cancel) { S.navT = Date.now(); goTab(NAV_TABS[i][0]); }
    };
    nav.addEventListener('pointerup', (e) => end(e, false));
    nav.addEventListener('pointercancel', (e) => end(e, true));
    nav.addEventListener('contextmenu', (e) => e.preventDefault());
    nav.addEventListener('dragstart', (e) => e.preventDefault());
  }
  const idx = Math.max(0, NAV_TABS.findIndex(([id]) => id === S.tab));
  nav.style.setProperty('--i', idx);
  const av = S.snap?.me?.avatar || '';
  [...nav.querySelectorAll('button')].forEach((b, n) => {
    const [id, , ic] = NAV_TABS[n];
    b.classList.toggle('on', id === S.tab);
    const sp = b.firstChild, key = id === 'you' ? `a:${av}` : 'i';
    if (sp.dataset.k !== key) { sp.dataset.k = key; sp.innerHTML = id === 'you' && av ? `<img src="${av}" alt="">` : svg(ic || 'home'); }
  });
  return nav;
}

function renderDock() {
  const box = document.getElementById('dock');
  if (!box) return;
  const sn = S.snap, c = cur();
  const liked = c && isLiked(c.uri);
  const vinyl = '<svg class="fill" viewBox="0 0 24 24" style="width:26px;height:26px;color:var(--dim)"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3" fill="#0a0e14"/></svg>';
  const np = isWide() ? wideNp(sn || {}, c, liked, vinyl) : el('div', { class: 'np' },
    el('div', { class: 'r1' },
      el('button', { class: 'open', 'aria-label': 'Open player', onclick: () => openPlayer('player') },
        el('div', { class: 'art', style: bg(c?.artwork), html: c?.artwork ? '' : vinyl }),
        el('div', { class: 'meta' }, titleEl(c ? c.title : 'No track playing'), el('span', {}, c ? c.author : 'Add a song to get started'))),
      el('button', { class: `sm${liked ? ' on' : ''}`, 'aria-label': 'Like', onclick: () => (c ? toggleLike(c) : toast('Nothing is playing yet.')), html: liked ? HEART_FILL : svg('heart') }),
      el('button', { class: `play${canControl() && c ? '' : ' dis'}`, 'aria-label': 'Play/Pause', onclick: () => control(sn.paused ? 'resume' : 'pause'), html: sn?.paused || !c ? PLAY : PAUSE }),
      el('button', { class: `sm${canControl() && c ? '' : ' dis'}`, 'aria-label': 'Skip', onclick: () => control('skip'), html: svg('next') })),
    el('div', { class: 'mbar' }, el('i', { id: 'mfill' })));
  const nav = navBar();
  const oldNp = box.querySelector('.np');
  if (oldNp) oldNp.replaceWith(np); else box.prepend(np);
  if (nav.parentNode !== box) box.append(nav);
  armMarquee();
  tickProgress();
}

const LYRIC_LEAD_MS = -600; // suara baru terdengar ~0,3 dtk setelah posisi server; tanpa jeda edit pesan seperti embed, jadi tidak perlu dimajukan
const curPos = () => { const c = cur(), sn = S.snap; return c && sn ? Math.min(c.length || 0, sn.position + (sn.paused ? 0 : Date.now() - S.lastSnapAt)) : 0; };
function setRange(inp, val, max) { inp.value = val; inp.style.setProperty('--p', `${max ? Math.min(100, (val / max) * 100) : 0}%`); }
function tickProgress() {
  const c = cur();
  const mf = document.getElementById('mfill');
  if (!c) { if (mf) mf.style.width = '0'; return; }
  const p = curPos();
  if (mf) mf.style.width = `${c.length ? (p / c.length) * 100 : 0}%`;
  document.querySelectorAll('input.seek').forEach((seek) => { if (document.activeElement !== seek) setRange(seek, p, c.length); });
  document.querySelectorAll('.pos').forEach((n) => { n.textContent = fmt(p); });
  document.querySelectorAll('.rem').forEach((n) => { n.textContent = `-${fmt(Math.max(0, c.length - p))}`; });
  if (S.player) syncLyrics(p);
}

/* ---------- sheet / modal ---------- */
function openSheet(content) {
  closeSheet();
  const bgEl = el('div', { class: 'sheet-bg', id: 'sheet', onclick: (e) => e.target === bgEl && closeSheet() }, el('div', { class: 'sheet' }, content));
  document.body.append(bgEl);
  S.sheet = bgEl;
}
function closeSheet() { document.getElementById('sheet')?.remove(); S.sheet = null; }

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

/* ---------- layar pemutar penuh (Player / Lyrics) ---------- */
const VINYL = '<svg class="fill" viewBox="0 0 24 24" style="width:42%;height:42%;color:rgba(255,255,255,.55)"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3" fill="#0a0e14"/></svg>';
function openPlayer(tab) {
  S.player = tab || 'player';
  if (!document.getElementById('player')) document.body.append(el('div', { id: 'player', class: 'player' }));
  renderPlayer();
}
function closePlayer() {
  S.player = null;
  const box = document.getElementById('player');
  if (!box) return;
  box.classList.add('out');
  setTimeout(() => { if (!S.player) box.remove(); }, 220);
}

function sampleTint(c) {
  if (!c?.artwork || S.tints[c.uri] !== undefined) return;
  S.tints[c.uri] = null;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    try {
      const cv = document.createElement('canvas'); cv.width = cv.height = 16;
      const x = cv.getContext('2d'); x.drawImage(img, 0, 0, 16, 16);
      const d = x.getImageData(0, 0, 16, 16).data;
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { const w = 1 + (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) / 40; r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; n += w; }
      const k = 0.62;
      S.tints[c.uri] = `rgb(${Math.round(r / n * k)},${Math.round(g / n * k)},${Math.round(b / n * k)})`;
      if (cur()?.uri === c.uri) document.getElementById('player')?.style.setProperty('--tint', S.tints[c.uri]);
    } catch { /* tanpa warna */ }
  };
  img.src = c.artwork;
}

async function loadLyrics() {
  const c = cur();
  if (!c || S.lyr?.uri === c.uri) return;
  const mine = S.lyr = { uri: c.uri, box: el('div', { class: 'lyrics' }, el('div', { class: 'ln msg' }, 'Loading lyrics…')), els: null, lines: null, idx: -2 };
  renderPlayer();
  const data = await safe(() => api('/lyrics'));
  if (S.lyr !== mine) return;
  if (data?.lines?.length) {
    mine.lines = data.lines;
    mine.els = data.lines.map((l) => el('div', { class: 'ln', onclick: () => canControl() && control('seek', Math.max(0, l.time)) }, l.text || '♪'));
    mine.box.replaceChildren(...mine.els);
  } else if (data?.plain) mine.box.replaceChildren(el('div', { class: 'ln plain' }, data.plain));
  else mine.box.replaceChildren(el('div', { class: 'ln msg' }, 'No lyrics found for this song.'));
}
let lyrScroll = 0;
function smoothScrollTo(sc, to, ms = 650) {
  cancelAnimationFrame(lyrScroll);
  const from = sc.scrollTop, d = to - from, t0 = performance.now();
  const ease = (x) => 1 - Math.pow(1 - x, 3);
  const step = (now) => {
    const k = Math.min(1, (now - t0) / ms);
    sc.scrollTop = from + d * ease(k);
    if (k < 1) lyrScroll = requestAnimationFrame(step);
  };
  lyrScroll = requestAnimationFrame(step);
}
function syncLyrics(p) {
  const L = S.lyr;
  if (!L?.els || L.uri !== cur()?.uri) return;
  const pp = p + LYRIC_LEAD_MS;
  let idx = -1;
  for (let i = 0; i < L.lines.length; i++) if (L.lines[i].time <= pp) idx = i;
  if (idx === L.idx) return;
  const first = L.idx === -2;
  L.idx = idx;
  L.els.forEach((n, i) => {
    n.classList.toggle('cur', i === idx);
    n.classList.toggle('past', i < idx);
    n.style.setProperty('--d', idx < 0 ? i + 1 : Math.abs(i - idx));
  });
  const sc = L.box.parentElement, target = L.els[idx] || L.els[0];
  if (!sc || !target) return;
  const to = Math.max(0, target.offsetTop - (sc.clientHeight - target.offsetHeight) / 2);
  if (first) { cancelAnimationFrame(lyrScroll); sc.scrollTop = to; } else smoothScrollTo(sc, to);
}

const isWide = () => window.matchMedia('(min-width: 760px)').matches;

function progEl(c, ok, inline) {
  const seek = el('input', { class: `seek${ok && c?.length ? '' : ' dis'}`, type: 'range', min: 0, max: c?.length || 1, step: 1000, value: 0, onchange: (e) => ok && control('seek', Number(e.target.value)) });
  const pos = el('span', { class: 'pos' }, '0:00');
  const rem = el('span', { class: 'rem' }, c?.length ? `-${fmt(c.length)}` : '0:00');
  return inline ? el('div', { class: 'prog inline' }, pos, seek, rem) : el('div', { class: 'prog' }, seek, el('div', { class: 'tm' }, pos, rem));
}
function transEl(sn, c, ok, big = true) {
  const z = big ? { s: 28, k: 30, p: 42, l: 28 } : { s: 18, k: 20, p: 30, l: 18 };
  const loopOn = sn.loop && sn.loop !== 'none';
  return el('div', { class: `trans${big ? '' : ' mini'}` },
    el('button', { class: `t${ok ? '' : ' dis'}`, 'aria-label': 'Shuffle', onclick: () => control('shuffle'), html: emo('shuffle', z.s) }),
    el('button', { class: `t${ok ? '' : ' dis'}`, 'aria-label': 'Restart', onclick: () => control('seek', 0), html: emo('skip', z.k).replace('class="emo"', 'class="emo flip"') }),
    el('button', { class: `bigplay${ok ? '' : ' dis'}`, 'aria-label': 'Play/Pause', onclick: () => control(sn.paused ? 'resume' : 'pause'), html: sn.paused || !c ? emo('resume', z.p) : emo('pause', z.p) }),
    el('button', { class: `t${ok ? '' : ' dis'}`, 'aria-label': 'Next', onclick: () => control('skip'), html: emo('skip', z.k) }),
    el('button', { class: `t${loopOn ? ' on' : ''}${canControl() ? '' : ' dis'}`, 'aria-label': 'Loop', onclick: () => control('loop', sn.loop === 'none' ? 'queue' : sn.loop === 'queue' ? 'track' : 'none'), html: emo('loop', z.l) + (sn.loop === 'track' ? '<small>1</small>' : '') }));
}
function volEl(sn, cls = 'pvol') {
  const vinp = el('input', { type: 'range', min: 0, max: 100, value: 0, class: canControl() ? '' : 'dis', oninput: (e) => e.target.style.setProperty('--p', `${e.target.value}%`), onchange: (e) => canControl() && control('volume', Number(e.target.value)) });
  setRange(vinp, sn.volume ?? 100, 100);
  return el('div', { class: cls }, el('span', { html: svg('vlow') }), vinp, el('span', { html: svg('vol') }));
}

function renderPlayer() {
  const box = document.getElementById('player');
  if (!box || !S.player) return;
  const sn = S.snap || {}, c = cur();
  const liked = c && isLiked(c.uri);
  const ok = canControl() && c;
  const wide = isWide();
  box.classList.toggle('wide', wide);
  sampleTint(c);
  box.style.setProperty('--tint', (c && S.tints[c.uri]) || '#1f4468');
  const xbtn = el('button', { class: 'x', 'aria-label': 'Close', onclick: closePlayer, html: svg('more') });

  const meta = el('div', { class: 'meta' }, titleEl(c ? c.title : 'No track playing'), el('span', {}, c ? c.author : 'Add a song to get started'));
  const heart = el('button', { class: `sm${liked ? ' on' : ''}`, 'aria-label': 'Like', onclick: () => (c ? toggleLike(c) : toast('Nothing is playing yet.')), html: liked ? HEART_FILL : svg('heart') });
  const addpl = el('button', { class: 'sm', 'aria-label': 'Add to playlist', onclick: () => (c ? openPlaylistPicker(c) : toast('Nothing is playing yet.')), html: svg('plus') });
  const lyricsBox = () => el('div', { class: 'lscroll' }, c && S.lyr?.uri === c.uri ? S.lyr.box : el('div', { class: 'lyrics' }, el('div', { class: 'ln msg' }, c ? 'Loading lyrics…' : 'Nothing is playing.')));

  if (wide) {
    // Layar lebar / landscape / desktop: pemutar di kiri, lirik besar di kanan (seperti Diva)
    const left = el('div', { class: 'pcol' },
      el('div', { class: 'bigart', style: bg(c?.artwork), html: c?.artwork ? '' : VINYL }),
      el('div', { class: 'ptm' }, meta, addpl, heart),
      el('div', { class: 'pfoot' }, progEl(c, ok), transEl(sn, c, ok), volEl(sn)));
    box.replaceChildren(el('div', { class: 'phd' }, xbtn), el('div', { class: 'pwide' }, left, lyricsBox()));
    armMarquee();
    tickProgress();
    loadLyrics();
    return;
  }

  const seg = el('div', { class: 'seg' },
    ['player', 'lyrics'].map((id) => el('button', { class: S.player === id ? 'on' : '', onclick: () => { S.player = id; if (S.lyr) S.lyr.idx = -2; renderPlayer(); } }, id === 'player' ? 'Player' : 'Lyrics')));
  const head = el('div', { class: 'phd' }, el('i'), seg, xbtn);
  let body;
  if (S.player === 'lyrics') {
    body = el('div', { class: 'pbody lyr' },
      el('div', { class: 'lmini' }, el('div', { class: 'art', style: bg(c?.artwork) }), meta, addpl, heart),
      lyricsBox());
  } else {
    body = el('div', { class: 'pbody' },
      el('div', { class: 'bigart', style: bg(c?.artwork), html: c?.artwork ? '' : VINYL }),
      el('div', { class: 'ptm' }, meta, addpl, heart));
  }
  box.replaceChildren(head, body, el('div', { class: 'pfoot' }, progEl(c, ok), transEl(sn, c, ok), volEl(sn)));
  armMarquee();
  tickProgress();
  if (S.player === 'lyrics') loadLyrics();
}

/* ---------- konfirmasi stop ---------- */
function closeStop() { document.getElementById('stop-pop')?.remove(); document.getElementById('stop-bg')?.remove(); }
function openStop(btn) {
  if (!(S.snap?.connected && canControl())) return toast('Nothing to stop.');
  closeStop();
  const r = btn.getBoundingClientRect();
  const popRight = Math.max(10, window.innerWidth - r.right);
  const arrow = Math.max(12, (window.innerWidth - r.right) + r.width / 2 - popRight - 7);
  document.body.append(el('div', { id: 'stop-bg', class: 'pop-bg', style: 'z-index:54', onclick: closeStop }),
    el('div', { id: 'stop-pop', class: 'stoppop', style: `top:${r.bottom + 12}px;right:${popRight}px;--ar:${arrow}px` },
      el('b', {}, 'Stop the player?'), el('p', {}, 'The music stops for everyone in the channel.'),
      el('div', { class: 'srow' }, el('button', { class: 'btn', onclick: closeStop }, 'Cancel'), el('button', { class: 'btn stopb', onclick: () => { closeStop(); control('stop'); } }, 'Stop'))));
}

/* ---------- siklus ---------- */
function renderAll() { renderTop(); renderMain(); renderDock(); renderResults(); if (S.player) renderPlayer(); }

async function poll() {
  if (document.hidden) return;
  const t0 = Date.now();
  const sn = await api('/state').catch(() => null);
  if (!sn) return;
  const rtt = Date.now() - t0;
  const before = JSON.stringify([S.snap?.current?.uri, S.snap?.queueLength, S.snap?.paused, S.snap?.connected, S.snap?.listeners?.length, S.snap?.loop, S.snap?.nodeOnline, S.snap?.canControl, S.snap?.volume]);
  if (!setSnap(sn, rtt)) return;
  const after = JSON.stringify([sn.current?.uri, sn.queueLength, sn.paused, sn.connected, sn.listeners?.length, sn.loop, sn.nodeOnline, sn.canControl, sn.volume]);
  if (before !== after) {
    if (S.tab === 'home' && !S.query) renderMain();
    renderTop(); renderDock();
    if (S.player) renderPlayer();
  }
  if (S.popOpen) renderPopover();
}
async function loadExtras() {
  const [r, f] = await Promise.all([api('/recommended').catch(() => null), api('/feed').catch(() => null)]);
  if (r) S.recs = r.tracks;
  if (f) S.feed = f.items;
  const k = JSON.stringify([r && r.tracks.map((t) => t.uri), f && f.items.map((i) => i.at + i.action)]);
  if (k === S.extraSig) return; // sama seperti tadi: jangan gambar ulang
  S.extraSig = k;
  renderMain();
}

function fatal(title, text) {
  $app.replaceChildren(el('div', { class: 'fatal' }, el('div', {}, el('b', {}, title), text)));
}

/* ---------- kartu mini (saat activity dikecilkan / di luar activity, seperti Diva) ---------- */
const isPip = () => window.innerWidth <= 520 && window.innerHeight <= 300;
const EQ = '<b></b><b></b><b></b>';
let pipEl = null, pipKey = '', pipIdx = -9, pipLy = null, pipWasOn = false;
function pipBuild() {
  pipEl = el('div', { id: 'pip' },
    el('div', { class: 'pbgx' }),
    el('div', { class: 'phd2' }, el('div', { class: 'pa2' }), el('div', { class: 'pm2' }, el('b', {}), el('span', {})), el('i', { class: 'peq', html: EQ })),
    el('div', { class: 'pbd2' }, el('div', { class: 'pl1' }), el('div', { class: 'pl2' })));
  document.body.appendChild(pipEl);
}
// judul/artis panjang berjalan pelan (marquee) seperti di mini player
function pipMq(node, text) {
  node.classList.remove('run'); node.classList.add('mq');
  node.dataset.t = text;
  node.replaceChildren(el('span', {}, text));
}
function pipSwap(node, text, kind) {
  const old = node.textContent;
  if (old === text) return;
  // baris lama memudar ke atas (hantu) selagi baris baru naik/muncul
  if (old && kind === 'cur' && !document.hidden) {
    const g = node.cloneNode(true);
    g.classList.remove('sw', 'cur', 'nxt'); g.classList.add('ghost');
    g.style.top = `${node.offsetTop}px`;
    node.parentNode.appendChild(g);
    setTimeout(() => g.remove(), 220);
  }
  node.textContent = text;
  node.classList.remove('sw', 'cur', 'nxt'); void node.offsetWidth; node.classList.add('sw', kind);
}
function pipTick() {
  const on = isPip();
  document.documentElement.classList.toggle('pip', on);
  if (!on) { pipWasOn = false; return; }
  if (!pipEl) pipBuild();
  if (!pipWasOn) { pipWasOn = true; pipKey = ''; } // baru muncul: susun ulang supaya marquee terukur
  const c = cur(), sn = S.snap;
  const key = `${c?.uri || ''}|${sn?.paused ? 1 : 0}|${c?.artwork || ''}`;
  const q = (sel) => pipEl.querySelector(sel);
  if (key !== pipKey) {
    pipKey = key; pipIdx = -9;
    pipEl.classList.toggle('idle', !c);
    pipEl.classList.toggle('paused', !!sn?.paused);
    q('.pbgx').style.cssText = c?.artwork ? bg(c.artwork) : '';
    q('.pa2').style.cssText = c?.artwork ? bg(c.artwork) : '';
    q('.pa2').innerHTML = c?.artwork ? '' : VINYL;
    pipMq(q('.pm2 > b'), c ? c.title : 'Nothing playing');
    pipMq(q('.pm2 > span'), c ? c.author : 'Soza Music');
    armMarquee();
    if (c && pipLy?.uri !== c.uri) {
      const mine = pipLy = { uri: c.uri, lines: null, plain: '', done: false };
      safe(() => api('/lyrics')).then((d) => { if (pipLy !== mine) return; mine.lines = d?.lines?.length ? d.lines : null; mine.plain = d?.plain || ''; mine.done = true; pipIdx = -9; });
    }
  }
  const l1 = q('.pl1'), l2 = q('.pl2');
  if (!c) { pipSwap(l1, 'Nothing playing', 'cur'); pipSwap(l2, 'Play something to see it here', 'nxt'); return; }
  const L = pipLy;
  if (!L?.done) { pipSwap(l1, 'Loading lyrics…', 'cur'); pipSwap(l2, '', 'nxt'); return; }
  if (!L.lines) { pipSwap(l1, L.plain ? '♪' : 'No lyrics found', 'cur'); pipSwap(l2, 'Enjoy the music', 'nxt'); return; }
  const pp = curPos() + LYRIC_LEAD_MS;
  let idx = -1;
  for (let i = 0; i < L.lines.length; i++) if (L.lines[i].time <= pp) idx = i;
  if (idx === pipIdx) return;
  pipIdx = idx;
  pipSwap(l1, idx < 0 ? '♪' : (L.lines[idx].text || '♪'), 'cur');
  pipSwap(l2, L.lines[idx + 1]?.text || '', 'nxt');
}
try { window.addEventListener('resize', pipTick); } catch { /* ignore */ }
setInterval(pipTick, 120);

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
  S.instanceId = sdk.instanceId;
  // Di DM/grup (tanpa server) hanya Games yang jalan; lobi-nya dikaitkan ke instance Activity.
  if (!S.guildId && !S.instanceId) return fatal('Cannot start', 'Close and reopen the activity.');

  const hubInfo = async () => {
    const [st, lob] = await Promise.all([api('/state').catch(() => null), Promise.all([api('/ludo/lobby'), api('/g/snakes/lobby'), api('/g/uno/lobby'), api('/g/chess/lobby'), api('/g/poker/lobby'), api('/g/monopoly/lobby')]).then((a) => ({ rooms: a.flatMap((x) => x.rooms) })).catch(() => null)]);
    return {
      music: st ? { listeners: (st.listeners || []).length, title: st.current?.title || '', active: !!(st.connected && st.current) } : null,
      ludo: lob ? { r: lob.rooms.filter((x) => x.status === 'waiting').length, p: lob.rooms.filter((x) => x.status === 'playing').reduce((a, x) => a + x.players.length, 0) } : null
    };
  };
  const hub = createHub({ info: hubInfo, onMusic: () => { if (!S.guildId) return toast(t('musicServer')); openMusic(); }, onLudo: () => { hub.hide(); ludo.open(); } });
  const ludo = createLudo({ api, toast, sdk, onExit: () => hub.show() });
  let musicStarted = false;
  const openMusic = async () => {
    hub.hide();
    document.documentElement.dataset.app = 'music';
    if (musicStarted) { poll(); return; }
    musicStarted = true;
    await startMusic();
  };
  const toHub = el('button', { id: 'tohub', 'aria-label': 'Back', html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>', onclick: () => { document.documentElement.dataset.app = 'hub'; hub.show(); } }, 'Back');
  document.body.append(toHub);
  if (isPip() && S.guildId) openMusic(); else hub.show();
  window.addEventListener('resize', () => { if (isPip() && S.guildId && !musicStarted) openMusic(); });
}

async function startMusic() {
  const searchBox = el('div', { class: 'search' }, el('span', { html: svg('search') }),
    el('input', { id: 'q', type: 'search', placeholder: 'Search for music…', autocomplete: 'off', oninput: onSearchInput }));
  $app.replaceChildren(el('div', { class: 'top', id: 'top' }, searchBox, el('div', { id: 'toprow' })), el('div', { class: 'main', id: 'main' }), el('div', { class: 'dock', id: 'dock' }));
  const first = await api('/state').catch((e) => { toast(e.message); return null; });
  if (first) { S.snap = first; S.lastSnapAt = Date.now(); }
  renderAll();
  await Promise.all([loadMe(), loadExtras()]);
  renderAll();
  setInterval(poll, 2500);
  setInterval(tickProgress, 250);
  setInterval(() => { if (!document.hidden && S.tab === 'home') loadExtras(); }, 30000);
}
try { window.matchMedia('(min-width: 760px)').addEventListener('change', () => { if (document.getElementById('dock')) renderAll(); }); } catch { /* browser lama */ }
boot();
