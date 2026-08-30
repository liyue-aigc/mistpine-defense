import type { RoutePoint } from "./route";

export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;
export const STARTING_GOLD = 360;
export const STARTING_LIVES = 20;
export const FIXED_STEP = 1 / 30;

export const COLORS = {
  pine: 0x18251e,
  deepPine: 0x0f1914,
  moss: 0x526a4c,
  jade: 0x6f9b73,
  paleJade: 0xaec49b,
  parchment: 0xe8d7ad,
  parchmentDark: 0xc6ad78,
  ink: 0x2c2b22,
  cinnabar: 0xb94b37,
  cinnabarDark: 0x773126,
  gold: 0xd5ad5b,
  river: 0x526f71,
  road: 0xa58d68,
  roadEdge: 0x5c5741,
  health: 0x88b35f,
  danger: 0xd06045,
  magic: 0x6e87ad,
  smoke: 0xb7b49f,
} as const;

export type RouteId = "north" | "south";
export type TowerKind = "crossbow" | "rune" | "bombard" | "barracks";
export type EnemyKind = "raider" | "runner" | "shield" | "shaman" | "wing" | "brute";
export type DamageType = "physical" | "magic" | "true";

export interface TowerDefinition {
  kind: TowerKind;
  name: string;
  shortName: string;
  description: string;
  cost: number;
  range: number;
  damage: number;
  cooldown: number;
  damageType: DamageType;
  canTargetAir: boolean;
  splashRadius: number;
  color: number;
}

export interface EnemyDefinition {
  kind: EnemyKind;
  name: string;
  health: number;
  speed: number;
  reward: number;
  armor: number;
  magicResistance: number;
  flying: boolean;
  leakDamage: number;
  attackDamage: number;
  attackCooldown: number;
  color: number;
  radius: number;
}

export interface WaveGroup {
  route: RouteId;
  kind: EnemyKind;
  count: number;
  interval: number;
  delay?: number;
}

export interface WaveDefinition {
  title: string;
  groups: WaveGroup[];
  hint?: string;
}

export interface LevelDifficulty {
  startingGold: number;
  startingLives: number;
  healthMultiplier: number;
  speedMultiplier: number;
  attackMultiplier: number;
  rewardMultiplier: number;
  spawnIntervalMultiplier: number;
  intermissionSeconds: number;
  waveReward: number;
}

export interface WaterwayDefinition {
  points: readonly RoutePoint[];
  width: number;
}

export interface BridgeDefinition {
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
}

export interface MapLabelDefinition {
  text: string;
  x: number;
  y: number;
  angle?: number;
}

export interface LevelTheme {
  terrainTint: number;
  veil: number;
  veilAlpha: number;
  foliageDark: number;
  foliageLight: number;
  road: number;
  roadEdge: number;
  roadOuter: number;
  roadHighlight: number;
  water: number;
  waterEdge: number;
  waterHighlight: number;
  fog: number;
  accent: number;
}

export interface LevelDefinition {
  id: string;
  number: number;
  name: string;
  englishName: string;
  subtitle: string;
  objective: string;
  difficultyLabel: string;
  seal: string;
  gateLabel: MapLabelDefinition;
  routeLabels: readonly [MapLabelDefinition, MapLabelDefinition];
  secondaryGate: { x: number; y: number; angle: number };
  secondaryRouteWave: number;
  heroStart: RoutePoint;
  routes: Record<RouteId, readonly RoutePoint[]>;
  buildSites: readonly RoutePoint[];
  waterways: readonly WaterwayDefinition[];
  bridges: readonly BridgeDefinition[];
  theme: LevelTheme;
  difficulty: LevelDifficulty;
  waves: readonly WaveDefinition[];
}

const MISTPINE_ROUTES: Record<RouteId, readonly RoutePoint[]> = {
  north: [
    { x: 1305, y: 146 }, { x: 1190, y: 154 }, { x: 1080, y: 190 }, { x: 986, y: 238 },
    { x: 870, y: 265 }, { x: 760, y: 300 }, { x: 675, y: 346 }, { x: 585, y: 390 },
    { x: 472, y: 418 }, { x: 346, y: 430 }, { x: 220, y: 418 }, { x: 86, y: 382 }, { x: -24, y: 374 },
  ],
  south: [
    { x: 1305, y: 570 }, { x: 1185, y: 558 }, { x: 1072, y: 526 }, { x: 968, y: 490 },
    { x: 860, y: 448 }, { x: 770, y: 398 }, { x: 675, y: 346 }, { x: 585, y: 390 },
    { x: 472, y: 418 }, { x: 346, y: 430 }, { x: 220, y: 418 }, { x: 86, y: 382 }, { x: -24, y: 374 },
  ],
};

