import { noActions, type Actions } from '../game/actions';
import { clamp } from './math';

export type Device = 'kb' | 'pad';
export interface InputSettings { mouse: number; stick: number; invert: boolean }
type Verb = 'jump' | 'dash' | 'fire' | 'aim' | 'reload' | 'interact' | 'melee' | 'kunai' | 'nade' | 'nadeSwap' | 'heal' | 'view' | 'swap' | 'pause' | 'move' | 'look' | 'ok' | 'back';
const KB: Record<Verb, string> = { jump: 'Space', dash: 'Shift', fire: 'Left click', aim: 'Right click', reload: 'R', interact: 'E', melee: 'F', kunai: 'Q', nade: 'G', nadeSwap: 'T', heal: 'H', view: 'V', swap: '1 2 3 / wheel', pause: 'Esc', move: 'W A S D', look: 'Mouse', ok: 'Enter', back: 'Esc' };
const XB: Record<Verb, string> = { jump: 'A', dash: 'B', fire: 'RT', aim: 'LT', reload: 'X', interact: 'X', melee: 'RB', kunai: 'LB', nade: 'D-pad up', nadeSwap: 'D-pad left', heal: 'D-pad down', view: 'R3', swap: 'Y', pause: 'Menu', move: 'Left stick', look: 'Right stick', ok: 'A', back: 'B' };
const PS: Record<Verb, string> = { ...XB, jump: 'Cross', dash: 'Circle', fire: 'R2', aim: 'L2', reload: 'Square', interact: 'Square', melee: 'R1', kunai: 'L1', swap: 'Triangle', pause: 'Options', ok: 'Cross', back: 'Circle' };

/** Turns keyboard, mouse and gamepad into Actions. Whichever was touched last is the active device. */
export class Input {
  device: Device = 'kb'; settings: InputSettings = { mouse: 1, stick: 1, invert: false };
  padName: string | null = null; private padIndex = -1; private ps = false;
  onPad: (name: string | null) => void = () => {}; onDevice: (d: Device) => void = () => {};
  private down = new Set<string>(); private hit = new Set<string>(); private mx = 0; private my = 0; private wheel = 0;
  private prev: boolean[] = []; private now: boolean[] = []; private axes: number[] = [0, 0, 0, 0]; private navT = 0; private lookRamp = 0;
  locked = false; onLock: (l: boolean) => void = () => {};

