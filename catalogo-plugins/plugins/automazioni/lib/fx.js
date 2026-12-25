// Small animations on the map: a slash or a flying projectile for an attack, a burst on the target, floating numbers.
import { cfg, centerOf, cellPx } from './core.js';

let layer = null;
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const on = () => cfg('anim') && !reduced() && typeof world !== 'undefined';
const COLORS = [[/fuoco|fire|fiamm|flame/i, '#ff7a2a'], [/gelo|freddo|cold|ice|frost/i, '#7ad7ff'], [/fulmin|lightning|elettric/i, '#ffe94a'], [/necro/i, '#a05cd0'], [/radios|radiant|sacr/i, '#fff2a0'],
  [/acid/i, '#8bd450'], [/veleno|poison/i, '#6ccf4a'], [/psichic|psychic/i, '#ff7ad9'], [/tuono|thunder/i, '#b0b8ff'], [/forza|force/i, '#d0a0ff'], [/cura|heal/i, '#5cff9a']];
export const colorFor = text => { for (const [re, c] of COLORS) if (re.test(String(text || ''))) return c; return '#ffffff'; };
function box() {
  if (layer && layer.isConnected) return layer;
  layer = document.createElement('div'); layer.id = 'vauto-fx'; layer.dataset.noi18n = '';
  layer.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;z-index:99996;overflow:visible';
  world.appendChild(layer); return layer;
}
function add(css, html = '') { const d = document.createElement('div'); d.style.cssText = 'position:absolute;pointer-events:none;' + css; d.innerHTML = html; box().appendChild(d); return d; }
const kill = (d, ms) => setTimeout(() => d.remove(), ms + 60);
const U = () => cellPx();

function orb(A, B, color, ms, done, kind) {
  const u = U() * (kind === 'arrow' ? .12 : .32);
  const d = add(`left:${A.x - u / 2}px;top:${A.y - u / 2}px;width:${u}px;height:${u * (kind === 'arrow' ? 4 : 1)}px;border-radius:${kind === 'arrow' ? '2px' : '50%'};background:${color};box-shadow:0 0 ${u}px ${u * .6}px ${color}aa;transform-origin:50% 50%`);
  const ang = Math.atan2(B.y - A.y, B.x - A.x) * 180 / Math.PI + (kind === 'arrow' ? 90 : 0);
  const a = d.animate([{ transform: `translate(0,0) rotate(${ang}deg) scale(.6)`, opacity: .9 }, { transform: `translate(${B.x - A.x}px,${B.y - A.y}px) rotate(${ang}deg) scale(1.1)`, opacity: 1 }], { duration: ms, easing: 'ease-in' });
  a.onfinish = () => { d.remove(); done && done(); };
  kill(d, ms + 400);
}
function slash(B, color) {
  const u = U() * .9;
  const d = add(`left:${B.x - u / 2}px;top:${B.y - u / 2}px;width:${u}px;height:${u}px;border-radius:50%;border:${Math.max(3, u * .09)}px solid transparent;border-top-color:${color};border-right-color:${color};filter:drop-shadow(0 0 6px ${color})`);
  d.animate([{ transform: 'rotate(-80deg) scale(.5)', opacity: 0 }, { transform: 'rotate(10deg) scale(1)', opacity: 1, offset: .5 }, { transform: 'rotate(70deg) scale(1.15)', opacity: 0 }], { duration: 380, easing: 'ease-out' });
  kill(d, 380);
}
function ring(B, color, scale = 1) {
  const u = U() * .5 * scale;
  const d = add(`left:${B.x - u / 2}px;top:${B.y - u / 2}px;width:${u}px;height:${u}px;border-radius:50%;border:3px solid ${color};box-shadow:0 0 14px ${color},inset 0 0 12px ${color}88`);
  d.animate([{ transform: 'scale(.3)', opacity: 1 }, { transform: `scale(${2.6 * scale})`, opacity: 0 }], { duration: 520, easing: 'ease-out' });
  kill(d, 520);
}
function float(B, text, color, big) {
  const d = add(`left:${B.x}px;top:${B.y - U() * .3}px;transform:translateX(-50%);font:800 ${big ? 22 : 16}px system-ui,sans-serif;color:${color};text-shadow:0 0 4px #000,0 0 2px #000,0 1px 0 #000;white-space:nowrap`, text);
  d.animate([{ transform: 'translate(-50%,0) scale(.6)', opacity: 0 }, { transform: 'translate(-50%,-14px) scale(1.15)', opacity: 1, offset: .25 }, { transform: 'translate(-50%,-46px) scale(1)', opacity: 0 }], { duration: 1100, easing: 'ease-out' });
  kill(d, 1100);
}
function flash(el, color) {
  if (!el || !el.animate) return;
  el.animate([{ filter: 'none' }, { filter: `brightness(2.2) drop-shadow(0 0 8px ${color})` }, { filter: 'none' }], { duration: 360 });
}
const C = el => (el ? centerOf(el) : null);

export const fx = {
  /** The whole attack: travel, then hit / miss / critical on every target. `results` = [{ el, result }] */
  attack(from, results, { color = '#fff', ranged = false, spell = false, t = {} } = {}) {
    if (!on()) return;
    const A = C(from);
    results.forEach(({ el, result }, i) => setTimeout(() => {
      const B = C(el); if (!B) return;
      const end = () => {
        if (result === 'miss' || result === 'fumble') return float(B, result === 'fumble' ? t.fumble || 'Fumble' : t.miss || 'Miss', '#c8c8c8');
        flash(el, color); ring(B, color, result === 'crit' ? 1.5 : 1);
        if (result === 'crit') float(B, '✦ ' + (t.crit || 'Crit') + ' ✦', '#ffd33d', true);
      };
      if (spell && A) orb(A, B, color, 420, end);
      else if (ranged && A) orb(A, B, color, 320, end, 'arrow');
      else { slash(B, color); setTimeout(end, 170); }
    }, i * 220));
  },
  /** A spell that does not roll to hit (save, area): a ring on every target, and a projectile if there is a caster. */
  cast(from, to, kind) {
    if (!on() || !to) return;
    const A = C(from), B = C(to), color = kind === 'buff' ? '#ffd45c' : kind || '#ff9d4a';
    if (kind !== 'buff' && A && A !== B) orb(A, B, color, 380, () => { ring(B, color); flash(to, color); });
    else { ring(B, color, 1.2); flash(to, color); }
  },
  damage(el, n, color) { if (!on() || !el || !(n > 0)) return; const B = C(el); flash(el, color || '#ff4040'); float(B, '−' + n, '#ff5a4a', n >= 15); },
  heal(el, n) { if (!on() || !el) return; const B = C(el); ring(B, '#5cff9a'); flash(el, '#5cff9a'); float(B, '+' + n, '#5cff9a', n >= 15); },
  area(center, radiusPx, color) {
    if (!on()) return;
    const d = add(`left:${center.x - radiusPx}px;top:${center.y - radiusPx}px;width:${radiusPx * 2}px;height:${radiusPx * 2}px;border-radius:50%;background:radial-gradient(circle,${color}cc,${color}00 70%)`);
    d.animate([{ transform: 'scale(.1)', opacity: .9 }, { transform: 'scale(1)', opacity: .7, offset: .5 }, { transform: 'scale(1.05)', opacity: 0 }], { duration: 700, easing: 'ease-out' });
    kill(d, 700);
  },
  clear() { if (layer) layer.remove(); layer = null; }
};
