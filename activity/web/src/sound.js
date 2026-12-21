// Suara Ludo dibuat langsung dengan WebAudio (tanpa file audio). Baru bunyi setelah pemain mengetuk layar sekali.
let ctx = null, muted = false;
try { muted = localStorage.getItem('soza.mute') === '1'; } catch { /* abaikan */ }
const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
function ac() {
  if (!AC) return null;
  if (!ctx) { try { ctx = new AC(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
if (typeof window !== 'undefined') window.addEventListener('pointerdown', () => { ac(); }, { passive: true });

function tone(c, { f = 440, f2 = f, t = 0, d = 0.12, type = 'sine', v = 0.2 }) {
  const o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + t;
  o.type = type; o.frequency.setValueAtTime(f, t0); if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, t0 + d);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + d + 0.02);
}
function noise(c, { t = 0, d = 0.05, v = 0.25, hp = 1500 }) {
  const n = Math.max(1, Math.floor(c.sampleRate * d)), buf = c.createBuffer(1, n, c.sampleRate), data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t0 = c.currentTime + t;
  s.buffer = buf; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = v;
  s.connect(f).connect(g).connect(c.destination); s.start(t0);
}
const SOUNDS = {
  dice: (c) => { for (let i = 0; i < 7; i++) noise(c, { t: i * 0.055, d: 0.04, v: 0.22, hp: 900 + (i % 3) * 600 }); tone(c, { f: 150, f2: 70, t: 0.4, d: 0.12, type: 'triangle', v: 0.3 }); },
  card: (c) => { noise(c, { d: 0.07, v: 0.22, hp: 2500 }); tone(c, { f: 300, f2: 200, d: 0.06, type: 'triangle', v: 0.1 }); },
  step: (c) => tone(c, { f: 620, f2: 520, d: 0.05, type: 'triangle', v: 0.16 }),
  capture: (c) => { tone(c, { f: 520, f2: 110, d: 0.4, type: 'sawtooth', v: 0.16 }); noise(c, { t: 0.02, d: 0.12, v: 0.15, hp: 600 }); },
  home: (c) => [523, 659, 784, 1047].forEach((f, i) => tone(c, { f, t: i * 0.08, d: 0.16, type: 'triangle', v: 0.2 })),
  turn: (c) => { tone(c, { f: 880, d: 0.12, v: 0.15 }); tone(c, { f: 1175, t: 0.1, d: 0.2, v: 0.15 }); },
  six: (c) => [660, 880].forEach((f, i) => tone(c, { f, t: i * 0.07, d: 0.12, type: 'square', v: 0.07 })),
  win: (c) => [523, 659, 784, 659, 784, 1047, 1319].forEach((f, i) => tone(c, { f, t: i * 0.11, d: i === 6 ? 0.5 : 0.18, type: 'triangle', v: 0.22 })),
  lose: (c) => [392, 330, 262].forEach((f, i) => tone(c, { f, t: i * 0.14, d: 0.22, type: 'triangle', v: 0.16 }))
};
export function play(name, delay = 0) {
  if (muted) return;
  const run = () => { const c = ac(); if (c && c.state === 'running') { try { SOUNDS[name]?.(c); } catch { /* abaikan */ } } };
  if (delay) setTimeout(run, delay); else run();
}
export const isMuted = () => muted;
export function toggleMute() {
  muted = !muted;
  try { localStorage.setItem('soza.mute', muted ? '1' : '0'); } catch { /* abaikan */ }
  if (!muted) { ac(); setTimeout(() => play('turn'), 30); }
  return muted;
}
