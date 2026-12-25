import B from '../../monopolyBoard.js';
// Tampilan Monopoli. Dipanggil dari ludoui.js; semua aturan ada di server (activity/monopolyMath.js).
let BD = B.scaleBoard(1), SQ = BD.sq; // nilai uang mengikuti modal awal room (dikali k)
const fmt = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
const short = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1000)}K` : n >= 1000 ? `${+(n / 1000).toFixed(1)}K` : `${n}`);
const MAXMS = { roll: 45000, buy: 40000, end: 60000, debt: 90000, auction: 20000, trade: 45000 };

// petak -> baris/kolom di grid 11x11: START kiri-bawah, jalan naik ke kiri, Penjara kiri-atas, Parkir kanan-atas, Masuk Penjara kanan-bawah (searah jarum jam)
const rc = (i) => {
  if (i <= 10) return [10 - i, 0];
  if (i <= 20) return [0, i - 10];
  if (i <= 30) return [i - 20, 10];
  return [10, 10 - (i - 30)];
};

const IC = {
  go: '<svg viewBox="0 0 24 24"><path d="M12 20V5M5 12l7-7 7 7" style="stroke:#c62828;stroke-width:3.2;fill:none;stroke-linecap:round;stroke-linejoin:round"/></svg>',
  jail: '<svg viewBox="0 0 24 24" style="stroke:#444;stroke-width:2.4;fill:none;stroke-linecap:round"><rect x="4" y="4" width="16" height="16" rx="2" style="fill:#ffb74d"/><path d="M9 4v16M15 4v16"/></svg>',
  park: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" style="fill:#1e88e5;stroke:none"/><path d="M9 18V7h4a3 3 0 0 1 0 6H9" style="stroke:#fff;stroke-width:2.6;fill:none;stroke-linecap:round"/></svg>',
  gotojail: '<svg viewBox="0 0 24 24"><path d="M5 18v-5a7 7 0 0 1 14 0v5z" style="fill:#e53935;stroke:#7f1d1d;stroke-width:1.6"/><path d="M3 20h18M12 3v2" style="stroke:#7f1d1d;stroke-width:2;fill:none;stroke-linecap:round"/></svg>',
  chance: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3" style="fill:#ff8f00;stroke:#8a4b00;stroke-width:1.4"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .8-1 1.7M12 16.3v.4" style="stroke:#fff;stroke-width:2.2;fill:none;stroke-linecap:round"/></svg>',
  cc: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3" style="fill:#29b6f6;stroke:#075985;stroke-width:1.4"/><path d="M12 17s-5-3-5-6.2A2.8 2.8 0 0 1 12 9a2.8 2.8 0 0 1 5 1.8C17 14 12 17 12 17z" style="fill:#fff;stroke:none"/></svg>',
  tax: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" style="fill:#ffd54f;stroke:#8a6d00;stroke-width:1.6"/><path d="M14.5 9c-.6-.8-1.5-1-2.5-1-1.3 0-2.3.6-2.3 1.7 0 2.4 5 1.1 5 3.6 0 1.1-1 1.8-2.6 1.8-1 0-2-.4-2.6-1.2M12 6.5V8m0 8v1.5" style="stroke:#6b4f00;stroke-width:1.6;fill:none;stroke-linecap:round"/></svg>',
  rail: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="12" rx="3" style="fill:#455a64;stroke:none"/><rect x="7.5" y="6.5" width="9" height="4" rx="1" style="fill:#cfd8dc;stroke:none"/><circle cx="9" cy="13" r="1.1" style="fill:#ffeb3b;stroke:none"/><circle cx="15" cy="13" r="1.1" style="fill:#ffeb3b;stroke:none"/><path d="M8 20l2-4M16 20l-2-4M5 20h14" style="stroke:#455a64;stroke-width:1.8;fill:none;stroke-linecap:round"/></svg>',
  power: '<svg viewBox="0 0 24 24"><path d="M13 2L5 14h6l-1 8 9-13h-6z" style="fill:#fdd835;stroke:#8a6d00;stroke-width:1.4;stroke-linejoin:round"/></svg>',
  water: '<svg viewBox="0 0 24 24"><path d="M12 3s6 6.3 6 10.5a6 6 0 0 1-12 0C6 9.3 12 3 12 3z" style="fill:#4fc3f7;stroke:#01579b;stroke-width:1.5"/></svg>'
};
const nameSize = (n) => (n.length > 9 ? 0.135 : n.length > 7 ? 0.155 : 0.18);
const sqIcon = (s) => IC[s.t === 'tax' ? 'tax' : s.t === 'util' ? (s.n === 'power' ? 'power' : 'water') : s.t === 'gotojail' ? 'gotojail' : s.t];

const fresh = () => ({ ready: false, lastN: 0, rollN: -1, disp: {}, stepT: 0, modal: null, tr: null, card: null, cardT: 0, rolling: 0, scroll: 0, prevTurn: null, prevStatus: null, tickT: 0 });
let S = fresh();
export function monopolyReset() { clearTimeout(S.stepT); clearTimeout(S.cardT); S = fresh(); }

export function monopolyDraw(c, v) {
  const { h, t } = c, st = v.state;
  if (BD.k !== (st.k || 1)) { BD = B.scaleBoard(st.k || 1); SQ = BD.sq; }
  const mine = v.you.id, playing = v.status === 'playing', fin = v.status === 'finished';
  const pl = (id) => v.players.find((p) => p.id === id);
  const nm = (id) => pl(id)?.name || '?';
  const myTurn = playing && v.turnId === mine && !st.out[mine];
  const inGame = v.you.playing && !st.out[mine];
  const act = (type, extra = {}) => c.act('act', { action: { type, ...extra } });
  const ownerColor = (sq) => { const o = st.own[sq]; return o ? (c.CSS[pl(o.o)?.color] || '#888') : null; };
  const sqName = (i) => { const s = SQ[i]; if (s.t === 'prop' || s.t === 'rail') return s.n; if (s.t === 'util') return t('m' + s.n); const k = { go: 'mStart', chance: 'mChance', cc: 'mChest', jail: 'mJailSq', park: 'mPark', gotojail: 'mGoJail' }[s.t]; if (k) return t(k); return t(s.k === 'income' ? 'mIncome' : 'mLuxury'); };

  /* ---------- event baru: suara, kartu, dadu ---------- */
  const evText = (e) => {
    const V = { n: nm(e.id), o: nm(e.to), m: fmt(e.amt || 0), s: e.sq != null ? sqName(e.sq) : '' };
    switch (e.type) {
      case 'roll': return t('me_roll', { ...V, a: e.d[0], b: e.d[1] });
      case 'card': { const def = (e.deck === 'c' ? BD.chance : BD.chest)[e.c]; return t('me_card', { ...V, c: cardText(def) }); }
      case 'trade': return t('me_trade', V);
      case 'mortgage': return t('me_mort', V);
      case 'unmortgage': return t('me_unmort', V);
      case 'auction': return t('me_auction', V);
      case 'eachpay': return t('me_eachpay', { ...V, m: fmt(e.n) });
      default: return t('me_' + e.type, V);
    }
  };
  const cardText = (def) => t('mc_' + def.k, { n: fmt(def.n || 0), s: def.s != null ? sqName(def.s) : '', h: fmt(def.h || 0), k: fmt(def.hot || 0) });
  if (st.last) {
    if (!S.ready) { S.lastN = st.last.n; S.rollN = st.rollN; for (const p of v.players) S.disp[p.id] = st.pos[p.id] ?? 0; }
    else if (st.last.n > S.lastN) {
      const fresh2 = st.log.filter((e) => e.n > S.lastN);
      S.lastN = st.last.n;
      for (const e of fresh2) {
        if (e.type === 'roll') c.play('dice');
        else if (['buy', 'won', 'build', 'unmortgage', 'trade'].includes(e.type)) c.play('home', 350);
        else if (['rent', 'tax', 'jail', 'eachpay'].includes(e.type)) c.play('capture', 450);
        else if (e.type === 'card') { c.play('card', 250); S.card = { e, until: Date.now() + 4200 }; clearTimeout(S.cardT); S.cardT = setTimeout(() => { S.card = null; if (c.L.on && c.L.game === 'monopoly' && c.L.room) monopolyDraw(c, c.L.room); }, 4300); }
        else if (e.type === 'go') c.play('six');
        else if (e.type === 'bankrupt') c.play('lose', 300);
      }
    }
  } else S.ready = true;
  const rolling = S.ready && st.rollN !== S.rollN; S.rollN = st.rollN;
  if (S.ready) {
    if (fin && S.prevStatus !== 'finished') c.play(v.winner === mine ? 'win' : 'lose', 500);
    else if (myTurn && S.prevTurn !== mine && st.phase === 'roll') c.play('turn', 300);
  }
  S.prevStatus = v.status; S.prevTurn = v.turnId;

  /* ---------- papan ---------- */
  const tiles = SQ.map((s, i) => {
    const [r, col] = rc(i), o = st.own[i];
    const side = i < 10 ? 'b' : i < 20 ? 'l' : i < 30 ? 't' : 'r';
    const corner = i % 10 === 0;
    const kids = [];
    if (s.t === 'prop') {
      const hs = o ? o.h : 0;
      kids.push(h('div', { class: 'mband', style: `background:${B.GROUP_INFO[s.g].color}` }, hs === 5 ? h('i', { class: 'mhotel' }) : Array.from({ length: hs }, () => h('i', { class: 'mhouse' }))));
      kids.push(h('b', { class: 'mn', style: `font-size:calc(var(--u) * ${nameSize(s.n)})` }, s.n), h('span', { class: 'mp' }, `$${short(s.p)}`));
    } else if (s.t === 'rail' || s.t === 'util') {
      kids.push(h('span', { class: 'mi', html: sqIcon(s) }), h('b', { class: 'mn' }, s.t === 'rail' ? s.n.replace('Stasiun ', '') : ''), h('span', { class: 'mp' }, `$${short(s.p)}`));
    } else if (s.t === 'tax') kids.push(h('span', { class: 'mi' , html: sqIcon(s) }), h('span', { class: 'mp' }, `$${short(s.a)}`));
    else kids.push(h('span', { class: 'mi big', html: sqIcon(s) }), corner && h('b', { class: 'mn', style: 'font-size:calc(var(--u) * 0.15)' }, s.t === 'go' ? t('mStart') : s.t === 'jail' ? t('mJailSq') : s.t === 'park' ? t('mPark') : t('mGoJail')));
    if (o) kids.push(h('u', { class: 'mown', style: `background:${ownerColor(i)}` }));
    return h('button', { class: `mt ${side}${corner ? ' corner' : ''}${o?.m ? ' mort' : ''}${S.modal?.sq === i ? ' sel' : ''}`, style: `grid-row:${r + 1};grid-column:${col + 1}`, onclick: () => { S.modal = { k: 'tile', sq: i }; redraw(); } }, kids);
  });

  // bidak (pindah satu petak demi satu petak)
  const tokLayer = h('div', { class: 'mtokens' });
  const tokEls = {};
  for (const p of v.players) if (!st.out[p.id] && !p.left) {
    const e = h('div', { class: `mtok${st.jail.includes(p.id) ? ' jailed' : ''}`, style: `background:${c.CSS[p.color] || '#888'}` }, (p.name || '?').trim().charAt(0).toUpperCase());
    if (p.avatar) { const img = h('img', { src: p.avatar, alt: '', draggable: 'false' }); img.onerror = () => img.remove(); e.append(img); }
    tokEls[p.id] = e; tokLayer.append(e);
  }
  const place = () => {
    const groups = {};
    for (const id of Object.keys(tokEls)) (groups[S.disp[id] ?? 0] = groups[S.disp[id] ?? 0] || []).push(id);
    for (const [sqi, list] of Object.entries(groups)) list.forEach((id, k) => {
      const [r, col] = rc(+sqi), n = list.length;
      const dx = n > 1 ? ((k % 3) - (Math.min(n, 3) - 1) / 2) * 0.3 : 0, dy = n > 1 ? (Math.floor(k / 3) - 0.3) * 0.34 : 0;
      tokEls[id].style.left = `${((col + 0.5 + dx) / 11) * 100}%`;
      tokEls[id].style.top = `${((r + 0.5 + dy) / 11) * 100}%`;
      tokEls[id].style.zIndex = String(5 + k);
    });
  };
  const stepLoop = () => {
    clearTimeout(S.stepT);
    let moving = false;
    for (const id of Object.keys(tokEls)) {
      const target = st.pos[id], cur = S.disp[id] ?? target;
      if (cur === target) { S.disp[id] = target; continue; }
      const fwd = (target - cur + 40) % 40;
      if (fwd <= 12 && !(st.jail.includes(id) && target === 10)) { S.disp[id] = (cur + 1) % 40; moving = true; tokEls[id].classList.remove('hop'); void tokEls[id].offsetWidth; tokEls[id].classList.add('hop'); if (S.ready) c.play('step'); }
      else S.disp[id] = target;
    }
    place();
    if (moving) S.stepT = setTimeout(stepLoop, 170);
  };

  const D = st.dice || [1, 1];
  const dice = h('div', { class: 'mdice' }, c.diceEl(D[0], `glow${rolling ? ' rolling' : ''}`), c.diceEl(D[1], `glow${rolling ? ' rolling' : ''}`));

  /* ---------- panel tengah ---------- */
  const center = [];
  const cur = pl(v.turnId);
  const lastRoll = st.dice ? D[0] + D[1] : 0;
  center.push(h('div', { class: 'mtitle' }, t('g_monopoly')));
  center.push(st.rollN ? dice : h('div', { class: 'mdice ghost' }, c.diceEl(1), c.diceEl(1)));
  let msg = '', btns = [];
  if (fin) msg = '';
  else if (st.phase === 'auction') msg = t('mAuctionT') + ': ' + sqName(st.auction.sq);
  else if (!cur) msg = '';
  else if (myTurn) {
    if (st.phase === 'roll') {
      msg = st.jail.includes(mine) ? t('mInJail') : t('mYourRoll');
      btns.push(h('button', { class: 'lbtn green', disabled: !!st.trade, onclick: () => act('roll') }, t('mRoll')));
      if (st.can.jailPay) btns.push(h('button', { class: 'lbtn orange', onclick: () => act('jailpay') }, t('mJailPay', { n: fmt(st.jailFine) })));
      if (st.can.jailCard) btns.push(h('button', { class: 'lbtn blue', onclick: () => act('jailcard') }, t('mJailCard')));
    } else if (st.phase === 'buy') {
      msg = t('mBuyAsk', { s: sqName(st.buyFor), m: fmt(SQ[st.buyFor].p) });
      btns.push(h('button', { class: 'lbtn green', onclick: () => act('buy') }, t('mBuy')), h('button', { class: 'lbtn orange', onclick: () => act('decline') }, t('mAuctionBtn')));
    } else if (st.phase === 'end') {
      msg = t('mYourEnd');
      btns.push(h('button', { class: 'lbtn green', disabled: !!st.trade, onclick: () => act('end') }, t('mEnd')));
    } else if (st.phase === 'debt' && st.owed) {
      msg = t('mDebt', { m: fmt(st.owed.amt), w: st.owed.to === 'bank' || st.owed.to === 'each' ? t('mBank') : nm(st.owed.to) });
      btns.push(h('button', { class: 'lbtn blue', onclick: () => { S.modal = { k: 'props' }; redraw(); } }, t('mProps')), h('button', { class: 'lbtn red', onclick: () => act('bankrupt') }, t('mBankrupt')));
    }
  } else msg = t('mWaitFor', { n: cur.name }) + (cur && st.jail.includes(cur.id) ? ` · ${t('mInJail')}` : '');
  if (st.trade && st.trade.from === mine) { msg = t('mWaitTrade', { n: nm(st.trade.to) }); btns = [h('button', { class: 'lbtn red', onclick: () => act('tradecancel') }, t('mCancel'))]; }
  center.push(h('div', { class: 'mmsg' }, msg), h('div', { class: 'mbtns' }, btns));
  if (playing && v.ttl) center.push(h('div', { class: 'ltimer mtimer' }, h('i', {})));
  if (S.card && Date.now() < S.card.until) {
    const def = (S.card.e.deck === 'c' ? BD.chance : BD.chest)[S.card.e.c];
    center.push(h('div', { class: `mcard ${S.card.e.deck}` }, h('b', {}, t(S.card.e.deck === 'c' ? 'mChance' : 'mChest')), h('span', {}, cardText(def)), h('small', {}, nm(S.card.e.id))));
  }

  /* ---------- daftar pemain ---------- */
  const worth = (id) => st.cash[id] + st.own.reduce((a, o, i) => a + (o && o.o === id ? (o.m ? SQ[i].p / 2 : SQ[i].p) + (SQ[i].h || 0) * o.h : 0), 0);
  const rows = v.players.filter((p) => !p.left || st.out[p.id]).map((p) => {
    const out = st.out[p.id] || p.left, isTurn = playing && v.turnId === p.id;
    const props = st.own.map((o, i) => (o && o.o === p.id ? i : -1)).filter((i) => i >= 0);
    const dots = props.map((i) => h('i', { class: st.own[i].m ? 'mort' : '', style: `background:${SQ[i].g ? B.GROUP_INFO[SQ[i].g].color : SQ[i].t === 'rail' ? '#455a64' : '#fdd835'}` }));
    return h('div', { class: `mpl${isTurn ? ' turn' : ''}${out ? ' off' : ''}${p.id === mine ? ' me' : ''}` },
      c.avatar(p, 34),
      h('div', { class: 'mpi' }, h('b', {}, p.id === mine ? t('mYou') : p.name), h('div', { class: 'mdots' }, dots)),
      h('div', { class: 'mcash' }, out ? t('mOut') : fmt(st.cash[p.id]), !out && h('small', {}, `${st.jail.includes(p.id) ? '🔒 ' : ''}${st.free[p.id] ? '🎟 ' + st.free[p.id] + ' ' : ''}≈${fmt(worth(p.id))}`)),
      isTurn && h('div', { class: 'ltimer' }, h('i', {})));
  });

  const recent = st.log.slice(-3).reverse().map((e) => h('div', { class: 'mlg' }, evText(e)));
  const actions = h('div', { class: 'mrow' },
    h('button', { class: 'lbtn blue sm', onclick: () => { S.modal = { k: 'props' }; redraw(); } }, t('mProps')),
    h('button', { class: 'lbtn orange sm', disabled: !(playing && inGame && v.players.filter((p) => !st.out[p.id] && !p.left).length > 1), onclick: () => { S.tr = S.tr || { to: null, give: { cash: 0, props: [], free: 0 }, take: { cash: 0, props: [], free: 0 } }; S.modal = { k: 'trade' }; redraw(); } }, t('mTrade')),
    h('button', { class: 'lbtn grey sm', onclick: () => { S.modal = { k: 'log' }; redraw(); } }, t('mLogBtn')));

  /* ---------- jendela (modal) ---------- */
  const sheet = (title, body, extra = {}) => h('div', { class: 'mmodal', onclick: (e) => { if (e.target.classList.contains('mmodal') && !extra.lock) { S.modal = null; redraw(); } } },
    h('div', { class: 'msheet' }, h('div', { class: 'mshead', style: extra.color ? `background:${extra.color}` : '' }, h('b', {}, title), !extra.lock && h('button', { class: 'lround red sm', 'aria-label': t('mClose'), html: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>', onclick: () => { S.modal = null; redraw(); } })), h('div', { class: 'msbody' }, body)));
  const tileBody = (i) => {
    const s = SQ[i], o = st.own[i], rowsx = [];
    const kv = (k, val, cls = '') => h('div', { class: `mkv ${cls}` }, h('span', {}, k), h('b', {}, val));
    if (s.t === 'prop') {
      rowsx.push(kv(t('mPrice'), fmt(s.p)), kv(t('mRent'), fmt(s.r[0])), kv(t('mRentSet'), fmt(s.r[0] * 2)));
      for (let n = 1; n <= 4; n++) rowsx.push(kv(t('mRentH', { n }), fmt(s.r[n])));
      rowsx.push(kv(t('mRentHotel'), fmt(s.r[5])), kv(t('mHouseCost'), fmt(s.h)), kv(t('mMortVal'), fmt(s.p / 2)));
    } else if (s.t === 'rail') {
      rowsx.push(kv(t('mPrice'), fmt(s.p)));
      [25, 50, 100, 200].forEach((r, n) => rowsx.push(kv(t('mRentRail', { n: n + 1 }), fmt(r * BD.k))));
      rowsx.push(kv(t('mMortVal'), fmt(s.p / 2)));
    } else if (s.t === 'util') rowsx.push(kv(t('mPrice'), fmt(s.p)), kv(t('mRentUtil1'), `${BD.k > 1 ? BD.k + ' x ' : ''}4x`), kv(t('mRentUtil2'), `${BD.k > 1 ? BD.k + ' x ' : ''}10x`), kv(t('mMortVal'), fmt(s.p / 2)));
    else if (s.t === 'tax') rowsx.push(kv(t('mPrice'), fmt(s.a)));
    if (['prop', 'rail', 'util'].includes(s.t)) {
      rowsx.push(h('div', { class: 'mkv own' }, h('span', {}, t('mOwner')), o ? h('b', {}, nm(o.o), o.m ? ` · ${t('mMortgaged')}` : '') : h('b', {}, t('mUnowned'))));
      const bt = [];
      if (o && o.o === mine && inGame) {
        if (st.can.build.includes(i)) bt.push(h('button', { class: 'lbtn green sm', onclick: () => act('build', { sq: i }) }, `${t('mBuild')} ${fmt(s.h)}`));
        if (st.can.sell.includes(i)) bt.push(h('button', { class: 'lbtn orange sm', onclick: () => act('sell', { sq: i }) }, t('mSell')));
        if (st.can.mort.includes(i)) bt.push(h('button', { class: 'lbtn blue sm', onclick: () => act('mortgage', { sq: i }) }, `${t('mMort')} +${fmt(s.p / 2)}`));
        if (st.can.unmort.includes(i)) bt.push(h('button', { class: 'lbtn green sm', onclick: () => act('unmortgage', { sq: i }) }, `${t('mRedeem')} ${fmt(Math.ceil(s.p / 2 * 1.1))}`));
      }
      if (bt.length) rowsx.push(h('div', { class: 'mrow wrap' }, bt));
    }
    return rowsx;
  };
  const propsBody = () => {
    const my = st.own.map((o, i) => (o && o.o === mine ? i : -1)).filter((i) => i >= 0);
    const out = [h('div', { class: 'mkv head' }, h('span', {}, t('mCash')), h('b', {}, fmt(st.cash[mine] || 0))), (st.auction || st.trade) && h('div', { class: 'mnote' }, t('mManageNote'))];
    if (!my.length) out.push(h('div', { class: 'mnote' }, t('mNoProps')));
    for (const i of my) {
      const s = SQ[i], o = st.own[i];
      const b = [];
      if (inGame) {
        if (st.can.build.includes(i)) b.push(h('button', { class: 'mbtn g', onclick: () => act('build', { sq: i }) }, '+'));
        if (st.can.sell.includes(i)) b.push(h('button', { class: 'mbtn o', onclick: () => act('sell', { sq: i }) }, '−'));
        if (st.can.mort.includes(i)) b.push(h('button', { class: 'mbtn b', onclick: () => act('mortgage', { sq: i }) }, 'M'));
        if (st.can.unmort.includes(i)) b.push(h('button', { class: 'mbtn g', onclick: () => act('unmortgage', { sq: i }) }, 'R'));
      }
      out.push(h('div', { class: `mprow${o.m ? ' mort' : ''}` }, h('i', { class: 'mchip', style: `background:${s.g ? B.GROUP_INFO[s.g].color : s.t === 'rail' ? '#455a64' : '#fdd835'}` }),
        h('button', { class: 'mpn', onclick: () => { S.modal = { k: 'tile', sq: i, back: 'props' }; redraw(); } }, sqName(i), o.h ? h('small', {}, o.h === 5 ? ` ${t('mRentHotel')}` : ` ${'■'.repeat(o.h)}`) : '', o.m ? h('small', {}, ` ${t('mMortgaged')}`) : ''), h('div', { class: 'mpb' }, b)));
    }
    out.push(h('div', { class: 'mnote' }, t('mSupply', { h: st.supply.h, k: st.supply.k })));
    return out;
  };
  const sideChips = (id, side, key) => {
    const list = st.own.map((o, i) => (o && o.o === id ? i : -1)).filter((i) => i >= 0);
    const blocked = (i) => SQ[i].t === 'prop' && B.GROUPS[SQ[i].g].some((j) => st.own[j] && st.own[j].h > 0);
    const chips = list.map((i) => h('button', { class: `mchipb${side.props.includes(i) ? ' on' : ''}`, disabled: blocked(i), onclick: () => { const k = side.props.indexOf(i); if (k >= 0) side.props.splice(k, 1); else side.props.push(i); redraw(); } },
      h('i', { style: `background:${SQ[i].g ? B.GROUP_INFO[SQ[i].g].color : SQ[i].t === 'rail' ? '#455a64' : '#fdd835'}` }), sqName(i)));
    const step = (d) => h('button', { class: 'mbtn', onclick: () => { side.cash = Math.max(0, Math.min(st.cash[id], side.cash + d * BD.k)); redraw(); } }, (d > 0 ? '+' : '−') + short(Math.abs(d) * BD.k));
    const free = st.free[id] || 0;
    return h('div', { class: 'mside' },
      h('div', { class: 'mcashrow' }, step(-50), step(-10), h('b', {}, fmt(side.cash)), step(10), step(50)),
      free > 0 && h('button', { class: `mchipb${side.free ? ' on' : ''}`, onclick: () => { side.free = side.free ? 0 : 1; redraw(); } }, `🎟 ${t('mCards')}`),
      h('div', { class: 'mchips' }, chips.length ? chips : h('span', { class: 'mnote' }, t('mNoProps'))));
  };
  const tradeBody = () => {
    const others = v.players.filter((p) => p.id !== mine && !st.out[p.id] && !p.left);
    if (!S.tr.to || !others.find((p) => p.id === S.tr.to)) S.tr.to = others[0]?.id || null;
    const ready = S.tr.to && st.canTrade;
    const empty = !S.tr.give.cash && !S.tr.give.props.length && !S.tr.give.free && !S.tr.take.cash && !S.tr.take.props.length && !S.tr.take.free;
    return [
      h('div', { class: 'mnote' }, t('mPickP')),
      h('div', { class: 'mchips' }, others.map((p) => h('button', { class: `mchipb${S.tr.to === p.id ? ' on' : ''}`, onclick: () => { S.tr = { to: p.id, give: { cash: 0, props: [], free: 0 }, take: { cash: 0, props: [], free: 0 } }; redraw(); } }, p.name))),
      h('div', { class: 'mtl' }, t('mGive')), sideChips(mine, S.tr.give),
      h('div', { class: 'mtl' }, t('mGet')), S.tr.to && sideChips(S.tr.to, S.tr.take),
      !st.canTrade && h('div', { class: 'mnote' }, t('mManageNote')),
      h('button', { class: 'lbtn green', disabled: !ready || empty, onclick: () => { const o = S.tr; S.tr = null; S.modal = null; c.act('act', { action: { type: 'trade', to: o.to, give: o.give, take: o.take } }); } }, t('mSend'))];
  };
  const sideTxt = (s) => {
    const parts = [];
    if (s.cash) parts.push(fmt(s.cash));
    for (const i of s.props) parts.push(sqName(i));
    if (s.free) parts.push(`🎟 ${s.free}`);
    return parts.length ? parts.join(' · ') : t('mNothing');
  };
  const logBody = () => (st.log.length ? [...st.log].reverse().map((e) => h('div', { class: 'mlg big' }, evText(e))) : h('div', { class: 'mnote' }, t('mNoLog')));

  const overlays = [];
  const incoming = st.trade && st.trade.to === mine;
  const aucMine = st.auction && inGame;
  if (incoming) {
    overlays.push(sheet(t('mOffer', { n: nm(st.trade.from) }), [
      h('div', { class: 'mtl' }, t('mGet')), h('div', { class: 'mnote big' }, sideTxt(st.trade.give)),
      h('div', { class: 'mtl' }, t('mGive')), h('div', { class: 'mnote big' }, sideTxt(st.trade.take)),
      h('div', { class: 'mrow' }, h('button', { class: 'lbtn red', onclick: () => act('tradeno') }, t('mDecline')), h('button', { class: 'lbtn green', onclick: () => act('tradeok') }, t('mAccept')))], { lock: true }));
  } else if (st.auction) {
    const a = st.auction, s = SQ[a.sq], passed = a.passed.includes(mine), lead = a.by === mine, cash = st.cash[mine] || 0;
    const bid = (inc0) => { const inc = inc0 * BD.k; return h('button', { class: 'lbtn green sm', disabled: !aucMine || passed || a.bid + inc > cash, onclick: () => act('bid', { amount: a.bid + inc }) }, `+${short(inc)}`); };
    overlays.push(sheet(`${t('mAuctionT')}: ${sqName(a.sq)}`, [
      h('div', { class: 'mauc' }, h('div', { class: 'mband big', style: `background:${s.g ? B.GROUP_INFO[s.g].color : '#555'}` }), h('b', {}, sqName(a.sq)), h('span', {}, `${t('mPrice')} ${fmt(s.p)}`)),
      h('div', { class: 'mbig' }, a.by ? `${fmt(a.bid)}` : t('mNoBid')), h('div', { class: 'mnote' }, a.by ? `${t('mHigh')}: ${nm(a.by)}` : ''),
      h('div', { class: 'mnote' }, `${t('mCash')}: ${fmt(cash)}`),
      aucMine && !passed && h('div', { class: 'mrow wrap' }, bid(10), bid(50), bid(100), bid(500)),
      aucMine && h('button', { class: 'lbtn red', disabled: passed || lead, onclick: () => act('pass') }, passed ? t('mYouPassed') : lead ? t('mYouLead') : t('mPass')),
      h('div', { class: 'ltimer mtimer' }, h('i', {}))], { lock: true, color: s.g ? B.GROUP_INFO[s.g].color : '#555' }));
  } else if (S.modal) {
    const m = S.modal;
    if (m.k === 'tile') overlays.push(sheet(sqName(m.sq), tileBody(m.sq), { color: SQ[m.sq].g ? B.GROUP_INFO[SQ[m.sq].g].color : '#556' }));
    else if (m.k === 'props') overlays.push(sheet(t('mProps'), propsBody()));
    else if (m.k === 'trade' && S.tr) overlays.push(sheet(t('mTrade'), tradeBody()));
    else if (m.k === 'log') overlays.push(sheet(t('mLogBtn'), logBody()));
  }
  const winner = fin && pl(v.winner);

  const oldBody = document.querySelector('#ludo .msbody'); const keep = oldBody ? oldBody.scrollTop : 0;
  const board = h('div', { class: 'mboard' }, tiles, h('div', { class: 'mcenter' }, center), tokLayer);
  c.put(
    c.head(c.backBtn(() => c.confirmLeave(v)), h('div', { class: 'lcenter' }, h('div', { class: 'llogo sm' }, t('g_monopoly'))), h('div', { class: 'lbtns' }, c.soundBtn(), c.globeBtn())),
    h('div', { class: 'lgrid lgmono' },
      h('div', { class: 'lmain' }, board),
      h('div', { class: 'lside' }, h('div', { class: 'mplist' }, rows), v.you.playing && actions, h('div', { class: 'mlogs' }, recent))),
    overlays, winner && c.winOverlay(v, winner));
  const nb = document.querySelector('#ludo .msbody'); if (nb && keep) nb.scrollTop = keep;
  place(); stepLoop();
  const bars = document.querySelectorAll('#ludo .ltimer i');
  const maxMs = st.auction ? (st.auction.by ? 10000 : MAXMS.auction) : st.trade ? MAXMS.trade : (MAXMS[st.phase] || 45000);
  bars.forEach((bar) => { if (v.ttl) { bar.style.transition = 'none'; bar.style.width = `${Math.min(100, (v.ttl / maxMs) * 100)}%`; void bar.offsetWidth; bar.style.transition = `width ${v.ttl}ms linear`; bar.style.width = '0%'; } });
  S.ready = true;
  function redraw() { monopolyDraw(c, c.L.room); }
}
