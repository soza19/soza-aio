// Hub (pilih Musik / Ludo) + seluruh tampilan Ludo: lobi, ruang tunggu, papan, menu bahasa.
// Aturan permainan ada di server (activity/ludoMath.js); file ini hanya menggambar dan mengirim aksi.
import { play, isMuted, toggleMute } from './sound.js';
import { snakesDraw, snakesReset } from './snakesui.js';
import { unoDraw, unoReset } from './unoui.js';
import { chessDraw, chessReset } from './chessui.js';
import { pokerDraw, pokerReset } from './pokerui.js';
import { monopolyDraw, monopolyReset } from './monopolyui.js';
import { t, getLang, setLang, onLang, LANGS } from './i18n.js';

const h = (tag, props = {}, ...kids) => {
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

const COLORS = ['r', 'g', 'y', 'b'];
const START = { r: 0, g: 13, y: 26, b: 39 };
const CSS = { r: '#e8323c', g: '#2fae45', y: '#f8c21b', b: '#1f7fe3', p: '#8e4fd6', o: '#ef7d1a', w: '#8d8aa8', k: '#33334a' };
const PAWN = { r: ['#ff8a92', '#d11f2d'], g: ['#7ff08a', '#14852a'], y: ['#ffe680', '#d29a07'], b: ['#8cc8ff', '#1259c0'] };
const HOLE = { r: '#f7a3a8', g: '#9ee3a8', y: '#fbe39a', b: '#a6cdf8' };
const BASE0 = { r: [0, 0], g: [0, 9], y: [9, 9], b: [9, 0] }; // [baris, kolom] pojok kiri-atas kandang
const TRACK = (() => {
  const a = [[6, 1]];
  for (let c = 2; c <= 5; c++) a.push([6, c]);
  for (let r = 5; r >= 0; r--) a.push([r, 6]);
  a.push([0, 7], [0, 8]);
  for (let r = 1; r <= 5; r++) a.push([r, 8]);
  for (let c = 9; c <= 14; c++) a.push([6, c]);
  a.push([7, 14], [8, 14]);
  for (let c = 13; c >= 9; c--) a.push([8, c]);
  for (let r = 9; r <= 14; r++) a.push([r, 8]);
  a.push([14, 7], [14, 6]);
  for (let r = 13; r >= 9; r--) a.push([r, 6]);
  for (let c = 5; c >= 0; c--) a.push([8, c]);
  a.push([7, 0], [6, 0]);
  return a; // 52 petak
})();
const HOMECOL = {
  r: [1, 2, 3, 4, 5].map((c) => [7, c]), g: [1, 2, 3, 4, 5].map((r) => [r, 7]),
  y: [13, 12, 11, 10, 9].map((c) => [7, c]), b: [13, 12, 11, 10, 9].map((r) => [r, 7])
};
const CENTER = { r: [6.85, 7.5], g: [7.5, 6.85], y: [8.15, 7.5], b: [7.5, 8.15] };
const HOLES = [[2, 2], [4, 2], [2, 4], [4, 4]];

// posisi (x,y dalam satuan petak) sebuah bidak
function pawnXY(color, p, i) {
  if (p < 0) { const [r0, c0] = BASE0[color]; return [c0 + HOLES[i][0], r0 + HOLES[i][1]]; }
  if (p <= 50) { const [r, c] = TRACK[(START[color] + p) % 52]; return [c + 0.5, r + 0.5]; }
  if (p <= 55) { const [r, c] = HOMECOL[color][p - 51]; return [c + 0.5, r + 0.5]; }
  return CENTER[color];
}

const GAMES = [
  { id: 'ludo', ready: true }, { id: 'snakes', ready: true }, { id: 'uno', ready: true }, { id: 'chess', ready: true }, { id: 'poker', ready: true }, { id: 'monopoly', ready: true }
];
const GAME_ICON = {
  ludo: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="8" height="8" rx="2" fill="#e8323c"/><rect x="13" y="3" width="8" height="8" rx="2" fill="#2fae45"/><rect x="3" y="13" width="8" height="8" rx="2" fill="#1f7fe3"/><rect x="13" y="13" width="8" height="8" rx="2" fill="#f8c21b"/></svg>',
  snakes: '<svg viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-width="2.4"><path d="M5 21V6M11 21V6M5 9h6M5 14h6M5 19h6" stroke="#b8793a"/><path d="M15 20c5 0 5-5 2-6s-3-3 1-4" stroke="#2fae45" stroke-width="3"/></svg>',
  uno: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="3" fill="#e8323c" stroke="#fff" stroke-width="1.5"/><ellipse cx="12" cy="12" rx="4" ry="6" fill="#fff" transform="rotate(30 12 12)"/></svg>',
  chess: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 3a3 3 0 0 1 1.7 5.5C15.5 10 16 12 16 14h2v3H6v-3h2c0-2 .5-4 2.3-5.5A3 3 0 0 1 12 3z"/><rect x="5" y="18" width="14" height="3" rx="1"/></svg>',
  monopoly: '<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9H3z" fill="#e8323c" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/><rect x="10" y="13" width="4" height="7" fill="#fff"/></svg>',
  poker: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="13" height="18" rx="2.5" fill="#fff"/><path d="M10.5 8c2 2 3 3 3 4.5a1.8 1.8 0 0 1-3 1.2 1.8 1.8 0 0 1-3-1.2c0-1.5 1-2.5 3-4.5z" fill="#222"/></svg>'
};
const ICON = {
  globe: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>',
  back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  crown: '<svg width="28" height="22" viewBox="0 0 28 22"><path d="M2 18L4 5l6 6 4-9 4 9 6-6 2 13z" fill="#ffd24d" stroke="#fff" stroke-width="2"/></svg>',
  check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>',
  spk: '<svg width="22" height="22" viewBox="0 0 24 24" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M11 5L6 9H3v6h3l5 4z"/><path fill="none" d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
  spkOff: '<svg width="22" height="22" viewBox="0 0 24 24" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M11 5L6 9H3v6h3l5 4z"/><path fill="none" d="M16 9l6 6M22 9l-6 6"/></svg>',
  close: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  note: '<svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3" fill="#fff"/><circle cx="17" cy="16" r="3" fill="#fff"/></svg>',
  dice: '<svg width="46" height="46" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4" fill="#fff"/><g fill="#d11f2d"><circle cx="8" cy="8" r="1.8"/><circle cx="16" cy="8" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="8" cy="16" r="1.8"/><circle cx="16" cy="16" r="1.8"/></g></svg>'
};
const pawnSvg = (k) => `<svg viewBox="0 0 40 52"><defs><radialGradient id="pg${k}" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="${PAWN[k][0]}"/><stop offset="1" stop-color="${PAWN[k][1]}"/></radialGradient></defs><ellipse cx="20" cy="46" rx="14" ry="5" fill="rgba(0,0,0,.25)"/><path d="M20 4a9 9 0 0 1 6 15.7c4 3.3 8 9.3 8 20.3 0 4-6 7-14 7s-14-3-14-7c0-11 4-17 8-20.3A9 9 0 0 1 20 4z" fill="url(#pg${k})" stroke="#fff" stroke-width="2.2"/><ellipse cx="16" cy="12" rx="3" ry="2" fill="rgba(255,255,255,.75)"/></svg>`;
const STAR = (x, y, s, fill, stroke) => `<path transform="translate(${x - s / 2} ${y - s / 2}) scale(${s / 24})" d="M12 2l3 7 7 .6-5.3 4.8 1.6 7.2L12 17.8 5.7 21.6l1.6-7.2L2 9.6 9 9z" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`;

function boardSvg() {
  let s = '<svg viewBox="0 0 15 15" class="lsvg"><rect width="15" height="15" fill="#fff"/>';
  for (const k of COLORS) {
    const [r0, c0] = BASE0[k];
    s += `<rect x="${c0}" y="${r0}" width="6" height="6" fill="${CSS[k]}"/><rect x="${c0 + 1}" y="${r0 + 1}" width="4" height="4" rx=".5" fill="#fff"/>`;
    for (const [hx, hy] of HOLES) s += `<circle cx="${c0 + hx}" cy="${r0 + hy}" r=".62" fill="${HOLE[k]}" stroke="rgba(0,0,0,.25)" stroke-width=".06"/>`;
  }
  const fill = {};
  for (const k of COLORS) { HOMECOL[k].forEach(([r, c]) => { fill[`${r},${c}`] = CSS[k]; }); const [r, c] = TRACK[START[k]]; fill[`${r},${c}`] = CSS[k]; }
  const cells = new Set(TRACK.map(([r, c]) => `${r},${c}`));
  Object.keys(fill).forEach((k) => cells.add(k));
  for (const key of cells) {
    const [r, c] = key.split(',').map(Number);
    s += `<rect x="${c}" y="${r}" width="1" height="1" fill="${fill[key] || '#fff'}" stroke="#2a2a3a" stroke-width=".05"/>`;
  }
  TRACK.forEach(([r, c], i) => {
    if (i % 13 === 8) s += STAR(c + 0.5, r + 0.5, 0.7, '#9aa0b4', '#6a7088');
    else if (i % 13 === 0) s += STAR(c + 0.5, r + 0.5, 0.62, '#fff', 'rgba(0,0,0,.35)');
  });
  s += `<polygon points="6,6 9,6 7.5,7.5" fill="${CSS.g}"/><polygon points="9,6 9,9 7.5,7.5" fill="${CSS.y}"/><polygon points="9,9 6,9 7.5,7.5" fill="${CSS.b}"/><polygon points="6,9 6,6 7.5,7.5" fill="${CSS.r}"/>`;
  s += '<rect x="6" y="6" width="3" height="3" fill="none" stroke="#2a2a3a" stroke-width=".06"/></svg>';
  return s;
}

const PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
// Dadu kubus 3D: 6 sisi (1 depan, 6 belakang, 3 kanan, 4 kiri, 2 atas, 5 bawah; sisi berhadapan berjumlah 7).
const DFACE = { 1: 'rotateY(0deg)', 6: 'rotateY(180deg)', 3: 'rotateY(90deg)', 4: 'rotateY(-90deg)', 2: 'rotateX(90deg)', 5: 'rotateX(-90deg)' };
const DNORM = { 1: [0, 0, 1], 6: [0, 0, -1], 3: [1, 0, 0], 4: [-1, 0, 0], 2: [0, -1, 0], 5: [0, 1, 0] };
const DROT = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 2: [-90, 0], 5: [90, 0] }; // [rotateX, rotateY] supaya sisi n menghadap depan
const DTILT = [0, 0]; // diam menghadap lurus: hanya sisi hasil yang terlihat
const rotX = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; };
const rotY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; };
const rad = (d) => d * Math.PI / 180;
// Setelah berhenti, sisi hasil dibuat terang penuh (dari atas ke bawah: lebih terang ke lebih gelap kalau ada sisi lain yang terlihat).
function shadeDie(el, n) {
  const [ax, ay] = DROT[n] || DROT[1];
  const world = Object.entries(DNORM).map(([f, v]) => {
    let w = rotX(rotY(v, rad(ay)), rad(ax));
    w = rotY(rotX(w, rad(DTILT[0])), rad(DTILT[1]));
    return { f, w };
  }).filter((o) => o.w[2] > 0.05);
  const byTop = [...world].sort((a, b) => a.w[1] - b.w[1]);
  const lum = [1, 0.95, 0.82];
  byTop.forEach((o, i) => { const face = el.querySelector(`.dface.f${o.f}`); if (face) face.style.filter = `brightness(${lum[i] ?? 0.78})`; });
}
const diceEl = (n, cls = '') => {
  const k = DROT[n] ? n : 1;
  const face = (f) => h('div', { class: `dface f${f}`, style: `transform: ${DFACE[f]} translateZ(calc(var(--ds) / 2))` },
    Array.from({ length: 9 }, (_, i) => h('i', { class: (PIPS[f] || []).includes(i) ? '' : 'o' })));
  const rolling = /\brolling\b/.test(cls);
  const cube = h('div', { class: `dcube${rolling ? ' spin' : ''}`, style: `--ax: ${DROT[k][0]}deg; --ay: ${DROT[k][1]}deg` }, [1, 2, 3, 4, 5, 6].map(face));
  const el = h('div', { class: `ldie ${cls}` }, h('div', { class: 'dtilt' }, cube));
  if (rolling) {
    cube.addEventListener('animationend', () => shadeDie(el, k), { once: true });
    setTimeout(() => shadeDie(el, k), 1100);
  } else shadeDie(el, k);
  return el;
};

