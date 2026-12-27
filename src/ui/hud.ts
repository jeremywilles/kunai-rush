import * as THREE from 'three';
import type { Input } from '../core/input';
import { angDiff, clamp } from '../core/math';
import { ARMOR_MAX, GUNS, MELEES, PERKS, RARITIES, itemBlurb, itemColor, itemName, itemPower, type Item } from '../data/items';
import type { Enemy } from '../game/enemy';
import { MAX } from '../game/player';
import type { World } from '../game/world';

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const I = (d: string, c: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">${d}</svg>`;
const ICON = {
  med: I('<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M12 9.5v7M8.5 13h7"/>', '#ff6d88'), kun: I('<path d="M12 2l4 9-4 4-4-4zM12 15v3"/><circle cx="12" cy="20.5" r="2"/>', '#9dffea'),
  frag: I('<circle cx="11" cy="14" r="7"/><path d="M14 8l3-4 3 2"/>', '#ff9d5c'), cryo: I('<path d="M12 3v18M4 7.5l16 9M20 7.5l-16 9"/>', '#8fe9ff'),
};
const SHORT: Record<string, string> = { zip: 'Zip', buzz: 'Buzz', honk: 'Honk', volt: 'Volt', bounce: 'Bounce', long: 'Rail', party: 'Rocket', storm: 'Storm' };
const COMBO = ['', '', 'Double!', 'Triple!', 'Nice!', 'Awesome!', 'Epic!', 'On fire!', 'Unreal!', 'Unstoppable!'];

export class Hud {
  private $ = (id: string) => this.el.querySelector<HTMLElement>('#' + id)!;
  private nums: { el: HTMLElement; p: THREE.Vector3; t: number; dx: number; n: number; age: number; e?: Enemy }[] = []; private ni = 0; private dirs: { el: HTMLElement; from: THREE.Vector3; t: number }[] = [];
  private map: CanvasRenderingContext2D; private bannerT = 0; private comboT = 0; private markT = 0; private hurtA = 0; private healA = 0; private lag = 1; private bossLag = 1; private cache = new Map<string, string>(); private arrows: HTMLElement[] = []; private v = new THREE.Vector3();
  tipT = 0;

  constructor(private el: HTMLElement, private input: Input) {
    el.innerHTML = `<div id="vig"></div><div id="ice"></div><div id="nums"></div><div id="dirs"></div>
      <div id="cross"><b class="l"></b><b class="r"></b><b class="u"></b><b class="d"></b><b class="dot"></b><svg id="mark" viewBox="0 0 26 26"><path d="M3 3l6 6M23 3l-6 6M3 23l6-6M23 23l-6-6"/></svg><svg id="ring" viewBox="0 0 48 48"><circle cx="24" cy="24" r="20"/></svg></div>
      <div id="top"><div class="big" id="lv"></div><div id="obj"></div></div><div id="mapw"><canvas id="map" width="260" height="260"></canvas><div class="big" id="coins"></div></div>
      <div id="boss" hidden><div class="big" id="bn"></div><div class="bar" style="--c:#ff2e7e"><u></u><i></i><s style="left:0"></s></div></div>
      <div id="combo"><b></b><span></span></div><div id="banner"><b></b><span></span></div><div id="prompt" hidden></div><div id="toasts"></div><div id="tip" hidden></div>
      <div id="vit" class="pan"><div class="bar" id="ar" style="--c:#2fa8e8"><i></i><span>Armor</span><em></em></div><div class="bar" id="hp" style="--c:#ec2f5b;height:2em"><u></u><i></i><span style="top:.28em">Health</span><em style="top:.28em"></em></div><div id="gear"></div><div id="dash"><i></i><i></i></div></div>
      <div id="wep" class="pan"><div class="nm"></div><div class="am big"></div><div id="slots"></div></div>`;
    this.map = (this.$('map') as HTMLCanvasElement).getContext('2d')!;
    for (let i = 0; i < 36; i++) { const d = document.createElement('div'); this.$('nums').append(d); this.nums.push({ el: d, p: new THREE.Vector3(), t: 0, dx: 0, n: 0, age: 9 }); }
    for (let i = 0; i < 4; i++) { const d = document.createElement('div'); d.className = 'arrow'; d.hidden = true; el.append(d); this.arrows.push(d); }
  }
  bind(w: World) {
    const e = w.ev;
    e.on('num', (p: THREE.Vector3, n: number, k: string, en?: Enemy) => { const same = en && this.nums.find((q) => q.t > 0 && q.e === en && q.age < 0.22); if (same) { same.n += n; same.p.copy(p); same.p.y += 0.6; same.t = 0.75; if (k) same.el.className = k; same.el.textContent = String(Math.round(same.n)); return; } const o = this.nums[this.ni++ % this.nums.length]; o.p.copy(p); o.p.y += 0.6; o.t = 0.75; o.n = n; o.age = 0; o.e = en; o.dx = Math.random() * 50 - 25; const txt = k === 'BLOCK' || k === 'IMMUNE'; o.el.className = txt ? 'txt' : k; o.el.textContent = txt ? k : String(Math.max(1, Math.round(n))); });
    e.on('hit', (crit: boolean) => { this.markT = 0.13; this.$('mark').classList.toggle('crit', !!crit); });
    e.on('hurt', (d: number, from: THREE.Vector3 | null, dot: boolean) => { this.hurtA = Math.min(1, Math.max(this.hurtA, dot ? 0.3 : 0.45 + d / 40)); if (from) { const el = document.createElement('div'); el.className = 'dir'; el.innerHTML = '<i></i>'; this.$('dirs').append(el); this.dirs.push({ el, from: from.clone(), t: 0.9 }); } });
    e.on('healed', () => { this.healA = 0.5; }); e.on('toast', (s: string) => this.toast(s)); e.on('banner', (s: string) => this.banner(s));
    e.on('level', () => { this.banner(w.level.name, w.level.tag, 3.4); this.tipT = w.level.id === 'l1' ? 16 : 0; });
    e.on('boss', (b: Enemy) => { this.banner(b.def.name, w.level.mini ? 'Mini boss' : 'Boss fight', 2.6); this.bossLag = 1; });
    e.on('gear', (it: Item, name: string) => this.toast(`${it.kind === 'supply' ? '' : RARITIES[it.rarity].name + ' '}${name}`));
    e.on('kill', (_: Enemy, c: number) => { if (c < 2) return; this.comboT = 1.6; const k = this.$('combo'); k.children[0].textContent = 'x' + c; k.children[1].textContent = COMBO[Math.min(c, COMBO.length - 1)]; k.animate([{ transform: 'scale(1.35) rotate(-4deg)' }, { transform: 'none' }], 160); });
  }
  toast(s: string) { const t = this.$('toasts'); if ([...t.children].some((c) => c.textContent === s)) return; const d = document.createElement('div'); d.textContent = s; t.append(d); while (t.children.length > 3) t.firstChild!.remove(); setTimeout(() => d.remove(), 2400); }
  banner(a: string, b = '', t = 2.2) { const e = this.$('banner'); e.children[0].textContent = a; e.children[1].textContent = b; this.bannerT = t; e.animate([{ transform: 'scale(1.25)' }, { transform: 'none' }], 200); }
  private set(id: string, html: string) { if (this.cache.get(id) !== html) { this.cache.set(id, html); (id[0] === '.' ? this.el.querySelector(id)! : this.$(id)).innerHTML = html; } }
  reset() { this.cache.clear(); this.$('toasts').innerHTML = ''; this.$('dirs').innerHTML = ''; this.dirs = []; this.bannerT = this.comboT = this.hurtA = 0; for (const n of this.nums) { n.t = 0; n.el.style.opacity = '0'; } }

  update(w: World, cam: THREE.PerspectiveCamera, dt: number) {
    const p = w.player, L = p.load, g = p.gun, W = innerWidth, H = innerHeight, K = this.input;
    const fade = (id: string, v: number) => { this.$(id).style.opacity = String(clamp(v, 0, 1)); };
    this.hurtA *= Math.exp(-dt * 3.5); this.healA *= Math.exp(-dt * 3); const low = L.hp < 30 && !p.dead ? 0.3 + Math.sin(performance.now() / 180) * 0.12 : 0;
    fade('vig', Math.max(this.hurtA, low)); fade('ice', this.healA); fade('banner', (this.bannerT -= dt) * 2.5); fade('combo', (this.comboT -= dt) * 3); fade('mark', (this.markT -= dt) * 14);
    // Crosshair opens with spread and recoil
    const gap = 5 + (g ? GUNS[g.id].spread * (p.aimK > 0.5 ? 130 : 260) : 0) + p.kick * 12, c = this.$('cross'), q = c.children as unknown as HTMLElement[];
    q[0].style.left = `${-gap - 9}px`; q[1].style.left = `${gap}px`; q[2].style.top = `${-gap - 9}px`; q[3].style.top = `${gap}px`; c.classList.toggle('hot', !!w.aimTarget(p.cam.pos, p.cam.dir, 0.02, 60));
    const ring = this.$('ring'); ring.style.display = p.reload > 0 ? '' : 'none'; if (p.reload > 0) (ring.firstElementChild as SVGElement).style.strokeDashoffset = String(126 * (p.reload / p.reloadMax));

    const hp = L.hp / MAX.hp, ar = L.armor / p.armorMax; this.lag = Math.max(hp, this.lag - dt * 0.6); const bar = (id: string, k: number, t: string) => { const b = this.$(id); b.querySelector('i')!.style.transform = `scaleX(${k})`; b.querySelector('em')!.textContent = t; };
    bar('hp', hp, `${Math.ceil(L.hp)}`); bar('ar', ar, `${Math.ceil(L.armor)} / ${ARMOR_MAX[L.suit.rarity]}`); this.$('hp').querySelector('u')!.style.transform = `scaleX(${this.lag})`;
    const it = (ic: string, n: number, sel = false) => `<div class="it ${n ? '' : 'off'} ${sel ? 'sel' : ''}">${ic}${n}</div>`;
    this.set('gear', it(ICON.kun, L.kunai) + it(ICON.frag, L.frag, L.nade === 'frag') + it(ICON.cryo, L.cryo, L.nade === 'cryo') + it(ICON.med, L.medkits));
    [...this.$('dash').children].forEach((d, i) => d.classList.toggle('on', p.dashes > i));
    if (g) { this.set('.nm', `<span style="color:${hex(RARITIES[g.rarity].color)}">${itemName(g)}</span>`); this.set('.am', p.reload > 0 ? '<small>Reloading</small>' : `${g.mag}<small> / ${GUNS[g.id].mag}</small>`); }
    this.set('slots', L.guns.map((x, i) => `<i class="${i === L.cur ? 'on' : ''}" style="--c:${x ? hex(RARITIES[x.rarity].color) : '#554b8c'}">${x ? SHORT[x.id] : 'Empty'}</i>`).join('') + `<i class="on" style="--c:${hex(RARITIES[L.melee.rarity].color)}">${MELEES[L.melee.id].name.split(' ').pop()}</i>`);

    this.set('lv', w.level.mini ? w.level.name : `${w.level.n}. ${w.level.name}`); this.set('coins', `${L.coins} bolts`);
    const left = w.stage.rooms.filter((r) => r.spec.main && r.state === 'idle').length;
    this.set('obj', w.active ? (w.boss ? 'Take down the boss' : `Enemies left: ${w.enemies.length}`) : w.pickups.portals.some((o) => !o.to) ? 'Go through the portal' : left > 1 ? `Rooms to clear: ${left}` : w.level.boss && left ? 'Find the boss' : 'Clear the last room');
    const B = this.$('boss'), b = w.boss; B.hidden = !b; if (b) { const k = Math.max(0, b.hp / b.maxHp); this.bossLag = Math.max(k, this.bossLag - dt * 0.2); this.set('bn', b.def.name); B.classList.toggle('imm', b.immune); B.querySelector('i')!.style.transform = `scaleX(${k})`; B.querySelector('u')!.style.transform = `scaleX(${this.bossLag})`; }

    this.prompt(w, K); this.tip(dt);
    for (const n of this.nums) { if (n.t <= 0) continue; n.t -= dt; n.age += dt; this.v.copy(n.p).project(cam); const k = 1 - n.t / 0.75, on = n.t > 0 && this.v.z < 1; n.el.style.opacity = on ? String(Math.min(1, n.t * 4)) : '0'; if (on) n.el.style.transform = `translate(${((this.v.x + 1) / 2) * W + n.dx * k}px, ${((1 - this.v.y) / 2) * H - 60 * Math.sqrt(k)}px) translate(-50%, -50%) scale(${1 + Math.max(0, 0.18 - k) * 3})`; }
    this.dirs = this.dirs.filter((d) => { d.t -= dt; const a = Math.atan2(-(d.from.x - p.pos.x), -(d.from.z - p.pos.z)); d.el.style.transform = `rotate(${-angDiff(p.yaw, a)}rad)`; d.el.style.opacity = String(d.t); if (d.t <= 0) d.el.remove(); return d.t > 0; });
    // Point at stragglers so nobody hunts for the last enemy
    const far = w.active && w.enemies.length <= 4 ? w.enemies : []; this.arrows.forEach((el, i) => { const e = far[i]; if (!e) { el.hidden = true; return; } this.v.copy(e.center()).project(cam); const back = this.v.z > 1; let x = back ? -this.v.x : this.v.x, y = back ? -this.v.y : this.v.y; if (!back && Math.abs(x) < 0.94 && Math.abs(y) < 0.94) { el.hidden = true; return; } const m = Math.max(Math.abs(x), Math.abs(y), 0.01); x = (x / m) * 0.86; y = (y / m) * 0.82; el.hidden = false; el.style.transform = `translate(${((x + 1) / 2) * W}px, ${((1 - y) / 2) * H}px) rotate(${Math.atan2(-y * H, x * W)}rad)`; });
    this.drawMap(w);
  }
  private prompt(w: World, K: Input) {
    const e = this.$('prompt'), q = w.active ? null : w.pickups.prompt ?? null, pr = q ?? (w.pickups.prompt?.kind === 'item' ? w.pickups.prompt : null), key = `<kbd>${K.label('interact')}</kbd>`; e.hidden = !pr; if (!pr) return;
    if (pr.kind !== 'item') { e.style.setProperty('--c', pr.kind === 'chest' ? '#ffd23c' : '#2ef2ff'); this.set('prompt', pr.kind === 'chest' ? `<h3>Loot chest</h3><p>${key} Open it</p>` : `<h3>${pr.o.label}</h3><p>${key} ${pr.o.to ? 'Enter the hidden level' : 'Jump in'}</p>`); return; }
    const i = pr.item, L = w.player.load; e.style.setProperty('--c', hex(itemColor(i))); let cmp = '';
    if (i.kind !== 'supply') { const cur = i.kind === 'gun' ? w.player.gun : i.kind === 'melee' ? L.melee : L.suit, a = itemPower(i), b = cur && !(i.kind === 'gun' && L.guns.includes(null)) ? itemPower(cur) : 0, d = a - b; cmp = `<div class="row"><span>${i.kind === 'armor' ? 'Armor' : 'Power'} ${a}</span><span class="${d >= 0 ? 'up' : 'dn'}">${b ? `${d >= 0 ? '+' : ''}${d} vs yours` : 'Free slot'}</span></div>`; }
    this.set('prompt', `<h3>${itemName(i)}</h3><p>${i.kind === 'supply' ? '' : RARITIES[i.rarity].name + '. '}${i.kind === 'gun' && i.perk ? `<span style="color:${hex(PERKS[i.perk].color)}">${itemBlurb(i)}</span>` : itemBlurb(i)}</p>${cmp}<div class="row"><span>${key} ${pr.price ? 'Buy' : 'Swap'}</span>${pr.price ? `<span class="${L.coins >= pr.price ? '' : 'dn'}">${pr.price} bolts</span>` : ''}</div>`);
  }
  private tip(dt: number) { this.tipT -= dt; const e = this.$('tip'); e.hidden = this.tipT <= 0; if (e.hidden) return; const l = (k: Parameters<Input['label']>[0], s: string) => `<div><kbd>${this.input.label(k)}</kbd> ${s}</div>`; this.set('tip', l('move', 'Move') + l('jump', 'Jump, twice for double') + l('dash', 'Dash through danger') + l('fire', 'Shoot') + l('melee', 'Slash, bats shots back') + l('kunai', 'Throw kunai') + l('nade', 'Grenade') + l('heal', 'Use a medkit') + l('view', 'Switch 1st / 3rd person')); }
  private drawMap(w: World) {
    const c = this.map, S = 260, P = w.player.pos, k = 2.1; c.clearRect(0, 0, S, S); c.save(); c.translate(S / 2 - P.x * k, S / 2 - P.z * k);
    const rooms = w.stage.rooms;
    for (const q of w.stage.spec.corrs) { const a = rooms[q.a], b = rooms[q.b]; if (!(a.seen || b.seen)) continue; if (q.cracked && !b.seen && !a.doors.find((d) => d.to === q.b)?.crack?.dead) continue; c.fillStyle = 'rgba(190,176,255,.45)'; c.fillRect(q.x0 * k, q.z0 * k, (q.x1 - q.x0) * k, (q.z1 - q.z0) * k); }
    for (const r of rooms) {
      const near = r.doors.some((d) => rooms[d.to].seen && (!rooms[d.to].doors.find((x) => x.to === r.spec.id)?.crack || rooms[d.to].doors.find((x) => x.to === r.spec.id)!.crack!.dead)); if (!r.seen && !near) continue;
      const s = r.spec, x = (s.x - s.w / 2) * k, y = (s.z - s.d / 2) * k; c.fillStyle = r === w.room && w.active ? '#ff2f5e' : r.state === 'idle' ? '#5a4aa8' : s.kind === 'shop' ? '#d8a818' : s.kind === 'secret' ? '#a33dff' : '#2a9db0'; c.globalAlpha = r.seen ? 1 : 0.55; c.fillRect(x, y, s.w * k, s.d * k); c.globalAlpha = 1;
      const t = s.kind === 'shop' ? 'SHOP' : s.kind === 'boss' ? 'BOSS' : s.kind === 'vault' ? 'LOOT' : ''; if (t) { c.fillStyle = '#fff'; c.font = '700 13px "Chakra Petch"'; c.textAlign = 'center'; c.fillText(t, s.x * k, s.z * k + 5); }
    }
    c.fillStyle = '#ff9db0'; if (w.active) for (const e of w.enemies) c.fillRect(e.pos.x * k - 2.5, e.pos.z * k - 2.5, 5, 5);
    for (const o of w.pickups.portals) if (rooms.some((r) => r.seen && Math.abs(o.pos.x - r.spec.x) < r.spec.w / 2 && Math.abs(o.pos.z - r.spec.z) < r.spec.d / 2)) { c.fillStyle = '#fff'; c.beginPath(); c.arc(o.pos.x * k, o.pos.z * k, 6, 0, 7); c.fill(); }
    c.translate(P.x * k, P.z * k); c.rotate(-w.player.yaw); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -9); c.lineTo(6.5, 7); c.lineTo(0, 3); c.lineTo(-6.5, 7); c.fill(); c.restore();
  }
}
