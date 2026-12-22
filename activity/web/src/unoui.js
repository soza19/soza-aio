// Tampilan Uno. Dipanggil dari ludoui.js; aturan ada di server (activity/unoMath.js).
const CARD = { r: '#e8323c', y: '#f8c21b', g: '#2fae45', b: '#1f7fe3', w: '#1b1b26' };
const SKIP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/></svg>';
const REV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h13l-3-3M20 15H7l3 3"/></svg>';
const QUAD = '<svg viewBox="0 0 24 24"><path d="M12 12V3a9 9 0 0 1 9 9z" fill="#1f7fe3"/><path d="M12 12h9a9 9 0 0 1-9 9z" fill="#f8c21b"/><path d="M12 12v9a9 9 0 0 1-9-9z" fill="#2fae45"/><path d="M12 12H3a9 9 0 0 1 9-9z" fill="#e8323c"/></svg>';

let S;
const fresh = () => ({ from: null, ready: false, lastN: -1, timers: [], pick: null, prevTurn: null, prevStatus: null, ev: '', evAt: 0, topKey: '' });
S = fresh();
export function unoReset() { S.timers.forEach(clearTimeout); document.querySelectorAll('.ufly').forEach((e) => e.remove()); S = fresh(); }

// kartu terbang dari satu tempat ke tempat lain (Web Animations), lalu hilang
const ctr = (r) => [r.left + r.width / 2, r.top + r.height / 2];
function fly(h, card, a, b, delay, c, sc = [1, 1]) {
  if (!a || !b || !document.body.animate) return;
  const el = h('div', { class: 'ufly' }, card ? face(h, card) : back(h));
  el.style.cssText = 'position:fixed;left:0;top:0;width:70px;height:104px;z-index:9999;pointer-events:none;opacity:0';
  document.body.append(el);
  const [x1, y1] = ctr(a), [x2, y2] = ctr(b);
  const at = (x, y, k, r) => `translate(${x - 35}px, ${y - 52}px) scale(${k}) rotate(${r}deg)`;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - 26;
  S.timers.push(setTimeout(() => {
    c.play('card');
    const an = el.animate([
      { transform: at(x1, y1, sc[0], -8), opacity: 1 },
      { transform: at(mx, my, Math.max(sc[0], sc[1]) * 1.12, 4), opacity: 1, offset: 0.5 },
      { transform: at(x2, y2, sc[1], 0), opacity: 1 }], { duration: 420, easing: 'ease-in-out', fill: 'forwards' });
    an.onfinish = () => el.remove();
  }, delay));
  return delay + 420;
}

const sym = (v) => (v === 'S' ? SKIP : v === 'R' ? REV : v === 'D' ? '+2' : v);
function face(h, card, cls = '') {
  const col = card[0], v = card.slice(1);
  const mid = col === 'w' ? (v === '4' ? h('span', { class: 'uw4' }, h('i', { html: QUAD }), '+4') : h('i', { class: 'uq', html: QUAD })) : h('span', { class: 'usym', html: sym(v).startsWith('<') ? sym(v) : '' }, sym(v).startsWith('<') ? null : sym(v));
  const corner = col === 'w' ? (v === '4' ? '+4' : '★') : (v === 'S' || v === 'R' ? '' : sym(v));
  return h('div', { class: `ucard ${col}${v.length ? ' v' + v : ''} ${cls}` }, h('b', { class: 'uc1' }, corner), h('div', { class: 'uoval' }, mid), h('b', { class: 'uc2' }, corner));
}
function fanCards(h, n) {
  const k = Math.min(n, 12), spread = Math.min(84, 9 * k);
  return Array.from({ length: k }, (_, i) => {
    const r = k === 1 ? 0 : -spread / 2 + (spread * i) / (k - 1);
    const el = back(h); el.style.setProperty('--r', `${r.toFixed(1)}deg`); el.style.zIndex = String(i); return el;
  });
}
const back = (h, cls = '') => h('div', { class: `ucard back ${cls}` }, h('div', { class: 'uoval' }, h('span', {}, 'UNO')));

