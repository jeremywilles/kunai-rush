export interface Theme { sky: number; sky2: number; fog: number; wall: number; floor: number; line: number; line2: number; light: number }
export interface LevelDef {
  id: string; n: number; name: string; tag: string; theme: Theme;
  /** Combat rooms on the main path, before any boss arena. */
  rooms: number; pool: [string, number][];
  boss?: string; mini?: boolean;
  /** What is behind the cracked wall: a loot stash or a hidden level id. */
  secret?: string;
}
const t = (sky: number, sky2: number, fog: number, wall: number, floor: number, line: number, line2: number, light = 0xffffff): Theme => ({ sky, sky2, fog, wall, floor, line, line2, light });
const T = {
  dock: t(0x120a3a, 0xff5fa2, 0x2a1458, 0x3b2f7a, 0x241c52, 0x2ef2ff, 0xff4fa0),
  garage: t(0x0a1a3f, 0xff9a3c, 0x1d2358, 0x2d4a86, 0x1a2a55, 0xffa92e, 0x2ee6ff),
  yard: t(0x260a34, 0xffc22e, 0x401446, 0x693066, 0x33173f, 0xffd23c, 0xff4f6d),
  kennel: t(0x06263a, 0x35ffd0, 0x0b3a4a, 0x1f6272, 0x103642, 0x35ffd0, 0xff8a3c),
  goo: t(0x0b2a1c, 0xb6ff3d, 0x12402b, 0x2a6b4a, 0x143a29, 0xb6ff3d, 0xc45cff),
  sewer: t(0x0d1c2e, 0x5dff7a, 0x143445, 0x2c5266, 0x162e3c, 0x5dff7a, 0x38a8ff),
  nest: t(0x14290a, 0x54ff8d, 0x1f4a1c, 0x3f7a3a, 0x1f3f1f, 0x54ff8d, 0xffe14d),
  laser: t(0x2a0716, 0xff3d5e, 0x4a0f2c, 0x7a2c4c, 0x3a1427, 0xff3d5e, 0x7de8ff),
  roof: t(0x140a4a, 0xc45cff, 0x2b1a78, 0x4636a0, 0x251c62, 0xc45cff, 0xffd23c),
  vault: t(0x0a1040, 0x38a8ff, 0x16206a, 0x2f4aa8, 0x182660, 0x38a8ff, 0xff5cc8),
  tower: t(0x2c0a2e, 0xff7a3c, 0x4c164c, 0x7a3a78, 0x3c1c40, 0xff7a3c, 0x4dff88),
  throne: t(0x22041c, 0xff2e7e, 0x3f0a35, 0x6c2160, 0x320f2e, 0xff2e7e, 0x9dffea),
  moon: t(0x050b26, 0x9fd8ff, 0x10204a, 0x35528c, 0x1a2c52, 0x9fe8ff, 0xffffff),
  dojo: t(0x1a0530, 0xb65cff, 0x2f0f52, 0x562a86, 0x2b1547, 0xb65cff, 0xff4f6d),
  storm: t(0x2b0638, 0xff4fb8, 0x4a1160, 0x7a2f96, 0x3d174c, 0xff4fb8, 0xffe94d),
  core: t(0x041c3c, 0x6ea8ff, 0x0d3468, 0x2a62a8, 0x14345c, 0x8fd0ff, 0xc45cff),
};