  constructor(private el: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && !(e.target instanceof HTMLInputElement)) e.preventDefault();
      if (!e.repeat) { this.down.add(e.code); this.hit.add(e.code); } this.use('kb');
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
    el.addEventListener('mousedown', (e) => { this.down.add('M' + e.button); this.hit.add('M' + e.button); this.use('kb'); });
    addEventListener('mouseup', (e) => this.down.delete('M' + e.button));
    addEventListener('mousemove', (e) => { if (this.locked) { this.mx += clamp(e.movementX, -250, 250); this.my += clamp(e.movementY, -250, 250); } if (Math.abs(e.movementX) + Math.abs(e.movementY) > 3) this.use('kb'); });
    addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; this.onLock(this.locked); });
    addEventListener('gamepadconnected', (e) => this.attach(e.gamepad));
    addEventListener('gamepaddisconnected', (e) => { if (e.gamepad.index === this.padIndex) { this.padIndex = -1; this.padName = null; this.now = []; this.prev = []; this.axes = [0, 0, 0, 0]; if (this.device === 'pad') this.use('kb'); this.onPad(null); } });
  }
  private attach(g: Gamepad) {
    this.padIndex = g.index; this.ps = /playstation|dualsense|dualshock|054c|sony/i.test(g.id);
    this.padName = this.ps ? 'PlayStation controller' : /xbox|xinput|045e/i.test(g.id) ? 'Xbox controller' : g.id.replace(/\(.*\)/, '').trim() || 'Controller';
    this.onPad(this.padName);
  }
  private use(d: Device) { if (d !== this.device) { this.device = d; this.onDevice(d); } }
  label(v: Verb) { return (this.device === 'pad' ? (this.ps ? PS : XB) : KB)[v]; }
  labels(d: Device) { return d === 'kb' ? KB : this.ps ? PS : XB; }
  lock() { try { const r = this.el.requestPointerLock() as unknown as Promise<void> | undefined; r?.catch?.(() => {}); } catch { /* not allowed here, mouse look stays off */ } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }

  /** Call once per frame. Browsers only report pads after a button press, so keep scanning until one shows up. */
  poll() {
    const pads = navigator.getGamepads?.() ?? [];
    if (this.padIndex < 0) for (const g of pads) if (g?.connected) { this.attach(g); break; }
    this.prev = this.now; const g = this.padIndex >= 0 ? pads[this.padIndex] : null;
    if (!g) { this.now = []; return; }
    this.now = g.buttons.map((b, i) => (i === 6 || i === 7 ? b.value > 0.3 || b.pressed : b.pressed));
    const dz = (x: number, y: number, d: number): [number, number] => { const l = Math.hypot(x, y); if (l < d) return [0, 0]; const k = Math.min(1, (l - d) / (0.95 - d)) / l; return [x * k, y * k]; };
    const [a, b] = dz(g.axes[0] ?? 0, g.axes[1] ?? 0, 0.16), [c, d] = dz(g.axes[2] ?? 0, g.axes[3] ?? 0, 0.12); this.axes = [a, b, c, d];
    if (this.now.some((v) => v) || Math.hypot(a, b) > 0.3 || Math.hypot(c, d) > 0.3) this.use('pad');
  }
  private btn(i: number) { return !!this.now[i] && !this.prev[i]; }
  private key(c: string) { return this.hit.has(c); }
  rumble(power: number, ms: number) {
    if (this.device !== 'pad' || this.padIndex < 0) return;
    const v = (navigator.getGamepads()[this.padIndex] as any)?.vibrationActuator; v?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(power, 0, 1), weakMagnitude: clamp(power * 0.8, 0, 1) })?.catch?.(() => {});
  }
  get pause() { return this.btn(9) || this.key('Escape') || this.key('KeyP'); }
  /** Menu navigation from arrows, d-pad or stick, with key repeat for held sticks. */
  menu(dt: number): { x: number; y: number; ok: boolean; back: boolean } {
    let x = 0, y = 0; this.navT -= dt;
    if (this.key('ArrowUp') || this.btn(12)) y = -1; if (this.key('ArrowDown') || this.btn(13)) y = 1; if (this.key('ArrowLeft') || this.btn(14)) x = -1; if (this.key('ArrowRight') || this.btn(15)) x = 1;
    const [a, b] = this.axes; if (Math.hypot(a, b) < 0.5) this.navT = Math.min(this.navT, 0); else if (this.navT <= 0) { this.navT = 0.22; if (Math.abs(a) > Math.abs(b)) x = Math.sign(a); else y = Math.sign(b); }
    return { x, y, ok: this.btn(0), back: this.btn(1) || this.key('Escape') };
  }
  read(dt: number, zoom: number): Actions {
    const a = noActions(), D = (c: string) => (this.down.has(c) ? 1 : 0), s = this.settings, inv = s.invert ? -1 : 1, z = 1 / zoom;
    a.pad = this.device === 'pad';
    a.mx = clamp(D('KeyD') + D('ArrowRight') - D('KeyA') - D('ArrowLeft') + this.axes[0], -1, 1); a.mz = clamp(D('KeyW') + D('ArrowUp') - D('KeyS') - D('ArrowDown') - this.axes[1], -1, 1);
    a.lookX = this.mx * 0.0021 * s.mouse * z; a.lookY = this.my * 0.0021 * s.mouse * z * inv;
    const [, , c, d] = this.axes, l = Math.hypot(c, d);
    // Gentle near the middle for aiming, then speeds up when held at the edge.
    this.lookRamp = l > 0.92 ? Math.min(1, this.lookRamp + dt * 2.5) : 0; const g = l > 0 ? Math.pow(l, 0.9) * (1 + this.lookRamp * 0.6) : 0;
    a.lookX += c * g * 3.3 * s.stick * dt * z; a.lookY += d * g * 2.2 * s.stick * dt * z * inv;
    a.fire = !!D('M0') || this.key('M0') || !!this.now[7]; a.aim = !!D('M2') || !!this.now[6];
    a.jump = this.key('Space') || this.btn(0); a.dash = this.key('ShiftLeft') || this.key('ShiftRight') || this.btn(1);
    a.reload = this.key('KeyR') || this.btn(2); a.interact = this.key('KeyE') || this.btn(2); a.melee = this.key('KeyF') || this.key('M3') || this.key('M4') || this.btn(5); a.kunai = this.key('KeyQ') || this.btn(4);
    a.nade = this.key('KeyG') || this.btn(12); a.nadeSwap = this.key('KeyT') || this.btn(14); a.heal = this.key('KeyH') || this.btn(13); a.view = this.key('KeyV') || this.btn(11) || this.btn(8);
    a.slot = this.key('Digit1') ? 0 : this.key('Digit2') ? 1 : this.key('Digit3') ? 2 : -1; a.cycle = this.btn(3) || this.wheel > 0 ? 1 : this.btn(15) || this.wheel < 0 ? -1 : 0;
    return a;
  }
  /** Forget one-frame presses. Call at the end of every frame. */
  flush() { this.hit.clear(); this.mx = this.my = this.wheel = 0; }
}
