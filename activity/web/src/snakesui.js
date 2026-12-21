// Tampilan Ular Tangga. Dipanggil dari ludoui.js (kerangka lobi/room), aturan ada di server (activity/snakesMath.js).
const SNAKE_COLORS = ['#2fae45', '#8e4fd6', '#ef7d1a', '#17a2b8', '#e8323c', '#c9a40a', '#d6409f', '#4a63d6', '#7a8b1f', '#0f8f74'];
const CELL_A = '#fff1c2', CELL_B = '#c9ecd0';
const STEP_MS = 320;

let S = null;
const fresh = () => ({ ready: false, built: false, el: null, tk: {}, disp: {}, lastN: -1, timers: [], busy: {}, ev: '', evAt: 0, boardKey: '' });
S = fresh();
export function snakesReset() { S.timers.forEach(clearTimeout); S = fresh(); }

const cellXY = (n) => {
  if (n <= 0) return null;
  const r = Math.floor((n - 1) / 10), c = r % 2 === 0 ? (n - 1) % 10 : 9 - ((n - 1) % 10);
  return [c + 0.5, 9 - r + 0.5];
};

function boardSvg(v) {
  const { snakes, ladders } = v.state;
  let nums = '';
  let s = '<svg viewBox="0 0 10 11" class="lsvg"><rect width="10" height="11" fill="#fff8e1"/>';
  for (let n = 1; n <= 100; n++) {
    const [x, y] = cellXY(n);
    s += `<rect x="${x - 0.5}" y="${y - 0.5}" width="1" height="1" fill="${(Math.floor((n - 1) / 10) + (n - 1)) % 2 ? CELL_B : CELL_A}" stroke="#d6c58a" stroke-width=".03"/>`;
    nums += `<text x="${x - 0.44}" y="${y - 0.3}" font-size=".24" font-weight="700" fill="#7a6a3a" fill-opacity=".85" font-family="system-ui,sans-serif">${n}</text>`;
  }
  s += '<rect x="0" y="10" width="10" height="1" fill="#5b52e6"/><text x="5" y="10.62" font-size=".42" font-weight="900" text-anchor="middle" fill="#fff" font-family="system-ui,sans-serif" letter-spacing=".08">START</text>';
  s += '<text x="0.5" y="0.88" font-size=".3" font-weight="900" fill="#d11f2d" font-family="system-ui,sans-serif" transform="translate(0 0)"></text>';
  // tangga
  for (const [a, b] of Object.entries(ladders)) {
    const [x1, y1] = cellXY(+a), [x2, y2] = cellXY(+b);
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, nx = -uy * 0.17, ny = ux * 0.17;
    s += `<g stroke-linecap="round"><line x1="${x1 + nx}" y1="${y1 + ny}" x2="${x2 + nx}" y2="${y2 + ny}" stroke="#8a4f12" stroke-width=".11"/><line x1="${x1 - nx}" y1="${y1 - ny}" x2="${x2 - nx}" y2="${y2 - ny}" stroke="#8a4f12" stroke-width=".11"/>`;
    const rungs = Math.max(2, Math.floor(len / 0.55));
    for (let i = 1; i < rungs; i++) { const k = (i / rungs) * len; s += `<line x1="${x1 + ux * k + nx}" y1="${y1 + uy * k + ny}" x2="${x1 + ux * k - nx}" y2="${y1 + uy * k - ny}" stroke="#c98a3a" stroke-width=".08"/>`; }
    s += '</g>';
  }
  // ular
  Object.entries(snakes).forEach(([head, tail], i) => {
    const [hx, hy] = cellXY(+head), [tx, ty] = cellXY(+tail);
    const dx = tx - hx, dy = ty - hy, len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len, col = SNAKE_COLORS[i % SNAKE_COLORS.length], k = Math.min(0.9, len * 0.28);
    const c1 = [hx + dx * 0.33 + nx * k, hy + dy * 0.33 + ny * k], c2 = [hx + dx * 0.66 - nx * k, hy + dy * 0.66 - ny * k];
    const d = `M${hx} ${hy} C${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${tx} ${ty}`;
    const ang = Math.atan2(hy - c1[1], hx - c1[0]);
    const ex = Math.cos(ang + Math.PI / 2) * 0.1, ey = Math.sin(ang + Math.PI / 2) * 0.1;
    s += `<g stroke-linecap="round" fill="none"><path d="${d}" stroke="#14301a" stroke-opacity=".35" stroke-width=".28" transform="translate(.02 .04)"/><path d="${d}" stroke="${col}" stroke-width=".22"/><path d="${d}" stroke="#fff" stroke-opacity=".5" stroke-width=".06" stroke-dasharray=".1 .2"/></g>`;
    s += `<circle cx="${hx}" cy="${hy}" r=".2" fill="${col}" stroke="#14301a" stroke-width=".04"/><circle cx="${hx + ex}" cy="${hy + ey}" r=".07" fill="#fff"/><circle cx="${hx - ex}" cy="${hy - ey}" r=".07" fill="#fff"/><circle cx="${hx + ex}" cy="${hy + ey}" r=".035" fill="#111"/><circle cx="${hx - ex}" cy="${hy - ey}" r=".035" fill="#111"/>`;
  });
  s += nums;
  s += `<text x="${cellXY(100)[0]}" y="${cellXY(100)[1] + 0.3}" font-size=".5" text-anchor="middle">🏁</text>`;
  return s + '</svg>';
}