const MISTPINE_BUILD_SITES = [
  { x: 1190, y: 258 }, { x: 1070, y: 295 }, { x: 925, y: 145 }, { x: 805, y: 210 },
  { x: 1180, y: 440 }, { x: 1060, y: 410 }, { x: 920, y: 604 }, { x: 842, y: 558 },
  { x: 520, y: 250 }, { x: 557, y: 515 }, { x: 380, y: 330 },
] as const;

export const TOWERS: Record<TowerKind, TowerDefinition> = {
  crossbow: {
    kind: "crossbow", name: "连弩台", shortName: "弩", description: "快速物理射击，可攻击飞行目标",
    cost: 80, range: 174, damage: 17, cooldown: .54, damageType: "physical", canTargetAir: true,
    splashRadius: 0, color: 0x9a6a3f,
  },
  rune: {
    kind: "rune", name: "符石塔", shortName: "符", description: "高额法术伤害，克制护甲敌人",
    cost: 110, range: 160, damage: 36, cooldown: 1.16, damageType: "magic", canTargetAir: true,
    splashRadius: 0, color: COLORS.magic,
  },
  bombard: {
    kind: "bombard", name: "火罐炮", shortName: "炮", description: "轰击成群地面敌人",
    cost: 125, range: 150, damage: 32, cooldown: 1.58, damageType: "physical", canTargetAir: false,
    splashRadius: 62, color: 0xb46e3d,
  },
  barracks: {
    kind: "barracks", name: "乡勇营", shortName: "营", description: "派出两名乡勇拦截地面敌人",
    cost: 100, range: 142, damage: 0, cooldown: 0, damageType: "physical", canTargetAir: false,
    splashRadius: 0, color: 0x6f7d4a,
  },
};

export const ENEMIES: Record<EnemyKind, EnemyDefinition> = {
  raider: {
    kind: "raider", name: "雾匪", health: 78, speed: 54, reward: 10, armor: 0, magicResistance: 0,
    flying: false, leakDamage: 1, attackDamage: 8, attackCooldown: 1.1, color: 0x8f5c43, radius: 20,
  },
  runner: {
    kind: "runner", name: "疾行獾", health: 52, speed: 88, reward: 9, armor: 0, magicResistance: .1,
    flying: false, leakDamage: 1, attackDamage: 6, attackCooldown: .85, color: 0xb47a3a, radius: 17,
  },
  shield: {
    kind: "shield", name: "铁面军", health: 155, speed: 42, reward: 18, armor: .55, magicResistance: 0,
    flying: false, leakDamage: 2, attackDamage: 13, attackCooldown: 1.25, color: 0x687177, radius: 24,
  },
  shaman: {
    kind: "shaman", name: "雾祝", health: 110, speed: 46, reward: 22, armor: 0, magicResistance: .55,
    flying: false, leakDamage: 2, attackDamage: 9, attackCooldown: 1.25, color: 0x6b6b9e, radius: 22,
  },
  wing: {
    kind: "wing", name: "纸翼妖", health: 64, speed: 76, reward: 13, armor: .1, magicResistance: .1,
    flying: true, leakDamage: 1, attackDamage: 0, attackCooldown: 1, color: 0x9f8068, radius: 19,
  },
  brute: {
    kind: "brute", name: "山魈先锋", health: 720, speed: 29, reward: 75, armor: .25, magicResistance: .2,
    flying: false, leakDamage: 4, attackDamage: 25, attackCooldown: 1.45, color: 0x744b39, radius: 34,
  },
};

