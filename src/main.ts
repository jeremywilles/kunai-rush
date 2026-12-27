import '@fontsource/bungee/400.css';
import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
import './ui/style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { Audio } from './core/audio';
import { Input } from './core/input';
import { GUNS } from './data/items';
import { DIFFS, HIDDEN, LEVELS, levelById, type Difficulty } from './data/levels';
import { noActions } from './game/actions';
import { HeroView } from './game/heroview';
import { quality } from './game/models';
import { freshLoadout } from './game/player';
import { World } from './game/world';
import { readSave, writeSave } from './save';
import { Hud } from './ui/hud';
import { Menu, type Btn } from './ui/menu';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!, hudEl = document.querySelector<HTMLElement>('#hud')!;
const save = readSave(), S = save.settings;
let renderer: THREE.WebGLRenderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch (e) { document.querySelector('#menu')!.innerHTML = '<div class="scr full"><h2>3D graphics are off</h2><div class="sub">Kunai Rush needs WebGL. Turn on hardware acceleration in your browser settings, then reload this page.</div></div>'; throw e; }
renderer.toneMapping = THREE.NoToneMapping; // keeps neon colours pure instead of fading them to white
 renderer.shadowMap.type = THREE.PCFShadowMap;
const camera = new THREE.PerspectiveCamera(78, 1, 0.06, 900);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 2 }));
const renderPass = new RenderPass(new THREE.Scene(), camera), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.26, 0.4, 0.98);
composer.addPass(renderPass); composer.addPass(bloom); composer.addPass(new OutputPass());

const audio = new Audio(), input = new Input(canvas), hud = new Hud(hudEl, input), menu = new Menu(document.querySelector('#menu')!, input, (n) => { audio.start(); audio.play(n); });
const world = new World({ load: save.load ?? undefined, diff: save.diff }), hero = new HeroView(camera);
world.player.view = save.view; hud.bind(world);
type State = 'title' | 'play' | 'pause' | 'dead' | 'clear';
let state: State = 'title', shake = 0, relock = 0, scale = 1, slow = 0, frames = 0;

function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, S.quality === 'high' ? 1.5 : 1) * (S.quality === 'high' ? 1 : 0.75) * scale); renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); const k = renderer.getPixelRatio() * 0.5; bloom.setSize(w * k, h * k); camera.aspect = w / h; camera.updateProjectionMatrix(); }
function applySettings() {
  Object.assign(input.settings, { mouse: S.mouse, stick: S.stick, invert: S.invert }); audio.vol = { sfx: S.sfx, music: S.music }; audio.setVol();
  world.player.assist = S.assist; world.player.baseFov = S.fov; world.fx.amount = S.quality === 'high' ? 1 : 0.5; quality.outlines = S.quality === 'high'; renderer.shadowMap.enabled = S.quality === 'high'; resize();
}
addEventListener('resize', resize);