const tokenXY = (n, idx) => (n <= 0 ? [0.9 + idx * 0.9, 10.5] : cellXY(n));

function place(v) {
  const groups = {}, items = [];
  for (const p of v.players) {
    if (p.left) continue;
    const key = p.id, [x, y] = tokenXY(S.disp[key] ?? 0, v.players.indexOf(p));
    const g = `${x.toFixed(2)},${y.toFixed(2)}`;
    (groups[g] = groups[g] || []).push(key); items.push({ key, x, y, g });
  }
  for (const it of items) {
    const e = S.tk[it.key]; if (!e) continue;
    const grp = groups[it.g], k = grp.indexOf(it.key), n = grp.length;
    const dx = n > 1 ? (k - (n - 1) / 2) * 0.28 : 0;
    e.style.left = `${((it.x + dx) / 10) * 100}%`; e.style.top = `${(it.y / 11) * 100}%`;
    e.style.zIndex = String(10 + Math.round(it.y * 2) + (S.busy[it.key] ? 30 : 0));
    e.classList.toggle('stack', n > 1);
  }
}

// jalankan gerakan: jalan petak demi petak sampai `landed`, lalu meluncur ke `to` (tangga/ular)
function hop(e) { if (!e) return; e.classList.remove('hop'); void e.offsetWidth; e.classList.add('hop'); }
function animate(c, v, ev) {
  const id = ev.id, steps = [];
  for (let n = ev.from + 1; n <= ev.landed; n++) steps.push(n);
  if (ev.type === 'triple6') return;
  S.busy[id] = true;
  let i = 0;
  const finish = () => { S.busy[id] = false; S.disp[id] = S.room.state.pos[id]; place(S.room); };
  const next = () => {
    if (!S.room) return;
    if (i < steps.length) { S.disp[id] = steps[i++]; place(S.room); hop(S.tk[id]); c.play('step'); S.timers.push(setTimeout(next, STEP_MS)); return; }
    if (ev.to !== ev.landed) {
      S.disp[id] = ev.to; S.tk[id]?.classList.add('slide'); place(S.room);
      c.play(ev.kind === 'ladder' ? 'home' : 'capture');
      S.timers.push(setTimeout(() => { S.tk[id]?.classList.remove('slide'); finish(); }, 1000));
    } else finish();
  };
  next();
}

function evText(c, v) {
  const l = v.state.last; if (!l) return '';
  const who = v.players.find((p) => p.id === l.id)?.name || '';
  if (l.type === 'triple6') return c.t('sixes');
  if (l.kind === 'ladder') return c.t('sLadder', { n: who });
  if (l.kind === 'snake') return c.t('sSnake', { n: who });
  return '';
}

