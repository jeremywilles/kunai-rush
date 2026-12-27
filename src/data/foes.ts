export type Ai = 'gunner' | 'rusher' | 'leaper' | 'hopper' | 'lobber' | 'sniper' | 'flyer' | 'bomber' | 'tank' | 'shield' | 'ninja' | 'boss';
export interface FoeDef {
  id: string; name: string; human: boolean; ai: Ai;
  hp: number; speed: number; r: number; h: number; dmg: number; cost: number; coin: number;
  /** Height above which a hit counts as a headshot, as a fraction of h. */
  head: number; fly?: number; color: number;
}
const f = (d: FoeDef) => d;
export const FOES: Record<string, FoeDef> = {
  // Grim Corp staff
  goon: f({ id: 'goon', name: 'Goon', human: true, ai: 'gunner', hp: 48, speed: 4.2, r: 0.5, h: 1.85, dmg: 6, cost: 1, coin: 4, head: 0.66, color: 0xff7a3c }),
  bouncer: f({ id: 'bouncer', name: 'Bouncer', human: true, ai: 'shield', hp: 105, speed: 3.6, r: 0.6, h: 2.1, dmg: 15, cost: 2.4, coin: 8, head: 0.7, color: 0x5c7cff }),
  sniper: f({ id: 'sniper', name: 'Laser Tech', human: true, ai: 'sniper', hp: 46, speed: 3.4, r: 0.5, h: 1.85, dmg: 22, cost: 2, coin: 7, head: 0.66, color: 0xff3d5e }),
  ninja: f({ id: 'ninja', name: 'Shadow Agent', human: true, ai: 'ninja', hp: 64, speed: 7.6, r: 0.45, h: 1.8, dmg: 10, cost: 2, coin: 8, head: 0.66, color: 0xb14dff }),
  brain: f({ id: 'brain', name: 'Mad Scientist', human: true, ai: 'lobber', hp: 56, speed: 3.6, r: 0.5, h: 1.85, dmg: 13, cost: 1.8, coin: 7, head: 0.62, color: 0x7dff5c }),
  // Captured and lab-made monsters
  glorp: f({ id: 'glorp', name: 'Glorp', human: false, ai: 'hopper', hp: 55, speed: 5.4, r: 0.7, h: 1.15, dmg: 10, cost: 1.8, coin: 4, head: 9, color: 0x5dff7a }),
  glorpling: f({ id: 'glorpling', name: 'Glorpling', human: false, ai: 'hopper', hp: 18, speed: 6.4, r: 0.42, h: 0.7, dmg: 6, cost: 0.5, coin: 1, head: 9, color: 0x9dff5d }),
  hound: f({ id: 'hound', name: 'Zap Hound', human: false, ai: 'leaper', hp: 58, speed: 7.4, r: 0.6, h: 1.25, dmg: 12, cost: 1.4, coin: 5, head: 0.7, color: 0x35d6ff }),
  peeper: f({ id: 'peeper', name: 'Peeper', human: false, ai: 'flyer', hp: 40, speed: 5, r: 0.55, h: 1.1, dmg: 7, cost: 1.5, coin: 5, head: 9, fly: 2.8, color: 0xff5cc8 }),
  boomling: f({ id: 'boomling', name: 'Boomling', human: false, ai: 'bomber', hp: 30, speed: 6.9, r: 0.45, h: 0.95, dmg: 24, cost: 1, coin: 4, head: 9, color: 0xffb02e }),
  spitter: f({ id: 'spitter', name: 'Spitter', human: false, ai: 'lobber', hp: 74, speed: 3.8, r: 0.65, h: 1.6, dmg: 12, cost: 1.8, coin: 6, head: 0.62, color: 0xc8ff3d }),
  golem: f({ id: 'golem', name: 'Boulderback', human: false, ai: 'tank', hp: 280, speed: 3.1, r: 0.95, h: 2.7, dmg: 22, cost: 4.2, coin: 16, head: 0.74, color: 0xff6b4a }),
  // Bosses
  warden: f({ id: 'warden', name: 'Warden Wrecks', human: true, ai: 'boss', hp: 4600, speed: 4.2, r: 1.25, h: 3.6, dmg: 14, cost: 0, coin: 90, head: 0.72, color: 0xffc22e }),
  queen: f({ id: 'queen', name: 'Queen Glorpina', human: false, ai: 'boss', hp: 12500, speed: 4.6, r: 1.9, h: 3.4, dmg: 17, cost: 0, coin: 170, head: 0.8, color: 0x54ff8d }),
  grim: f({ id: 'grim', name: 'Doctor Grim', human: true, ai: 'boss', hp: 30000, speed: 5.2, r: 1.3, h: 3.6, dmg: 20, cost: 0, coin: 400, head: 0.68, color: 0xff2e7e }),
  // Mini bosses, hidden levels only
  bigfang: f({ id: 'bigfang', name: 'Big Fang', human: false, ai: 'boss', hp: 2600, speed: 7, r: 1.1, h: 2.4, dmg: 13, cost: 0, coin: 80, head: 0.7, color: 0x2ee6ff }),
  shade: f({ id: 'shade', name: 'Shadow Master', human: true, ai: 'boss', hp: 6000, speed: 7.5, r: 0.7, h: 2.6, dmg: 14, cost: 0, coin: 120, head: 0.68, color: 0xb65cff }),
  megaeye: f({ id: 'megaeye', name: 'Mega Peeper', human: false, ai: 'boss', hp: 9500, speed: 4.5, r: 1.5, h: 3, dmg: 16, cost: 0, coin: 160, head: 9, fly: 1.4, color: 0xff4fb8 }),
  crystal: f({ id: 'crystal', name: 'Crystal King', human: false, ai: 'boss', hp: 14000, speed: 3.6, r: 1.6, h: 4.2, dmg: 20, cost: 0, coin: 220, head: 0.74, color: 0x6ea8ff }),
};
