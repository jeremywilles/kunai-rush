import type { Rng } from '../core/rng';

export type Rarity = 0 | 1 | 2 | 3 | 4;
export const RARITIES = [
  { name: 'Common', color: 0xb9c6dd, mul: 1, weight: 52 },
  { name: 'Uncommon', color: 0x4dff88, mul: 1.18, weight: 28 },
  { name: 'Rare', color: 0x38a8ff, mul: 1.4, weight: 12 },
  { name: 'Epic', color: 0xc45cff, mul: 1.7, weight: 3.6 },
  { name: 'Legendary', color: 0xffa31a, mul: 2.15, weight: 0.8 },
] as const;

export type Perk = 'fire' | 'ice' | 'shock' | 'boom';
export const PERKS: Record<Perk, { name: string; desc: string; color: number }> = {
  fire: { name: 'Blazing', desc: 'Sets enemies on fire', color: 0xff6a2b },
  ice: { name: 'Frosty', desc: 'Slows, then freezes', color: 0x7de8ff },
  shock: { name: 'Zappy', desc: 'Lightning jumps to a nearby enemy', color: 0xffe94d },
  boom: { name: 'Popping', desc: 'Some hits explode', color: 0xff4d9a },
};

export interface GunDef {
  id: string; name: string; dmg: number; rate: number; pellets: number; spread: number;
  mag: number; reload: number; range: number; kick: number; zoom: number; price: number; minLevel: number;
  /** Projectile guns fire a moving shot; everything else hits instantly. */
  shot?: { speed: number; grav: number; bounce: number; blast: number; size: number };
  pierce?: boolean; slow?: number; blurb: string;
}
export const GUNS: Record<string, GunDef> = {
  zip: { id: 'zip', name: 'Zip Pistol', dmg: 17, rate: 5.2, pellets: 1, spread: 0.008, mag: 14, reload: 0.85, range: 70, kick: 0.012, zoom: 1.25, price: 40, minLevel: 1, blurb: 'Quick and accurate' },
  buzz: { id: 'buzz', name: 'Buzz SMG', dmg: 8.5, rate: 14, pellets: 1, spread: 0.035, mag: 38, reload: 1.15, range: 45, kick: 0.007, zoom: 1.2, price: 70, minLevel: 1, blurb: 'Sprays fast up close' },
  honk: { id: 'honk', name: 'Big Honk', dmg: 9.5, rate: 1.55, pellets: 10, spread: 0.085, mag: 7, reload: 1.35, range: 26, kick: 0.05, zoom: 1.15, price: 80, minLevel: 1, blurb: 'Huge blast, short range' },
  volt: { id: 'volt', name: 'Volt Rifle', dmg: 15, rate: 8, pellets: 1, spread: 0.014, mag: 30, reload: 1.25, range: 90, kick: 0.011, zoom: 1.5, price: 90, minLevel: 2, blurb: 'Good at everything' },
  bounce: { id: 'bounce', name: 'Bounce Blaster', dmg: 24, rate: 5.5, pellets: 1, spread: 0.012, mag: 22, reload: 1.2, range: 60, kick: 0.012, zoom: 1.2, price: 95, minLevel: 2, shot: { speed: 42, grav: 0, bounce: 3, blast: 0, size: 0.2 }, blurb: 'Shots ricochet off walls' },
  long: { id: 'long', name: 'Longshot Rail', dmg: 92, rate: 1.25, pellets: 1, spread: 0.001, mag: 5, reload: 1.6, range: 140, kick: 0.06, zoom: 2.8, price: 120, minLevel: 3, pierce: true, blurb: 'Goes straight through enemies' },
  party: { id: 'party', name: 'Party Rocket', dmg: 95, rate: 1.1, pellets: 1, spread: 0.006, mag: 4, reload: 1.9, range: 90, kick: 0.05, zoom: 1.3, price: 150, minLevel: 4, shot: { speed: 30, grav: 0, bounce: 0, blast: 4.2, size: 0.28 }, blurb: 'Boom, with confetti' },
  storm: { id: 'storm', name: 'Thunderstorm', dmg: 11, rate: 19, pellets: 1, spread: 0.045, mag: 110, reload: 2.4, range: 60, kick: 0.006, zoom: 1.2, price: 170, minLevel: 6, slow: 0.72, blurb: 'Never stops, slows you down' },
};

export interface MeleeDef { id: string; name: string; dmg: number; reach: number; arc: number; time: number; knock: number; price: number; perk?: Perk; blurb: string }
export const MELEES: Record<string, MeleeDef> = {
  katana: { id: 'katana', name: 'Neon Katana', dmg: 44, reach: 3.1, arc: 1.15, time: 0.3, knock: 5, price: 60, blurb: 'Balanced slicer' },
  claws: { id: 'claws', name: 'Tiger Claws', dmg: 27, reach: 2.5, arc: 1.0, time: 0.17, knock: 2.5, price: 60, blurb: 'Super fast swipes' },
  hammer: { id: 'hammer', name: 'Bonk Hammer', dmg: 98, reach: 3.3, arc: 1.5, time: 0.62, knock: 15, price: 90, blurb: 'Sends them flying' },
  baton: { id: 'baton', name: 'Zap Baton', dmg: 34, reach: 2.8, arc: 1.1, time: 0.26, knock: 4, price: 80, perk: 'shock', blurb: 'Lightning on every hit' },
};

/** Max armor by rarity. */
export const ARMOR_MAX = [45, 65, 90, 120, 160];
export const ARMOR_NAMES = ['Padded Vest', 'Street Armor', 'Riot Shell', 'Nano Suit', 'Dragon Plate'];