const MISTPINE_WAVES: readonly WaveDefinition[] = [
  { title: "雾匪急袭", hint: "敌军不会再给守军太长的准备时间", groups: [
    { route: "north", kind: "raider", count: 10, interval: .68 },
    { route: "north", kind: "runner", count: 4, interval: .5, delay: 2.2 },
  ] },
  { title: "林间疾影", groups: [
    { route: "north", kind: "raider", count: 12, interval: .56 },
    { route: "north", kind: "runner", count: 8, interval: .43, delay: 1.4 },
  ] },
  { title: "铁面压阵", hint: "铁面军护甲很高，符石塔更有效", groups: [
    { route: "north", kind: "shield", count: 6, interval: .92 },
    { route: "north", kind: "raider", count: 10, interval: .5, delay: .8 },
    { route: "north", kind: "shaman", count: 1, interval: 1, delay: 2.6 },
  ] },
  { title: "南北夹击", hint: "南侧封印提前破裂，重新分配火力", groups: [
    { route: "north", kind: "runner", count: 12, interval: .4 },
    { route: "south", kind: "raider", count: 11, interval: .52, delay: .4 },
    { route: "north", kind: "shield", count: 4, interval: .86, delay: 2 },
  ] },
  { title: "雾祝合流", hint: "优先击倒雾祝，阻止它治疗周围敌人", groups: [
    { route: "north", kind: "raider", count: 13, interval: .44 },
    { route: "south", kind: "raider", count: 13, interval: .44, delay: .25 },
    { route: "south", kind: "shaman", count: 3, interval: 1.75, delay: 1.6 },
  ] },
  { title: "纸翼越阵", hint: "纸翼妖不会被乡勇拦截", groups: [
    { route: "north", kind: "wing", count: 12, interval: .52 },
    { route: "south", kind: "shield", count: 8, interval: .76 },
    { route: "south", kind: "runner", count: 10, interval: .38, delay: 2 },
  ] },
  { title: "铁潮换道", groups: [
    { route: "north", kind: "shield", count: 9, interval: .7 },
    { route: "south", kind: "runner", count: 17, interval: .31 },
    { route: "north", kind: "shaman", count: 3, interval: 1.55, delay: 2.2 },
  ] },
  { title: "雾潮合流", groups: [
    { route: "north", kind: "raider", count: 18, interval: .31 },
    { route: "south", kind: "raider", count: 18, interval: .31, delay: .18 },
    { route: "north", kind: "wing", count: 9, interval: .46, delay: 2.1 },
    { route: "south", kind: "shaman", count: 4, interval: 1.4, delay: 2.5 },
  ] },
  { title: "铁翼破桥", hint: "重甲与飞行目标同时出现，单一塔型无法守住", groups: [
    { route: "north", kind: "wing", count: 15, interval: .42 },
    { route: "south", kind: "shield", count: 11, interval: .62 },
    { route: "north", kind: "brute", count: 1, interval: 1, delay: 2.5 },
    { route: "south", kind: "shaman", count: 4, interval: 1.35, delay: 3 },
  ] },
  { title: "山魈决阵", hint: "两路首领会由治疗者护送，符雷留给合流点", groups: [
    { route: "north", kind: "brute", count: 2, interval: 4.2 },
    { route: "south", kind: "brute", count: 2, interval: 4.2, delay: 1.8 },
    { route: "north", kind: "raider", count: 20, interval: .28, delay: .7 },
    { route: "south", kind: "runner", count: 22, interval: .27, delay: 1.1 },
    { route: "south", kind: "shaman", count: 5, interval: 1.3, delay: 3 },
  ] },
];

const FROSTCREEK_ROUTES: Record<RouteId, readonly RoutePoint[]> = {
  north: [
    { x: 1305, y: 112 }, { x: 1180, y: 126 }, { x: 1070, y: 176 }, { x: 964, y: 155 },
    { x: 856, y: 208 }, { x: 760, y: 270 }, { x: 662, y: 310 }, { x: 566, y: 278 },
    { x: 474, y: 226 }, { x: 366, y: 250 }, { x: 266, y: 315 }, { x: 154, y: 340 },
    { x: 68, y: 334 }, { x: -24, y: 330 },
  ],
  south: [
    { x: 1305, y: 596 }, { x: 1180, y: 574 }, { x: 1070, y: 538 }, { x: 956, y: 492 },
    { x: 854, y: 540 }, { x: 760, y: 590 }, { x: 650, y: 564 }, { x: 570, y: 500 },
    { x: 500, y: 420 }, { x: 410, y: 366 }, { x: 310, y: 340 }, { x: 220, y: 330 },
    { x: 92, y: 334 }, { x: -24, y: 330 },
  ],
};

const FROSTCREEK_BUILD_SITES = [
  { x: 1190, y: 226 }, { x: 1080, y: 78 }, { x: 1014, y: 284 }, { x: 900, y: 92 },
  { x: 790, y: 392 }, { x: 1150, y: 458 }, { x: 1032, y: 600 }, { x: 900, y: 596 },
  { x: 712, y: 450 }, { x: 610, y: 176 }, { x: 506, y: 544 }, { x: 396, y: 150 },
] as const;

