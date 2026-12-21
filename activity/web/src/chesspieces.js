// Bidak catur: gambar PNG (gaya kartun) dari chesssprites.js. Satu bentuk untuk tiap jenis, hitam dibuat dari bentuk yang sama.
import { SPRITES } from './chesssprites.js';
export function pieceSvg(code, cls = '') {
  return `<img src="${SPRITES[code]}" class="cpc ${cls}" alt="" draggable="false" style="display:block;width:100%;height:100%;object-fit:contain;pointer-events:none;-webkit-user-drag:none;user-select:none">`;
}
