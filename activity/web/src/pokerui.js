import { cardFace } from './pokercards.js';
// Tampilan Poker (Texas Hold'em tanpa taruhan). Dipanggil dari ludoui.js; aturan ada di server (activity/pokerMath.js).
const SUIT = {
  h: 'M12 21C5 15 2 11.5 2 8a5 5 0 0 1 10-1.5A5 5 0 0 1 22 8c0 3.5-3 7-10 13z',
  d: 'M12 2l8 10-8 10-8-10z',
  s: 'M12 2c4 5 9 8 9 12a5 5 0 0 1-8 3.5c.3 2 1 3 2.5 4.5h-7c1.5-1.5 2.2-2.5 2.5-4.5A5 5 0 0 1 3 14c0-4 5-7 9-12z',
  c: 'M12 3a4.5 4.5 0 0 0-3.2 7.7A4.5 4.5 0 1 0 11 17.5c-.1 1.7-.7 2.8-2 4h6c-1.3-1.2-1.9-2.3-2-4a4.5 4.5 0 1 0 2.2-6.8A4.5 4.5 0 0 0 12 3z'
};
const suitSvg = (s) => `<svg viewBox="0 0 24 24" style="fill:currentColor;stroke:none"><path d="${SUIT[s]}"/></svg>`;
const rankTxt = (r) => (r === 'T' ? '10' : r);

let S;
const fresh = () => ({ ready: false, lastN: -1, boardN: 0, prevStatus: null, prevTurn: null, timers: [], dealt: false, ev: '', evAt: 0 });
S = fresh();
export function pokerReset() { S.timers.forEach(clearTimeout); S = fresh(); }

function card(h, code, cls = '', delay = 0) {
  if (!code) return h('div', { class: `pcard back ${cls}`, style: delay ? `animation-delay:${delay}ms` : '' }, h('i', {}));
  const col = code[1] === 'h' || code[1] === 'd' ? 'red' : 'blk';
  if (!cls.includes('sm')) return h('div', { class: `pcard face ${cls}`, style: delay ? `animation-delay:${delay}ms` : '', html: cardFace(code) });
  return h('div', { class: `pcard ${col} ${cls}`, style: delay ? `animation-delay:${delay}ms` : '' },
    h('b', { class: 'pr' }, rankTxt(code[0])), h('span', { class: 'ps', html: suitSvg(code[1]) }), h('span', { class: 'pbig', html: suitSvg(code[1]) }));
}

