import type { Difficulty } from './data/levels';
import type { Loadout } from './game/player';

export interface Settings { mouse: number; stick: number; invert: boolean; assist: boolean; fov: number; sfx: number; music: number; quality: 'high' | 'low'; shake: boolean }
/** `load` is the gear held on entering `level`, so a retry puts you back exactly there. */
export interface Save { v: 1; level: string; load: Loadout | null; diff: Difficulty; reached: number; hidden: string[]; beaten: boolean; view: 1 | 3; settings: Settings }
const KEY = 'kunai-rush-save';
const fresh = (): Save => ({ v: 1, level: 'l1', load: null, diff: 'hero', reached: 1, hidden: [], beaten: false, view: 3, settings: { mouse: 1, stick: 1, invert: false, assist: true, fov: 78, sfx: 0.8, music: 0.5, quality: 'high', shake: true } });
export function readSave(): Save {
  const f = fresh();
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (s?.v === 1) return { ...f, ...s, settings: { ...f.settings, ...s.settings } }; } catch { /* unreadable or blocked storage: start clean */ }
  return f;
}
export function writeSave(s: Save) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private browsing: play on without saving */ } }