const FROSTCREEK_WAVES: readonly WaveDefinition[] = [
  { title: "冻溪哨骑", groups: [
    { route: "north", kind: "runner", count: 11, interval: .47 },
    { route: "north", kind: "raider", count: 8, interval: .58, delay: 1.4 },
  ] },
  { title: "双桥试探", groups: [
    { route: "north", kind: "raider", count: 11, interval: .47 },
    { route: "south", kind: "raider", count: 11, interval: .47, delay: .3 },
  ] },
  { title: "冰甲纵列", hint: "两座桥相距很远，乡勇只能守住其中一处", groups: [
    { route: "north", kind: "shield", count: 8, interval: .76 },
    { route: "south", kind: "runner", count: 14, interval: .34 },
    { route: "north", kind: "shaman", count: 2, interval: 1.8, delay: 2 },
  ] },
  { title: "回环疾袭", groups: [
    { route: "north", kind: "runner", count: 18, interval: .3 },
    { route: "south", kind: "raider", count: 15, interval: .38 },
    { route: "south", kind: "shaman", count: 3, interval: 1.45, delay: 1.8 },
  ] },
  { title: "纸翼渡溪", groups: [
    { route: "north", kind: "wing", count: 14, interval: .43 },
    { route: "south", kind: "wing", count: 10, interval: .48, delay: .6 },
    { route: "south", kind: "shield", count: 8, interval: .68 },
  ] },
  { title: "南谷重阵", groups: [
    { route: "south", kind: "shield", count: 12, interval: .58 },
    { route: "north", kind: "runner", count: 20, interval: .28 },
    { route: "south", kind: "shaman", count: 4, interval: 1.25, delay: 2.2 },
  ] },
  { title: "折返雾潮", groups: [
    { route: "north", kind: "raider", count: 20, interval: .28 },
    { route: "south", kind: "raider", count: 20, interval: .28, delay: .2 },
    { route: "north", kind: "wing", count: 12, interval: .4, delay: 1.8 },
  ] },
  { title: "铁面封桥", groups: [
    { route: "north", kind: "shield", count: 13, interval: .55 },
    { route: "south", kind: "shield", count: 11, interval: .57, delay: .4 },
    { route: "north", kind: "shaman", count: 5, interval: 1.18, delay: 2 },
  ] },
  { title: "雪翼山魈", groups: [
    { route: "north", kind: "brute", count: 2, interval: 4 },
    { route: "south", kind: "wing", count: 18, interval: .35 },
    { route: "north", kind: "runner", count: 20, interval: .26, delay: .8 },
    { route: "south", kind: "shaman", count: 4, interval: 1.2, delay: 2.5 },
  ] },
  { title: "寒溪决口", hint: "三头山魈分批压桥，不要过早耗尽符雷", groups: [
    { route: "north", kind: "brute", count: 2, interval: 3.8 },
    { route: "south", kind: "brute", count: 2, interval: 3.8, delay: 1.5 },
    { route: "north", kind: "shield", count: 14, interval: .5, delay: .8 },
    { route: "south", kind: "runner", count: 26, interval: .23, delay: 1 },
    { route: "north", kind: "shaman", count: 6, interval: 1.05, delay: 2.4 },
  ] },
];

const EMBER_ROUTES: Record<RouteId, readonly RoutePoint[]> = {
  north: [
    { x: 1305, y: 164 }, { x: 1182, y: 134 }, { x: 1072, y: 190 }, { x: 958, y: 260 },
    { x: 846, y: 220 }, { x: 738, y: 164 }, { x: 642, y: 182 }, { x: 560, y: 232 },
    { x: 500, y: 314 }, { x: 430, y: 380 }, { x: 334, y: 420 }, { x: 220, y: 410 },
    { x: 98, y: 364 }, { x: -24, y: 356 },
  ],
  south: [
    { x: 1305, y: 594 }, { x: 1172, y: 536 }, { x: 1064, y: 574 }, { x: 958, y: 520 },
    { x: 850, y: 450 }, { x: 758, y: 500 }, { x: 650, y: 566 }, { x: 548, y: 520 },
    { x: 476, y: 442 }, { x: 430, y: 380 }, { x: 334, y: 420 }, { x: 220, y: 410 },
    { x: 98, y: 364 }, { x: -24, y: 356 },
  ],
};

const EMBER_BUILD_SITES = [
  { x: 1204, y: 266 }, { x: 1110, y: 78 }, { x: 1040, y: 330 }, { x: 922, y: 116 },
  { x: 828, y: 340 }, { x: 722, y: 82 }, { x: 1180, y: 394 }, { x: 1040, y: 654 },
  { x: 900, y: 590 }, { x: 718, y: 402 }, { x: 610, y: 602 }, { x: 390, y: 264 },
] as const;