function avatar(p, size) {
  const c = p && CSS[p.color] || '#6a5de0';
  const a = h('div', { class: 'lav', style: `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.45)}px;background:${c}` }, (p?.name || '?').trim().charAt(0).toUpperCase());
  if (p?.avatar) {
    const img = h('img', { src: p.avatar, alt: '', draggable: 'false' });
    img.onerror = () => img.remove();
    a.append(img);
  }
  return a;
}

/* ---------- menu bahasa ---------- */
function openLangSheet() {
  document.querySelector('.lsheet-wrap')?.remove();
  const wrap = h('div', { class: `lsheet-wrap${document.documentElement.dataset.app === 'hub' ? ' glass' : ''}` });
  // Menu bahasa mengikuti latar game yang sedang dibuka.
  wrap.dataset.game = document.documentElement.dataset.app === 'ludo' ? (document.getElementById('ludo')?.dataset.game || '') : '';
  const close = () => { wrap.classList.add('out'); setTimeout(() => wrap.remove(), 160); off(); };
  const draw = () => {
    wrap.replaceChildren(
      h('div', { class: 'lsheet-bg', onclick: close }),
      h('div', { class: 'lsheet' },
        h('div', { class: 'lgrab' }),
        h('div', { class: 'lsheet-head' }, h('div', { class: 'lround blue', html: ICON.globe }), h('div', { class: 'ltitle' }, t('language')), h('button', { class: 'lround red sm', html: ICON.close, onclick: close })),
        LANGS.map((l) => h('button', { class: `lcard lang${getLang() === l.id ? ' sel' : ''}`, onclick: () => setLang(l.id) },
          h('div', { class: 'lgrow' }, h('b', {}, l.name), h('span', {}, l.sub)),
          h('div', { class: 'lradio', html: getLang() === l.id ? ICON.check : '' }))),
        h('button', { class: 'lbtn green', onclick: close }, t('done'))));
  };
  const off = onLang(draw);
  draw();
  document.body.append(wrap);
}
const soundBtn = () => {
  const b = h('button', { class: 'lround blue', 'aria-label': 'Sound', html: isMuted() ? ICON.spkOff : ICON.spk });
  b.onclick = () => { b.innerHTML = toggleMute() ? ICON.spkOff : ICON.spk; };
  return b;
};
const globeBtn = () => h('button', { class: 'lround blue', 'aria-label': t('language'), html: ICON.globe, onclick: openLangSheet });

