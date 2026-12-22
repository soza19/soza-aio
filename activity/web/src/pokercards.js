// Muka kartu remi seperti aslinya: indeks di pojok, bidji (pip) tersusun standar, kartu J Q K bergambar. SVG 70x100.
const SUIT = {
  h: 'M12 21.5C5 16 2 12 2 8.2a5 5 0 0 1 10-1.6A5 5 0 0 1 22 8.2c0 3.8-3 7.8-10 13.3z',
  d: 'M12 1.5l8 10.5-8 10.5L4 12z',
  s: 'M12 1.5C10 5 3 9 3 14.2a4.6 4.6 0 0 0 8 3.1c-.1 2.2-.8 3.8-2.6 5.2h7.2c-1.8-1.4-2.5-3-2.6-5.2a4.6 4.6 0 0 0 8-3.1C21 9 14 5 12 1.5z',
  c: 'M12 1.8a4.5 4.5 0 0 0-3.7 7A4.6 4.6 0 1 0 10.6 16c0 2.4-.7 4.3-2.4 6.2h7.6c-1.7-1.9-2.4-3.8-2.4-6.2a4.6 4.6 0 1 0 2.3-7.2A4.5 4.5 0 0 0 12 1.8z'
};
const RED = '#d8232f', BLK = '#1b1b2e';
const L = 22, C = 35, R = 48;
const LAYOUT = {
  A: [[C, 50]], 2: [[C, 23], [C, 77]], 3: [[C, 23], [C, 50], [C, 77]],
  4: [[L, 23], [R, 23], [L, 77], [R, 77]], 5: [[L, 23], [R, 23], [C, 50], [L, 77], [R, 77]],
  6: [[L, 23], [R, 23], [L, 50], [R, 50], [L, 77], [R, 77]], 7: [[L, 23], [R, 23], [C, 36.5], [L, 50], [R, 50], [L, 77], [R, 77]],
  8: [[L, 23], [R, 23], [C, 36.5], [L, 50], [R, 50], [C, 63.5], [L, 77], [R, 77]],
  9: [[L, 22], [R, 22], [L, 40.7], [R, 40.7], [C, 50], [L, 59.3], [R, 59.3], [L, 78], [R, 78]],
  T: [[L, 22], [R, 22], [C, 31.3], [L, 40.7], [R, 40.7], [L, 59.3], [R, 59.3], [C, 68.7], [L, 78], [R, 78]]
};
const pip = (s, x, y, size, col, flip) => {
  const k = size / 24;
  return `<path d="${SUIT[s]}" fill="${col}" transform="${flip ? `rotate(180 ${x} ${y}) ` : ''}translate(${x - size / 2} ${y - size / 2}) scale(${k})"/>`;
};

const INK = '#2a1a0a', GOLD = '#f2c230', SKIN = '#f6d3b0', BLUE = '#2a4a9f', STEEL = '#c9d2dc';
const o = (w = 0.7) => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round"`;