// ---- flow ----------------------------------------------------------------------
function enter(id: string) {
  save.level = id; const L = world.player.load; L.hp = Math.max(60, L.hp); save.load = structuredClone(L); if (!HIDDEN[id]) save.reached = Math.max(save.reached, levelById(id).n); else if (!save.hidden.includes(id)) save.hidden.push(id); writeSave(save);
  hud.reset(); world.load(id, (Math.random() * 2 ** 31) | 0); applySettings(); renderPass.scene = world.scene; world.scene.add(camera); audio.song(world.level.n + (world.level.mini ? 5 : 0)); play();
}
function play() { state = 'play'; menu.show(null); hudEl.hidden = false; audio.start(); if (input.device === 'kb') { input.lock(); relock = 0.6; } }
function retry() { world.player.load = structuredClone(save.load ?? freshLoadout()); world.player.dead = false; enter(save.level); }
function title() {
  state = 'title'; hudEl.hidden = true; input.unlock(); audio.mood = 0; const has = !!save.load, lv = levelById(save.level);
  if (!world.stage || world.done || world.player.dead || world.active) { world.player.load = structuredClone(save.load ?? freshLoadout()); world.player.dead = false; world.load('l1', 4242); applySettings(); renderPass.scene = world.scene; world.scene.add(camera); }
  menu.show({ title: 'Kunai<br>Rush', logo: true, pad: true, sub: 'Grim Corp is catching monsters and building worse ones. Break in, let them have it, and shut the lab down.', btns: [
    ...(has ? [{ label: `Continue: ${lv.mini ? '' : lv.n + '. '}${lv.name}`, main: true, act: retry }] : []), { label: 'New game', main: !has, act: newGame }, { label: 'Pick a level', off: !has, act: levels }, { label: 'Controls', act: () => controls(title) }, { label: 'Settings', act: () => settings(title) }] });
}
function newGame() { menu.show({ title: 'How tough are you?', sub: save.load ? 'This replaces your saved game.' : 'You can start over any time.', back: title, btns: [...(Object.keys(DIFFS) as Difficulty[]).map((d): Btn => ({ label: DIFFS[d].name, main: d === 'hero', html: `${DIFFS[d].name}<div style="font:600 .62em 'Chakra Petch';margin-top:.4em">${DIFFS[d].blurb}</div>`, act: () => { save.diff = world.diffId = d; save.reached = 1; save.hidden = []; save.beaten = false; world.player.load = freshLoadout(); world.player.dead = false; enter('l1'); } })), { label: 'Back', act: title }] }); }
function levels() {
  const go = (id: string) => () => { world.player.load = structuredClone(save.load ?? freshLoadout()); world.player.dead = false; enter(id); };
  menu.show({ title: 'Pick a level', sub: 'You keep the gear you have now. Rooms get shuffled every time.', full: true, grid: true, back: title, btns: [...LEVELS.map((l): Btn => ({ label: l.name, off: l.n > save.reached, cls: l.boss ? 'bs' : '', html: `<b>${l.n}. ${l.n > save.reached ? 'Locked' : l.name}</b>${l.n > save.reached ? 'Beat the level before it' : l.boss ? l.tag : l.secret ? 'Hides a secret' : l.tag}`, act: go(l.id) })), ...Object.values(HIDDEN).map((h): Btn => { const f = save.hidden.includes(h.id); return { label: h.name, off: !f, cls: 'bs', html: `<b>${f ? h.name : '???'}</b>${f ? h.tag : `Hidden somewhere in level ${h.n}`}`, act: go(h.id) }; }), { label: 'Back', html: '<b>Back</b>To the title', act: title }] });
}
function controls(back: () => void) {
  const k = input.labels('kb'), p = input.labels('pad'), rows: [string, keyof typeof k][] = [['Move', 'move'], ['Look', 'look'], ['Shoot', 'fire'], ['Aim', 'aim'], ['Jump, double jump', 'jump'], ['Dash', 'dash'], ['Melee combo, bats shots back', 'melee'], ['Throw kunai', 'kunai'], ['Throw grenade', 'nade'], ['Change grenade', 'nadeSwap'], ['Use medkit', 'heal'], ['Reload', 'reload'], ['Pick up, buy, open', 'interact'], ['Swap weapon', 'swap'], ['1st / 3rd person', 'view'], ['Pause', 'pause']];
  menu.show({ title: 'Controls', full: true, back, html: `<div class="cols"><div class="keys"><th>Action</th><th>Keyboard</th><th>Controller</th>${rows.map(([n, v]) => `<span>${n}</span><span><kbd>${k[v]}</kbd></span><span><kbd>${p[v]}</kbd></span>`).join('')}</div></div>`.replace(/<th>(.*?)<\/th>/g, '<b style="color:var(--cy)">$1</b>'), btns: [{ label: 'Back', main: true, act: back }] });
}
function settings(back: () => void) {
  const pct = (v: number) => `${Math.round(v * 100)}%`, again = () => { applySettings(); writeSave(save); draw(true); };
  const num = (n: string, key: 'mouse' | 'stick' | 'fov' | 'sfx' | 'music', lo: number, hi: number, st: number, f = pct): Btn => ({ label: n, cls: 'opt', html: `<span>${n}</span><span>&lsaquo; ${f(S[key])} &rsaquo;</span>`, adj: (d) => { let v = Math.round((S[key] + d * st) / st) * st; if (v > hi + 1e-6) v = lo; if (v < lo - 1e-6) v = hi; S[key] = +v.toFixed(2); again(); } });
  const tog = (n: string, key: 'invert' | 'assist' | 'shake'): Btn => ({ label: n, cls: 'opt', html: `<span>${n}</span><span>${S[key] ? 'On' : 'Off'}</span>`, adj: () => { S[key] = !S[key]; again(); } });
  const draw = (keep = false) => menu.show({ title: 'Settings', full: true, back, btns: [num('Mouse speed', 'mouse', 0.2, 3, 0.1), num('Stick speed', 'stick', 0.4, 2.4, 0.1), tog('Controller aim help', 'assist'), tog('Flip up and down', 'invert'), num('Field of view', 'fov', 60, 100, 2, (v) => String(v)), num('Sound effects', 'sfx', 0, 1, 0.1), num('Music', 'music', 0, 1, 0.1), tog('Screen shake', 'shake'), { label: 'Graphics', cls: 'opt', html: `<span>Graphics</span><span>${S.quality === 'high' ? 'Fancy' : 'Fast'}</span>`, adj: () => { S.quality = S.quality === 'high' ? 'low' : 'high'; again(); } }, { label: 'Back', main: true, act: back }] }, keep);
  draw();
}
function pause(sub = '') { if (state !== 'play' && state !== 'pause') return; state = 'pause'; hudEl.hidden = true; input.unlock(); menu.show({ title: 'Paused', sub: sub || world.level.name, back: play, btns: [{ label: 'Keep going', main: true, act: play }, { label: 'Restart level', act: retry }, { label: 'Controls', act: () => controls(pause) }, { label: 'Settings', act: () => settings(pause) }, { label: 'Quit to title', act: title }] }); }
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function stats() { const s = world.stats; return `<div class="stats"><span>Time</span><b>${clock(s.time)}</b><span>Enemies popped</span><b>${s.kills}</b><span>Best combo</span><b>x${s.bestCombo}</b><span>Bolts</span><b>${s.coins}</b><span>Secret</span><b>${world.level.secret ? (s.secrets ? 'Found' : 'Missed it') : 'None here'}</b></div>`; }