/* ---------- hub (kaca gelap, sama seperti preview) ---------- */
const HUB_ICON = {
  music: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>',
  dice: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="4"/><g fill="#fff" stroke="none"><circle cx="8" cy="8" r="1.3"/><circle cx="16" cy="8" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="8" cy="16" r="1.3"/><circle cx="16" cy="16" r="1.3"/></g></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
  globe: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>'
};
export function createHub({ onMusic, onLudo, info }) {
  const root = h('div', { id: 'hub', hidden: true });
  document.body.append(root);
  let stats = { music: null, ludo: null };
  const row = (txt) => (txt ? h('div', { class: 'hrow' }, h('span', { class: 'hdot' }), txt) : null);
  const draw = () => root.replaceChildren(...[
    h('div', { class: 'htop' }, h('h1', {}, 'Soza Activity'), h('button', { class: 'hglass hglobe', 'aria-label': t('language'), html: HUB_ICON.globe, onclick: openLangSheet })),
    h('div', { class: 'hsub' }, t('choose')),
    h('div', { class: 'hcards' },
      h('button', { class: 'hglass hact music', onclick: onMusic }, stats.music?.active && h('span', { class: 'hlab' }, t('active')), h('div', { class: 'hglass hic', html: HUB_ICON.music }), h('b', {}, t('music')), h('span', { class: 'hdesc' }, t('musicDesc')),
        row(stats.music ? `${t('listening', { n: stats.music.listeners })} · ${stats.music.title || t('idle')}` : ''), h('span', { class: 'hglass hgo', html: HUB_ICON.arrow })),
      h('button', { class: 'hglass hact ludo', onclick: onLudo }, h('div', { class: 'hglass hic', html: HUB_ICON.dice }), h('b', {}, t('games')), h('span', { class: 'hdesc' }, t('gamesDesc')),
        row(stats.ludo ? t('ludoStats', stats.ludo) : ''), h('span', { class: 'hglass hgo', html: HUB_ICON.arrow })))
  ].filter(Boolean));
  onLang(() => { if (!root.hidden) draw(); });
  return {
    show() {
      draw(); root.hidden = false; document.documentElement.dataset.app = 'hub';
      Promise.resolve(info?.()).then((s) => { if (s && !root.hidden) { stats = s; draw(); } }).catch(() => {});
    },
    hide() { root.hidden = true; }
  };
}

