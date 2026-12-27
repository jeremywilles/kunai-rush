import { Vector3 } from 'three';

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
export const TAU = Math.PI * 2;
export function angDiff(a: number, b: number) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
export const dampAng = (a: number, b: number, k: number, dt: number) => a + angDiff(a, b) * (1 - Math.exp(-k * dt));
export const v3 = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);

export interface Capsule { pos: Vector3; r: number; h: number }

/**
 * Closest approach between the segment o + d*[0,len] (d is unit length) and an upright capsule.
 * Returns the distance along the segment and height of the contact, or null on a miss.
 */
export function segCapsule(o: Vector3, d: Vector3, len: number, c: Capsule, pad = 0): { t: number; y: number } | null {
  const lo = c.pos.y + Math.min(c.r, c.h / 2);
  const hi = c.pos.y + Math.max(c.h - c.r, c.h / 2);
  const R = c.r + pad;
  const ox = o.x - c.pos.x, oz = o.z - c.pos.z;
  const b = d.x * d.x + d.z * d.z;
  // Closest point on the ray to the capsule's vertical axis, then clamp to its height.
  let s = b > 1e-6 ? clamp(-(ox * d.x + oz * d.z) / b, 0, len) : 0;
  let cy = clamp(o.y + d.y * s, lo, hi);
  s = clamp(-(ox * d.x + (o.y - cy) * d.y + oz * d.z), 0, len);
  cy = clamp(o.y + d.y * s, lo, hi);
  s = clamp(-(ox * d.x + (o.y - cy) * d.y + oz * d.z), 0, len);
  const px = ox + d.x * s, py = o.y + d.y * s - cy, pz = oz + d.z * s;
  const q = px * px + py * py + pz * pz;
  if (q > R * R) return null;
  return { t: Math.max(0, s - Math.sqrt(R * R - q)), y: o.y + d.y * s };
}