const ev = world.ev;
ev.on('sfx', (n: string) => audio.play(n)); ev.on('shake', (v: number) => { if (S.shake) shake = Math.min(1, shake + v); }); ev.on('rumble', (p: number, ms: number) => input.rumble(p, ms));
ev.on('hit', (crit: boolean) => audio.play(crit ? 'crit' : 'hit')); ev.on('hurt', (d: number, _: unknown, dot: boolean) => { if (dot) return; shake = Math.min(1, shake + (S.shake ? 0.15 + d / 90 : 0)); input.rumble(0.8, 160); audio.play('koHuman', 0.8); });
ev.on('view', (v: 1 | 3) => { save.view = v; writeSave(save); hud.toast(v === 1 ? '1st person' : '3rd person'); });
ev.on('death', () => setTimeout(() => { if (!world.player.dead) return; state = 'dead'; hudEl.hidden = true; input.unlock(); menu.show({ title: 'Knocked out!', sub: 'You restart this level with the gear you walked in with. The rooms will be shuffled.', html: stats(), btns: [{ label: 'Try again', main: true, act: retry }, { label: 'Quit to title', act: title }] }); }, 1300));
ev.on('exit', (to: string | null) => setTimeout(() => {
  const l = world.level, next = to ?? (l.n < 12 ? `l${l.n + 1}` : null); state = 'clear'; hudEl.hidden = true; input.unlock();
  if (!next) { save.beaten = true; save.level = 'l12'; writeSave(save); menu.show({ title: 'You did it!', sub: `Doctor Grim is finished and the monsters are free. Hidden levels found: ${save.hidden.length} of 4.`, html: stats(), btns: [{ label: 'Pick a level', main: true, act: levels }, { label: 'Quit to title', act: title }] }); return; }
  const n = levelById(next), start = () => enter(next); save.level = next; save.load = structuredClone(world.player.load); if (!n.mini) save.reached = Math.max(save.reached, n.n); writeSave(save);
  menu.show({ title: to ? 'Hidden level!' : 'Level clear!', sub: `Next up: ${n.mini ? '' : n.n + '. '}${n.name}. ${n.tag}`, html: stats(), btns: [{ label: 'Go!', main: true, act: start }, { label: 'Quit to title', act: title }] });
}, 450));
input.onPad = (n) => { menu.padStatus(); if (state === 'play') { if (n) hud.toast(`${n} connected`); else pause('Controller disconnected. Reconnect it, or carry on with keyboard and mouse.'); } };
input.onDevice = (d) => { document.body.style.cursor = d === 'pad' ? 'none' : ''; if (d === 'pad') input.unlock(); };
input.onLock = (l) => { if (!l && state === 'play' && input.device === 'kb' && relock <= 0 && !world.player.dead && !world.done) pause(); };
canvas.addEventListener('mousedown', () => { if (state === 'play' && !input.locked && input.device === 'kb') input.lock(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(); });

// ---- frame ---------------------------------------------------------------------
const titleLook = new THREE.Vector3();
function frame(dt: number, acts = noActions(), draw = true) {
  const p = world.player;
  if (state === 'play') { if (acts.pad && world.pickups.prompt && acts.interact) acts.reload = false; world.update(dt, acts); }
  else if (state === 'title' || state === 'dead') { world.fx.update(dt); if (state === 'title') { world.time += dt; world.stage.update(world.time, p.pos.x, 0, p.pos.z); p.pitch = 0; } }
  if (!draw) return;
  audio.mood = state !== 'play' ? 0 : world.boss ? 2 : world.active ? 1 : 0;
  world.fx.eye.copy(p.cam.pos);
  hero.update(world, state === 'pause' || state === 'clear' ? 0 : dt);
  if (state === 'title') {
    const a = p.yaw + 2.55 + Math.sin(world.time * 0.25) * 0.35; hero.body.root.visible = true; hero.arms.visible = false; titleLook.set(p.pos.x, 1.15, p.pos.z);
    camera.position.set(p.pos.x + Math.sin(a) * 3.3, 1.5, p.pos.z + Math.cos(a) * 3.3); camera.lookAt(titleLook); camera.translateX(-1.25); camera.fov = 55;
  } else {
    camera.position.copy(p.cam.pos); camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ'); camera.fov = p.cam.fov; shake *= Math.exp(-dt * 7);
    if (shake > 0.01) { const s = shake * shake; camera.rotation.x += (Math.random() - 0.5) * 0.05 * s; camera.rotation.y += (Math.random() - 0.5) * 0.05 * s; camera.rotation.z = (Math.random() - 0.5) * 0.07 * s; }
  }
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  if (!hudEl.hidden) hud.update(world, camera, state === 'play' ? dt : 0);
  if (S.quality === 'high') composer.render(dt); else renderer.render(world.scene, camera);
}
let last = performance.now();
function loop(now: number) { requestAnimationFrame(loop); tick(now); }
function tick(now: number) {
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now; relock -= dt;
  // Falling behind for a couple of seconds? Trade a little sharpness for speed. Long gaps are tab switches, not slowness.
  if (state === 'play' && raw < 0.2) { frames++; slow += raw; if (slow > 2) { if (slow / frames > 0.0195 && scale > 0.55) { scale *= 0.85; resize(); } slow = frames = 0; } }
  input.poll(); audio.update();
  if (state === 'play') { if (input.pause) pause(); else { const g = world.player.gun, z = 1 + ((g ? GUNS[g.id].zoom : 1.2) - 1) * world.player.aimK, a = input.read(dt, z); frame(dt, a); input.flush(); return; } }
  else menu.update(dt);
  frame(dt); input.flush();
}
if (import.meta.env.DEV) Object.assign(window, { game: { world, save, enter, title, frame, tick, camera, renderer, hero, setState: (s: State) => { state = s; }, get state() { return state; } } });
applySettings(); title(); requestAnimationFrame(loop);
