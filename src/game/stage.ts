import * as THREE from 'three';
import { makeBox, type Box, type Phys } from '../core/phys';
import type { Theme } from '../data/levels';
import { Fx } from './fx';
import { DOOR_W, type LevelSpec, type PropType, type RoomSpec } from './levelgen';
import { Nav } from './nav';
import { ball, box, cyl, glowMat, part, toon, torus, type Rig } from './models';

export const WALL_H = 7, GATE_H = 4;
const SKY_H = 60;

export interface Prop { type: PropType | 'crack'; hp: number; x: number; z: number; h: number; box: Box; mesh: THREE.Object3D; room: Room; dead: boolean; door?: Door }
export interface Door { dir: number; x: number; z: number; to: number; field: Box; mesh: THREE.Object3D; crack: Prop | null }
export interface Pad { x: number; z: number; mesh: THREE.Object3D }
export interface Room {
  spec: RoomSpec; state: 'idle' | 'active' | 'clear'; seen: boolean; waves: string[][]; wave: number;
  doors: Door[]; decor: THREE.Group; nav: Nav; navDirty: boolean; props: Prop[]; keeper?: Rig; idleT: number;
}

/** Surface with glowing world-space tile lines, so stretched boxes never show stretched textures. */
function gridMat(base: number, line: number, size: number, glow: number): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: base });
  m.onBeforeCompile = (s) => {
    s.uniforms.uLine = { value: new THREE.Color(line) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 gw = vec4(position, 1.0); vec3 gn = normal;
        #ifdef USE_INSTANCING
          gw = instanceMatrix * gw; gn = mat3(instanceMatrix) * gn;
        #endif
        vWp = (modelMatrix * gw).xyz; vWn = normalize(gn);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn; uniform vec3 uLine;')
      .replace('#include <emissivemap_fragment>', `
        vec3 an = abs(vWn);
        vec2 guv = an.y > 0.5 ? vWp.xz : (an.x > 0.5 ? vWp.zy : vWp.xy);
        vec2 gc = abs(fract(guv / ${size.toFixed(2)} - 0.5) - 0.5) * ${size.toFixed(2)};
        vec2 fw = fwidth(guv) + 0.0001;
        float gd = min(gc.x / max(fw.x, 0.02), gc.y / max(fw.y, 0.02));
        float gl = (1.0 - smoothstep(0.6, 1.7, gd)) * clamp(1.4 - length(fw) * 3.0, 0.0, 1.0);
        vec2 id = floor(guv / ${size.toFixed(2)} + 0.5);
        float hv = fract(sin(dot(id, vec2(12.98, 78.23))) * 43758.5);
        diffuseColor.rgb *= 0.88 + hv * 0.22;
        totalEmissiveRadiance += uLine * gl * ${glow.toFixed(2)};`);
  };
  m.customProgramCacheKey = () => `grid${size},${glow}`;
  return m;
}

export class Stage {
  group = new THREE.Group();
  rooms: Room[] = [];
  pads: Pad[] = [];
  sun: THREE.DirectionalLight;
  private spinners: THREE.Object3D[] = [];
  private batches = new Map<THREE.Material, THREE.Matrix4[]>();