const EMBER_WAVES: readonly WaveDefinition[] = [
  { title: "枫林斥候", groups: [
    { route: "north", kind: "raider", count: 12, interval: .48 },
    { route: "north", kind: "runner", count: 10, interval: .36, delay: 1 },
  ] },
  { title: "寨下双烽", groups: [
    { route: "north", kind: "raider", count: 13, interval: .4 },
    { route: "south", kind: "runner", count: 14, interval: .32, delay: .2 },
  ] },
  { title: "铁面登坡", groups: [
    { route: "north", kind: "shield", count: 9, interval: .65 },
    { route: "south", kind: "raider", count: 16, interval: .34 },
    { route: "north", kind: "shaman", count: 3, interval: 1.5, delay: 1.7 },
  ] },
  { title: "火羽穿寨", groups: [
    { route: "north", kind: "wing", count: 16, interval: .38 },
    { route: "south", kind: "wing", count: 12, interval: .4, delay: .5 },
    { route: "south", kind: "shield", count: 9, interval: .62 },
  ] },
  { title: "南坡奔袭", groups: [
    { route: "south", kind: "runner", count: 24, interval: .24 },
    { route: "north", kind: "shield", count: 10, interval: .58 },
    { route: "south", kind: "shaman", count: 4, interval: 1.2, delay: 2 },
  ] },
  { title: "赤雾合围", groups: [
    { route: "north", kind: "raider", count: 22, interval: .25 },
    { route: "south", kind: "raider", count: 22, interval: .25, delay: .15 },
    { route: "north", kind: "wing", count: 12, interval: .35, delay: 1.6 },
  ] },
  { title: "山魈叩寨", groups: [
    { route: "south", kind: "brute", count: 2, interval: 4.2 },
    { route: "north", kind: "runner", count: 22, interval: .24 },
    { route: "south", kind: "shaman", count: 5, interval: 1.1, delay: 2 },
  ] },
  { title: "铁翼轮转", groups: [
    { route: "north", kind: "shield", count: 14, interval: .5 },
    { route: "south", kind: "wing", count: 19, interval: .32 },
    { route: "north", kind: "shaman", count: 5, interval: 1.08, delay: 1.8 },
  ] },
  { title: "枫火压城", groups: [
    { route: "north", kind: "brute", count: 2, interval: 3.6 },
    { route: "south", kind: "brute", count: 2, interval: 3.6, delay: 1.4 },
    { route: "north", kind: "raider", count: 24, interval: .23, delay: .7 },
    { route: "south", kind: "runner", count: 27, interval: .21, delay: .9 },
  ] },
  { title: "雾祝祭阵", groups: [
    { route: "north", kind: "shield", count: 16, interval: .46 },
    { route: "south", kind: "shield", count: 14, interval: .48, delay: .25 },
    { route: "north", kind: "shaman", count: 7, interval: .96, delay: 1.5 },
    { route: "south", kind: "wing", count: 16, interval: .31, delay: 2 },
  ] },
  { title: "赤寨终火", hint: "首领、铁面军与飞行敌人同场，必须保留多种火力", groups: [
    { route: "north", kind: "brute", count: 3, interval: 3.2 },
    { route: "south", kind: "brute", count: 3, interval: 3.2, delay: 1.2 },
    { route: "north", kind: "wing", count: 22, interval: .27, delay: .6 },
    { route: "south", kind: "runner", count: 30, interval: .19, delay: .8 },
    { route: "north", kind: "shaman", count: 7, interval: .9, delay: 2 },
  ] },
];

const BLACKFROST_ROUTES: Record<RouteId, readonly RoutePoint[]> = {
  north: [
    { x: 1305, y: 106 }, { x: 1182, y: 148 }, { x: 1070, y: 238 }, { x: 954, y: 204 },
    { x: 846, y: 120 }, { x: 732, y: 166 }, { x: 650, y: 260 }, { x: 556, y: 322 },
    { x: 452, y: 284 }, { x: 350, y: 210 }, { x: 250, y: 244 }, { x: 154, y: 320 },
    { x: 70, y: 370 }, { x: -24, y: 370 },
  ],
  south: [
    { x: 1305, y: 620 }, { x: 1182, y: 560 }, { x: 1070, y: 470 }, { x: 960, y: 520 },
    { x: 850, y: 610 }, { x: 736, y: 560 }, { x: 650, y: 470 }, { x: 556, y: 410 },
    { x: 452, y: 430 }, { x: 350, y: 500 }, { x: 250, y: 456 }, { x: 154, y: 400 },
    { x: 70, y: 370 }, { x: -24, y: 370 },
  ],
};

