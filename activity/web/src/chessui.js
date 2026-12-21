// Tampilan Catur. Dipanggil dari ludoui.js; semua aturan ada di server (activity/chessMath.js).
const PIECE = {
  P: '<circle cx="22.5" cy="13" r="5.6"/><path d="M15.5 36c0-8 3-11 7-13 4 2 7 5 7 13z"/><rect x="12.5" y="35" width="20" height="4.4" rx="2.2"/>',
  R: '<path d="M12 9h4.2v3.4h4V9h4.6v3.4h4V9H33v9H12z"/><path d="M14.5 18h16v16h-16z"/><rect x="11" y="33.5" width="23" height="5.6" rx="1.6"/>',
  B: '<circle cx="22.5" cy="8.6" r="3.2"/><path d="M22.5 12c5.4 4 8.4 8.2 8.4 13 0 3.6-2.4 5.8-3.6 8.2h-9.6c-1.2-2.4-3.6-4.6-3.6-8.2 0-4.8 3-9 8.4-13z"/><rect x="12.5" y="33.5" width="20" height="5.4" rx="2"/>',
  N: '<path d="M22 9c11 1 17 9 16 30H14.6c0-9 8-9 7-21-2 .8-1 4-4.4 6-2.4 1.6-5.4 4.4-6.4 6.4-1.4-2 .6-4.2.4-6 1.6-2.6 4.6-4.6 5.4-7.2-.6-1.4-1.4-2.4-1.4-2.4 1.6-1.2 4.4-4 6.2-4z"/>',
  Q: '<path d="M9 35.5 7.2 16l8 9.6 3-14.4 4.3 14 4.3-14 3 14.4 8-9.6L36 35.5z"/><circle cx="7" cy="14" r="2.5"/><circle cx="15.2" cy="9.6" r="2.5"/><circle cx="22.5" cy="8" r="2.5"/><circle cx="29.8" cy="9.6" r="2.5"/><circle cx="38" cy="14" r="2.5"/><rect x="10" y="34.5" width="25" height="5" rx="2"/>',
  K: '<rect x="20.9" y="2.6" width="3.2" height="11" rx="1"/><rect x="17" y="6.4" width="11" height="3.2" rx="1"/><path d="M22.5 14c-5.4 0-10.4 4-10.4 10.2 0 4.6 3 7 4.2 8-1 3-3.2 3.6-3.2 6h19c0-2.4-2.2-3-3.2-6 1.2-1 4.2-3.4 4.2-8C32.9 18 27.9 14 22.5 14z"/>'
};
const pieceSvg = (code, cls = '') => {
  const white = code[0] === 'w';
  return `<svg viewBox="0 0 45 45" class="cpc ${cls}" style="fill:${white ? '#fdfdfb' : '#2a2a3a'};stroke:${white ? '#1b1b28' : '#05050c'};stroke-width:1.7;stroke-linejoin:round">${PIECE[code[1]]}${white ? '' : '<path d="M14 33.6h17" style="stroke:#8d8da6;stroke-width:1;fill:none"/>'}</svg>`;
};
const VALUE = { P: 1, N: 3, B: 3, R: 5, Q: 9 };
const START_COUNT = { P: 8, N: 2, B: 2, R: 2, Q: 1 };
const fmt = (ms) => { const s = Math.ceil(ms / 1000), m = Math.floor(s / 60); return `${m}:${String(s % 60).padStart(2, '0')}`; };

let S;
const fresh = () => ({ ready: false, lastN: -1, sel: null, promo: null, confirm: false, timers: [], tick: 0, at: 0, st: null, prevStatus: null, prevTurn: null, ev: '', evAt: 0 });
S = fresh();
export function chessReset() { S.timers.forEach(clearTimeout); clearInterval(S.tick); S = fresh(); }

function captured(board) {
  const left = { w: { ...START_COUNT }, b: { ...START_COUNT } };
  for (const p of board) if (p && p[1] !== 'K') left[p[0]][p[1]]--;
  // bidak yang hilang (dengan menghitung promosi sebagai bidak ekstra, hasilnya bisa negatif -> abaikan)
  const out = { w: [], b: [] }; let score = { w: 0, b: 0 };
  for (const col of ['w', 'b']) for (const t of ['Q', 'R', 'B', 'N', 'P']) for (let i = 0; i < Math.max(0, left[col][t]); i++) { out[col].push(col + t); score[col] += VALUE[t]; }
  return { out, diff: score.b - score.w }; // diff > 0: putih unggul (bidak hitam yang hilang lebih banyak)
}