  constructor(readonly spec: LevelSpec, readonly theme: Theme, private phys: Phys) {
    const wall = gridMat(theme.wall, theme.line, 3.5, 0.22), floor = gridMat(theme.floor, theme.line, 2, 0.34), block = gridMat(new THREE.Color(theme.wall).lerp(new THREE.Color(theme.line2), 0.22).getHex(), theme.line2, 50, 0);
    const trimA = glowMat(theme.line, 1.1), trimB = glowMat(theme.line2, 1.1);

    for (const s of spec.rooms) {
      const room: Room = { spec: s, state: s.kind === 'combat' || s.kind === 'boss' ? 'idle' : 'clear', seen: false, waves: [], wave: 0, doors: [], props: [], decor: new THREE.Group(), nav: new Nav(s.x - s.w / 2, s.z - s.d / 2, s.w, s.d), navDirty: true, idleT: 0 };
      this.rooms.push(room); this.group.add(room.decor);
      this.put(floor, s.x, -0.5, s.z, s.w, 1, s.d);
      this.put(trimB, s.x, -1.1, s.z, s.w + 2, 0.12, s.d + 2);
      this.walls(room, wall, trimA, trimB);
      this.furnish(room, block, trimA, trimB);
    }
    for (const c of spec.corrs) {
      const w = c.x1 - c.x0, d = c.z1 - c.z0, x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2;
      this.put(floor, x, -0.5, z, w, 1, d);
      for (const k of [-1, 1]) {
        const wx = c.alongX ? x : x + k * (w / 2 + 0.5), wz = c.alongX ? z + k * (d / 2 + 0.5) : z;
        const ww = c.alongX ? w : 1, wd = c.alongX ? 1 : d;
        this.put(wall, wx, GATE_H / 2, wz, ww, GATE_H, wd);
        this.put(trimB, wx, GATE_H + 0.06, wz, ww, 0.12, wd * (c.alongX ? 0.4 : 1));
        phys.add(makeBox(wx, 0, wz, ww, SKY_H, wd));
      }
    }
    for (const [m, list] of this.batches) {
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), m, list.length);
      list.forEach((q, i) => im.setMatrixAt(i, q));
      const solid = m instanceof THREE.MeshLambertMaterial;
      im.receiveShadow = solid; im.castShadow = m === block; im.computeBoundingSphere();
      this.group.add(im);
    }
    this.batches.clear();
    this.sky();
    this.group.add(new THREE.HemisphereLight(new THREE.Color(theme.line).lerp(new THREE.Color(0xffffff), 0.65), new THREE.Color(theme.line2).lerp(new THREE.Color(theme.floor), 0.35), 2.3));
    this.sun = new THREE.DirectionalLight(theme.light, 2.6);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -26; sc.right = sc.top = 26; sc.near = 1; sc.far = 80;
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03;
    this.group.add(this.sun, this.sun.target);
  }
  private put(m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
    const l = this.batches.get(m) ?? []; this.batches.set(m, l);
    l.push(new THREE.Matrix4().makeScale(w, h, d).setPosition(x, y, z));
  }

  private walls(room: Room, wall: THREE.Material, ta: THREE.Material, tb: THREE.Material) {
    const s = room.spec;
    for (let dir = 0; dir < 4; dir++) {
      const ex = dir < 2, sg = dir % 2 ? -1 : 1;
      const len = (ex ? s.d : s.w) + 2, off = (ex ? s.w : s.d) / 2 + 0.5;
      const door = s.doors.find((q) => q.dir === dir);
      const seg = (u: number, l: number, y: number, h: number) => {
        const x = ex ? s.x + sg * off : s.x + u, z = ex ? s.z + u : s.z + sg * off, w = ex ? 1 : l, d = ex ? l : 1;
        this.put(wall, x, y + h / 2, z, w, h, d);
        this.phys.add(makeBox(x, y, z, w, SKY_H - y, d));
        const ix = ex ? x - sg * 0.52 : x, iz = ex ? z : z - sg * 0.52, tw = ex ? 0.08 : l, td = ex ? l : 0.08;
        this.put(ta, x, WALL_H + 0.08, z, ex ? 0.3 : l, 0.16, ex ? l : 0.3);
        if (y === 0) { this.put(tb, ix, 0.14, iz, tw, 0.1, td); this.put(ta, ix, 5.4, iz, tw, 0.07, td); }
      };
      if (!door) { seg(0, len, 0, WALL_H); continue; }
      const side = (len - DOOR_W) / 2;
      seg(-(DOOR_W + side) / 2, side, 0, WALL_H); seg((DOOR_W + side) / 2, side, 0, WALL_H); seg(0, DOOR_W, GATE_H, WALL_H - GATE_H);
      const x = ex ? s.x + sg * off : s.x, z = ex ? s.z : s.z + sg * off;
      if (!door.cracked) for (const k of [-1, 1]) this.put(ta, ex ? x : x + k * (DOOR_W / 2), GATE_H / 2, ex ? z + k * (DOOR_W / 2) : z, ex ? 1.12 : 0.14, GATE_H, ex ? 0.14 : 1.12);
      const field = this.phys.add(makeBox(x, 0, z, ex ? 0.5 : DOOR_W, SKY_H, ex ? DOOR_W : 0.5, 'door')); field.on = false;
      const mesh = new THREE.Group(); mesh.position.set(x, 0, z); mesh.visible = false;
      const f = new THREE.Mesh(new THREE.BoxGeometry(ex ? 0.12 : DOOR_W, GATE_H, ex ? DOOR_W : 0.12), glowMat(0xff3d5e, 0.6, 0.35, true)); f.position.y = GATE_H / 2; mesh.add(f);
      for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(ex ? 0.16 : DOOR_W, 0.09, ex ? DOOR_W : 0.16), glowMat(0xff3d5e, 1.2)); b.position.y = 0.4 + i * 0.8; mesh.add(b); }
      this.group.add(mesh);
      const dr: Door = { dir, x, z, to: door.to, field, mesh, crack: null };
      room.doors.push(dr);
      if (door.cracked) {
        const m = new THREE.Group(); m.position.set(x, 0, z); this.group.add(m);
        const slab = new THREE.Mesh(new THREE.BoxGeometry(ex ? 0.9 : DOOR_W, GATE_H, ex ? DOOR_W : 0.9), wall); slab.position.y = GATE_H / 2; m.add(slab);
        // The tell: jagged light leaking through the wall.
        let u = -1.6, y = 0.5;
        for (let i = 0; i < 7; i++) {
          const nu = u + 0.5, ny = 0.6 + ((i * 1.7) % 2.6), l = Math.hypot(nu - u, ny - y), a = Math.atan2(ny - y, nu - u);
          const c = new THREE.Mesh(new THREE.BoxGeometry(l, 0.05, 0.05), glowMat(0xffe94d, 1.7));
          const o = new THREE.Group(); o.position.set(ex ? -sg * 0.47 : (u + nu) / 2, (y + ny) / 2, ex ? (u + nu) / 2 : -sg * 0.47);
          if (ex) o.rotation.y = -Math.PI / 2; c.rotation.z = a; o.add(c); m.add(o); u = nu; y = ny;
        }
        const b = this.phys.add(makeBox(x, 0, z, ex ? 1 : DOOR_W, SKY_H, ex ? DOOR_W : 1, 'prop'));
        const p: Prop = { type: 'crack', hp: 60, x, z, h: GATE_H, box: b, mesh: m, room, dead: false, door: dr };
        b.prop = p; dr.crack = p;
      }
    }
  }

  private furnish(room: Room, block: THREE.Material, ta: THREE.Material, tb: THREE.Material) {
    const t = this.theme;
    for (const p of room.spec.props) {
      if (p.type === 'pad') {
        const g = new THREE.Group(); g.position.set(p.x, 0, p.z);
        part(g, cyl(1.1, 1.25, 0.16, 24), toon(0x2c2850), 0, 0.05, 0);
        for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(torus(0.9 - i * 0.28, 0.05), glowMat(0x5dff7a, 1.9)); r.rotation.x = Math.PI / 2; r.position.y = 0.16; g.add(r); }
        g.add(Fx.pillar(0x5dff7a, 2.2, 0.8)); this.group.add(g); this.pads.push({ x: p.x, z: p.z, mesh: g }); continue;
      }
      const b = this.phys.add(makeBox(p.x, 0, p.z, p.w, p.type === 'pillar' ? SKY_H : p.h, p.d, 'wall'));
      if (p.type === 'block' || p.type === 'pillar') {
        this.put(block, p.x, p.h / 2, p.z, p.w, p.h, p.d);
        this.put(p.type === 'pillar' ? ta : tb, p.x, p.h - 0.12, p.z, p.w + 0.06, 0.1, p.d + 0.06);
        if (p.type === 'pillar') for (const y of [1.2, 3.4]) this.put(tb, p.x, y, p.z, p.w + 0.06, 0.1, p.d + 0.06);
        continue;
      }
      const g = new THREE.Group(); g.position.set(p.x, 0, p.z); room.decor.add(g);
      if (p.type === 'tank') {
        const c = [0x5dff7a, 0x35d6ff, 0xff5cc8, 0xc8ff3d][Math.abs(Math.round(p.x * 7 + p.z)) % 4];
        part(g, cyl(0.95, 1, 0.5, 18), toon(0x3a3668), 0, 0.25, 0); part(g, cyl(0.9, 0.95, 0.4, 18), toon(0x3a3668), 0, p.h - 0.2, 0);
        const glass = new THREE.Mesh(cyl(0.8, 0.8, p.h - 0.9, 18), glowMat(c, 0.75, 0.3, true)); glass.position.y = p.h / 2; g.add(glass);
        const bob = new THREE.Group(); bob.position.y = p.h / 2; bob.userData.bob = p.x; g.add(bob); this.spinners.push(bob);
        part(bob, ball(0.42), toon(c, 0.5)); for (const k of [-1, 1]) part(bob, ball(0.1), glowMat(0xffffff, 1.2), k * 0.15, 0.08, 0.36, 0, 0, 0, false);
        const ring = new THREE.Mesh(torus(0.88, 0.05), glowMat(c, 1.8)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.56; g.add(ring); continue;
      }
      if (p.type === 'pedestal') { part(g, cyl(0.55, 0.7, p.h, 8), toon(0x3a3668), 0, p.h / 2, 0); const r = new THREE.Mesh(torus(0.56, 0.05), glowMat(t.line, 1.8)); r.rotation.x = Math.PI / 2; r.position.y = p.h; g.add(r); continue; }
      if (p.type === 'crate') { part(g, box(p.w, p.h, p.d, 0.1), toon(0x7a5cc0), 0, p.h / 2, 0); part(g, box(p.w + 0.05, 0.16, p.d + 0.05, 0.03), toon(t.line2, 0.7), 0, p.h / 2, 0); g.rotation.y = 0; }
      else { part(g, cyl(0.5, 0.5, p.h, 16), toon(0xff5a3c, 0.15), 0, p.h / 2, 0); for (const y of [0.3, p.h - 0.3]) part(g, cyl(0.54, 0.54, 0.1, 16), toon(0x2c2850), 0, y, 0); part(g, cyl(0.52, 0.52, 0.32, 16), toon(0xffd23c, 0.9), 0, p.h / 2, 0); }
      const pr: Prop = { type: p.type, hp: p.type === 'crate' ? 30 : 16, x: p.x, z: p.z, h: p.h, box: b, mesh: g, room, dead: false };
      b.tag = 'prop'; b.prop = pr; room.props.push(pr);
    }
  }

  private sky() {
    const t = this.theme;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { a: { value: new THREE.Color(t.sky) }, b: { value: new THREE.Color(t.sky2) }, f: { value: new THREE.Color(t.fog) } },
      vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 p; uniform vec3 a, b, f;
        float h(vec3 q){ return fract(sin(dot(q, vec3(12.98,78.23,37.71))) * 43758.54); }
        void main(){
          vec3 c = mix(f, a, smoothstep(0.0, 0.55, p.y));
          c += b * 0.55 * exp(-abs(p.y - 0.04) * 9.0);
          vec3 g = floor(p * 170.0); float s = h(g);
          c += step(0.9975, s) * smoothstep(0.12, 0.4, p.y) * (0.5 + 0.5 * h(g + 1.0)) * 1.4;
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    dome.userData.dome = true; this.group.add(dome); this.dome = dome;
    // Neon skyline far below and around the rooms
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const r of this.spec.rooms) { x0 = Math.min(x0, r.x - r.w / 2); x1 = Math.max(x1, r.x + r.w / 2); z0 = Math.min(z0, r.z - r.d / 2); z1 = Math.max(z1, r.z + r.d / 2); }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, base = Math.max(x1 - x0, z1 - z0) / 2 + 30, n = 170;
    const mat = gridMat(new THREE.Color(t.fog).multiplyScalar(0.6).getHex(), t.line2, 4, 0.55);
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, n), m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 * 5.03, r = base + 10 + ((i * 37) % 130), w = 9 + ((i * 13) % 13), h = 26 + ((i * 53) % 60) + r * 0.12;
      im.setMatrixAt(i, m.makeScale(w, h, w).setPosition(cx + Math.cos(a) * r, h / 2 - 34, cz + Math.sin(a) * r));
    }
    im.frustumCulled = false; this.group.add(im);
  }
  private dome!: THREE.Object3D;

  setDoors(room: Room, closed: boolean) {
    for (const d of room.doors) { d.field.on = closed; d.mesh.visible = closed && (!d.crack || d.crack.dead); }
  }
  roomAt(x: number, z: number, inset = 0): Room | null {
    for (const r of this.rooms) { const s = r.spec; if (Math.abs(x - s.x) < s.w / 2 - inset && Math.abs(z - s.z) < s.d / 2 - inset) return r; }
    return null;
  }
  chest(): THREE.Group {
    const g = new THREE.Group(), lid = new THREE.Group(); lid.name = 'lid'; lid.position.set(0, 0.62, -0.4); g.add(lid);
    part(g, box(1.3, 0.62, 0.85, 0.08), toon(0x5a3fc0), 0, 0.31, 0); part(lid, box(1.36, 0.34, 0.9, 0.1), toon(0x7a5cff), 0, 0.12, 0.4);
    for (const k of [-0.45, 0.45]) { part(g, box(0.14, 0.64, 0.9, 0.03), toon(0xffd23c, 0.6), k, 0.31, 0); part(lid, box(0.14, 0.36, 0.95, 0.03), toon(0xffd23c, 0.6), k, 0.12, 0.4); }
    part(lid, ball(0.13), glowMat(0x2ef2ff, 1.8), 0, 0, 0.86, 0, 0, 0, false);
    return g;
  }
  portal(color: number): THREE.Group {
    const g = new THREE.Group();
    const swirl = new THREE.Mesh(new THREE.CircleGeometry(1.25, 40), new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: new THREE.Color(color) } },
      vertexShader: 'varying vec2 u; void main(){ u = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 u; uniform float t; uniform vec3 c; void main(){ float r = length(u), a = atan(u.y, u.x); float s = 0.5 + 0.5 * sin(a * 3.0 + r * 11.0 - t * 5.0); gl_FragColor = vec4(c * (0.5 + s * 1.3) + vec3(1.0) * smoothstep(0.5, 0.0, r) * 0.7, 0.9 * smoothstep(1.0, 0.85, r)); }',
    }));
    swirl.position.y = 1.55; swirl.scale.y = 1.12; g.add(swirl); this.swirls.push(swirl.material as THREE.ShaderMaterial);
    const ring = Fx.halo(color, 1.35); ring.position.y = 1.55; ring.scale.y = 1.12; g.add(ring); g.add(Fx.pillar(color, 14, 0.5));
    part(g, box(3.2, 0.22, 1.2), toon(0x3a3668), 0, 0.05, 0);
    return g;
  }
  private swirls: THREE.ShaderMaterial[] = [];

  private shown: Room | null = null;
  update(t: number, px: number, py: number, pz: number) {
    // Walls hide everything beyond the next room, so skip drawing it.
    const here = this.roomAt(px, pz); if (here && here !== this.shown) { this.shown = here; for (const r of this.rooms) r.decor.visible = r === here || here.spec.doors.some((d) => d.to === r.spec.id); }
    this.sun.position.set(px + 14, 34, pz + 9); this.sun.target.position.set(px, 0, pz); this.dome.position.set(px, py, pz);
    for (const s of this.swirls) s.uniforms.t.value = t;
    for (const s of this.spinners) { s.rotation.y = t * 0.6 + s.userData.bob; s.position.y = 2 + Math.sin(t * 1.3 + s.userData.bob) * 0.3; }
    for (const p of this.pads) p.mesh.scale.y = 1 + Math.sin(t * 6) * 0.06;
  }
  dispose() {
    this.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      if (!o.geometry.userData.shared) o.geometry.dispose();
      if (o instanceof THREE.InstancedMesh) { o.dispose(); (o.material as THREE.Material).dispose(); }
    });
    this.sun.shadow.map?.dispose();
  }
}