// Setengah badan atas dalam bingkai (x 13..57, y 8..50); bagian bawah adalah salinan diputar 180 derajat.
function figure(rank, s, col) {
  const red = col === RED, robe = red ? '#d8232f' : BLUE, robe2 = red ? BLUE : '#d8232f';
  let g = '';
  if (rank === 'K') {
    g += `<path d="M51 10h1.8v28H51z" fill="${STEEL}" ${o(0.5)}/><path d="M47.6 38h8.6v2.2h-8.6z" fill="${GOLD}" ${o(0.5)}/><path d="M50.8 40h2v6h-2z" fill="#7a4a24" ${o(0.4)}/>`; // pedang
  } else if (rank === 'Q') {
    g += `<path d="M52 25c0 7-1 14 0 22" fill="none" stroke="#2e7d32" stroke-width="1.2"/><circle cx="52" cy="21.6" r="2.6" fill="#e5384a" ${o(0.5)}/><circle cx="50.2" cy="23.2" r="2" fill="#e5384a" ${o(0.4)}/><circle cx="53.8" cy="23.2" r="2" fill="#e5384a" ${o(0.4)}/><circle cx="52" cy="22.4" r="1.1" fill="${GOLD}"/>`; // bunga
  } else {
    g += `<path d="M17.4 9v40" stroke="#7a4a24" stroke-width="1.3"/><path d="M17.8 11.4c6-.4 7.6 5 .4 8.2z" fill="${STEEL}" ${o(0.5)}/><path d="M17 10l-.2-3 1.6 1.4z" fill="${STEEL}" ${o(0.4)}/>`; // tombak
  }
  // badan dan lengan
  g += `<path d="M16 50c0-9 8-13.4 19-13.4S54 41 54 50z" fill="${robe}" ${o()}/>`;
  g += `<path d="M16 50c0-3 .6-5.4 2-7.4l5 7.4zM54 50c0-3-.6-5.4-2-7.4l-5 7.4z" fill="${robe2}" ${o(0.5)}/>`;
  g += `<path d="M22 44.4 35 40l13 4.4" fill="none" stroke="${GOLD}" stroke-width="1.5"/><path d="M26 50l9-6 9 6" fill="none" stroke="${GOLD}" stroke-width="1.2"/>`;
  // leher
  g += `<path d="M31.6 32h6.8v6.4c-1.6 1.2-5.2 1.2-6.8 0z" fill="#e8bd94" ${o(0.5)}/>`;
  if (rank === 'K') {
    g += `<ellipse cx="35" cy="26.4" rx="9" ry="9.4" fill="#d9dde3" ${o(0.6)}/>`; // rambut samping
    g += `<path d="M24 38.4c4-3 8-2.6 11 .6 3-3.2 7-3.6 11-.6l2.4 5.6c-5-2.4-9-2-13.4 1-4.4-3-8.4-3.4-13.4-1z" fill="#fff" ${o(0.5)}/>`; // kerah
    [[27, 40.6], [31, 42], [39, 42], [43, 40.6], [35, 44]].forEach(([x, y]) => { g += `<circle cx="${x}" cy="${y}" r=".7" fill="${INK}"/>`; });
  } else if (rank === 'Q') {
    g += `<path d="M25.4 25c-1-11 19.2-11 19.2 0 .8 7 1.6 12 4.2 17l-6-1-.4-9H27.6l-.4 9-6 1c2.6-5 4.8-10 4.2-17z" fill="#e0a93a" ${o(0.6)}/>`; // rambut panjang
    g += `<path d="M28 38.4c2.6 3 11.4 3 14 0l-2 4.2c-3.4 1.8-6.6 1.8-10 0z" fill="${GOLD}" ${o(0.5)}/>`; // kerah emas
  } else {
    g += `<path d="M28 38.4c2.6 3 11.4 3 14 0l-1.6 4.4c-3.6 1.6-7.2 1.6-10.8 0z" fill="#fff" ${o(0.5)}/>`; // kerah putih
  }
  // wajah
  g += `<ellipse cx="35" cy="27" rx="6.2" ry="7.4" fill="${SKIN}" ${o(0.6)}/>`;
  if (rank === 'J') g += `<path d="M28.6 26.6C28 19 42 19 41.4 26.6c-1.2-3-3-4.2-6.4-4.2s-5.2 1.2-6.4 4.2z" fill="#7a4a24" ${o(0.5)}/><path d="M28.8 24.6c-1.6 5-1.2 9 .4 10.2l.2-7zM41.2 24.6c1.6 5 1.2 9-.4 10.2l-.2-7z" fill="#7a4a24" ${o(0.4)}/>`;
  if (rank === 'Q') g += `<path d="M28.8 25.6C29 20.4 41 20.4 41.2 25.6c-2-2.4-4-3.2-6.2-3.2s-4.2.8-6.2 3.2z" fill="#e0a93a" ${o(0.4)}/>`;
  // mata, alis, hidung, mulut
  g += `<path d="M30.6 25.6q1.5-1 3 0M36.4 25.6q1.5-1 3 0" fill="none" stroke="${INK}" stroke-width=".6"/>`;
  g += `<ellipse cx="32.1" cy="27.2" rx="1.1" ry=".8" fill="#fff" ${o(0.3)}/><ellipse cx="37.9" cy="27.2" rx="1.1" ry=".8" fill="#fff" ${o(0.3)}/><circle cx="32.2" cy="27.2" r=".55" fill="${INK}"/><circle cx="37.8" cy="27.2" r=".55" fill="${INK}"/>`;
  g += `<path d="M35 27.6l-.9 3h1.8" fill="none" stroke="#a8643c" stroke-width=".5"/>`;
  if (rank === 'K') {
    g += `<path d="M29.2 28.6c-.4 7 2.4 11.2 5.8 11.2s6.2-4.2 5.8-11.2c-1.4 2.6-3 3.2-5.8 3.2s-4.4-.6-5.8-3.2z" fill="#e4e8ee" ${o(0.5)}/><path d="M31 31c2-1.6 6-1.6 8 0-1.4 1.8-2.6 1.2-4 .2-1.4 1-2.6 1.6-4-.2z" fill="#f4f6f9" ${o(0.4)}/>`; // jenggot dan kumis
    g += `<path d="M26.4 19.6 25 8.6l5.2 4.6L35 7l4.8 6.2L45 8.6l-1.4 11z" fill="${GOLD}" ${o(0.7)}/><path d="M26.4 19.6h17.2v2H26.4z" fill="#d89a14" ${o(0.5)}/><circle cx="35" cy="6.6" r="1.3" fill="${RED}" ${o(0.4)}/><circle cx="35" cy="15.2" r="1.2" fill="#2a6fd6"/><circle cx="29.8" cy="16.6" r=".8" fill="${RED}"/><circle cx="40.2" cy="16.6" r=".8" fill="${RED}"/>`;
  } else if (rank === 'Q') {
    g += `<path d="M32.8 31.6q2.2 1.8 4.4 0q-2.2 2-4.4 0z" fill="#d8344a" ${o(0.3)}/>`;
    g += `<path d="M27.6 20.4 27 12l4.4 3.6L35 10l3.6 5.6L43 12l-.6 8.4z" fill="${GOLD}" ${o(0.7)}/><path d="M27.6 20.4h14.8v1.8H27.6z" fill="#d89a14" ${o(0.5)}/><circle cx="35" cy="9.4" r="1.4" fill="#fff" ${o(0.4)}/><circle cx="35" cy="16.8" r="1.1" fill="${RED}"/>`;
  } else {
    g += `<path d="M33 31.4q2 1.2 4 0" fill="none" stroke="#8a3a2a" stroke-width=".6"/>`;
    g += `<path d="M26 22.6C25.6 12 44.6 12 44 22.6c-4.6-2.4-12.4-2.4-18 0z" fill="${robe2}" ${o(0.6)}/><path d="M26 22.6c5.6-2.4 12.4-2.4 18 0v1.8c-5.6-2.4-12.4-2.4-18 0z" fill="${GOLD}" ${o(0.4)}/><path d="M41 15.6C48 5.4 56 9.4 53.4 15c-1.8 4-7 5.6-11 5.6 4.4-1.4 7.2-3.4 7.6-6.2-2.6 2.4-5.4 3.4-8.4 3.4z" fill="#fff" ${o(0.6)}/>`;
  }
  // lambang kartu di sisi kiri bawah
  g += pip(s, 21.6, 46, 7.4, col, false);
  return g;
}

