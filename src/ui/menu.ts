import type { Input } from '../core/input';

export interface Btn { label: string; act?: () => void; main?: boolean; cls?: string; html?: string; off?: boolean; /** Left and right adjust the value. */ adj?: (d: number) => void }
export interface Screen { title: string; logo?: boolean; sub?: string; html?: string; btns: Btn[]; grid?: boolean; full?: boolean; back?: () => void; pad?: boolean }
const PAD = '<svg viewBox="0 0 48 32" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"><path d="M13 4h22c7 0 10 9 11 17 .6 6-5 9-9 5l-4-4H15l-4 4c-4 4-9.600 1-9-5C3 13 6 4 13 4z"/><path d="M14 9v8M10 13h8" stroke-linecap="round"/><circle cx="33" cy="10" r="1.600"/><circle cx="37" cy="14" r="1.600"/></svg>';

/** All menu screens. Works the same with mouse, keyboard and controller. */
export class Menu {
  screen: Screen | null = null; private i = 0; private btns: HTMLButtonElement[] = [];
  constructor(private el: HTMLElement, private input: Input, private sfx: (n: string) => void) {}
  show(s: Screen | null, keep = false) {
    const i = keep ? this.i : 0; this.screen = s; this.el.innerHTML = ''; this.btns = []; if (!s) return;
    const d = document.createElement('div'); d.className = 'scr' + (s.full ? ' full' : '');
    d.innerHTML = `${s.logo ? `<h1>${s.title}</h1>` : `<h2>${s.title}</h2>`}${s.sub ? `<div class="sub">${s.sub}</div>` : ''}${s.html ?? ''}`;
    const box = document.createElement('div'); box.style.cssText = s.grid ? '' : 'display:grid;gap:1.1vh;justify-items:start'; if (s.grid) box.className = 'grid'; d.append(box);
    s.btns.forEach((b, k) => { const e = document.createElement('button'); e.className = `${b.main ? 'main ' : ''}${b.cls ?? ''}`; if (b.html) e.innerHTML = b.html; else e.textContent = b.label; e.disabled = !!b.off; e.onmousemove = () => { if (this.i !== k) this.focus(k); }; e.onclick = () => { this.sfx('ok'); if (b.adj) b.adj(1); else b.act?.(); }; box.append(e); this.btns.push(e); });
    if (s.pad) { const p = document.createElement('div'); p.id = 'pad'; d.append(p); }
    this.el.append(d); this.focus(Math.min(i, this.btns.length - 1)); this.padStatus();
  }
  padStatus() {
    const p = this.el.querySelector('#pad'); if (!p) return; const n = this.input.padName; p.className = n ? 'on' : 'no';
    p.innerHTML = PAD + (n ? `<div>${n.replace(/[<>&]/g, '')} ready<small>Everything works on the controller, menus too.</small></div>` : '<div>Looking for a controller...<small>Plug one in or pair it, then press any button. Keyboard and mouse work too.</small></div>');
  }
  private focus(k: number) { if (this.btns[k]?.disabled) { const n = this.btns.findIndex((b) => !b.disabled); if (n < 0) return; k = n; } this.i = k; this.btns.forEach((b, j) => b.classList.toggle('f', j === k)); this.btns[k]?.focus({ preventScroll: true }); this.btns[k]?.scrollIntoView({ block: 'nearest' }); }
  update(dt: number) {
    const s = this.screen; if (!s) return; const m = this.input.menu(dt);
    if (m.x || m.y) {
      const b = s.btns[this.i]; if (m.x && b?.adj) { this.sfx('ui'); b.adj(m.x); return; }
      const r = this.btns.map((e) => e.getBoundingClientRect()), c = r[this.i]; let best = -1, bd = 1e9;
      r.forEach((q, k) => { if (k === this.i || this.btns[k].disabled) return; const dx = q.left + q.width / 2 - c.left - c.width / 2, dy = q.top + q.height / 2 - c.top - c.height / 2, f = m.x ? dx * m.x : dy * m.y; if (f < 4) return; const dist = f + Math.abs(m.x ? dy : dx) * 3; if (dist < bd) { bd = dist; best = k; } });
      if (best >= 0) { this.focus(best); this.sfx('ui'); }
    }
    if (m.ok) this.btns[this.i]?.click(); else if (m.back && s.back) { this.sfx('ui'); s.back(); }
  }
}
