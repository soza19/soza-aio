// Muka kartu remi seperti aslinya: indeks di pojok, bidji (pip) tersusun standar, kartu J Q K bergambar. SVG 70x100.
const SUIT = {
  h: 'M12 21C5 15 2 11.5 2 8a5 5 0 0 1 10-1.5A5 5 0 0 1 22 8c0 3.5-3 7-10 13z',
  d: 'M12 2l8 10-8 10-8-10z',
  s: 'M12 2c4 5 9 8 9 12a5 5 0 0 1-8 3.5c.3 2 1 3 2.5 4.5h-7c1.5-1.5 2.2-2.5 2.5-4.5A5 5 0 0 1 3 14c0-4 5-7 9-12z',
  c: 'M12 3a4.5 4.5 0 0 0-3.2 7.7A4.5 4.5 0 1 0 11 17.5c-.1 1.7-.7 2.8-2 4h6c-1.3-1.2-1.9-2.3-2-4a4.5 4.5 0 1 0 2.2-6.8A4.5 4.5 0 0 0 12 3z'
};
const RED = '#d8232f', BLK = '#1b1b2e';
const L = 23, C = 35, R = 47;
const LAYOUT = {
  A: [[C, 50]], 2: [[C, 24], [C, 76]], 3: [[C, 24], [C, 50], [C, 76]],
  4: [[L, 24], [R, 24], [L, 76], [R, 76]], 5: [[L, 24], [R, 24], [C, 50], [L, 76], [R, 76]],
  6: [[L, 24], [R, 24], [L, 50], [R, 50], [L, 76], [R, 76]], 7: [[L, 24], [R, 24], [C, 37], [L, 50], [R, 50], [L, 76], [R, 76]],
  8: [[L, 24], [R, 24], [C, 37], [L, 50], [R, 50], [C, 63], [L, 76], [R, 76]],
  9: [[L, 22], [R, 22], [L, 41], [R, 41], [C, 50], [L, 59], [R, 59], [L, 78], [R, 78]],
  T: [[L, 22], [R, 22], [C, 31], [L, 41], [R, 41], [L, 59], [R, 59], [C, 69], [L, 78], [R, 78]]
};
const pip = (s, x, y, size, col, flip) => {
  const k = size / 24;
  return `<path d="${SUIT[s]}" fill="${col}" transform="${flip ? `rotate(180 ${x} ${y}) ` : ''}translate(${x - size / 2} ${y - size / 2}) scale(${k})"/>`;
};

function figure(rank, s, col) {
  const robe = col === RED ? '#d8232f' : '#25408f', gold = '#f2c230', edge = '#6b4a1a';
  const hair = rank === 'K' ? '#cfcfcf' : rank === 'Q' ? '#d9a232' : '#7a4a24';
  let g = `<path d="M17 50C17 42 24 39 35 39s18 3 18 11z" fill="${robe}" stroke="${edge}" stroke-width=".6"/>`;
  g += `<path d="M29 39.6 35 47l6-7.4" fill="none" stroke="${gold}" stroke-width="1.6"/><path d="M17.6 46.5h34.8" stroke="${gold}" stroke-width="1.2"/>`;
  if (rank !== 'K') g += `<ellipse cx="35" cy="31" rx="9.4" ry="10" fill="${hair}" stroke="${edge}" stroke-width=".5"/>`;
  g += `<ellipse cx="35" cy="31.4" rx="5.7" ry="6.7" fill="#f6d3b0" stroke="${edge}" stroke-width=".5"/>`;
  g += `<circle cx="32.7" cy="30.6" r=".8" fill="#2b1b10"/><circle cx="37.3" cy="30.6" r=".8" fill="#2b1b10"/>`;
  if (rank === 'K') g += `<path d="M29.6 32.6C29.6 40 32 41.4 35 41.4s5.4-1.4 5.4-8.8C38.4 36 31.6 36 29.6 32.6z" fill="${hair}" stroke="${edge}" stroke-width=".5"/>`;
  g += `<path d="M33 35.6q2 1.3 4 0" fill="none" stroke="#8a3a2a" stroke-width=".7"/>`;
  if (rank === 'K') g += `<path d="M28.2 26 27 16.2l4.6 4.6L35 14.6l3.4 6.2 4.6-4.6L41.8 26z" fill="${gold}" stroke="${edge}" stroke-width=".7"/><circle cx="35" cy="22.6" r="1.1" fill="${RED}"/>`;
  if (rank === 'Q') g += `<path d="M28.4 25.6 28 19l4 3 3-5 3 5 4-3-.4 6.6z" fill="${gold}" stroke="${edge}" stroke-width=".7"/><circle cx="35" cy="16.2" r="1.5" fill="${gold}" stroke="${edge}" stroke-width=".5"/><circle cx="35" cy="22.4" r="1.1" fill="${RED}"/>`;
  if (rank === 'J') g += `<path d="M26.4 26.4C26 19 35 15 44 19.6l-1.4 6.8z" fill="${robe}" stroke="${edge}" stroke-width=".7"/><path d="M41 19.4c6-8 10.6-6 9.4-2.2-1 3-5.2 4.4-9 5z" fill="#fff" stroke="${edge}" stroke-width=".6"/>`;
  g += pip(s, 22, 23, 8, col, false);
  return g;
}

/** Muka kartu lengkap (SVG), `code` mis. 'Ah', 'Td', 'Ks' */
export function cardFace(code) {
  const r = code[0], s = code[1], col = s === 'h' || s === 'd' ? RED : BLK, label = r === 'T' ? '10' : r;
  const idx = (flip) => `<g ${flip ? 'transform="rotate(180 35 50)"' : ''}><text x="9" y="15" text-anchor="middle" font-size="${label === '10' ? 12 : 14}" font-weight="900" fill="${col}" font-family="Arial Rounded MT Bold,Trebuchet MS,Arial,sans-serif">${label}</text>${pip(s, 9, 24, 9, col, false)}</g>`;
  let mid = '';
  if (r === 'J' || r === 'Q' || r === 'K') {
    mid = `<rect x="15.5" y="11" width="39" height="78" rx="2" fill="#fffbea" stroke="${col}" stroke-width=".9"/><g><clipPath id="u"><rect x="15.5" y="11" width="39" height="39"/></clipPath><g clip-path="url(#u)">${figure(r, s, col)}</g></g><g transform="rotate(180 35 50)"><g clip-path="url(#u)">${figure(r, s, col)}</g></g><path d="M15.5 50h39" stroke="${col}" stroke-width=".5" opacity=".5"/>`;
  } else {
    const pts = LAYOUT[r];
    const size = r === 'A' ? (s === 's' ? 40 : 32) : 14;
    mid = pts.map(([x, y]) => pip(s, x, y, size, col, y > 50)).join('');
  }
  return `<svg viewBox="0 0 70 100" preserveAspectRatio="none" style="display:block;width:100%;height:100%;fill:none;stroke:none">${idx(false)}${idx(true)}${mid}</svg>`;
}