const BLACKFROST_BUILD_SITES = [
  { x: 1200, y: 276 }, { x: 1120, y: 66 }, { x: 1010, y: 330 }, { x: 912, y: 82 },
  { x: 806, y: 300 }, { x: 706, y: 70 }, { x: 1192, y: 382 }, { x: 1082, y: 352 },
  { x: 934, y: 594 }, { x: 792, y: 440 }, { x: 682, y: 602 }, { x: 520, y: 542 },
  { x: 408, y: 344 },
] as const;

const BLACKFROST_WAVES: readonly WaveDefinition[] = [
  { title: "玄霜先锋", groups: [
    { route: "north", kind: "runner", count: 14, interval: .33 },
    { route: "north", kind: "raider", count: 12, interval: .42, delay: .8 },
  ] },
  { title: "两岭齐鸣", groups: [
    { route: "north", kind: "raider", count: 15, interval: .34 },
    { route: "south", kind: "raider", count: 15, interval: .34, delay: .16 },
    { route: "south", kind: "runner", count: 10, interval: .27, delay: 1.4 },
  ] },
  { title: "铁面踏雪", groups: [
    { route: "north", kind: "shield", count: 11, interval: .55 },
    { route: "south", kind: "runner", count: 20, interval: .24 },
    { route: "north", kind: "shaman", count: 4, interval: 1.2, delay: 1.5 },
  ] },
  { title: "霜翼横空", groups: [
    { route: "north", kind: "wing", count: 18, interval: .32 },
    { route: "south", kind: "wing", count: 15, interval: .34, delay: .35 },
    { route: "south", kind: "shield", count: 10, interval: .55 },
  ] },
  { title: "曲岭换防", groups: [
    { route: "north", kind: "runner", count: 26, interval: .21 },
    { route: "south", kind: "shield", count: 14, interval: .49 },
    { route: "south", kind: "shaman", count: 5, interval: 1.02, delay: 1.6 },
  ] },
  { title: "黑霜雾潮", groups: [
    { route: "north", kind: "raider", count: 25, interval: .22 },
    { route: "south", kind: "raider", count: 25, interval: .22, delay: .12 },
    { route: "north", kind: "wing", count: 15, interval: .3, delay: 1.4 },
  ] },
  { title: "山魈踏桥", groups: [
    { route: "north", kind: "brute", count: 2, interval: 3.8 },
    { route: "south", kind: "brute", count: 1, interval: 1, delay: 1.5 },
    { route: "north", kind: "shield", count: 13, interval: .48, delay: .5 },
    { route: "south", kind: "runner", count: 24, interval: .21, delay: .8 },
  ] },
  { title: "雾祝护军", groups: [
    { route: "north", kind: "shield", count: 16, interval: .44 },
    { route: "south", kind: "shield", count: 15, interval: .46, delay: .2 },
    { route: "north", kind: "shaman", count: 7, interval: .9, delay: 1.2 },
    { route: "south", kind: "shaman", count: 6, interval: .92, delay: 1.5 },
  ] },
  { title: "铁翼绝壁", groups: [
    { route: "north", kind: "wing", count: 24, interval: .26 },
    { route: "south", kind: "shield", count: 18, interval: .42 },
    { route: "north", kind: "brute", count: 2, interval: 3.4, delay: 1.4 },
  ] },
  { title: "双魈冲关", groups: [
    { route: "north", kind: "brute", count: 3, interval: 3.1 },
    { route: "south", kind: "brute", count: 3, interval: 3.1, delay: 1 },
    { route: "north", kind: "runner", count: 30, interval: .18, delay: .5 },
    { route: "south", kind: "raider", count: 26, interval: .2, delay: .7 },
  ] },
  { title: "玄霜夜袭", groups: [
    { route: "north", kind: "shield", count: 20, interval: .39 },
    { route: "south", kind: "wing", count: 24, interval: .25 },
    { route: "north", kind: "shaman", count: 8, interval: .84, delay: 1.1 },
    { route: "south", kind: "runner", count: 32, interval: .17, delay: 1.2 },
  ] },
  { title: "岭主终阵", hint: "最终波没有安全路线，英雄与乡勇必须轮换拦截", groups: [
    { route: "north", kind: "brute", count: 4, interval: 2.8 },
    { route: "south", kind: "brute", count: 4, interval: 2.8, delay: .9 },
    { route: "north", kind: "shield", count: 22, interval: .36, delay: .4 },
    { route: "south", kind: "runner", count: 36, interval: .16, delay: .6 },
    { route: "north", kind: "wing", count: 26, interval: .22, delay: 1 },
    { route: "south", kind: "shaman", count: 9, interval: .78, delay: 1.8 },
  ] },
];