/* ---------- Ludo ---------- */
export function createLudo({ api, toast, sdk, onExit }) {
  const root = h('div', { id: 'ludo', hidden: true });
  document.body.append(root);
  const L = { game: 'ludo', on: false, gen: 0, screen: 'lobby', lobby: null, id: null, room: null, rev: -1, busy: false, built: false, disp: {}, tkEls: {}, stepT: 0, lastN: -1, evAt: 0, ev: '', timerKey: '' };
  // Latar belakang mengikuti game yang sedang dibuka (lobi, ruang tunggu, dan papan).
  const put = (...k) => { root.dataset.game = L.game || ''; root.replaceChildren(...k.flat().filter(Boolean)); };
  const me = () => L.room?.you?.id || L.lobby?.you || null;
  const P = (n, g = L.game) => (g === 'ludo' ? `/ludo/${n}` : `/g/${g}/${n}`);

  /* ----- jaringan ----- */
  const call = async (path, body) => {
    if (L.busy) return null;
    L.busy = true;
    try { return await api(path, { method: 'POST', body }); }
    catch (e) { toast(e.message); return null; }
    finally { L.busy = false; }
  };
  async function act(name, body = {}) {
    const res = await call(P(name), { id: L.id, ...body });
    if (!res) return;
    if (res.left) return toLobby();
    applyRoom(res);
  }
  async function openRoom(id) {
    L.id = id; L.rev = -1; L.room = null; L.screen = 'room'; L.built = false;
    put(h('div', { class: 'lload ltext' }, t('loading')));
    try {
      const v = await api(`${P('room')}?id=${encodeURIComponent(id)}`);
      if (v.gone) { toast(t('roomGone')); return toLobby(); }
      applyRoom(v);
    } catch (e) { toast(e.message); toLobby(); }
  }
  function toLobby() {
    clearTimeout(L.stepT); snakesReset(); unoReset(); chessReset(); pokerReset(); monopolyReset(); L.hear = false; L.lastN = -1; L.holdTap = 0; L.prevStatus = null; L.prevTurn = null;
    L.screen = 'lobby'; L.id = null; L.room = null; L.rev = -1; L.built = false; L.tkEls = {}; L.disp = {};
    drawLobby();
    pollLobby(true);
  }
  async function pollLobby(now) {
    const gen = ++L.gen;
    const loop = async (first) => {
      if (!L.on || gen !== L.gen) return;
      if (!document.hidden || first) {
        try {
          const lob = await api(P('lobby'));
          if (gen !== L.gen) return;
          const changed = JSON.stringify(lob) !== JSON.stringify(L.lobby);
          L.lobby = lob;
          if (first && lob.mine) return openRoom(lob.mine);
          if (changed && L.screen === 'lobby') drawLobby();
        } catch (e) {
          if (first) { toast(e.message); if (/voice/i.test(e.message)) { L.lobby = { rooms: [], you: null, error: e.message }; drawLobby(); } }
        }
      }
      setTimeout(() => loop(false), 1800);
    };
    loop(!!now);
  }
  async function pollRoom() {
    const gen = ++L.gen;
    const loop = async () => {
      if (!L.on || gen !== L.gen) return;
      if (!document.hidden) {
        try {
          const v = await api(`${P('room')}?id=${encodeURIComponent(L.id)}&rev=${L.rev}`);
          if (gen !== L.gen) return;
          if (v.gone) { toast(t('roomGone')); return toLobby(); }
          if (!v.same) applyRoom(v);
        } catch { /* coba lagi */ }
      }
      setTimeout(loop, 800);
    };
    setTimeout(loop, 800);
  }
  function applyRoom(v) {
    if (!L.on) return;
    const first = L.rev === -1;
    L.room = v; L.rev = v.rev;
    L.screen = 'room';
    if (first || L.gen === 0 || L.polling !== L.id) { L.polling = L.id; pollRoom(); }
    if (v.status === 'waiting') { L.hear = false; L.lastN = -1; L.holdTap = 0; L.built = false; clearTimeout(L.stepT); snakesReset(); unoReset(); chessReset(); pokerReset(); monopolyReset(); L.tkEls = {}; L.disp = {}; drawWaiting(); }
    else if (L.game === 'ludo') drawBoard();
    else drawGame();
  }

  /* ----- kerangka ----- */
  const head = (left, mid, right) => h('div', { class: 'lhead' }, left, mid, right);
  const backBtn = (fn) => h('button', { class: 'lround gold', 'aria-label': t('back'), html: ICON.back, onclick: fn });

  /* ----- lobi ----- */
  function roomCard(r) {
    const n = r.players.length;
    const mineHere = L.lobby.mine === r.id;
    const hostP = r.players[0];
    let btn;
    if (mineHere) btn = h('button', { class: 'lbtn green sm', onclick: () => openRoom(r.id) }, t('join'));
    else if (r.status === 'waiting' && n < r.max) btn = h('button', { class: 'lbtn green sm', onclick: async () => { const v = await call(P('join'), { id: r.id }); if (v) { L.id = r.id; L.rev = -1; applyRoom(v); } } }, t('join'));
    else if (r.status === 'waiting') btn = h('button', { class: 'lbtn grey sm', disabled: true }, t('full'));
    else btn = h('button', { class: 'lbtn blue sm', onclick: () => openRoom(r.id) }, t('watch'));
    return h('div', { class: 'lcard room' }, avatar(hostP || { name: r.host, color: 'r' }, 46),
      h('div', { class: 'lm' }, h('b', {}, r.name), h('div', { class: 'ldots' }, Array.from({ length: r.max }, (_, i) => h('i', { style: `background:${r.players[i] ? (CSS[r.players[i].color] || '#6a5de0') : '#d9ccaa'}` })), h('span', {}, `${n}/${r.max} · ${r.host}`))), btn);
  }
  function gameTabs() {
    const row = h('div', { class: 'lgtabs' }, GAMES.map((g) => h('button', { class: `lgt${g.id === L.game ? ' sel' : ''}${g.ready ? '' : ' dis'}`, disabled: !g.ready, onclick: () => switchGame(g.id) },
      h('span', { class: 'lgi', html: GAME_ICON[g.id] }), h('b', {}, t('g_' + g.id)), !g.ready && h('small', {}, t('soon')))));
    requestAnimationFrame(() => { try { const sel = row.querySelector('.sel'); if (sel && row.scrollWidth > row.clientWidth) row.scrollLeft = Math.max(0, sel.offsetLeft - (row.clientWidth - sel.offsetWidth) / 2); } catch { /* abaikan */ } });
    return row;
  }
  function switchGame(id) {
    if (id === L.game) return;
    L.game = id; L.lobby = null; L.rev = -1;
    drawLobby(); pollLobby(true);
  }
  async function resumeMine() {
    const ready = GAMES.filter((g) => g.ready);
    const res = await Promise.all(ready.map((g) => api(P('lobby', g.id)).then((l) => l.mine && { id: g.id, room: l.mine }).catch(() => null)));
    const hit = res.find(Boolean);
    if (hit) { L.game = hit.id; return openRoom(hit.room); }
    pollLobby(true);
  }
  function drawLobby() {
    if (L.screen !== 'lobby') return;
    const lob = L.lobby;
    const kids = [head(backBtn(() => { stop(); onExit(); }), h('div', { class: 'llogo' }, t('games')), globeBtn()), gameTabs()];
    if (lob?.error) kids.push(h('div', { class: 'lcard lnote' }, lob.error));
    else {
      kids.push(h('div', { class: 'lpanel' }, h('button', { class: 'lbtn orange big', onclick: async () => { const v = await call(P('create'), {}); if (v) { L.id = v.id; L.rev = -1; applyRoom(v); } } }, t('create'))));
      const rooms = lob?.rooms || [];
      const pl = rooms.reduce((a, r) => a + r.players.length, 0);
      kids.push(h('div', { class: 'ltitle2 ltext' }, t('openRooms'), h('small', {}, t('roomsCount', { r: rooms.length, p: pl }))));
      kids.push(h('div', { class: 'lpanel lrooms' }, lob ? (rooms.length ? rooms.map(roomCard) : h('div', { class: 'lcard lnote' }, t('noRooms'))) : h('div', { class: 'lload ltext' }, t('loading'))));
    }
    put(...kids);
  }

  /* ----- ruang tunggu ----- */
  function drawWaiting() {
    const v = L.room, you = v.you, cols = v.colors || COLORS, gname = t('g_' + L.game);
    const by = {}; v.players.forEach((p) => { if (!p.left) by[p.color] = p; });
    const n = Object.keys(by).length;
    const seats = cols.map((k) => {
      const p = by[k];
      if (!p) return h('button', { class: `lseat ${k} lempty`, disabled: !you.playing, onclick: () => act('color', { color: k }) },
        h('div', { class: 'lav lempty' }, h('span', {}, '+')), h('b', {}, t('empty')), h('span', { class: 'lst' }, t('cc')[k] || ''));
      return h('div', { class: `lseat ${k}` }, p.host && h('span', { class: 'lcrown', html: ICON.crown }), avatar(p, 64), h('b', {}, p.id === you.id ? t('you') : p.name), h('span', { class: 'lst' }, t('ready')));
    });
    const act1 = you.playing
      ? (you.host ? h('button', { class: 'lbtn green grow2', disabled: n < (v.min || 2), onclick: () => act('start') }, t('start')) : h('div', { class: 'lcard lnote grow2' }, t('hostStarts')))
      : (n < v.max ? h('button', { class: 'lbtn green grow2', onclick: async () => { const r = await call(P('join'), { id: v.id }); if (r) applyRoom(r); } }, t('join')) : h('div', { class: 'lcard lnote grow2' }, t('watching')));
    put(
      head(backBtn(() => (you.playing ? act('leave') : toLobby())), h('div', { class: 'llogo' }, gname), globeBtn()),
      h('div', { class: 'ltitle2 ltext' }, t('waitingRoom'), h('small', {}, t('playersCount', { n, m: v.max }))),
      h('div', { class: 'lseats' }, seats),
      h('div', { class: 'lpanel' }, h('button', { class: 'lbtn blue', onclick: () => { try { sdk?.commands?.openInviteDialog?.(); } catch { /* tidak didukung */ } } }, t('invite'))),
      L.game === 'monopoly' && h('div', { class: 'lcard mcashopt' }, h('b', {}, t('mStartCash')),
        h('div', { class: 'mcashchips' }, [1500, 3000, 7500, 15000, 30000, 150000].map((c0) => h('button', { class: `mcashchip${(v.opts?.cash || 1500) === c0 ? ' on' : ''}`, disabled: !you.host, onclick: () => act('opts', { opts: { cash: c0 } }) }, `$${c0.toLocaleString('en-US')}`))),
        h('small', {}, t('mStartNote'))),
      h('div', { class: 'lcard lrules' }, h('b', {}, t('rules')), h('div', {}, '• ', t(L.game === 'ludo' ? 'rule1' : `r_${L.game}_1`), h('br'), '• ', t(L.game === 'ludo' ? 'rule2' : `r_${L.game}_2`), h('br'), '• ', t(L.game === 'ludo' ? 'rule3' : `r_${L.game}_3`))),
      you.playing && h('div', { class: 'lhint ltext' }, n < (v.min || 2) ? t('needTwo', { n: v.min || 2 }) : t('changeColor')),
      h('div', { class: 'lactions' }, you.playing && h('button', { class: 'lbtn red', onclick: () => act('leave') }, t('leave')), act1));
  }

  /* ----- papan ----- */
  const pCard = (k, p, v) => {
    const turn = v.turnId && p && v.turnId === p.id && v.status === 'playing';
    const kids = [];
    if (turn) kids.push(h('span', { class: 'lturnbadge' }, p.id === me() ? t('yourTurn') : t('turnOf', { n: p.name })));
    kids.push(avatar(p || { name: '+', color: k }, 44));
    const home = p ? p.tokens.filter((x) => x === -1).length : 0, fin = p ? p.tokens.filter((x) => x === 56).length : 0;
    kids.push(h('div', { class: 'lpn' }, h('b', {}, p ? (p.id === me() ? t('you') : p.name) : t('empty')), h('small', {}, !p ? '' : p.left ? t('left') : fin ? t('finished', { n: fin }) : t('atHome', { n: home })),
      turn && h('div', { class: 'ltimer' }, h('i', { 'data-k': k }))));
    return h('div', { class: `lpcard ${k}${turn ? ' turn' : ''}${p?.left || !p ? ' off' : ''}`, 'data-k': k }, kids);
  };
  function eventText(v) {
    const l = v.last; if (!l) return '';
    const who = v.players.find((p) => p.id === l.id)?.name || '';
    if (l.type === 'triple6') return t('sixes');
    if (l.type === 'nomove') return t('nomove');
    if (l.captured && l.captured.length) return t('captured', { n: v.players.find((p) => p.id === l.captured[0].id)?.name || '' });
    if (l.type === 'left') return `${who} · ${t('left')}`;
    return '';
  }
  function status(v) {
    if (v.status === 'finished') return '';
    const my = v.turnId === me();
    if (my && v.phase === 'roll') return t('tapDice');
    if (my && v.phase === 'move' && v.legal.length) return t('tapToken');
    const p = v.players.find((x) => x.id === v.turnId);
    return p ? t('turnOf', { n: p.name }) : '';
  }
  function placeTokens() {
    const v = L.room; if (!v) return;
    const groups = {};
    const items = [];
    for (const p of v.players) p.tokens.forEach((_, i) => {
      const key = p.color + i;
      const d = L.disp[key] ?? p.tokens[i];
      const [x, y] = pawnXY(p.color, d, i);
      const g = `${x.toFixed(2)},${y.toFixed(2)}`;
      (groups[g] = groups[g] || []).push(key);
      items.push({ key, x, y, g, d });
    });
    for (const it of items) {
      const e = L.tkEls[it.key]; if (!e) continue;
      const grp = groups[it.g], k = grp.indexOf(it.key), n = grp.length;
      const dx = n > 1 ? (k - (n - 1) / 2) * 0.3 : 0;
      e.style.left = `${((it.x + dx) / 15) * 100}%`;
      e.style.top = `${(it.y / 15) * 100}%`;
      e.style.zIndex = String(10 + Math.round(it.y * 2) + (L.disp[it.key] !== L.room.players.find((p) => p.color === it.key[0])?.tokens[+it.key[1]] ? 30 : 0));
      e.classList.toggle('stack', n > 1);
    }
  }
  function hopEl(e) { if (!e) return; e.classList.remove('hop'); void e.offsetWidth; e.classList.add('hop'); }
  function stepLoop() {
    clearTimeout(L.stepT);
    const v = L.room; if (!v) return;
    let moving = false, stepped = false;
    for (const p of v.players) p.tokens.forEach((target, i) => {
      const key = p.color + i, cur = L.disp[key] ?? target;
      if (cur === target) { L.disp[key] = target; return; }
      if (cur >= 0 && target > cur && target - cur <= 8) { L.disp[key] = cur + 1; moving = true; stepped = true; hopEl(L.tkEls[key]); }
      else { L.disp[key] = target; moving = true; }
    });
    placeTokens();
    if (stepped && L.hear) play('step');
    if (moving) L.stepT = setTimeout(stepLoop, 300);
  }
  function legalMark() {
    const v = L.room, mine = v.players.find((p) => p.id === me());
    for (const key of Object.keys(L.tkEls)) L.tkEls[key].classList.remove('hl');
    if (mine && v.legal.length) for (const i of v.legal) L.tkEls[mine.color + i]?.classList.add('hl');
  }
  function buildBoard() {
    const v = L.room;
    const board = h('div', { class: 'lboard', html: boardSvg() });
    const layer = h('div', { class: 'ltokens' });
    L.tkEls = {}; L.disp = {};
    for (const p of v.players) p.tokens.forEach((pos, i) => {
      const e = h('div', { class: `ltk ${p.color}`, html: pawnSvg(p.color), onclick: () => onToken(p.color, i) });
      L.tkEls[p.color + i] = e; L.disp[p.color + i] = pos; layer.append(e);
    });
    board.append(layer);
    L.boardEl = board;
    L.built = true;
    return board;
  }
  function onToken(color, i) {
    const v = L.room;
    const mine = v.players.find((p) => p.id === me());
    if (!mine || mine.color !== color || !v.legal.includes(i)) return;
    act('move', { token: i });
  }
  function drawBoard() {
    const v = L.room, by = {};
    v.players.forEach((p) => { if (!p.left) by[p.color] = p; });
    const fresh = !L.built;
    const board = fresh ? buildBoard() : L.boardEl;
    // dadu: tampil di kartu pemain yang sedang main (atau yang baru melempar)
    const diceHolder = v.status === 'playing' ? (v.diceBy || v.turnId) : null;
    const cards = {};
    COLORS.forEach((k) => { cards[k] = pCard(k, by[k], v); });
    const mineTurn = v.turnId === me() && v.status === 'playing';
    const diceVal = v.dice && v.diceBy ? v.dice : 0;
    // Dadu dilempar dengan animasi di semua kasus (juga saat tidak ada bidak yang bisa jalan atau hanya ada satu pilihan).
    // Kalau giliran langsung pindah ke pemain lain, dadu tetap ditampilkan sebentar dan dadu pemain berikutnya baru muncul sesudahnya.
    const ev = v.last, newEv = !!ev && ev.n !== L.lastN;
    const diceEv = !!ev && ev.dice != null && ['roll', 'nomove', 'move', 'triple6'].includes(ev.type);
    const pickAfterRoll = !!ev && ev.type === 'move' && L.prevEvType === 'roll' && L.prevEvId === ev.id;
    const rolling = newEv && diceEv && !pickAfterRoll;
    if (newEv) {
      L.lastN = ev.n; L.evAt = Date.now(); L.ev = eventText(v); L.prevEvType = ev.type; L.prevEvId = ev.id; if (L.hear) soundFor(v);
      if (rolling && L.hear && v.status === 'playing' && v.turnId !== ev.id) { L.holdTap = Date.now() + 1900; L.holdBy = ev.id; L.holdDice = ev.dice; }
    } else if (!ev) L.lastN = -1;
    const held = Date.now() < (L.holdTap || 0);
    clearTimeout(L.holdT);
    if (held) L.holdT = setTimeout(() => { if (L.on && L.game === 'ludo' && L.room && L.room.status === 'playing') drawBoard(); }, L.holdTap - Date.now() + 40);
    if (L.hear) {
      if (v.status === 'finished' && L.prevStatus !== 'finished') play(v.winner === me() ? 'win' : 'lose', 600);
      else if (v.status === 'playing' && v.turnId === me() && v.phase === 'roll' && !(L.prevTurn === me() && L.prevPhase === 'roll')) play('turn', v.last?.type === 'move' ? 500 : 250);
    }
    L.prevStatus = v.status; L.prevTurn = v.turnId; L.prevPhase = v.phase; L.hear = true;
    for (const k of COLORS) {
      const p = by[k];
      if (!p || v.status !== 'playing') continue;
      // Giliran sudah pindah: dadu pemain sebelumnya tetap tampil di kartunya selama jeda.
      if (held && p.id === L.holdBy && p.id !== v.turnId) { cards[k].append(h('div', { class: 'ldicew' }, diceEl(L.holdDice, `glow${rolling ? ' rolling' : ''}`))); continue; }
      if (p.id !== (v.turnId || diceHolder)) continue;
      const canRoll = mineTurn && v.phase === 'roll' && p.id === me() && !held;
      if (canRoll) {
        cards[k].append(h('div', { class: 'ldicew tapme', onclick: () => act('roll') }, h('span', { class: 'ltap' }, t('tap')), diceEl(5, 'glow idle')));
      } else if (diceVal && v.diceBy === p.id && !held) {
        cards[k].append(h('div', { class: 'ldicew' }, diceEl(diceVal, `glow${rolling ? ' rolling' : ''}`)));
      }
    }
    const msg = (L.ev && Date.now() - L.evAt < 3500 ? L.ev : '') || (held ? '' : status(v));
    const winner = v.status === 'finished' && v.players.find((p) => p.id === v.winner);
    const tot = v.last?.n ?? 0;
    put(
      head(backBtn(() => confirmLeave(v)), h('div', { class: 'lcenter' }, h('div', { class: 'llogo sm' }, t('ludo')), h('div', { class: 'lturnn' }, t('turnN', { n: tot }))), h('div', { class: 'lbtns' }, soundBtn(), globeBtn())),
      h('div', { class: 'lgrid lgludo' },
        h('div', { class: 'lpbar' }, cards.r, cards.g),
        board,
        h('div', { class: 'lpbar bottom' }, cards.b, cards.y),
        h('div', { class: 'lfoot ltext' }, msg)),
      winner && winOverlay(v, winner));
    legalMark();
    stepLoop();
    runTimer(v);
    if (L.ev && Date.now() - L.evAt < 3500) { clearTimeout(L.evT); L.evT = setTimeout(() => { if (L.room && L.screen === 'room') root.querySelector('.lfoot') && (root.querySelector('.lfoot').textContent = status(L.room)); L.ev = ''; }, 3600 - (Date.now() - L.evAt)); }
  }
  function soundFor(v) {
    const l = v.last;
    if (l.type === 'roll' || l.type === 'nomove' || l.type === 'triple6') { play('dice'); if (l.dice === 6) play('six', 480); return; }
    if (l.type === 'move') {
      const steps = Math.max(1, Math.min(8, (l.to ?? 0) - (l.from ?? 0)));
      if (l.captured && l.captured.length) play('capture', steps * 125 + 60);
      else if (l.reached) play('home', steps * 125 + 60);
    }
  }
  function runTimer(v) {
    const bar = root.querySelector('.ltimer i');
    if (!bar || !v.ttl) return;
    bar.style.transition = 'none';
    bar.style.width = `${Math.min(100, (v.ttl / 30000) * 100)}%`;
    void bar.offsetWidth;
    bar.style.transition = `width ${v.ttl}ms linear`;
    bar.style.width = '0%';
  }
  function winOverlay(v, w) {
    const you = w.id === me();
    return h('div', { class: 'lwin' }, h('div', { class: `lwincard ${w.color}` },
      h('span', { class: 'lcrown big', html: ICON.crown }), avatar(w, 84),
      h('div', { class: 'ltitle' }, you ? t('youWin') : t('wins', { n: w.name })),
      h('div', { class: 'lactions' },
        h('button', { class: 'lbtn red', onclick: () => (v.you.playing ? act('leave') : toLobby()) }, t('toLobby')),
        v.you.host ? h('button', { class: 'lbtn green grow2', onclick: () => act('rematch') }, t('playAgain')) : h('div', { class: 'lcard lnote grow2' }, t('hostStarts')))));
  }
  function confirmLeave(v) {
    if (!v.you.playing || v.status !== 'playing') return v.you.playing ? act('leave') : toLobby();
    const box = h('div', { class: 'lwin' }, h('div', { class: 'lwincard' },
      h('div', { class: 'ltitle' }, t('leave') + '?'),
      h('div', { class: 'lactions' },
        h('button', { class: 'lbtn blue', onclick: () => box.remove() }, t('back')),
        h('button', { class: 'lbtn red', onclick: () => { box.remove(); act('leave'); } }, t('leave')))));
    root.append(box);
  }

  // Layar desktop lebar: Uno dan Poker diperbesar (zoom) sampai hampir memenuhi tinggi layar. Chess, Ular Tangga dan Ludo sudah menyesuaikan tinggi layar sendiri.
  function fitDesktop() {
    const grid = root.querySelector('.lgrid');
    if (!grid || (L.game !== 'uno' && L.game !== 'poker')) return;
    grid.style.zoom = '';
    let wide = false; try { wide = matchMedia('(orientation: landscape)').matches; } catch { /* ignore */ }
    if (!wide || innerWidth < 1000 || innerHeight < 560) return;
    let z = 1;
    for (let i = 0; i < 3; i++) {
      grid.style.zoom = String(z);
      const r = grid.getBoundingClientRect(), room = innerHeight - 12;
      const next = Math.max(1, Math.min(1.6, z * (room - r.top / 1) / Math.max(1, r.height)));
      if (Math.abs(next - z) < 0.03) break;
      z = next;
    }
    grid.style.zoom = z > 1.04 ? z.toFixed(2) : '';
  }

  function drawGame() {
    ({ uno: unoDraw, chess: chessDraw, poker: pokerDraw, monopoly: monopolyDraw }[L.game] || snakesDraw)({ h, put, head, backBtn, soundBtn, globeBtn, avatar, t, play, me, act, confirmLeave, winOverlay, toLobby, L, CSS, diceEl, pawnSvg, isMuted }, L.room);
    fitDesktop();
  }

  function redraw() {
    if (!L.on) return;
    if (L.screen === 'lobby') drawLobby();
    else if (L.room) { if (L.room.status === 'waiting') drawWaiting(); else if (L.game === 'ludo') drawBoard(); else drawGame(); }
  }
  onLang(redraw);

  function stop() { L.on = false; L.gen++; clearTimeout(L.stepT); clearTimeout(L.evT); root.hidden = true; }
  return {
    open() {
      L.on = true; L.screen = 'lobby'; L.lobby = null; L.room = null; L.id = null; L.rev = -1; L.built = false; L.polling = null;
      root.hidden = false; document.documentElement.dataset.app = 'ludo';
      drawLobby();
      resumeMine();
    },
    close: stop
  };
}