/** Muka kartu lengkap (SVG), `code` mis. 'Ah', 'Td', 'Ks' */
export function cardFace(code) {
  const r = code[0], s = code[1], col = s === 'h' || s === 'd' ? RED : BLK, label = r === 'T' ? '10' : r;
  const idx = (flip) => `<g ${flip ? 'transform="rotate(180 35 50)"' : ''}><text x="9" y="15" text-anchor="middle" font-size="${label === '10' ? 12 : 14}" font-weight="900" fill="${col}" font-family="Arial Rounded MT Bold,Trebuchet MS,Arial,sans-serif">${label}</text>${pip(s, 9, 24, 9, col, false)}</g>`;
  let mid = '';
  if (r === 'J' || r === 'Q' || r === 'K') {
    mid = `<rect x="13" y="8" width="44" height="84" rx="2" fill="#fffbea" stroke="${col}" stroke-width=".9"/><g><clipPath id="u"><rect x="13" y="8" width="44" height="42"/></clipPath><g clip-path="url(#u)">${figure(r, s, col)}</g></g><g transform="rotate(180 35 50)"><g clip-path="url(#u)">${figure(r, s, col)}</g></g><path d="M13 50h44" stroke="${col}" stroke-width=".5" opacity=".5"/>`;
  } else {
    const pts = LAYOUT[r];
    const size = r === 'A' ? (s === 's' ? 40 : 32) : 16;
    mid = pts.map(([x, y]) => pip(s, x, y, size, col, y > 50)).join('');
  }
  return `<svg viewBox="0 0 70 100" preserveAspectRatio="none" style="display:block;width:100%;height:100%;fill:none;stroke:none">${idx(false)}${idx(true)}${mid}</svg>`;
}