export function snakesDraw(c, v) {
  const { h, t } = c, st = v.state, mine = v.you.id;
  S.room = v;
  const fresher = !S.built;
  if (fresher) {
    S.built = true;
    const board = h('div', { class: 'sboard', html: boardSvg(v) });
    const layer = h('div', { class: 'ltokens' });
    for (const p of v.players) {
      const e = h('div', { class: `ltk stk ${p.color}`, html: c.pawnSvg(p.color) });
      S.tk[p.id] = e; S.disp[p.id] = st.pos[p.id] ?? 0; layer.append(e);
    }
    board.append(layer); S.el = board;
  }
  // pemain baru (jarang): pastikan ada
  for (const p of v.players) if (!S.tk[p.id]) { const e = h('div', { class: `ltk stk ${p.color}`, html: c.pawnSvg(p.color) }); S.tk[p.id] = e; S.disp[p.id] = st.pos[p.id] ?? 0; S.el.querySelector('.ltokens').append(e); }

  const l = st.last;
  const isNew = l && l.n !== S.lastN;
  if (isNew) {
    S.lastN = l.n; S.evAt = Date.now(); S.ev = evText(c, v);
    if (S.ready) {
      c.play('dice'); if (l.dice === 6) c.play('six', 480);
      // pemain lain yang tidak sedang digerakkan: langsung ke posisi terbaru
      for (const p of v.players) if (p.id !== l.id && !S.busy[p.id]) S.disp[p.id] = st.pos[p.id] ?? 0;
      S.timers.push(setTimeout(() => animate(c, v, l), 520));
    } else for (const p of v.players) S.disp[p.id] = st.pos[p.id] ?? 0;
  } else for (const p of v.players) if (!S.busy[p.id]) S.disp[p.id] = st.pos[p.id] ?? 0;
  if (S.ready) {
    if (v.status === 'finished' && S.prevStatus !== 'finished') c.play(v.winner === mine ? 'win' : 'lose', 1500);
    else if (v.status === 'playing' && v.turnId === mine && S.prevTurn !== mine) c.play('turn', 900);
  }
  S.prevStatus = v.status; S.prevTurn = v.turnId;

  const myTurn = v.status === 'playing' && v.turnId === mine;
  const cards = v.players.map((p) => {
    const turn = v.status === 'playing' && v.turnId === p.id;
    return h('div', { class: `spc ${p.color}${turn ? ' turn' : ''}${p.left ? ' off' : ''}` },
      turn && h('span', { class: 'lturnbadge' }, p.id === mine ? t('yourTurn') : t('turnOf', { n: p.name })),
      c.avatar(p, 34), h('b', {}, p.id === mine ? t('you') : p.name), h('small', {}, p.left ? t('left') : `${st.pos[p.id] || 0}`),
      turn && h('div', { class: 'ltimer' }, h('i', {})));
  });
  const shown = st.dice && st.diceBy ? st.dice : 0;
  const dice = myTurn
    ? h('div', { class: 'sdice tapme', onclick: () => c.act('act', { action: { type: 'roll' } }) }, h('span', { class: 'ltap' }, t('tap')), c.diceEl(shown || 5, 'glow idle'))
    : h('div', { class: 'sdice' }, shown ? c.diceEl(shown, `glow${isNew && S.ready ? ' rolling' : ''}`) : null);
  const status = v.status === 'finished' ? '' : (myTurn ? t('tapDice') : (v.players.find((p) => p.id === v.turnId) ? t('turnOf', { n: v.players.find((p) => p.id === v.turnId).name }) : ''));
  const msg = (S.ev && Date.now() - S.evAt < 3500 ? S.ev : '') || status;
  const winner = v.status === 'finished' && v.players.find((p) => p.id === v.winner);
  c.put(
    c.head(c.backBtn(() => c.confirmLeave(v)), h('div', { class: 'lcenter' }, h('div', { class: 'llogo sm' }, t('g_snakes'))), h('div', { class: 'lbtns' }, c.soundBtn(), c.globeBtn())),
    h('div', { class: 'lgrid' }, h('div', { class: 'lmain' }, S.el),
      h('div', { class: 'lside' }, h('div', { class: 'spl', style: `--n:${Math.max(2, cards.length)}` }, cards), h('div', { class: 'sdicebar' }, dice, h('div', { class: 'lfoot ltext' }, msg)))),
    winner && c.winOverlay(v, winner));
  // timer
  const bar = document.querySelector('#ludo .ltimer i');
  if (bar && v.ttl) { bar.style.transition = 'none'; bar.style.width = `${Math.min(100, (v.ttl / 25000) * 100)}%`; void bar.offsetWidth; bar.style.transition = `width ${v.ttl}ms linear`; bar.style.width = '0%'; }
  place(v);
  if (S.ev && isNew) { S.timers.push(setTimeout(() => { const f = document.querySelector('#ludo .lfoot'); if (f && S.room) f.textContent = status; S.ev = ''; }, 3600)); }
  S.ready = true;
}