export const LEVELS: readonly LevelDefinition[] = [
  {
    id: "mistpine-pass", number: 1, name: "雾松关", englishName: "MISTPINE PASS",
    subtitle: "双路汇合  /  雾林关隘", difficultyLabel: "进阶",
    objective: "雾潮沿南北山道逼近，并将在中央石桥汇合。\n敌军已加快集结，混合布置四类防御塔并调遣英雄，\n守住西侧关门。",
    seal: "守", gateLabel: { text: "关门", x: 34, y: 92, angle: -3 },
    routeLabels: [{ text: "北道", x: 1190, y: 103 }, { text: "南道", x: 1188, y: 598 }],
    secondaryGate: { x: 1261, y: 568, angle: 2 }, secondaryRouteWave: 3,
    heroStart: { x: 150, y: 330 }, routes: MISTPINE_ROUTES, buildSites: MISTPINE_BUILD_SITES,
    waterways: [{ width: 88, points: [
      { x: 610, y: -40 }, { x: 628, y: 110 }, { x: 654, y: 220 }, { x: 680, y: 345 },
      { x: 710, y: 470 }, { x: 744, y: 580 }, { x: 760, y: 760 },
    ] }],
    bridges: [{ x: 680, y: 346, width: 130, height: 96, angle: 0 }],
    theme: {
      terrainTint: 0xffffff, veil: 0x0d1b15, veilAlpha: .16, foliageDark: 0x1d3327, foliageLight: 0x416047,
      road: COLORS.road, roadEdge: COLORS.roadEdge, roadOuter: 0x3f3a2e, roadHighlight: 0xe1c58b,
      water: COLORS.river, waterEdge: 0x10272a, waterHighlight: 0x9bb8b3, fog: 0xd4ddc8, accent: 0xb68743,
    },
    difficulty: {
      startingGold: 340, startingLives: 16, healthMultiplier: 1.12, speedMultiplier: 1.04,
      attackMultiplier: 1.1, rewardMultiplier: .95, spawnIntervalMultiplier: .96, intermissionSeconds: 7, waveReward: 16,
    },
    waves: MISTPINE_WAVES,
  },
  {
    id: "frostcreek-bend", number: 2, name: "寒溪回环", englishName: "FROSTCREEK BEND",
    subtitle: "双桥分守  /  溪谷回环", difficultyLabel: "艰难",
    objective: "两条山路在寒溪两岸反复折返，火力无法同时覆盖双桥。\n预判快速敌人的换道节奏，在西侧合流前完成最后拦截。",
    seal: "溪", gateLabel: { text: "溪砦", x: 34, y: 76, angle: -2 },
    routeLabels: [{ text: "霜径", x: 1196, y: 70 }, { text: "谷道", x: 1194, y: 628 }],
    secondaryGate: { x: 1260, y: 596, angle: -2 }, secondaryRouteWave: 1,
    heroStart: { x: 132, y: 268 }, routes: FROSTCREEK_ROUTES, buildSites: FROSTCREEK_BUILD_SITES,
    waterways: [{ width: 78, points: [
      { x: 866, y: -40 }, { x: 840, y: 104 }, { x: 880, y: 230 }, { x: 836, y: 360 },
      { x: 890, y: 492 }, { x: 852, y: 760 },
    ] }],
    bridges: [
      { x: 856, y: 208, width: 112, height: 70, angle: -20 },
      { x: 860, y: 538, width: 112, height: 70, angle: 22 },
    ],
    theme: {
      terrainTint: 0xcce4df, veil: 0x10262b, veilAlpha: .2, foliageDark: 0x18343a, foliageLight: 0x557a72,
      road: 0x9e9276, roadEdge: 0x4d5b55, roadOuter: 0x303d3b, roadHighlight: 0xd9d4a9,
      water: 0x497b8a, waterEdge: 0x12333c, waterHighlight: 0xbadbd8, fog: 0xd8edf0, accent: 0x6f9b9f,
    },
    difficulty: {
      startingGold: 320, startingLives: 15, healthMultiplier: 1.24, speedMultiplier: 1.06,
      attackMultiplier: 1.16, rewardMultiplier: .93, spawnIntervalMultiplier: .94, intermissionSeconds: 6.5, waveReward: 15,
    },
    waves: FROSTCREEK_WAVES,
  },
  {
    id: "ember-maple-stockade", number: 3, name: "枫火寨", englishName: "EMBER MAPLE STOCKADE",
    subtitle: "曲坡错位  /  赤林营寨", difficultyLabel: "险峻",
    objective: "南北坡道在赤林中错位穿行，敌群会从远端交替压入。\n桥位分散且道路更长，必须用英雄补住塔群之间的空档。",
    seal: "寨", gateLabel: { text: "枫寨", x: 34, y: 86, angle: -4 },
    routeLabels: [{ text: "烽坡", x: 1194, y: 91 }, { text: "赤径", x: 1188, y: 642 }],
    secondaryGate: { x: 1262, y: 594, angle: 3 }, secondaryRouteWave: 1,
    heroStart: { x: 138, y: 296 }, routes: EMBER_ROUTES, buildSites: EMBER_BUILD_SITES,
    waterways: [{ width: 82, points: [
      { x: 442, y: -40 }, { x: 482, y: 116 }, { x: 542, y: 248 }, { x: 502, y: 380 },
      { x: 568, y: 514 }, { x: 612, y: 760 },
    ] }],
    bridges: [
      { x: 548, y: 232, width: 112, height: 72, angle: -28 },
      { x: 550, y: 520, width: 112, height: 72, angle: 27 },
    ],
    theme: {
      terrainTint: 0xf1cda5, veil: 0x29180f, veilAlpha: .18, foliageDark: 0x43251c, foliageLight: 0x775441,
      road: 0xb0946a, roadEdge: 0x674c37, roadOuter: 0x3b2a22, roadHighlight: 0xe6bd7e,
      water: 0x52676a, waterEdge: 0x202e31, waterHighlight: 0xa6bdba, fog: 0xe0c7a6, accent: 0xb45f3e,
    },
    difficulty: {
      startingGold: 310, startingLives: 14, healthMultiplier: 1.38, speedMultiplier: 1.08,
      attackMultiplier: 1.22, rewardMultiplier: .9, spawnIntervalMultiplier: .91, intermissionSeconds: 6, waveReward: 14,
    },
    waves: EMBER_WAVES,
  },
  {
    id: "blackfrost-ridge", number: 4, name: "玄霜岭", englishName: "BLACKFROST RIDGE",
    subtitle: "四桥长阵  /  玄霜绝岭", difficultyLabel: "绝境",
    objective: "两条长岭在四座窄桥间交错，敌军数量与强度均达到极限。\n建立分层火力，轮换乡勇和英雄；任何单点失守都会迅速崩盘。",
    seal: "霜", gateLabel: { text: "岭门", x: 34, y: 88, angle: -2 },
    routeLabels: [{ text: "玄岭", x: 1194, y: 70 }, { text: "霜谷", x: 1188, y: 665 }],
    secondaryGate: { x: 1260, y: 620, angle: -2 }, secondaryRouteWave: 1,
    heroStart: { x: 136, y: 292 }, routes: BLACKFROST_ROUTES, buildSites: BLACKFROST_BUILD_SITES,
    waterways: [
      { width: 68, points: [{ x: 1028, y: -40 }, { x: 1002, y: 160 }, { x: 1010, y: 350 }, { x: 982, y: 540 }, { x: 1004, y: 760 }] },
      { width: 66, points: [{ x: 594, y: -40 }, { x: 570, y: 150 }, { x: 548, y: 330 }, { x: 566, y: 520 }, { x: 536, y: 760 }] },
    ],
    bridges: [
      { x: 1008, y: 220, width: 104, height: 62, angle: 16 }, { x: 994, y: 500, width: 104, height: 62, angle: -18 },
      { x: 566, y: 316, width: 104, height: 62, angle: -16 }, { x: 560, y: 414, width: 104, height: 62, angle: 12 },
    ],
    theme: {
      terrainTint: 0xb9c9dc, veil: 0x101724, veilAlpha: .25, foliageDark: 0x1d2735, foliageLight: 0x4e6074,
      road: 0x8f8b7d, roadEdge: 0x48505a, roadOuter: 0x292d35, roadHighlight: 0xc8d1d0,
      water: 0x3e6078, waterEdge: 0x142432, waterHighlight: 0xb8d2df, fog: 0xd7e1eb, accent: 0x718bad,
    },
    difficulty: {
      startingGold: 300, startingLives: 12, healthMultiplier: 1.55, speedMultiplier: 1.1,
      attackMultiplier: 1.3, rewardMultiplier: .88, spawnIntervalMultiplier: .88, intermissionSeconds: 5.5, waveReward: 12,
    },
    waves: BLACKFROST_WAVES,
  },
];

// Legacy aliases keep route tests and any external prototype tooling stable.
export const ROUTE_POINTS = LEVELS[0].routes;
export const BUILD_SITES = LEVELS[0].buildSites;
export const WAVES = LEVELS[0].waves;