function evText(c, v) {
  const l = v.state.last; if (!l) return '';
  const nm = (id) => v.players.find((p) => p.id === id)?.name || '';
  if (l.type === 'draw') return c.t('uDraw', { n: nm(l.id) });
  if (l.type !== 'play') return '';
  if (l.effect === 'skip') return c.t('uSkip', { n: nm(l.target) });
  if (l.effect === 'reverse') return c.t('uRev');
  if (l.effect === 'draw2') return c.t('uD2', { n: nm(l.target) });
  if (l.effect === 'draw4') return c.t('uD4', { n: nm(l.target) });
  if (l.card[0] === 'w') return c.t('uWild', { n: nm(l.id), c: c.t('cc')[l.color === 'r' ? 'r' : l.color === 'g' ? 'g' : l.color === 'y' ? 'y' : 'b'] });
  return '';
}

export function unoDraw(c, v) {
  const { h, t } = c, st = v.state, mine = v.you.id, playing = v.status === 'playing';
  const myTurn = playing && v.turnId === mine;
  const l = st.last, isNew = l && l.n !== S.lastN;
  if (isNew) {
    S.lastN = l.n; S.evAt = Date.now(); S.ev = evText(c, v);
    if (S.ready) {
      if (l.effect === 'draw2' || l.effect === 'draw4') c.play('capture', 220);
      else if (l.effect === 'skip' || l.effect === 'reverse') c.play('six', 200);
    }
  }
  if (S.ready) {
    if (v.status === 'finished' && S.prevStatus !== 'finished') c.play(v.winner === mine ? 'win' : 'lose', 700);
    else if (playing && myTurn && S.prevTurn !== mine) c.play('turn', 350);
  }
  S.prevStatus = v.status; S.prevTurn = v.turnId;

  const act = (action) => c.act('act', { action });
  const play = (card, el) => {
    if (el) S.from = el.getBoundingClientRect();
    if (card[0] === 'w') { S.pick = card; return redraw(); }
    act({ type: 'play', card });
  };
  const redraw = () => unoDraw(c, c.L.room);

  // lawan
  // Urutan searah jarum jam mulai dari pemain setelah kita, lalu disebar ke tepi meja (kiri, atas, kanan).
  const myIdx = Math.max(0, v.players.findIndex((p) => p.id === mine));
  const opps = [...v.players.slice(myIdx + 1), ...v.players.slice(0, myIdx)].filter((p) => p.id !== mine);
  const SLOTS = { 1: ['T'], 2: ['L', 'R'], 3: ['L', 'T', 'R'], 4: ['L', 'TL', 'TR', 'R'], 5: ['L', 'TL', 'T', 'TR', 'R'] };
  const slots = SLOTS[Math.min(5, opps.length)] || [];
  const oppEls = opps.map((p, i) => {
    const n = st.counts[p.id] ?? 0, turn = playing && v.turnId === p.id;
    return h('div', { 'data-id': p.id, class: `uopp uslot-${slots[i] || 'T'} ${turn ? 'turn' : ''}${p.left ? ' off' : ''}` },
      h('div', { class: 'ufan' }, fanCards(h, p.left ? 0 : n)),
      c.avatar(p, 40), h('b', {}, p.name), h('small', {}, p.left ? t('left') : t('uCards', { n })),
      !p.left && n === 1 && h('span', { class: 'uone' }, t('uOne')),
      turn && h('div', { class: 'ltimer' }, h('i', {})));
  });

  // meja: tumpukan ambil + kartu teratas + warna aktif
  const colorRing = CARD[st.color] || '#fff';
  const topKey = st.top + st.color + (l?.n || 0);
  const drawable = myTurn && !st.canPass;
  const deck = h('div', { class: `udeck${drawable ? ' tapme' : ''}`, onclick: (e) => { if (drawable) { S.from = e.currentTarget.getBoundingClientRect(); act({ type: 'draw' }); } } }, back(h), back(h, 'b2'), h('span', { class: 'udn' }, `${st.deck}`));
  const flying = S.ready && isNew && l.type === 'play';
  const topEl = h('div', { class: 'utop', style: `${flying ? 'visibility:hidden;' : ''}`+`--ring:${colorRing}` }, face(h, st.top));
  S.topKey = topKey;
  const dirEl = h('div', { class: `udir ${st.dir < 0 ? 'ccw' : ''}`, html: REV });

  // tangan
  const mineP = v.players.find((p) => p.id === mine);
  const playableSet = new Set(st.playable);
  const handEls = (st.hand || []).map((card, i) => {
    const ok = playableSet.has(i);
    return h('div', { class: `uh${ok ? ' ok' : ''}${myTurn && !ok ? ' dim' : ''}`, onclick: (e) => ok && play(card, e.currentTarget) }, face(h, card));
  });
  const msgStatus = v.status === 'finished' ? '' : (myTurn ? (st.canPass ? t('uDrawn') : (st.playable.length ? t('uPlayHint') : t('uDrawHint'))) : (v.players.find((p) => p.id === v.turnId) ? t('turnOf', { n: v.players.find((p) => p.id === v.turnId).name }) : ''));
  const msg = (S.ev && Date.now() - S.evAt < 3000 ? S.ev : '') || msgStatus;
  const winner = v.status === 'finished' && v.players.find((p) => p.id === v.winner);

  const picker = S.pick && h('div', { class: 'lwin' }, h('div', { class: 'lwincard' }, h('div', { class: 'ltitle' }, t('uChoose')),
    h('div', { class: 'upick' }, ['r', 'y', 'g', 'b'].map((k) => h('button', { class: `upc ${k}`, 'aria-label': k, onclick: () => { const card = S.pick; S.pick = null; act({ type: 'play', card, color: k }); } }))),
    h('button', { class: 'lbtn blue', onclick: () => { S.pick = null; redraw(); } }, t('back'))));

  c.put(
    c.head(c.backBtn(() => c.confirmLeave(v)), h('div', { class: 'lcenter' }, h('div', { class: 'llogo sm' }, t('g_uno'))), h('div', { class: 'lbtns' }, c.soundBtn(), c.globeBtn())),
    h('div', { class: 'lgrid' }, h('div', { class: 'lmain' }, h('div', { class: 'uarena' }, oppEls, h('div', { class: 'utable' }, deck, h('div', { class: 'umid' }, topEl, dirEl)))),
    h('div', { class: 'lside' }, h('div', { class: 'lfoot ltext' }, msg),
    h('div', { class: `umine${myTurn ? ' turn' : ''}` },
      h('div', { class: 'umeta' }, c.avatar(mineP || { name: '?', color: 'r' }, 30), h('b', {}, t('you')), h('small', {}, t('uCards', { n: (st.hand || []).length })), myTurn && h('div', { class: 'ltimer' }, h('i', {})),
        st.canPass && h('button', { class: 'lbtn orange sm', onclick: () => act({ type: 'pass' }) }, t('uPass'))),
      h('div', { class: 'uhand' }, handEls)))),
    picker, winner && c.winOverlay(v, winner));
  const bar = document.querySelector('#ludo .ltimer i');
  if (bar && v.ttl) { bar.style.transition = 'none'; bar.style.width = `${Math.min(100, (v.ttl / 30000) * 100)}%`; void bar.offsetWidth; bar.style.transition = `width ${v.ttl}ms linear`; bar.style.width = '0%'; }
  if (S.ev && isNew) S.timers.push(setTimeout(() => { const f = document.querySelector('#ludo .lfoot'); if (f && S.ready) f.textContent = msgStatus; S.ev = ''; }, 3100));
  if (S.ready && isNew) {
    const R = (sel) => document.querySelector('#ludo ' + sel)?.getBoundingClientRect();
    const opp = (id) => R(`.uopp[data-id="${id}"]`);
    const deckR = R('.udeck'), topR = R('.utop'), handR = R('.uhand');
    let flew = null, t0 = 0;
    if (l.type === 'play') {
      const me = l.id === mine;
      flew = fly(h, l.card, me ? (S.from || handR) : opp(l.id), topR, 0, c, [me ? 1 : 0.55, 1]);
      if (flew) { t0 = flew; S.timers.push(setTimeout(() => { const e = document.querySelector('#ludo .utop'); if (e) { e.style.visibility = ''; e.classList.add('upopin'); } }, flew - 20)); }
      const n = l.effect === 'draw2' ? 2 : l.effect === 'draw4' ? 4 : 0;
      for (let i = 0; i < n; i++) fly(h, null, deckR, l.target === mine ? handR : opp(l.target), t0 + 80 + i * 170, c, [1, l.target === mine ? 1 : 0.55]);
    } else if (l.type === 'draw') {
      flew = fly(h, null, deckR, l.id === mine ? handR : opp(l.id), 0, c, [1, l.id === mine ? 1 : 0.55]);
    }
    if (!flew) c.play('card');
    S.from = null;
  }
  S.ready = true;
}