function resultText(c, v) {
  const r = v.state.result, w = v.players.find((p) => p.id === v.winner);
  const nm = w?.name || '';
  switch (r?.type) {
    case 'checkmate': return c.t('cMate', { n: nm });
    case 'timeout': return c.t('cTime', { n: nm });
    case 'resign': return c.t('cResigned', { n: nm });
    case 'stalemate': return c.t('cStale');
    case 'repetition': return c.t('cRep');
    case 'fifty': return c.t('c50');
    case 'insufficient': return c.t('cInsuf');
    case 'agreement': return c.t('cAgree');
    default: return w ? c.t('wins', { n: nm }) : c.t('cDrawT');
  }
}

export function chessDraw(c, v) {
  const { h, t } = c, st = v.state, mine = v.you.id, playing = v.status === 'playing';
  S.st = st; S.at = Date.now();
  const side = st.side, flip = side === 'b', myTurn = playing && v.turnId === mine && !!side;
  const last = st.last, isNew = last && last.n !== S.lastN;
  if (isNew) {
    S.lastN = last.n; S.sel = null; S.promo = null;
    if (S.ready) {
      c.play('step', 330); if (last.capture) c.play('capture', 360); if (last.check) c.play('six', 160); else if (last.castle || last.promo) c.play('home', 120);
    }
  }
  if (S.ready) {
    if (v.status === 'finished' && S.prevStatus !== 'finished') c.play(v.winner === mine ? 'win' : v.winner ? 'lose' : 'turn', 600);
    else if (myTurn && S.prevTurn !== mine) c.play('turn', 250);
  }
  S.prevStatus = v.status; S.prevTurn = v.turnId;
  if (!myTurn) S.sel = null;

  const act = (action) => c.act('act', { action });
  const pos = (sq) => (flip ? [7 - (sq >> 3), 7 - (sq & 7)] : [sq >> 3, sq & 7]);
  const redraw = () => chessDraw(c, c.L.room);
  const tap = (sq) => {
    if (!myTurn) return;
    const piece = st.board[sq];
    if (S.sel !== null && (st.legal[S.sel] || []).includes(sq)) {
      if (st.promos.includes(`${S.sel}-${sq}`)) { S.promo = { from: S.sel, to: sq }; return redraw(); }
      const from = S.sel; S.sel = null; return act({ type: 'move', from, to: sq });
    }
    S.sel = piece && piece[0] === side && st.legal[sq] ? (S.sel === sq ? null : sq) : null;
    redraw();
  };

  // papan
  const board = h('div', { class: 'cboard' });
  const hint = new Set(S.sel !== null ? (st.legal[S.sel] || []) : []);
  for (let sq = 0; sq < 64; sq++) {
    const [r, col] = pos(sq), p = st.board[sq];
    const dark = (r + col) % 2 === 1;
    const cls = ['csq', dark ? 'dk' : 'lt'];
    if (last && (sq === last.from || sq === last.to)) cls.push('lm');
    if (S.sel === sq) cls.push('sel');
    if (st.check === sq) cls.push('chk');
    const kids = [];
    if (col === 0) kids.push(h('i', { class: 'crk' }, String(8 - (flip ? 7 - r : r))));
    if (r === 7) kids.push(h('i', { class: 'cfl' }, 'abcdefgh'[flip ? 7 - col : col]));
    if (hint.has(sq)) kids.push(h('span', { class: p ? 'cring' : 'cdot' }));
    if (p) {
      const pc = h('div', { class: 'cp', html: pieceSvg(p) });
      if (isNew && S.ready && sq === last.to) { const [fr, fc] = pos(last.from); pc.style.setProperty('--dx', `${(fc - col) * 100}%`); pc.style.setProperty('--dy', `${(fr - r) * 100}%`); pc.classList.add('slide'); }
      kids.push(pc);
    }
    const el = h('div', { class: cls.join(' '), style: `grid-row:${r + 1};grid-column:${col + 1}`, onclick: () => tap(sq) }, kids);
    board.append(el);
  }

  // jam
  const clockEls = {};
  const strip = (pSide) => {
    const idx = pSide === 'w' ? 0 : 1, p = v.players[idx];
    const cap = captured(st.board), lead = pSide === 'w' ? cap.diff : -cap.diff;
    const mineCaps = cap.out[pSide === 'w' ? 'b' : 'w'];
    const turn = playing && st.turn === pSide;
    const clk = h('div', { class: `cclk${turn ? ' on' : ''}` }, fmt(st.clock[pSide])); clockEls[pSide] = clk;
    return h('div', { class: 'cstrip' }, c.avatar(p ? { ...p, color: pSide === 'w' ? 'w' : 'k' } : { name: '?', color: 'w' }, 34),
      h('div', { class: 'cnm' }, h('b', {}, p ? (p.id === mine ? t('you') : p.name) : ''),
        h('div', { class: 'ccap' }, mineCaps.map((x) => h('span', { html: pieceSvg(x, 'sm') })), lead > 0 && h('em', {}, `+${lead}`))), clk);
  };
  const top = strip(flip ? 'w' : 'b'), bottom = strip(flip ? 'b' : 'w');

  const mover = v.players.find((p) => p.id === v.turnId);
  const status = v.status === 'finished' ? '' : (st.check >= 0 && st.turn === side ? t('cCheck') : (myTurn ? t('yourTurn') : (mover ? t('turnOf', { n: mover.name }) : '')));
  const offer = st.drawOffer;
  const canAct = playing && !!side;
  const buttons = canAct && h('div', { class: 'cact' },
    offer && offer !== mine
      ? [h('span', { class: 'cofr' }, t('cOffer', { n: v.players.find((p) => p.id === offer)?.name || '' })), h('button', { class: 'lbtn green sm', onclick: () => act({ type: 'acceptDraw' }) }, t('cAccept')), h('button', { class: 'lbtn red sm', onclick: () => act({ type: 'declineDraw' }) }, t('cDecline'))]
      : [h('button', { class: 'lbtn blue sm', disabled: !!offer, onclick: () => act({ type: 'offerDraw' }) }, offer ? t('cOffered') : t('cDrawBtn')), h('button', { class: 'lbtn red sm', onclick: () => { S.confirm = true; redraw(); } }, t('cResign'))]);
  const moves = h('div', { class: 'cmoves' }, st.moves.map((m, i) => h('span', { class: i === st.moves.length - 1 ? 'cur' : '' }, i % 2 === 0 ? `${i / 2 + 1}. ${m}` : m)));

  const promoBox = S.promo && h('div', { class: 'lwin' }, h('div', { class: 'lwincard' }, h('div', { class: 'ltitle' }, t('cPromote')),
    h('div', { class: 'cpromo' }, ['Q', 'R', 'B', 'N'].map((k) => h('button', { class: 'cpb', html: pieceSvg(side + k), onclick: () => { const m = S.promo; S.promo = null; act({ type: 'move', from: m.from, to: m.to, promo: k }); } }))),
    h('button', { class: 'lbtn blue', onclick: () => { S.promo = null; redraw(); } }, t('back'))));
  const confirm = S.confirm && h('div', { class: 'lwin' }, h('div', { class: 'lwincard' }, h('div', { class: 'ltitle' }, t('cResignQ')),
    h('div', { class: 'lactions' }, h('button', { class: 'lbtn blue', onclick: () => { S.confirm = false; redraw(); } }, t('back')), h('button', { class: 'lbtn red', onclick: () => { S.confirm = false; act({ type: 'resign' }); } }, t('cResign')))));
  const w = v.status === 'finished' && v.players.find((p) => p.id === v.winner);
  const end = v.status === 'finished' && h('div', { class: 'lwin' }, h('div', { class: `lwincard${w ? ' ' + (w.color === 'k' ? 'k' : 'w') : ''}` },
    w ? [h('span', { class: 'lcrown big', html: '<svg width="28" height="22" viewBox="0 0 28 22"><path d="M2 18L4 5l6 6 4-9 4 9 6-6 2 13z" fill="#ffd24d" stroke="#fff" stroke-width="2"/></svg>' }), c.avatar(w, 84)] : null,
    h('div', { class: 'ltitle' }, w ? (w.id === mine ? t('youWin') : t('wins', { n: w.name })) : t('cDrawT')),
    h('div', { class: 'cres' }, resultText(c, v)),
    h('div', { class: 'lactions' }, h('button', { class: 'lbtn red', onclick: () => (v.you.playing ? c.act('leave') : c.toLobby()) }, t('toLobby')),
      v.you.host ? h('button', { class: 'lbtn green grow2', onclick: () => c.act('rematch') }, t('playAgain')) : h('div', { class: 'lcard lnote grow2' }, t('hostStarts')))));

  c.put(
    c.head(c.backBtn(() => c.confirmLeave(v)), h('div', { class: 'lcenter' }, h('div', { class: 'llogo sm' }, t('g_chess'))), h('div', { class: 'lbtns' }, c.soundBtn(), c.globeBtn())),
    h('div', { class: 'lgrid' }, h('div', { class: 'lmain' }, top, board, bottom), h('div', { class: 'lside' }, h('div', { class: 'lfoot ltext' }, status), buttons, moves)),
    promoBox, confirm, end);
  const mv = document.querySelector('#ludo .cmoves'); if (mv) mv.scrollLeft = mv.scrollWidth;

  // jam berjalan (lokal, dikoreksi tiap data baru dari server)
  clearInterval(S.tick);
  if (playing) S.tick = setInterval(() => {
    const el = clockEls[st.turn]; if (!el || !el.isConnected) return;
    const left = Math.max(0, st.clock[st.turn] - (Date.now() - S.at));
    el.textContent = fmt(left); el.classList.toggle('low', left < 30000);
  }, 250);
  S.ready = true;
}