export interface GunItem { kind: 'gun'; id: string; rarity: Rarity; level: number; perk: Perk | null; dmg: number; mag: number }
export interface MeleeItem { kind: 'melee'; id: string; rarity: Rarity; level: number; dmg: number }
export interface ArmorItem { kind: 'armor'; rarity: Rarity }
export type SupplyId = 'health' | 'shard' | 'medkit' | 'kunai' | 'frag' | 'cryo' | 'coin';
export interface SupplyItem { kind: 'supply'; id: SupplyId; n: number }
export type Item = GunItem | MeleeItem | ArmorItem | SupplyItem;
export type GearItem = GunItem | MeleeItem | ArmorItem;

export const levelScale = (level: number) => 1 + 0.11 * (level - 1);

/** Luck shifts weight toward higher rarities. 0 is a normal drop, about 1 is a boss chest. */
export function rollRarity(rng: Rng, luck = 0, min: Rarity = 0): Rarity {
  const w = RARITIES.map((r, i) => [i as Rarity, i < min ? 0 : r.weight * Math.pow(1 + luck, i)] as const);
  return rng.weighted(w);
}

export function makeGun(rng: Rng, id: string, rarity: Rarity, level: number): GunItem {
  const d = GUNS[id];
  const perkChance = [0, 0.12, 0.45, 1, 1][rarity];
  const perk = rng.chance(perkChance) ? rng.pick(Object.keys(PERKS) as Perk[]) : null;
  return { kind: 'gun', id, rarity, level, perk, dmg: d.dmg * RARITIES[rarity].mul * levelScale(level) * (0.95 + rng.next() * 0.1), mag: d.mag };
}
export function rollGun(rng: Rng, level: number, luck = 0, min: Rarity = 0): GunItem {
  const ids = Object.values(GUNS).filter((g) => g.minLevel <= level).map((g) => g.id);
  return makeGun(rng, rng.pick(ids), rollRarity(rng, luck, min), level);
}
export function rollMelee(rng: Rng, level: number, luck = 0, min: Rarity = 0): MeleeItem {
  const id = rng.pick(Object.keys(MELEES));
  const rarity = rollRarity(rng, luck, min);
  return { kind: 'melee', id, rarity, level, dmg: MELEES[id].dmg * RARITIES[rarity].mul * levelScale(level) };
}
export function rollArmor(rng: Rng, luck = 0, min: Rarity = 0): ArmorItem {
  return { kind: 'armor', rarity: rollRarity(rng, luck, min) };
}
export function rollGear(rng: Rng, level: number, luck = 0, min: Rarity = 0): GearItem {
  const k = rng.weighted([['gun', 7], ['melee', 1.6], ['armor', 1.8]] as const);
  return k === 'gun' ? rollGun(rng, level, luck, min) : k === 'melee' ? rollMelee(rng, level, luck, min) : rollArmor(rng, luck, min);
}

const SUPPLY = {
  health: { name: 'Health', price: 0, blurb: '' },
  coin: { name: 'Bolts', price: 0, blurb: '' },
  shard: { name: 'Armor Patch', price: 22, blurb: 'Fills up your armor' },
  medkit: { name: 'Medkit', price: 35, blurb: 'Carry it. Heals 60 when used' },
  kunai: { name: 'Kunai Pack', price: 18, blurb: 'Eight throwing kunai' },
  frag: { name: 'Pop Grenades', price: 30, blurb: 'Two big explosions' },
  cryo: { name: 'Freeze Grenades', price: 30, blurb: 'Two icy blasts' },
} as const;

export function itemRarity(i: Item): Rarity { return i.kind === 'supply' ? 0 : i.rarity; }
export function itemColor(i: Item): number {
  if (i.kind !== 'supply') return RARITIES[i.rarity].color;
  return { health: 0xff4d6d, shard: 0x3fd0ff, medkit: 0xff4d6d, kunai: 0x9dffea, frag: 0xff8a3c, cryo: 0x7de8ff, coin: 0xffd84a }[i.id];
}
export function itemName(i: Item): string {
  if (i.kind === 'gun') return (i.perk ? PERKS[i.perk].name + ' ' : '') + GUNS[i.id].name;
  if (i.kind === 'melee') return MELEES[i.id].name;
  if (i.kind === 'armor') return ARMOR_NAMES[i.rarity];
  return SUPPLY[i.id].name;
}
export function itemBlurb(i: Item): string {
  if (i.kind === 'gun') return i.perk ? PERKS[i.perk].desc : GUNS[i.id].blurb;
  if (i.kind === 'melee') return MELEES[i.id].blurb;
  if (i.kind === 'armor') return `Holds up to ${ARMOR_MAX[i.rarity]} armor`;
  return SUPPLY[i.id].blurb;
}
/** One comparable number so players can judge a swap at a glance. */
export function itemPower(i: Item): number {
  if (i.kind === 'gun') {
    const d = GUNS[i.id];
    const cycle = d.mag / d.rate + d.reload * 0.6;
    const boost = (i.perk ? 1.15 : 1) * (d.shot?.blast ? 1.25 : 1) * (d.pierce ? 1.3 : 1);
    return Math.round((i.dmg * d.pellets * d.mag / cycle) * boost);
  }
  if (i.kind === 'melee') return Math.round(i.dmg / MELEES[i.id].time);
  if (i.kind === 'armor') return ARMOR_MAX[i.rarity];
  return 0;
}
export function itemPrice(i: Item, level: number): number {
  const lv = 1 + 0.3 * (level - 1);
  const rar = [1, 1.6, 2.5, 4, 6.5];
  const base = i.kind === 'gun' ? GUNS[i.id].price : i.kind === 'melee' ? MELEES[i.id].price : i.kind === 'armor' ? 55 : SUPPLY[i.id].price;
  return Math.round((base * lv * (i.kind === 'supply' ? 1 : rar[i.rarity])) / 5) * 5;
}