export function pokerDraw(c, v) {
  const { h, t } = c, st = v.state, mine = v.you.id, playing = v.status === 'playing', fin = v.status === 'finished';
  const myTurn = playing && v.turnId === mine && !!st.myTurn;
  const res = st.result, l = st.last, isNew = l && l.n !== S.lastN;
  const nBoard = st.board.length, newFrom = S.ready ? S.boardN : 99;
  if (isNew) {
    S.lastN = l.n;
    if (S.ready) c.play(l.type === 'fold' ? 'capture' : 'step');
  }
  if (S.ready && nBoard > S.boardN) for (let i = S.boardN; i < nBoard; i++) c.play('card', 250 + (i - S.boardN) * 160);
  if (S.ready) {
    if (fin && S.prevStatus !== 'finished') c.play(res?.winners?.includes(mine) ? 'win' : 'lose', 500);
    else if (myTurn && S.prevTurn !== mine) c.play('turn', 300);
  }
  const firstDeal = !S.dealt && playing; if (playing) S.dealt = true;
  if (firstDeal) for (let i = 0; i < 4; i++) c.play('card', i * 130);
  S.prevStatus = v.status; S.prevTurn = v.turnId; S.boardN = nBoard;

  const act = (type) => c.act('act', { action: { type } });
  const bestSet = new Set(fin && res && !res.byFold && res.winners.length ? res.ranks[res.winners[0]].cards : []);
  const showdown = fin && res && !res.byFold;

  // kursi lawan
  const opps = v.players.filter((p) => p.id !== mine);
  const seat = (p) => {
    const folded = st.folded[p.id], isTurn = playing && v.turnId === p.id, won = fin && res?.winners.includes(p.id);
    const hand = showdown && res.hands[p.id];
    let tag = '';
    if (p.left) tag = t('left'); else if (hand) tag = t('pk_' + res.ranks[p.id].cat); else if (folded) tag = t('pFolded');
    else if (isTurn) tag = t('pThink'); else if (st.acted[p.id]) tag = t('pStay'); else tag = '';
    return h('div', { class: `pseat${folded || p.left ? ' off' : ''}${isTurn ? ' turn' : ''}${won ? ' won' : ''}` },
      won && h('span', { class: 'pcrown', html: '<svg width="22" height="16" viewBox="0 0 28 22"><path d="M2 18L4 5l6 6 4-9 4 9 6-6 2 13z" fill="#ffd24d" stroke="#fff" stroke-width="2"/></svg>' }),
      c.avatar(p, 38), h('b', {}, p.name),
      h('div', { class: 'pmini' }, hand ? hand.map((x) => card(h, x, `sm${bestSet.has(x) ? ' hit' : ''}`)) : [card(h, null, 'sm'), card(h, null, 'sm')]),
      h('small', {}, tag), isTurn && h('div', { class: 'ltimer' }, h('i', {})));
  };

  // meja
  const slots = [];
  for (let i = 0; i < 5; i++) {
    const code = st.board[i];
    slots.push(code ? card(h, code, `${i >= newFrom ? 'deal' : ''}${showdown && !bestSet.has(code) ? ' dim' : ''}`, i >= newFrom ? 250 + (i - newFrom) * 160 : 0) : h('div', { class: 'pslot' }));
  }
  const street = t('pStreet' + st.street);

  // kartu saya
  const folded = st.folded[mine], myHand = showdown && res.ranks[mine];
  const mineCards = st.hole.map((x, i) => card(h, x, `big${firstDeal ? ' deal' : ''}${showdown && res.winners.includes(mine) && bestSet.has(x) ? ' hit' : ''}`, firstDeal ? i * 130 : 0));
  const info = !v.you.playing ? '' : (folded ? t('pFolded') : (myHand ? t('pk_' + myHand.cat) : (st.mine ? t('pk_' + st.mine.cat) : '')));

  const mover = v.players.find((p) => p.id === v.turnId);
  const msg = fin ? '' : (folded ? t('pWatching') : (myTurn ? t('pDecide') : (mover ? t('turnOf', { n: mover.name }) : '')));
  const wl = fin && res ? res.winners.map((id) => v.players.find((p) => p.id === id)?.name || '') : [];
  let title = '', sub = '';
  if (fin && res) {
    title = res.winners.length > 1 ? t('pSplit') : (res.winners[0] === mine ? t('youWin') : t('wins', { n: wl[0] }));
    sub = res.byFold ? t('pByFold') : (res.winners.length > 1 ? `${wl.join(', ')} · ${t('pk_' + res.ranks[res.winners[0]].cat)}` : t('pWith', { h: t('pk_' + res.ranks[res.winners[0]].cat) }));
  }
  const panel = fin && h('div', { class: `presult${res?.winners.includes(mine) ? ' mine' : ''}` },
    h('div', { class: 'ltitle' }, title), h('div', { class: 'psub' }, sub),
    h('div', { class: 'lactions' }, h('button', { class: 'lbtn red', onclick: () => (v.you.playing ? c.act('leave') : c.toLobby()) }, t('toLobby')),
      v.you.host ? h('button', { class: 'lbtn green grow2', onclick: () => c.act('rematch') }, t('playAgain')) : h('div', { class: 'lcard lnote grow2' }, t('hostStarts'))));
  const buttons = playing && v.you.playing && !folded && h('div', { class: 'pbtns' },
    h('button', { class: 'lbtn red', disabled: !myTurn, onclick: () => act('fold') }, t('pFold')),
    h('button', { class: 'lbtn green', disabled: !myTurn, onclick: () => act('stay') }, t('pStayBtn')));

  c.put(
    c.head(c.backBtn(() => c.confirmLeave(v)), h('div', { class: 'lcenter' }, h('div', { class: 'llogo sm' }, t('g_poker'))), h('div', { class: 'lbtns' }, c.soundBtn(), c.globeBtn())),
    h('div', { class: 'lgrid' },
      h('div', { class: 'lmain' }, h('div', { class: 'pseats' }, opps.map(seat)),
        h('div', { class: 'ptable' }, h('div', { class: 'pstreet' }, street), h('div', { class: 'pboard' }, slots))),
      h('div', { class: 'lside' }, h('div', { class: 'lfoot ltext' }, msg),
        h('div', { class: `pmine${myTurn ? ' turn' : ''}${folded ? ' off' : ''}` },
          h('div', { class: 'phand' }, mineCards), h('div', { class: 'pinfo' }, info), myTurn && h('div', { class: 'ltimer' }, h('i', {}))),
        buttons, panel)));
  const bar = document.querySelector('#ludo .ltimer i');
  if (bar && v.ttl) { bar.style.transition = 'none'; bar.style.width = `${Math.min(100, (v.ttl / 20000) * 100)}%`; void bar.offsetWidth; bar.style.transition = `width ${v.ttl}ms linear`; bar.style.width = '0%'; }
  S.ready = true;
}