export const LEVELS: LevelDef[] = [
  { id: 'l1', n: 1, name: 'Loading Dock', tag: 'Break in. Make some noise.', theme: T.dock, rooms: 3, pool: [['goon', 5], ['glorp', 3]], secret: 'stash' },
  { id: 'l2', n: 2, name: 'Goon Garage', tag: 'They know you are here.', theme: T.garage, rooms: 4, pool: [['goon', 5], ['hound', 3], ['boomling', 2]], secret: 'h1' },
  { id: 'l3', n: 3, name: "The Warden's Yard", tag: 'Boss: Warden Wrecks', theme: T.yard, rooms: 3, pool: [['goon', 4], ['bouncer', 2], ['hound', 3]], boss: 'warden' },
  { id: 'l4', n: 4, name: 'The Kennels', tag: 'Captured monsters, bad moods.', theme: T.kennel, rooms: 4, pool: [['hound', 5], ['peeper', 3], ['goon', 3], ['spitter', 2]], secret: 'stash' },
  { id: 'l5', n: 5, name: 'Goo Works', tag: 'Watch your step.', theme: T.goo, rooms: 5, pool: [['glorp', 5], ['brain', 3], ['spitter', 2], ['boomling', 2], ['goon', 2]], secret: 'h2' },
  { id: 'l6', n: 6, name: 'Slime Sewers', tag: 'It smells like victory. And goo.', theme: T.sewer, rooms: 5, pool: [['glorp', 4], ['ninja', 3], ['peeper', 3], ['spitter', 3], ['bouncer', 2]], secret: 'stash' },
  { id: 'l7', n: 7, name: 'The Nest', tag: 'Boss: Queen Glorpina', theme: T.nest, rooms: 4, pool: [['glorp', 4], ['spitter', 3], ['hound', 3], ['brain', 2]], boss: 'queen' },
  { id: 'l8', n: 8, name: 'Laser Labs', tag: 'Red dot means move.', theme: T.laser, rooms: 5, pool: [['sniper', 3], ['bouncer', 3], ['ninja', 3], ['peeper', 3], ['brain', 2]], secret: 'h3' },
  { id: 'l9', n: 9, name: 'Rooftop Run', tag: 'Fast feet, long drop.', theme: T.roof, rooms: 5, pool: [['ninja', 4], ['peeper', 4], ['sniper', 2], ['hound', 3], ['boomling', 3]], secret: 'stash' },
  { id: 'l10', n: 10, name: 'Monster Vault', tag: 'Who opened all the cages?', theme: T.vault, rooms: 6, pool: [['golem', 2], ['hound', 3], ['spitter', 3], ['glorp', 3], ['boomling', 3], ['peeper', 2]], secret: 'h4' },
  { id: 'l11', n: 11, name: 'Grim Tower', tag: 'Everyone between you and the top.', theme: T.tower, rooms: 6, pool: [['golem', 2], ['ninja', 3], ['sniper', 3], ['bouncer', 3], ['brain', 3], ['hound', 2]], secret: 'stash' },
  { id: 'l12', n: 12, name: 'The Throne Lab', tag: 'Final boss: Doctor Grim', theme: T.throne, rooms: 4, pool: [['golem', 2], ['ninja', 3], ['sniper', 2], ['spitter', 2], ['peeper', 3], ['bouncer', 2]], boss: 'grim' },
];
export const HIDDEN: Record<string, LevelDef> = {
  h1: { id: 'h1', n: 2, name: 'Moon Kennel', tag: 'Hidden level: Big Fang', theme: T.moon, rooms: 1, pool: [['hound', 5], ['boomling', 1]], boss: 'bigfang', mini: true },
  h2: { id: 'h2', n: 5, name: 'Shadow Dojo', tag: 'Hidden level: Shadow Master', theme: T.dojo, rooms: 1, pool: [['ninja', 5]], boss: 'shade', mini: true },
  h3: { id: 'h3', n: 8, name: 'Eye of the Storm', tag: 'Hidden level: Mega Peeper', theme: T.storm, rooms: 1, pool: [['peeper', 5], ['sniper', 1]], boss: 'megaeye', mini: true },
  h4: { id: 'h4', n: 10, name: 'Crystal Core', tag: 'Hidden level: Crystal King', theme: T.core, rooms: 1, pool: [['golem', 3], ['glorp', 2]], boss: 'crystal', mini: true },
};
export const levelById = (id: string): LevelDef => HIDDEN[id] ?? LEVELS.find((l) => l.id === id) ?? LEVELS[0];

export type Difficulty = 'chill' | 'hero' | 'nightmare';
export const DIFFS: Record<Difficulty, { name: string; blurb: string; hurt: number; hp: number }> = {
  chill: { name: 'Chill', blurb: 'Enemies hit softly', hurt: 0.55, hp: 0.85 },
  hero: { name: 'Hero', blurb: 'The way it is meant to be played', hurt: 1, hp: 1 },
  nightmare: { name: 'Nightmare', blurb: 'You asked for it', hurt: 1.6, hp: 1.3 },
};
