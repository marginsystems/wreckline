export const REGION = {
  skin: 0,
  top: 1,
  sleeve: 2,
  bottoms: 3,
  shin: 4,
  shoes: 5,
  hair: 6,
  sclera: 7,
  iris: 8,
  pupil: 9,
} as const;

export type RegionName = keyof typeof REGION;

export const REGION_COUNT = Object.keys(REGION).length;

export type Shins = 'trousers' | 'bare' | 'tights';

export interface CastMember {
  readonly body: 'man' | 'woman';
  readonly hair: string;
  readonly skirt: boolean;
  readonly shins: readonly Shins[];
  readonly sleeveless: number;
}

export const CAST: readonly CastMember[] = [
  { body: 'man', hair: 'parted', skirt: false, shins: ['trousers', 'trousers', 'trousers', 'bare'], sleeveless: 0.5 },
  { body: 'man', hair: 'buzzed', skirt: false, shins: ['trousers', 'trousers', 'bare'], sleeveless: 0.4 },
  { body: 'woman', hair: 'long', skirt: false, shins: ['trousers', 'trousers', 'bare'], sleeveless: 0.5 },
  { body: 'woman', hair: 'buns', skirt: true, shins: ['bare', 'bare', 'tights'], sleeveless: 0.6 },
];

export const WARDROBE = {
  skins: [0xf6d7bd, 0xeec29c, 0xdcaa80, 0xc68e62, 0xa8724a, 0x8a5a38, 0x6b432a, 0x523222] as readonly number[],
  hairs: [0x231b17, 0x3a2a20, 0x5b3a23, 0x8c5c30, 0xcfa463, 0x9c9a96, 0xa8492c, 0x18141a] as readonly number[],
  tops: [0xd9563a, 0x3f8fb0, 0xe6c44d, 0x6a9a54, 0xf1ebdf, 0x8a5aa6, 0xe58a3a, 0x2f7a6a, 0xc94f6d, 0x4a5a8c, 0x9fb7c9, 0x7a4632] as readonly number[],
  bottoms: [0x34486e, 0x3a3632, 0x8a6a48, 0x2f4f7a, 0x2c2c30, 0xb8a582, 0x5c6b4a, 0x6e3a3a, 0x7d8590] as readonly number[],
  tights: [0x2c2a2e, 0x4a4440, 0x5a6270, 0x6e3a4a] as readonly number[],
  shoes: [0x2e2824, 0x5a524c, 0xe8e2d8, 0x7a4a2c, 0x2f3b52, 0xb33a2e] as readonly number[],
  irises: [0x4a2e1c, 0x6b4426, 0x3a5f7a, 0x5a6b3c, 0x2a1e16] as readonly number[],
  sclera: 0xf2ece2,
  pupil: 0x15100e,
  builds: [
    [0.95, 1.03, 0.95],
    [1, 1, 1],
    [1.1, 0.97, 1.07],
  ] as readonly (readonly [number, number, number])[],
  salts: { cast: 11, skin: 23, hair: 37, top: 41, bottoms: 53, tights: 59, shoes: 67, iris: 71, sleeves: 79, shins: 83 },
} as const;

export interface Person {
  readonly id: number;
  readonly look: number;
  readonly build: number;
}

export function hashUnit(id: number, salt: number): number {
  let h = Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export function pick<T>(list: readonly T[], id: number, salt: number, fallback: T): T {
  return list[Math.floor(hashUnit(id, salt) * list.length)] ?? fallback;
}

export function castOf(person: Person): number {
  return Math.floor(hashUnit(person.id, WARDROBE.salts.cast) * CAST.length);
}

export function buildOf(person: Person): readonly [number, number, number] {
  return WARDROBE.builds[person.build] ?? [1, 1, 1];
}

export type Palette = Readonly<Record<RegionName, number>>;

export function paletteOf(person: Person): Palette {
  const s = WARDROBE.salts;
  const member = CAST[castOf(person)] ?? CAST[0];
  const key = person.id * 8 + person.look;
  const skin = pick(WARDROBE.skins, key, s.skin, 0xdcaa80);
  const top = pick(WARDROBE.tops, key, s.top, 0xf1ebdf);
  const bottoms = pick(WARDROBE.bottoms, key, s.bottoms, 0x34486e);
  const shins = member ? pick(member.shins, key, s.shins, 'trousers') : 'trousers';
  const sleeveless = hashUnit(key, s.sleeves) < (member?.sleeveless ?? 0);
  const shin = shins === 'trousers' ? bottoms : shins === 'tights' ? pick(WARDROBE.tights, key, s.tights, 0x2c2a2e) : skin;
  return {
    skin,
    top,
    sleeve: sleeveless ? skin : top,
    bottoms,
    shin,
    shoes: pick(WARDROBE.shoes, key, s.shoes, 0x2e2824),
    hair: pick(WARDROBE.hairs, key + person.build, s.hair, 0x3a2a20),
    sclera: WARDROBE.sclera,
    iris: pick(WARDROBE.irises, key, s.iris, 0x4a2e1c),
    pupil: WARDROBE.pupil,
  };
}

export function paletteRow(palette: Palette): number[] {
  const row: number[] = new Array<number>(REGION_COUNT).fill(0xffffff);
  for (const [name, code] of Object.entries(REGION)) {
    const colour = palette[name as RegionName];
    row[code] = colour;
  }
  return row;
}
