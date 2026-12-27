// Dev-only check, run in the browser: `await (await import('/tests/browser-flow.js')).run()`.
// Drives menus and play through a simulated controller by stepping the real frame loop.
export async function run() {
  const pad = { index: 0, connected: true, id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)', mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  navigator.getGamepads = () => [pad];
  const g = window.game, p = () => g.world.player, log = []; let now = performance.now() + 1e6;
  const step = (n) => { for (let i = 0; i < n; i++) g.tick((now += 1000 / 60)); };
  const set = (i, v) => { pad.buttons[i] = { pressed: v, value: v ? 1 : 0 }; };
  const press = (i, n = 3) => { set(i, true); step(n); set(i, false); step(3); };
  const title = () => document.querySelector('#menu h1, #menu h2')?.textContent ?? '(none)', foc = () => document.querySelector('#menu button.f')?.textContent.trim() ?? '(none)';
  const later = (ms) => new Promise((r) => setTimeout(r, ms));
  const pick = (re) => { for (let i = 0; i < 24 && !re.test(foc()); i++) press(13); if (!re.test(foc())) throw new Error(`no ${re} on ${title()}`); press(0); };
  const ok = (name, v, got) => log.push(`${v ? 'ok  ' : 'FAIL'} ${name}: ${got}`);
  const kept = localStorage.getItem('kunai-rush-save'); g.title();
  step(5); ok('title', /Kunai/.test(title()), title()); ok('pad found', /ready/.test(document.querySelector('#pad').textContent), document.querySelector('#pad').textContent);
  pick(/^Settings/); ok('settings', title() === 'Settings', title()); press(15); press(14); press(1);
  pick(/^Controls/); ok('controls', title() === 'Controls', title()); press(1);
  pick(/^New game/); pick(/^Hero/); step(5); ok('starts', g.state === 'play' && g.world.level.id === 'l1', g.state);
  const z = p().pos.clone(); pad.axes[1] = -1; step(20); pad.axes[1] = 0; ok('move', p().pos.distanceTo(z) > 1.5, p().pos.distanceTo(z).toFixed(1));
  const y = p().yaw; pad.axes[2] = 0.8; step(10); pad.axes[2] = 0; ok('look right', p().yaw < y, (p().yaw - y).toFixed(2));
  const m = p().gun.mag; set(7, true); step(30); set(7, false); ok('shoot', p().gun.mag < m, `${m} to ${p().gun.mag}`);
  const k = p().load.kunai; press(4); ok('kunai', p().load.kunai === k - 1, p().load.kunai); step(20); press(5); ok('melee', p().swings === 1, p().swings); step(30);
  const v = p().view; press(11); ok('view', p().view !== v, `${v} to ${p().view}`); press(11);
  set(0, true); step(10); ok('jump', p().pos.y > 0.5, p().pos.y.toFixed(2)); set(0, false); step(60); const d = p().pos.clone(); press(1, 10); ok('dash', p().pos.distanceTo(d) > 2, p().pos.distanceTo(d).toFixed(1));
  press(9); ok('pause', title() === 'Paused', title()); press(1); ok('resume', g.state === 'play', g.state); step(20);
  g.world.hurt(9999, null); step(5); await later(1600); step(3); ok('death screen', title() === 'Knocked out!', title()); press(0); step(3); ok('retry', g.state === 'play' && p().load.hp === 100 && !p().dead, `hp ${p().load.hp}`);
  g.world.leave(null); step(3); await later(800); step(3); ok('clear screen', title() === 'Level clear!', title()); press(0); step(3); ok('next level', g.world.level.id === 'l2', g.world.level.name);
  g.world.leave('h1'); step(3); await later(800); step(3); press(0); step(3); ok('hidden level', g.world.level.id === 'h1', g.world.level.name); g.world.leave(null); step(3); await later(800); step(3); press(0); step(3); ok('returns to main path', g.world.level.id === 'l3', g.world.level.name);
  const s = JSON.parse(localStorage.getItem('kunai-rush-save')); ok('saved', s.level === 'l3' && s.hidden.includes('h1'), `${s.level}, hidden ${s.hidden}`);
  g.enter('l12'); g.world.leave(null); step(3); await later(800); step(3); ok('victory', title() === 'You did it!', title());
  if (kept) localStorage.setItem('kunai-rush-save', kept); else localStorage.removeItem('kunai-rush-save'); return log;
}
