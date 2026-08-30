import Phaser from "phaser";
import {
  COLORS,
  ENEMIES,
  FIXED_STEP,
  GAME_HEIGHT,
  GAME_WIDTH,
  LEVELS,
  TOWERS,
  type DamageType,
  type EnemyDefinition,
  type EnemyKind,
  type LevelDefinition,
  type RouteId,
  type TowerDefinition,
  type TowerKind,
} from "./data";
import { RENDER_HEIGHT, RENDER_SCALE, RENDER_WIDTH } from "./renderScale";
import { AudioDirector } from "./AudioDirector";
import { mitigateDamage, PolyRoute, type RoutePoint } from "./route";

type CommandMode = "hero" | "lightning" | "reinforce" | "rally" | null;

interface BuildSite {
  index: number;
  x: number;
  y: number;
  siteShadow: Phaser.GameObjects.Ellipse;
  marker: Phaser.GameObjects.Arc;
  inner: Phaser.GameObjects.Arc;
  glyph: Phaser.GameObjects.Graphics;
  zone: Phaser.GameObjects.Zone;
  tower?: TowerEntity;
}

interface TowerEntity {
  site: BuildSite;
  kind: TowerKind;
  definition: TowerDefinition;
  level: number;
  display: Phaser.GameObjects.Container;
  emblem: Phaser.GameObjects.Text;
  levelText: Phaser.GameObjects.Text;
  artSprite?: Phaser.GameObjects.Sprite;
  reload: number;
  scanTimer: number;
  target?: EnemyEntity;
  soldiers: UnitEntity[];
  rally: RoutePoint;
}

interface GaitVisual {
  artRoot: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Sprite;
}

interface EnemyVisual extends GaitVisual {
  display: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
  sprite: Phaser.GameObjects.Sprite;
  wings: [Phaser.GameObjects.Ellipse, Phaser.GameObjects.Ellipse];
  body: Phaser.GameObjects.Arc;
  badge: Phaser.GameObjects.Text;
  healthBack: Phaser.GameObjects.Rectangle;
  healthFill: Phaser.GameObjects.Rectangle;
}

interface EnemyEntity extends EnemyVisual {
  id: number;
  active: boolean;
  kind: EnemyKind;
  definition: EnemyDefinition;
  routeId: RouteId;
  route: PolyRoute;
  distance: number;
  laneOffset: number;
  x: number;
  y: number;
  previousX: number;
  previousY: number;
  health: number;
  attackTimer: number;
  healTimer: number;
  animationLockUntil: number;
  walkDistance: number;
  isWalking: boolean;
  blockedBy?: UnitEntity;
}

interface UnitVisual extends GaitVisual {
  display: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
  sprite: Phaser.GameObjects.Sprite;
  body: Phaser.GameObjects.Rectangle;
  badge: Phaser.GameObjects.Text;
  healthBack: Phaser.GameObjects.Rectangle;
  healthFill: Phaser.GameObjects.Rectangle;
  selection: Phaser.GameObjects.Arc;
}

interface UnitEntity extends UnitVisual {
  id: number;
  active: boolean;
  isHero: boolean;
  temporary: boolean;
  tower?: TowerEntity;
  x: number;
  y: number;
  previousX: number;
  previousY: number;
  destinationX: number;
  destinationY: number;
  health: number;
  maxHealth: number;
  damage: number;
  speed: number;
  attackCooldown: number;
  attackTimer: number;
  animationLockUntil: number;
  walkDistance: number;
  isWalking: boolean;
  target?: EnemyEntity;
  respawnAt: number;
  expiresAt: number;
}

interface ProjectileEntity {
  active: boolean;
  display: Phaser.GameObjects.Arc;
  target?: EnemyEntity;
  x: number;
  y: number;
  previousX: number;
  previousY: number;
  targetX: number;
  targetY: number;
  speed: number;
  damage: number;
  damageType: DamageType;
  splashRadius: number;
  color: number;
}

interface EffectEntity {
  active: boolean;
  display: Phaser.GameObjects.Arc;
  x: number;
  y: number;
  life: number;
  duration: number;
  startRadius: number;
  endRadius: number;
}

interface ScheduledSpawn {
  at: number;
  route: RouteId;
  kind: EnemyKind;
}

interface ActionButton {
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Graphics;
  title: Phaser.GameObjects.Text;
  detail: Phaser.GameObjects.Text;
  icon?: Phaser.GameObjects.Text;
  iconGraphic?: Phaser.GameObjects.Graphics;
  cooldownGraphic?: Phaser.GameObjects.Graphics;
  cooldownText?: Phaser.GameObjects.Text;
  cooldownRenderKey?: string;
  art?: Phaser.GameObjects.Sprite;
  width: number;
  height: number;
  color: number;
  variant: ButtonVariant;
  selected: boolean;
}

type ButtonVariant = "menu" | "ability" | "utility" | "primary" | "wave";
type SkillIconKind = "lightning" | "reinforce" | "sweep" | "dispatch";

const ENEMY_BADGES: Record<EnemyKind, string> = {
  raider: "匪",
  runner: "疾",
  shield: "甲",
  shaman: "祝",
  wing: "翼",
  brute: "魈",
};

// Runtime atlases are generated at 1.5x the legacy cell size. Keeping the
// logical scales divided by the same factor preserves the established world
// silhouettes while giving WebGL more source pixels to sample.
const ART_ATLAS_SCALE = 1.5;
const ACTOR_FRAME_WIDTH = Math.round(200 * ART_ATLAS_SCALE);
const ACTOR_FRAME_HEIGHT = Math.round(204 * ART_ATLAS_SCALE);
const TOWER_FRAME_WIDTH = Math.round(256 * ART_ATLAS_SCALE);
const TOWER_FRAME_HEIGHT = Math.round(341 * ART_ATLAS_SCALE);

const ENEMY_ART: Record<EnemyKind, { scale: number; y: number; healthY: number; healthWidth: number }> = {
  raider: { scale: .36 / ART_ATLAS_SCALE, y: -17, healthY: -58, healthWidth: 56 },
  runner: { scale: .34 / ART_ATLAS_SCALE, y: -7, healthY: -47, healthWidth: 50 },
  shield: { scale: .4 / ART_ATLAS_SCALE, y: -21, healthY: -68, healthWidth: 64 },
  shaman: { scale: .38 / ART_ATLAS_SCALE, y: -20, healthY: -66, healthWidth: 58 },
  wing: { scale: .36 / ART_ATLAS_SCALE, y: -28, healthY: -62, healthWidth: 54 },
  brute: { scale: .52 / ART_ATLAS_SCALE, y: -33, healthY: -92, healthWidth: 84 },
};

const UNIT_ART = {
  hero: { scale: .38 / ART_ATLAS_SCALE, y: -23 },
  soldier: { scale: .33 / ART_ATLAS_SCALE, y: -18 },
} as const;

type ActorKind = EnemyKind | "hero" | "soldier";

// The source sheets have a consistent pose sequence, but a few generated
// cells put the planted foot several pixels higher/lower inside the 200x204
// cell. These source-pixel registrations keep the contact foot on the same
// ground line while preserving the intentional knee lift in each frame.
const WALK_FRAME_Y_OFFSETS: Record<ActorKind, readonly number[]> = {
  hero: [0, 2, 2, 1, -7, 8, 5, 6],
  soldier: [0, 0, -6, 2, 16, 14, 14, 14],
  raider: [0, 2, 0, 0, 5, 4, 4, 4],
  runner: [0, -2, 0, 0, 20, 18, -41, 20],
  shield: [0, 0, -1, -3, -10, 0, -1, -2],
  shaman: [0, 1, 1, 1, 12, 11, 12, 12],
  wing: [0, 2, 0, 0, 12, 11, 11, 10],
  brute: [0, 3, -5, 1, -7, -7, 21, 20],
};

// One complete eight-frame cycle advances by roughly one visual stride. The
// frame is driven from travelled distance rather than wall-clock animation so
// the feet never run ahead of (or slide behind) the actor's movement.
const WALK_STRIDE: Record<ActorKind, number> = {
  hero: 58,
  soldier: 52,
  raider: 50,
  runner: 48,
  shield: 48,
  shaman: 50,
  wing: 52,
  brute: 44,
};

interface TowerArtConfig {
  scale: number;
  y: number;
  upgradedY?: number;
  /** Muzzle/focus in the 256x341 source frame, measured from the atlas. */
  muzzle: { x: number; y: number };
  upgradedMuzzle?: { x: number; y: number };
}

const TOWER_ART: Record<TowerKind, TowerArtConfig> = {
  // The atlases face left by default. These points sit on the arrow head and
  // the inside edge of the cannon mouth, rather than at the tower centre.
  crossbow: { scale: .3 / ART_ATLAS_SCALE, y: -18, upgradedY: -19, muzzle: { x: 46, y: 144 }, upgradedMuzzle: { x: 45, y: 144 } },
  rune: { scale: .29 / ART_ATLAS_SCALE, y: -23, upgradedY: -5, muzzle: { x: 128, y: 158 } },
  bombard: { scale: .29 / ART_ATLAS_SCALE, y: -23, upgradedY: -16, muzzle: { x: 76, y: 108 }, upgradedMuzzle: { x: 73, y: 107 } },
  barracks: { scale: .29 / ART_ATLAS_SCALE, y: -23, upgradedY: -11, muzzle: { x: 128, y: 182 } },
};

const UI_COLORS = {
  void: 0x142019,
  ink: 0x273028,
  raisedInk: 0x4d5c48,
  jade: 0x55765c,
  jadeBright: 0x85a176,
  cedar: 0x76533b,
  brass: 0xb68743,
  brassBright: 0xe8c773,
  parchment: 0xd9c99d,
  parchmentLight: 0xf4e7c3,
  parchmentShade: 0xb8a16e,
  muted: 0x68705f,
  cinnabar: 0xa94332,
} as const;

const UI_FONT = '"Mistpine UI", sans-serif';
const DISPLAY_FONT = '"Mistpine Display", "Mistpine UI", serif';
// Text objects are textures too. A dedicated 2x raster keeps small HUD glyphs
// crisp after the fixed world camera scales them into the desktop canvas.
const UI_TEXT_RESOLUTION = 2;
const WORLD_DEPTH_BASE = 2000;
const ENEMY_LANES = [-10, 7, -4, 11, 1] as const;
const LIGHTNING_RADIUS = 126;
const LIGHTNING_DAMAGE = 132;
const LIGHTNING_COOLDOWN_SECONDS = 18;
const REINFORCE_COOLDOWN_SECONDS = 15;
const HERO_SKILL_COOLDOWN_SECONDS = 14;
const HERO_RESPAWN_SECONDS = 10;
const TOWER_UPGRADE_RANGE_MULTIPLIER = 1.25;
// Frame 0 is the clean contact/idle pose in the source atlas. Frame 11 is an
// attack pose, so using it for a unit that is standing still makes barracks
// soldiers look as if they are endlessly swinging their weapon.
const UNIT_IDLE_FRAME = 0;
const BUTTON_ICONS: Record<string, string> = {
  "符雷": "雷",
  "援军": "援",
  "横扫": "斩",
  "调遣": "行",
  "第一波": "令",
  "升级": "升",
  "已精炼": "成",
  "集合点": "旗",
  "拆除": "拆",
  "进入布防": "入",
  "重新布防": "返",
};

const SKILL_ICON_KINDS: Record<string, SkillIconKind> = {
  "符雷": "lightning",
  "援军": "reinforce",
  "横扫": "sweep",
  "调遣": "dispatch",
};

const LEGACY_STORAGE_KEY = "mistpine-defense-best";
const CAMPAIGN_STORAGE_KEY = "mistpine-defense-campaign-v2";

interface CampaignProgress {
  unlockedLevel: number;
  bestStars: Record<string, number>;
}

interface SceneStartData {
  levelIndex?: number;
}

export class MistpineScene extends Phaser.Scene {
  private selectedLevelIndex = 0;
  private currentLevel: LevelDefinition = LEVELS[0];
  private routes: Record<RouteId, PolyRoute> = {
    north: new PolyRoute(LEVELS[0].routes.north),
    south: new PolyRoute(LEVELS[0].routes.south),
  };

  private towers: TowerEntity[] = [];
  private enemies: EnemyEntity[] = [];
  private units: UnitEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private effects: EffectEntity[] = [];
  private deathSpritePool: Phaser.GameObjects.Sprite[] = [];
  private hero!: UnitEntity;
  private nextEnemyId = 1;
  private nextUnitId = 1;
  private gold = LEVELS[0].difficulty.startingGold;
  private lives = LEVELS[0].difficulty.startingLives;
  private kills = 0;
  private gameTime = 0;
  private accumulator = 0;
  private speed = 1;
  private started = false;
  private pausedByPlayer = false;
  private ended = false;
  private victory = false;
  private currentWave = -1;
  private waveActive = false;
  private waveReady = true;
  private waveClock = 0;
  private intermission = 0;
  private spawnQueue: ScheduledSpawn[] = [];
  private commandMode: CommandMode = null;
  private rallyTower?: TowerEntity;
  private menuObjects: Phaser.GameObjects.GameObject[] = [];
  private tutorialStep = 0;
  private lightningCooldown = 0;
  private reinforceCooldown = 0;
  private heroSkillCooldown = 0;
  private fpsTimer = 0;
  private audio!: AudioDirector;

  private rangePreview!: Phaser.GameObjects.Arc;
  private commandCursor!: Phaser.GameObjects.Arc;
  private lightningReticle!: Phaser.GameObjects.Container;
  private lightningReticleLabel!: Phaser.GameObjects.Text;
  private southGateMarker!: Phaser.GameObjects.Container;
  private goldText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private waveText!: Phaser.GameObjects.Text;
  private stateText!: Phaser.GameObjects.Text;
  private fpsText!: Phaser.GameObjects.Text;
  private tutorialText!: Phaser.GameObjects.Text;
  private tutorialContainer!: Phaser.GameObjects.Container;
  private tutorialRestY = 0;
  private waveButton!: ActionButton;
  private pauseButton!: ActionButton;
  private speedButton!: ActionButton;
  private audioButton!: ActionButton;
  private lightningButton!: ActionButton;
  private reinforceButton!: ActionButton;
  private heroButton!: ActionButton;
  private moveHeroButton!: ActionButton;

  constructor() {
    super("mistpine");
  }

  init(data?: SceneStartData): void {
    let requestedLevel = data?.levelIndex;
    if (!Number.isInteger(requestedLevel) && typeof window !== "undefined") {
      const queryValue = new URLSearchParams(window.location.search).get("level");
      if (queryValue !== null && Number.isInteger(Number(queryValue))) requestedLevel = Number(queryValue) - 1;
    }
    if (Number.isInteger(requestedLevel)) {
      this.selectedLevelIndex = Phaser.Math.Clamp(requestedLevel ?? 0, 0, LEVELS.length - 1);
    }
    this.currentLevel = LEVELS[this.selectedLevelIndex];
    this.routes = {
      north: new PolyRoute(this.currentLevel.routes.north),
      south: new PolyRoute(this.currentLevel.routes.south),
    };
  }

  preload(): void {
    this.load.image("mistpine-terrain", "assets/art/mistpine-terrain-hd.webp");
    for (const kind of ["raider", "runner", "shield", "shaman", "wing", "brute"] as const) {
      this.load.spritesheet(`${kind}-atlas`, `assets/art/${kind}-atlas-hd.webp`, { frameWidth: ACTOR_FRAME_WIDTH, frameHeight: ACTOR_FRAME_HEIGHT });
    }
    for (const kind of ["crossbow", "rune", "bombard", "barracks"] as const) {
      this.load.spritesheet(`${kind}-atlas`, `assets/art/${kind}-atlas-hd.webp`, { frameWidth: TOWER_FRAME_WIDTH, frameHeight: TOWER_FRAME_HEIGHT });
    }
    for (const kind of ["hero", "soldier"] as const) {
      this.load.spritesheet(`${kind}-atlas`, `assets/art/${kind}-atlas-hd.webp`, { frameWidth: ACTOR_FRAME_WIDTH, frameHeight: ACTOR_FRAME_HEIGHT });
    }
  }

  create(): void {
    this.audio = new AudioDirector();
    this.resetState();
    this.input.setTopOnly(true);
    // The renderer uses a denser backing buffer than the fixed logical map.
    // Keep the camera centered on the original 1280x720 world so all existing
    // map coordinates, hit areas, and UI anchors remain unchanged.
    this.cameras.main
      .setBackgroundColor(COLORS.pine)
      .setZoom(RENDER_SCALE)
      .setScroll((GAME_WIDTH - RENDER_WIDTH) / 2, (GAME_HEIGHT - RENDER_HEIGHT) / 2);
    this.createAnimations();
    this.drawWorld();
    this.createMapInput();
    this.createBuildSites();
    this.hero = this.createUnit({ ...this.currentLevel.heroStart, hero: true });
    this.createHud();
    this.createCommandCursor();
    this.bindKeyboard();
    this.showIntro();
    this.updateHud();
    this.input.once("pointerdown", () => void this.audio.unlock());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.audio.destroy());
  }

  private resetState(): void {
    this.towers = [];
    this.enemies = [];
    this.units = [];
    this.projectiles = [];
    this.effects = [];
    this.deathSpritePool = [];
    this.nextEnemyId = 1;
    this.nextUnitId = 1;
    this.gold = this.currentLevel.difficulty.startingGold;
    this.lives = this.currentLevel.difficulty.startingLives;
    this.kills = 0;
    this.gameTime = 0;
    this.accumulator = 0;
    this.speed = 1;
    this.started = false;
    this.pausedByPlayer = false;
    this.ended = false;
    this.victory = false;
    this.currentWave = -1;
    this.waveActive = false;
    this.waveReady = true;
    this.waveClock = 0;
    this.intermission = 0;
    this.spawnQueue = [];
    this.commandMode = null;
    this.rallyTower = undefined;
    this.menuObjects = [];
    this.tutorialStep = 0;
    this.lightningCooldown = 0;
    this.reinforceCooldown = 0;
    this.heroSkillCooldown = 0;
    this.fpsTimer = 0;
  }

  private createAnimations(): void {
    const definitions: Phaser.Types.Animations.Animation[] = [];
    for (const kind of ["raider", "runner", "shield", "shaman", "wing", "brute"] as const) {
      definitions.push(
        { key: `${kind}-walk`, frames: this.anims.generateFrameNumbers(`${kind}-atlas`, { start: 0, end: 7 }), frameRate: kind === "runner" ? 12 : kind === "brute" ? 6 : 9, repeat: -1 },
        { key: `${kind}-attack`, frames: this.anims.generateFrameNumbers(`${kind}-atlas`, { start: 8, end: 11 }), frameRate: kind === "brute" ? 6 : 8, repeat: -1 },
        { key: `${kind}-fall`, frames: this.anims.generateFrameNumbers(`${kind}-atlas`, { start: 12, end: 15 }), frameRate: 8, repeat: 0 },
      );
    }
    for (const kind of ["crossbow", "rune", "bombard"] as const) {
      definitions.push(
        { key: `${kind}-fire-1`, frames: this.anims.generateFrameNumbers(`${kind}-atlas`, { start: 0, end: 3 }), frameRate: 12, repeat: 0 },
        { key: `${kind}-fire-2`, frames: this.anims.generateFrameNumbers(`${kind}-atlas`, { start: 4, end: 7 }), frameRate: 12, repeat: 0 },
      );
    }
    for (const kind of ["hero", "soldier"] as const) {
      definitions.push(
        // Keep the walk definitions available for atlas inspection/fallback;
        // live movement advances these eight frames from travelled distance.
        { key: `${kind}-walk`, frames: this.anims.generateFrameNumbers(`${kind}-atlas`, { start: 0, end: 7 }), frameRate: 14, repeat: -1 },
        { key: `${kind}-attack`, frames: this.anims.generateFrameNumbers(`${kind}-atlas`, { start: 8, end: 11 }), frameRate: 9, repeat: 0 },
        { key: `${kind}-fall`, frames: this.anims.generateFrameNumbers(`${kind}-atlas`, { start: 12, end: 15 }), frameRate: 8, repeat: 0 },
      );
    }
    for (const definition of definitions) {
      if (definition.key && !this.anims.exists(definition.key)) this.anims.create(definition);
    }
  }

  update(_time: number, deltaMs: number): void {
    const safeDelta = Math.min(deltaMs / 1000, .1);
    this.fpsTimer -= safeDelta;
    if (this.fpsTimer <= 0) {
      this.fpsTimer = .5;
      this.fpsText.setText(`30HZ SIM  ·  ${Math.round(this.game.loop.actualFps || 0)} FPS`);
    }

    this.updateCommandCursor();
    if (!this.started || this.pausedByPlayer || this.ended) {
      this.renderEntities(1);
      this.updateHud();
      return;
    }

    this.accumulator += safeDelta * this.speed;
    let steps = 0;
    while (this.accumulator >= FIXED_STEP && steps < 6) {
      this.fixedUpdate(FIXED_STEP);
      this.accumulator -= FIXED_STEP;
      steps += 1;
    }
    if (steps === 6) this.accumulator = 0;

    this.renderEntities(this.accumulator / FIXED_STEP);
    this.updateHud();
  }

  private fixedUpdate(delta: number): void {
    this.gameTime += delta;
    this.lightningCooldown = Math.max(0, this.lightningCooldown - delta);
    this.reinforceCooldown = Math.max(0, this.reinforceCooldown - delta);
    this.heroSkillCooldown = Math.max(0, this.heroSkillCooldown - delta);

    if (this.waveReady && this.currentWave >= 0) {
      this.intermission -= delta;
      if (this.intermission <= 0) this.startNextWave(false);
    }

    if (this.waveActive) {
      this.waveClock += delta;
      while (this.spawnQueue.length > 0 && this.spawnQueue[0].at <= this.waveClock) {
        const spawn = this.spawnQueue.shift();
        if (spawn) this.spawnEnemy(spawn.kind, spawn.route);
      }
    }

    for (const enemy of this.enemies) if (enemy.active) this.updateEnemy(enemy, delta);
    for (const unit of this.units) this.updateUnit(unit, delta);
    this.resolveUnitSpacing();
    for (const tower of this.towers) this.updateTower(tower, delta);
    for (const projectile of this.projectiles) if (projectile.active) this.updateProjectile(projectile, delta);
    for (const effect of this.effects) if (effect.active) this.updateEffect(effect, delta);

    if (this.waveActive && this.spawnQueue.length === 0 && !this.enemies.some((enemy) => enemy.active)) {
      this.completeWave();
    }
  }

  private drawWorld(): void {
    const { theme } = this.currentLevel;
    const staticMapTexture = `static-map-${this.currentLevel.id}-${RENDER_WIDTH}x${RENDER_HEIGHT}`;
    this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, "mistpine-terrain")
      .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
      .setTint(theme.terrainTint)
      .setDepth(0);
    this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, theme.veil, theme.veilAlpha).setDepth(.5);
    const terrain = this.add.graphics().setDepth(1);
    const terrainShift = this.selectedLevelIndex * 47;
    terrain.fillStyle(theme.foliageDark, .2);
    terrain.fillEllipse(190 + terrainShift % 140, 90, 430, 230);
    terrain.fillEllipse(1080 - terrainShift % 180, 680, 520, 260);
    terrain.fillStyle(theme.foliageLight, .13);
    terrain.fillEllipse(1020 - terrainShift % 210, 54, 590, 210);
    terrain.fillEllipse(270 + terrainShift % 170, 680, 600, 240);

    for (const waterway of this.currentLevel.waterways) {
      terrain.lineStyle(waterway.width + 34, theme.waterEdge, .84);
      this.strokePolyline(terrain, waterway.points);
      terrain.lineStyle(waterway.width, theme.water, .82);
      this.strokePolyline(terrain, waterway.points);
      terrain.lineStyle(3, theme.waterHighlight, .24);
      this.strokePolyline(terrain, waterway.points);

      const flowRoute = new PolyRoute(waterway.points);
      for (const offset of [-waterway.width * .2, waterway.width * .2]) {
        const flowPoints: RoutePoint[] = [];
        for (let distance = 18; distance < flowRoute.length - 18; distance += 54) {
          flowPoints.push(this.routePointWithOffset(flowRoute, distance, offset));
        }
        if (flowPoints.length > 1) {
          terrain.lineStyle(2, theme.waterHighlight, .15);
          this.strokePolyline(terrain, flowPoints);
        }
      }
    }

    for (const routeId of ["north", "south"] as const) {
      const points = this.currentLevel.routes[routeId];
      terrain.lineStyle(92, theme.roadOuter, .9);
      this.strokePolyline(terrain, points);
      terrain.lineStyle(76, theme.roadEdge, .96);
      this.strokePolyline(terrain, points);
      terrain.lineStyle(62, theme.road, .98);
      this.strokePolyline(terrain, points);
      terrain.lineStyle(3, theme.roadHighlight, .2);
      this.strokePolyline(terrain, points);
    }

    for (const bridge of this.currentLevel.bridges) this.drawBridge(terrain, bridge);

    // These details are baked into one static Graphics object. They add texture
    // without adding per-frame simulation or animation work.
    const worldDetails = terrain;
    for (const routeId of ["north", "south"] as const) {
      const route = this.routes[routeId];
      for (const offset of [-17, 17]) {
        worldDetails.lineStyle(2, theme.roadOuter, .26);
        worldDetails.beginPath();
        for (let distance = 10, index = 0; distance < route.length - 10; distance += 22, index += 1) {
          const point = route.pointAt(distance);
          const before = route.pointAt(Math.max(0, distance - 3));
          const after = route.pointAt(Math.min(route.length, distance + 3));
          const tangentX = after.x - before.x;
          const tangentY = after.y - before.y;
          const tangentLength = Math.max(1, Math.hypot(tangentX, tangentY));
          const x = point.x - tangentY / tangentLength * offset;
          const y = point.y + tangentX / tangentLength * offset;
          if (index === 0) worldDetails.moveTo(x, y);
          else worldDetails.lineTo(x, y);
        }
        worldDetails.strokePath();
      }

      for (let distance = 18, index = 0; distance < route.length - 16; distance += 31, index += 1) {
        const point = route.pointAt(distance);
        const before = route.pointAt(Math.max(0, distance - 3));
        const after = route.pointAt(Math.min(route.length, distance + 3));
        const tangentX = after.x - before.x;
        const tangentY = after.y - before.y;
        const tangentLength = Math.max(1, Math.hypot(tangentX, tangentY));
        const side = index % 2 === 0 ? -1 : 1;
        const spread = 22 + index % 4 * 4;
        const x = point.x - tangentY / tangentLength * spread * side;
        const y = point.y + tangentX / tangentLength * spread * side;
        worldDetails.fillStyle(index % 3 === 0 ? theme.roadHighlight : theme.roadEdge, .32);
        worldDetails.fillEllipse(x, y, 3 + index % 3, 2 + index % 2);
        if (index % 5 === 0) {
          worldDetails.lineStyle(1, theme.roadHighlight, .2);
          worldDetails.lineBetween(x - 1, y - 1, x + 2, y - 1);
        }
      }
    }

    const decoration = terrain;
    decoration.fillStyle(theme.accent, .5);
    for (let index = 0; index < 42; index += 1) {
      const x = 30 + ((index * 97 + terrainShift * 7) % 1210);
      const y = 75 + ((index * 151 + terrainShift * 3) % 580);
      decoration.fillCircle(x, y, 1.5 + index % 3);
    }

    // Roads, water, bridges, tracks, and ground scatter never animate. Baking
    // them into one high-density canvas texture removes dozens of Graphics
    // commands from every frame on the more complex campaign maps.
    if (!this.textures.exists(staticMapTexture)) {
      terrain.setScale(RENDER_SCALE);
      terrain.generateTexture(staticMapTexture, RENDER_WIDTH, RENDER_HEIGHT);
    }
    terrain.destroy();
    this.add.image(0, 0, staticMapTexture)
      .setOrigin(0)
      .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
      .setDepth(1);

    const gateLabel = this.currentLevel.gateLabel;
    this.add.text(gateLabel.x, gateLabel.y, gateLabel.text, {
      fontFamily: DISPLAY_FONT, fontSize: "25px", color: "#e8d7ad", resolution: UI_TEXT_RESOLUTION,
      backgroundColor: "#773126", padding: { x: 10, y: 6 },
    }).setAngle(gateLabel.angle ?? 0).setDepth(8);
    for (const label of this.currentLevel.routeLabels) {
      this.add.text(label.x, label.y, label.text, {
        fontFamily: DISPLAY_FONT, fontSize: "19px", color: "#dbc99d", resolution: UI_TEXT_RESOLUTION,
        stroke: "#26362a", strokeThickness: 3,
      }).setAngle(label.angle ?? 0).setDepth(8);
    }

    const secondaryGate = this.currentLevel.secondaryGate;
    const gateStone = this.add.rectangle(secondaryGate.x, secondaryGate.y, 56, 72, 0x4e5146, .96)
      .setStrokeStyle(3, 0x292f29).setAngle(secondaryGate.angle);
    const gateSeal = this.add.text(secondaryGate.x, secondaryGate.y, "封", {
      fontFamily: DISPLAY_FONT, fontSize: "28px", color: "#d5ad5b", resolution: UI_TEXT_RESOLUTION,
    }).setOrigin(.5).setAngle(secondaryGate.angle);
    this.southGateMarker = this.add.container(0, 0, [gateStone, gateSeal])
      .setDepth(14)
      .setVisible(this.currentLevel.secondaryRouteWave > 0);

    const fogA = this.add.ellipse(-90, 206, 560, 96, theme.fog, .045).setAngle(-8).setDepth(12);
    const fogB = this.add.ellipse(1060, 518, 620, 108, theme.fog, .04).setAngle(7).setDepth(12);
    this.tweens.add({ targets: fogA, x: 90, alpha: .075, duration: 14500, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    this.tweens.add({ targets: fogB, x: 900, alpha: .065, duration: 17800, yoyo: true, repeat: -1, ease: "Sine.inOut" });
  }

  private rotatedPoint(x: number, y: number, localX: number, localY: number, angle: number): Phaser.Math.Vector2 {
    const radians = Phaser.Math.DegToRad(angle);
    const cosine = Math.cos(radians);
    const sine = Math.sin(radians);
    return new Phaser.Math.Vector2(x + localX * cosine - localY * sine, y + localX * sine + localY * cosine);
  }

  private bridgeRectPoints(
    bridge: LevelDefinition["bridges"][number],
    width: number,
    height: number,
    offsetY = 0,
  ): Phaser.Math.Vector2[] {
    return [
      this.rotatedPoint(bridge.x, bridge.y, -width / 2, -height / 2 + offsetY, bridge.angle),
      this.rotatedPoint(bridge.x, bridge.y, width / 2, -height / 2 + offsetY, bridge.angle),
      this.rotatedPoint(bridge.x, bridge.y, width / 2, height / 2 + offsetY, bridge.angle),
      this.rotatedPoint(bridge.x, bridge.y, -width / 2, height / 2 + offsetY, bridge.angle),
    ];
  }

  private drawBridge(graphics: Phaser.GameObjects.Graphics, bridge: LevelDefinition["bridges"][number]): void {
    graphics.fillStyle(0x171b16, .48).fillPoints(this.bridgeRectPoints(bridge, bridge.width + 16, bridge.height + 14, 6), true);
    graphics.fillStyle(0x58432f, 1).fillPoints(this.bridgeRectPoints(bridge, bridge.width, bridge.height), true);
    graphics.lineStyle(5, 0x30271f, .94).strokePoints(this.bridgeRectPoints(bridge, bridge.width, bridge.height), true);
    const plankCount = Math.max(5, Math.round(bridge.width / 18));
    for (let index = 0; index < plankCount; index += 1) {
      const localX = -bridge.width / 2 + (index + .5) * bridge.width / plankCount;
      const left = this.rotatedPoint(bridge.x, bridge.y, localX, -bridge.height / 2 + 7, bridge.angle);
      const right = this.rotatedPoint(bridge.x, bridge.y, localX, bridge.height / 2 - 7, bridge.angle);
      graphics.lineStyle(Math.max(7, bridge.width / plankCount - 5), index % 2 === 0 ? 0xa88653 : 0x967445, 1);
      graphics.lineBetween(left.x, left.y, right.x, right.y);
      graphics.fillStyle(0x2d2119, .76);
      graphics.fillCircle(left.x, left.y, 1.5);
      graphics.fillCircle(right.x, right.y, 1.5);
    }
    graphics.lineStyle(2, 0xe0bd73, .28).strokePoints(this.bridgeRectPoints(bridge, bridge.width - 10, bridge.height - 10), true);
  }

  private strokePolyline(graphics: Phaser.GameObjects.Graphics, points: readonly RoutePoint[]): void {
    graphics.beginPath();
    graphics.moveTo(points[0].x, points[0].y);
    for (let index = 1; index < points.length; index += 1) graphics.lineTo(points[index].x, points[index].y);
    graphics.strokePath();
  }

  private createMapInput(): void {
    this.add.zone(0, 0, GAME_WIDTH, GAME_HEIGHT)
      .setOrigin(0)
      .setInteractive()
      .setDepth(3)
      .on("pointerdown", (pointer: Phaser.Input.Pointer) => this.handleMapTap(pointer.worldX, pointer.worldY));
  }

  private createBuildSites(): void {
    this.currentLevel.buildSites.forEach((position, index) => {
      const siteShadow = this.add.ellipse(position.x + 2, position.y + 9, 65, 24, UI_COLORS.void, .34)
        .setDepth(1199 + position.y);
      const marker = this.add.circle(position.x, position.y, 29, UI_COLORS.jade, .5)
        .setStrokeStyle(2, UI_COLORS.brass, .66)
        .setDepth(1200 + position.y);
      const inner = this.add.circle(position.x, position.y, 21, UI_COLORS.ink, .84)
        .setStrokeStyle(1, COLORS.paleJade, .48)
        .setDepth(1201 + position.y);
      const glyph = this.add.graphics().setPosition(position.x, position.y - 1).setDepth(1202 + position.y);
      glyph.lineStyle(2.2, 0xf1d79b, .96);
      glyph.lineBetween(-8, 0, 8, 0);
      glyph.lineBetween(0, -8, 0, 8);
      const zone = this.add.zone(position.x, position.y, 72, 72).setInteractive().setDepth(3100 + position.y);
      const site: BuildSite = { index, x: position.x, y: position.y, siteShadow, marker, inner, glyph, zone };
      zone.on("pointerover", () => {
        if (site.tower) return;
        this.tweens.killTweensOf([marker, inner, glyph]);
        this.tweens.add({ targets: [marker, inner, glyph], scale: 1.08, duration: 130, ease: "Sine.out" });
        marker.setFillStyle(UI_COLORS.jade, .72).setStrokeStyle(3, UI_COLORS.brassBright, .92);
      });
      zone.on("pointerout", () => {
        if (site.tower) return;
        this.tweens.killTweensOf([marker, inner, glyph]);
        this.tweens.add({ targets: [marker, inner, glyph], scale: 1, duration: 160, ease: "Sine.out" });
        marker.setFillStyle(UI_COLORS.jade, .5).setStrokeStyle(2, UI_COLORS.brass, .66);
      });
      zone.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
        if (this.commandMode) this.handleMapTap(pointer.worldX, pointer.worldY);
        else this.openSiteMenu(site);
      });
      void site;
    });
  }

  private createHud(): void {
    const topY = 14;
    const chipHeight = 42;
    const topCenter = topY + chipHeight / 2;
    const chrome = this.add.graphics().setDepth(6000);
    const chip = (x: number, width: number, accent: number): void => {
      this.drawChamferedPlate(chrome, x + 3, topY + 4, width, chipHeight, 8, UI_COLORS.void, .46, UI_COLORS.void, 0, 0);
      this.drawChamferedPlate(chrome, x, topY, width, chipHeight, 8, UI_COLORS.parchmentLight, .98, UI_COLORS.cedar, .9, 2);
      this.drawChamferedPlate(chrome, x + 4, topY + 4, width - 8, chipHeight - 8, 5, UI_COLORS.parchment, .5, UI_COLORS.brass, .28, 1);
      chrome.fillStyle(accent, .95);
      chrome.fillTriangle(x + 7, topY + 7, x + 22, topY + 7, x + 7, topY + 22);
      chrome.lineStyle(1, 0xffffff, .32);
      chrome.lineBetween(x + 27, topY + 6, x + width - 12, topY + 6);
    };
    chip(18, 108, UI_COLORS.cinnabar);
    chip(136, 126, UI_COLORS.brass);
    chip(272, 150, UI_COLORS.jade);

    const shield = [
      new Phaser.Math.Vector2(36, topCenter - 11), new Phaser.Math.Vector2(52, topCenter - 11),
      new Phaser.Math.Vector2(50, topCenter + 5), new Phaser.Math.Vector2(44, topCenter + 12),
      new Phaser.Math.Vector2(38, topCenter + 5),
    ];
    chrome.fillStyle(UI_COLORS.cinnabar, .96).fillPoints(shield, true);
    chrome.lineStyle(1.5, 0xfff1d1, .9).strokePoints(shield, true);
    chrome.lineBetween(44, topCenter - 7, 44, topCenter + 6);
    chrome.fillStyle(UI_COLORS.brass, .96).fillCircle(162, topCenter, 10);
    chrome.lineStyle(2, UI_COLORS.cedar, .88).strokeCircle(162, topCenter, 10);
    chrome.fillStyle(UI_COLORS.parchmentLight, .9).fillRect(158, topCenter - 4, 8, 8);
    chrome.lineStyle(2, UI_COLORS.jade, .96);
    for (let row = -1; row <= 1; row += 1) {
      const y = topCenter + row * 7;
      chrome.beginPath().moveTo(288, y).lineTo(294, y - 3).lineTo(300, y).lineTo(306, y - 3).strokePath();
    }
    this.livesText = this.add.text(68, topCenter, "", this.hudTextStyle()).setOrigin(0, .5).setDepth(6200);
    this.goldText = this.add.text(187, topCenter, "", this.hudTextStyle()).setOrigin(0, .5).setDepth(6200);
    this.waveText = this.add.text(324, topCenter, "", this.hudTextStyle()).setOrigin(0, .5).setDepth(6200);
    this.stateText = this.add.text(640, topY + 4, "整备布防", {
      fontFamily: UI_FONT, fontSize: "18px", color: "#fff1ce", fontStyle: "700", letterSpacing: .8,
      resolution: UI_TEXT_RESOLUTION,
      fixedWidth: 240, align: "center", stroke: "#26362a", strokeThickness: 4,
      shadow: { offsetX: 0, offsetY: 2, color: "#122019", blur: 2, fill: true },
    }).setOrigin(.5, 0).setDepth(6200);
    this.fpsText = this.add.text(913, topCenter, "30HZ", {
      fontFamily: UI_FONT, fontSize: "9px", color: "#eef0d8",
    }).setOrigin(.5).setDepth(6200).setVisible(false);

    const utilitySize = 46;
    this.audioButton = this.createButton(1125, topCenter, utilitySize, chipHeight, "♪", "声音", UI_COLORS.brass, () => this.toggleAudio(), 6300, "utility");
    this.pauseButton = this.createButton(1185, topCenter, utilitySize, chipHeight, "Ⅱ", "暂停", UI_COLORS.brass, () => this.togglePause(), 6300, "utility");
    this.speedButton = this.createButton(1245, topCenter, utilitySize, chipHeight, "1×", "倍速", UI_COLORS.brass, () => this.toggleSpeed(), 6300, "utility");

    const skillWidth = 88;
    const skillHeight = 76;
    const bottomCenter = 674;
    this.lightningButton = this.createButton(54, bottomCenter, skillWidth, skillHeight, "符雷", "点选敌群", COLORS.magic, () => this.selectCommand("lightning"), 6300, "ability");
    this.reinforceButton = this.createButton(150, bottomCenter, skillWidth, skillHeight, "援军", "部署道路", COLORS.jade, () => this.selectCommand("reinforce"), 6300, "ability");
    this.heroButton = this.createButton(246, bottomCenter, skillWidth, skillHeight, "横扫", "英雄绝技", COLORS.cinnabar, () => this.castHeroSkill(), 6300, "ability");
    this.moveHeroButton = this.createButton(342, bottomCenter, skillWidth, skillHeight, "调遣", "移动英雄", COLORS.gold, () => this.selectCommand("hero"), 6300, "ability");

    const tutorialWidth = 390;
    const tutorialHeight = 38;
    const tutorialBack = this.add.graphics();
    this.drawChamferedPlate(tutorialBack, -tutorialWidth / 2 + 3, -tutorialHeight / 2 + 4, tutorialWidth, tutorialHeight, 8, UI_COLORS.void, .38, UI_COLORS.void, 0, 0);
    this.drawChamferedPlate(tutorialBack, -tutorialWidth / 2, -tutorialHeight / 2, tutorialWidth, tutorialHeight, 8, UI_COLORS.parchmentLight, .97, UI_COLORS.cedar, .86, 1.5);
    tutorialBack.fillStyle(UI_COLORS.cinnabar, .9);
    tutorialBack.fillTriangle(-tutorialWidth / 2 + 8, -tutorialHeight / 2 + 8, -tutorialWidth / 2 + 25, -tutorialHeight / 2 + 8, -tutorialWidth / 2 + 8, -tutorialHeight / 2 + 25);
    this.tutorialText = this.add.text(7, 0, "", {
      fontFamily: UI_FONT, fontSize: "13px", color: "#31372e", resolution: UI_TEXT_RESOLUTION,
      fontStyle: "600", fixedWidth: tutorialWidth - 38, align: "center",
    }).setOrigin(.5);
    this.tutorialRestY = 676;
    this.tutorialContainer = this.add.container(786, this.tutorialRestY, [tutorialBack, this.tutorialText])
      .setDepth(6200).setVisible(false);

    this.waveButton = this.createButton(1172, 660, 176, 94, "第一波", "击鼓出阵", COLORS.cinnabar, () => this.startNextWave(true), 6300, "wave");

    this.rangePreview = this.add.circle(0, 0, 10, COLORS.jade, .06)
      .setStrokeStyle(3, COLORS.paleJade, .62).setDepth(2900).setVisible(false);
  }

  private hudTextStyle(): Phaser.Types.GameObjects.Text.TextStyle {
    return {
      fontFamily: UI_FONT,
      fontSize: "18px",
      color: "#273028",
      fontStyle: "700",
      resolution: UI_TEXT_RESOLUTION,
      stroke: "#f4e7c3",
      strokeThickness: 1,
    };
  }

  private chamferedPoints(x: number, y: number, width: number, height: number, cut: number): Phaser.Math.Vector2[] {
    const safeCut = Math.max(0, Math.min(cut, width / 3, height / 3));
    return [
      new Phaser.Math.Vector2(x + safeCut, y),
      new Phaser.Math.Vector2(x + width - safeCut, y),
      new Phaser.Math.Vector2(x + width, y + safeCut),
      new Phaser.Math.Vector2(x + width, y + height - safeCut),
      new Phaser.Math.Vector2(x + width - safeCut, y + height),
      new Phaser.Math.Vector2(x + safeCut, y + height),
      new Phaser.Math.Vector2(x, y + height - safeCut),
      new Phaser.Math.Vector2(x, y + safeCut),
    ];
  }

  private drawChamferedPlate(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    cut: number,
    fill: number,
    fillAlpha: number,
    border: number,
    borderAlpha: number,
    borderWidth: number,
  ): void {
    const points = this.chamferedPoints(x, y, width, height, cut);
    graphics.fillStyle(fill, fillAlpha).fillPoints(points, true);
    if (borderWidth > 0 && borderAlpha > 0) graphics.lineStyle(borderWidth, border, borderAlpha).strokePoints(points, true);
  }

  private createCommandCursor(): void {
    this.commandCursor = this.add.circle(0, 0, 42, COLORS.gold, .08)
      .setStrokeStyle(3, COLORS.gold, .8).setDepth(5900).setVisible(false);

    const pulse = this.add.circle(0, 0, LIGHTNING_RADIUS, COLORS.magic, .035)
      .setStrokeStyle(3, 0xc9ddff, .76);
    const outer = this.add.graphics();
    outer.lineStyle(2, 0xd9e8ff, .96).strokeCircle(0, 0, LIGHTNING_RADIUS);
    outer.lineStyle(1, COLORS.magic, .92).strokeCircle(0, 0, LIGHTNING_RADIUS - 13);
    outer.lineStyle(1, 0xffffff, .3).strokeCircle(0, 0, 52);
    for (let index = 0; index < 12; index += 1) {
      const angle = index / 12 * Math.PI * 2;
      const innerRadius = index % 3 === 0 ? LIGHTNING_RADIUS - 24 : LIGHTNING_RADIUS - 17;
      const innerX = Math.cos(angle) * innerRadius;
      const innerY = Math.sin(angle) * innerRadius;
      const outerX = Math.cos(angle) * (LIGHTNING_RADIUS + (index % 3 === 0 ? 7 : 2));
      const outerY = Math.sin(angle) * (LIGHTNING_RADIUS + (index % 3 === 0 ? 7 : 2));
      outer.lineStyle(index % 3 === 0 ? 3 : 1.5, index % 3 === 0 ? 0xf1d27f : 0xc9ddff, .94);
      outer.lineBetween(innerX, innerY, outerX, outerY);
    }

    const spinner = this.add.graphics();
    spinner.lineStyle(2, 0xe7c86e, .82).strokeCircle(0, 0, 82);
    for (let index = 0; index < 4; index += 1) {
      const angle = index / 4 * Math.PI * 2;
      const x = Math.cos(angle) * 82;
      const y = Math.sin(angle) * 82;
      spinner.fillStyle(0xe7c86e, .96).fillPoints([
        new Phaser.Math.Vector2(x + Math.cos(angle) * 8, y + Math.sin(angle) * 8),
        new Phaser.Math.Vector2(x + Math.cos(angle + Math.PI / 2) * 5, y + Math.sin(angle + Math.PI / 2) * 5),
        new Phaser.Math.Vector2(x - Math.cos(angle) * 8, y - Math.sin(angle) * 8),
        new Phaser.Math.Vector2(x + Math.cos(angle - Math.PI / 2) * 5, y + Math.sin(angle - Math.PI / 2) * 5),
      ], true);
    }
    const bolt = [
      new Phaser.Math.Vector2(7, -31), new Phaser.Math.Vector2(-14, 1),
      new Phaser.Math.Vector2(-3, 1), new Phaser.Math.Vector2(-11, 32),
      new Phaser.Math.Vector2(19, -8), new Phaser.Math.Vector2(6, -8),
    ];
    spinner.fillStyle(0xf5d977, .9).fillPoints(bolt, true);
    spinner.lineStyle(1.5, 0xf4f8ff, .96).strokePoints(bolt, true);
    const label = this.add.text(0, -LIGHTNING_RADIUS - 25, `符雷作用范围  ${LIGHTNING_RADIUS}`, {
      fontFamily: UI_FONT, fontSize: "11px", color: "#f5e5b2", fontStyle: "700",
      resolution: UI_TEXT_RESOLUTION, backgroundColor: "#25364b", padding: { x: 8, y: 4 },
      stroke: "#172131", strokeThickness: 2,
    }).setOrigin(.5);
    this.lightningReticleLabel = label;
    this.lightningReticle = this.add.container(0, 0, [pulse, outer, spinner, label])
      .setName("lightning-reticle")
      .setDepth(5901)
      .setVisible(false);
    this.tweens.add({ targets: pulse, scale: 1.045, alpha: .46, duration: 620, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    this.tweens.add({ targets: spinner, angle: 360, duration: 12000, repeat: -1, ease: "Linear" });
  }

  private createButton(
    x: number,
    y: number,
    width: number,
    height: number,
    title: string,
    detail: string,
    color: number,
    action: () => void,
    depth: number,
    variant: ButtonVariant = "menu",
  ): ActionButton {
    const frame = this.add.graphics();
    const skillIconKind = variant === "ability" ? SKILL_ICON_KINDS[title] : undefined;
    const iconGlyph = BUTTON_ICONS[title] ?? (variant === "wave" ? "令" : undefined);
    const hasIcon = Boolean(iconGlyph && !skillIconKind && ["primary", "wave"].includes(variant));
    const sideIcon = Boolean(iconGlyph && ["primary", "wave"].includes(variant));
    const iconX = -width / 2 + (variant === "wave" ? 38 : 32);
    const textX = sideIcon ? (variant === "wave" ? 19 : 15) : 0;
    const titleSize = variant === "utility"
      ? 20
      : variant === "menu"
        ? 15
        : variant === "ability"
          ? 11
          : 19;
    const titleY = variant === "utility" ? 0 : variant === "ability" ? 13 : -9;
    const detailY = variant === "ability" ? 27 : 14;
    const titleText = this.add.text(textX, titleY, title, {
      fontFamily: variant === "primary" || variant === "wave" ? DISPLAY_FONT : UI_FONT,
      fontSize: `${titleSize}px`, color: "#293229", fontStyle: variant === "utility" || variant === "ability" ? "700" : "600",
      resolution: UI_TEXT_RESOLUTION,
    }).setOrigin(.5);
    const detailText = this.add.text(textX, detailY, detail, {
      fontFamily: UI_FONT, fontSize: variant === "ability" ? "9px" : "9px", color: "#6c6755", fontStyle: "500",
      resolution: UI_TEXT_RESOLUTION,
    }).setOrigin(.5).setVisible(variant !== "utility");
    const icon = hasIcon
      ? this.add.text(iconX, 0, iconGlyph, {
        fontFamily: DISPLAY_FONT,
        fontSize: variant === "wave" ? "30px" : "24px",
        color: "#fff0cf",
        resolution: UI_TEXT_RESOLUTION,
      }).setOrigin(.5)
      : undefined;
    const iconGraphic = skillIconKind ? this.createSkillIcon(skillIconKind, color) : undefined;
    if (iconGraphic) iconGraphic.setPosition(0, -15);
    const cooldownGraphic = variant === "ability" ? this.add.graphics().setVisible(false) : undefined;
    const cooldownText = variant === "ability"
      ? this.add.text(0, -15, "", {
        fontFamily: UI_FONT,
        fontSize: "14px",
        color: "#fff0cf",
        fontStyle: "700",
        resolution: UI_TEXT_RESOLUTION,
        stroke: "#142019",
        strokeThickness: 3,
      }).setOrigin(.5).setVisible(false)
      : undefined;
    const children: Phaser.GameObjects.GameObject[] = [frame];
    if (iconGraphic) children.push(iconGraphic);
    if (cooldownGraphic) children.push(cooldownGraphic);
    if (cooldownText) children.push(cooldownText);
    if (icon) children.push(icon);
    children.push(titleText, detailText);
    const container = this.add.container(x, y, children)
      .setSize(width, height)
      .setInteractive({ useHandCursor: true })
      .setDepth(depth);
    const button: ActionButton = {
      container, frame, title: titleText, detail: detailText, icon, iconGraphic, cooldownGraphic, cooldownText,
      width, height, color, variant, selected: false,
    };
    this.paintButton(button, "idle");
    container.on("pointerdown", () => {
      this.paintButton(button, "pressed");
      this.tweens.killTweensOf(container);
      this.tweens.add({ targets: container, scale: .97, duration: 70, yoyo: true, ease: "Sine.out" });
      this.audio?.play("ui");
      action();
    });
    container.on("pointerover", () => {
      this.paintButton(button, "hover");
      this.tweens.killTweensOf(container);
      this.tweens.add({ targets: container, scale: 1.025, duration: 120, ease: "Sine.out" });
    });
    container.on("pointerout", () => {
      this.paintButton(button, "idle");
      this.tweens.killTweensOf(container);
      this.tweens.add({ targets: container, scale: 1, duration: 150, ease: "Sine.out" });
    });
    return button;
  }

  private createSkillIcon(kind: SkillIconKind, accent: number): Phaser.GameObjects.Graphics {
    const icon = this.add.graphics();
    const brass = UI_COLORS.brassBright;
    const paper = UI_COLORS.parchmentLight;
    const ink = UI_COLORS.ink;
    icon.fillStyle(ink, .96).fillCircle(0, 0, 21);
    icon.lineStyle(1.5, brass, .9).strokeCircle(0, 0, 21);
    icon.fillStyle(accent, .22).fillCircle(0, 0, 17);

    if (kind === "lightning") {
      const bolt = [
        new Phaser.Math.Vector2(4, -16), new Phaser.Math.Vector2(-8, 1),
        new Phaser.Math.Vector2(-1, 1), new Phaser.Math.Vector2(-5, 16),
        new Phaser.Math.Vector2(10, -4), new Phaser.Math.Vector2(3, -4),
      ];
      icon.fillStyle(brass, 1).fillPoints(bolt, true);
      icon.lineStyle(1, paper, .9).strokePoints(bolt, true);
    } else if (kind === "reinforce") {
      icon.fillStyle(paper, .96).fillCircle(-7, -7, 4.5).fillCircle(7, -7, 4.5);
      icon.fillStyle(accent, .96).fillTriangle(-14, 14, -7, -2, 0, 14);
      icon.fillTriangle(0, 14, 7, -2, 14, 14);
      icon.lineStyle(2, brass, .96);
      icon.lineBetween(-9, 0, -15, 7);
      icon.lineBetween(9, 0, 15, 7);
      icon.lineStyle(1.5, paper, .88);
      icon.lineBetween(-7, -2, -7, 12);
      icon.lineBetween(7, -2, 7, 12);
    } else if (kind === "sweep") {
      icon.lineStyle(4, paper, .96).lineBetween(-12, 12, 10, -10);
      icon.lineStyle(2, brass, .98).lineBetween(-8, 8, -1, 15);
      icon.lineStyle(2, paper, .96).lineBetween(-14, 4, -5, 13);
      icon.fillStyle(brass, 1).fillTriangle(10, -15, 15, -10, 8, -8);
      icon.lineStyle(1, brass, .74).arc(0, 0, 17, 205, 322, false);
      icon.strokePath();
    } else {
      icon.lineStyle(3, paper, .98).lineBetween(-11, 14, -11, -14);
      icon.fillStyle(accent, .98).fillTriangle(-9, -13, 12, -8, -9, -1);
      icon.lineStyle(2, brass, .96);
      icon.lineBetween(-11, 9, 0, 9);
      icon.lineBetween(0, 9, 8, 4);
      icon.lineBetween(8, 4, 5, 4);
      icon.lineBetween(8, 4, 8, 8);
    }
    return icon;
  }

  private paintButton(button: ActionButton, state: "idle" | "hover" | "pressed"): void {
    const { frame, width, height, color, variant, selected } = button;
    const isCommand = variant === "primary" || variant === "wave";
    const isAbility = variant === "ability";
    const fillColor = isCommand ? UI_COLORS.cinnabar : selected ? UI_COLORS.jade : UI_COLORS.parchmentLight;
    const borderColor = selected || state === "hover" ? UI_COLORS.brassBright : UI_COLORS.cedar;
    const borderAlpha = selected ? 1 : state === "hover" ? .95 : .84;
    const iconX = -width / 2 + (variant === "wave" ? 38 : 32);
    const cut = variant === "wave" ? 13 : variant === "primary" ? 11 : 8;

    frame.clear();
    this.drawChamferedPlate(frame, -width / 2 + 4, -height / 2 + 6, width, height, cut, UI_COLORS.void, state === "pressed" ? .24 : .48, UI_COLORS.void, 0, 0);
    this.drawChamferedPlate(frame, -width / 2, -height / 2, width, height, cut, fillColor, state === "pressed" ? .9 : .99, borderColor, borderAlpha, selected ? 2.5 : 1.5);
    this.drawChamferedPlate(frame, -width / 2 + 4, -height / 2 + 4, width - 8, height - 8, Math.max(3, cut - 3), fillColor, 0, UI_COLORS.brass, isCommand ? .34 : .28, 1);
    if (variant === "menu") {
      frame.fillStyle(color, .88);
      frame.fillTriangle(-width / 2 + 5, -height / 2 + 5, -width / 2 + 24, -height / 2 + 5, -width / 2 + 5, -height / 2 + 24);
    }
    if (isAbility) {
      frame.fillStyle(UI_COLORS.void, .2);
      frame.fillRect(-width / 2 + 7, height / 2 - 4, width - 14, 2);
      frame.fillStyle(color, selected ? .86 : .96);
      frame.fillRect(-width / 2 + 7, height / 2 - 4, width - 14, 2);
    }
    frame.lineStyle(1, 0xffffff, state === "hover" ? .42 : .26);
    frame.lineBetween(-width / 2 + 12, -height / 2 + 4, width / 2 - 12, -height / 2 + 4);
    if (button.icon) {
      const iconY = 0;
      const iconRadius = variant === "wave" ? 27 : isAbility ? 18 : 21;
      const diamond = [
        new Phaser.Math.Vector2(iconX, iconY - iconRadius),
        new Phaser.Math.Vector2(iconX + iconRadius, iconY),
        new Phaser.Math.Vector2(iconX, iconY + iconRadius),
        new Phaser.Math.Vector2(iconX - iconRadius, iconY),
      ];
      frame.fillStyle(isCommand ? 0x7d2e24 : selected ? UI_COLORS.cedar : color, isCommand ? .86 : .82).fillPoints(diamond, true);
      frame.lineStyle(1.5, isCommand ? UI_COLORS.brassBright : UI_COLORS.cedar, .92).strokePoints(diamond, true);
    }
    const lightText = isCommand || selected;
    button.title.setColor(lightText ? "#fff0cf" : state === "pressed" ? "#514a3b" : "#293229");
    button.detail.setColor(lightText ? "#f1dba8" : "#6c6755");
    button.icon?.setColor("#fff2d2");
    button.iconGraphic?.setAlpha(state === "pressed" ? .84 : 1);
  }

  private setButtonSelected(button: ActionButton, selected: boolean): void {
    if (button.selected === selected) return;
    button.selected = selected;
    this.paintButton(button, "idle");
  }

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-ESC", () => this.togglePause());
    keyboard.on("keydown-ONE", () => this.setSpeed(1));
    keyboard.on("keydown-TWO", () => this.setSpeed(2));
    keyboard.on("keydown-Q", () => this.selectCommand("lightning"));
    keyboard.on("keydown-W", () => this.selectCommand("reinforce"));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => keyboard.removeAllListeners());
  }

  private readCampaignProgress(): CampaignProgress {
    const fallback: CampaignProgress = { unlockedLevel: 0, bestStars: {} };
    try {
      const stored = localStorage.getItem(CAMPAIGN_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<CampaignProgress>;
        const bestStars = parsed.bestStars && typeof parsed.bestStars === "object" ? parsed.bestStars : {};
        return {
          unlockedLevel: Phaser.Math.Clamp(Math.floor(Number(parsed.unlockedLevel) || 0), 0, LEVELS.length - 1),
          bestStars: Object.fromEntries(Object.entries(bestStars).filter(([, stars]) => Number.isFinite(Number(stars)))),
        };
      }
      const legacyStars = Phaser.Math.Clamp(Number(localStorage.getItem(LEGACY_STORAGE_KEY) ?? 0) || 0, 0, 3);
      if (legacyStars > 0) fallback.bestStars[LEVELS[0].id] = legacyStars;
    } catch {
      // Storage can be unavailable in hardened/private browser sessions. The
      // campaign remains playable for the current session in that case.
    }
    return fallback;
  }

  private saveCampaignProgress(progress: CampaignProgress): void {
    try {
      localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(progress));
      localStorage.setItem(LEGACY_STORAGE_KEY, String(progress.bestStars[LEVELS[0].id] ?? 0));
    } catch {
      // See readCampaignProgress: persistence is optional, gameplay is not.
    }
  }

  private showIntro(): void {
    const progress = this.readCampaignProgress();
    const shade = this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, UI_COLORS.void, .58)
      .setInteractive().setDepth(9000);
    const panel = this.add.graphics().setDepth(9001);
    this.drawChamferedPlate(panel, 265, 137, 764, 462, 22, UI_COLORS.void, .5, UI_COLORS.void, 0, 0);
    this.drawChamferedPlate(panel, 258, 129, 764, 462, 22, UI_COLORS.parchmentLight, 1, UI_COLORS.cedar, .98, 3);
    this.drawChamferedPlate(panel, 268, 139, 744, 442, 15, UI_COLORS.parchment, .38, UI_COLORS.brass, .52, 1);
    panel.fillStyle(UI_COLORS.jade, .92);
    panel.fillPoints([
      new Phaser.Math.Vector2(258, 151), new Phaser.Math.Vector2(398, 129),
      new Phaser.Math.Vector2(458, 129), new Phaser.Math.Vector2(406, 591),
      new Phaser.Math.Vector2(280, 591), new Phaser.Math.Vector2(258, 569),
    ], true);
    panel.fillStyle(0xffffff, .08);
    panel.fillTriangle(280, 161, 397, 142, 286, 558);
    panel.fillStyle(UI_COLORS.cinnabar, .94);
    panel.fillRect(438, 129, 126, 7);
    panel.lineStyle(1, UI_COLORS.cedar, .34);
    panel.lineBetween(456, 285, 982, 285);
    panel.lineBetween(456, 455, 982, 455);
    panel.fillStyle(UI_COLORS.brass, .82);
    for (const [x, y] of [[279, 151], [1001, 151], [279, 569], [1001, 569]] as const) panel.fillRect(x - 2, y - 2, 4, 4);

    const heroArt = this.add.sprite(352, 382, "hero-atlas", 0)
      .setScale(.94 / ART_ATLAS_SCALE).setFlipX(true).setDepth(9002);
    const seal = this.add.rectangle(343, 206, 72, 72, UI_COLORS.cinnabar, 1)
      .setStrokeStyle(3, UI_COLORS.brassBright, .92).setAngle(-3).setDepth(9002);
    const sealText = this.add.text(343, 203, this.currentLevel.seal, {
      fontFamily: DISPLAY_FONT, fontSize: "43px", color: "#fff0ce", resolution: UI_TEXT_RESOLUTION,
    }).setOrigin(.5).setAngle(-4).setDepth(9003);
    const eyebrow = this.add.text(462, 158, `${this.currentLevel.englishName}  ·  ${String(this.currentLevel.number).padStart(2, "0")}`, {
      fontFamily: UI_FONT, fontSize: "10px", color: "#7c6546", fontStyle: "700", letterSpacing: 2.2,
      resolution: UI_TEXT_RESOLUTION,
    }).setDepth(9002);
    const title = this.add.text(456, 183, this.currentLevel.name, {
      fontFamily: DISPLAY_FONT, fontSize: "52px", color: "#28362c", resolution: UI_TEXT_RESOLUTION,
    }).setDepth(9002);
    const subtitle = this.add.text(462, 246, `${this.currentLevel.subtitle}  ·  ${this.currentLevel.difficultyLabel}`, {
      fontFamily: UI_FONT, fontSize: "13px", color: "#6a775f", fontStyle: "600", letterSpacing: .8,
      resolution: UI_TEXT_RESOLUTION,
    }).setDepth(9002);
    const stageButtons = LEVELS.map((level, index) => {
      const unlocked = index <= progress.unlockedLevel;
      const best = progress.bestStars[level.id] ?? 0;
      const selected = index === this.selectedLevelIndex;
      const detail = unlocked ? (selected ? `当前 · ${best > 0 ? `${best} 星` : level.difficultyLabel}` : (best > 0 ? `${best} 星通关` : level.difficultyLabel)) : "未解锁";
      const button = this.createButton(
        516 + index * 132, 290, 122, 46,
        `${String(level.number).padStart(2, "0")} ${level.name}`, detail,
        selected ? UI_COLORS.cinnabar : level.theme.accent,
        () => {
          if (!unlocked || selected) return;
          this.scene.restart({ levelIndex: index });
        },
        9004,
        "menu",
      );
      button.container.setAlpha(unlocked ? 1 : .42);
      if (selected) this.setButtonSelected(button, true);
      return button;
    });
    const objective = this.add.text(472, 326, "本关军令", {
      fontFamily: UI_FONT, fontSize: "13px", color: "#a94332", fontStyle: "700", letterSpacing: 2,
      resolution: UI_TEXT_RESOLUTION,
    }).setDepth(9002);
    const body = this.add.text(472, 355, this.currentLevel.objective,
      {
        fontFamily: UI_FONT, fontSize: "15px", color: "#30382f", fontStyle: "500", resolution: UI_TEXT_RESOLUTION,
        lineSpacing: 8, wordWrap: { width: 490 },
      }).setDepth(9002);
    const notes = this.add.text(472, 468, "鼠标点击布防  ·  ESC 暂停  ·  1 / 2 倍速  ·  Q / W 快捷军令", {
      fontFamily: UI_FONT, fontSize: "11px", color: "#6e735f", fontStyle: "600", resolution: UI_TEXT_RESOLUTION,
    }).setDepth(9002);
    const start = this.createButton(716, 531, 260, 66, "进入布防", `${this.currentLevel.difficulty.startingGold} 金 · ${this.currentLevel.difficulty.startingLives} 守备`, UI_COLORS.cinnabar, () => {
      for (const object of [shade, panel, heroArt, seal, sealText, eyebrow, title, subtitle, objective, body, notes, start.container, ...stageButtons.map((button) => button.container)]) object.destroy();
      this.started = true;
      this.waveReady = true;
      void this.audio.unlock();
      this.audio.playVoice("intro");
      this.setTutorial(`${this.currentLevel.name}：点击任意青玉建造台，选择第一座防御塔`);
    }, 9004, "primary");
  }

  private openSiteMenu(site: BuildSite): void {
    if (!this.started || this.pausedByPlayer || this.ended) return;
    this.closeMenu();
    if (site.tower) this.openTowerMenu(site.tower);
    else this.openBuildMenu(site);
  }

  private openBuildMenu(site: BuildSite): void {
    this.rangePreview.setVisible(false);
    const panelX = Phaser.Math.Clamp(site.x, 270, GAME_WIDTH - 270);
    const panelY = Phaser.Math.Clamp(site.y + (site.y < 360 ? 118 : -118), 165, GAME_HEIGHT - 140);
    this.menuObjects.push(...this.createPopupPanel(
      panelX, panelY, 526, 180, "选择守备建筑", UI_COLORS.cinnabar,
    ));

    const kinds: TowerKind[] = ["crossbow", "rune", "bombard", "barracks"];
    kinds.forEach((kind, index) => {
      const definition = TOWERS[kind];
      const x = panelX - 180 + index * 120;
      const affordable = this.gold >= definition.cost;
      const button = this.createTowerChoiceButton(x, panelY + 26, kind, () => {
        if (this.gold < definition.cost) {
          this.setTutorial("金币不足，击退敌人后再来建造");
          return;
        }
        this.buildTower(site, kind);
      });
      button.container.setAlpha(affordable ? 1 : .42);
      this.menuObjects.push(button.container);
    });
  }

  private createTowerChoiceButton(x: number, y: number, kind: TowerKind, action: () => void): ActionButton {
    const definition = TOWERS[kind];
    const button = this.createButton(
      x, y, 110, 112,
      definition.name, `${definition.cost} 金`, definition.color, action, 8002, "menu",
    );
    const preview = this.add.sprite(0, -20, `${kind}-atlas`, 0)
      .setScale(.145 / ART_ATLAS_SCALE)
      .setFlipX(false);
    button.container.addAt(preview, 1);
    button.title.setY(30).setFontSize(14);
    button.detail.setY(46).setFontSize(10).setFontStyle("700");
    button.art = preview;
    return button;
  }

  private towerRange(tower: TowerEntity): number {
    return tower.definition.range * (tower.level === 2 ? TOWER_UPGRADE_RANGE_MULTIPLIER : 1);
  }

  private openTowerMenu(tower: TowerEntity): void {
    const site = tower.site;
    const range = this.towerRange(tower);
    this.rangePreview.setPosition(site.x, site.y).setRadius(range).setDisplaySize(range * 2, range * 2)
      .setFillStyle(tower.definition.color, tower.level === 2 ? .12 : .08)
      .setStrokeStyle(tower.level === 2 ? 4 : 3, tower.level === 2 ? UI_COLORS.brassBright : COLORS.paleJade, .92)
      .setVisible(true);
    const panelX = Phaser.Math.Clamp(site.x, 215, GAME_WIDTH - 215);
    const panelY = Phaser.Math.Clamp(site.y + (site.y < 360 ? 100 : -100), 135, GAME_HEIGHT - 115);
    this.menuObjects.push(...this.createPopupPanel(
      panelX, panelY, 400, 122, `${tower.definition.name}　${tower.level} 级　·　射程 ${Math.round(range)}`, tower.definition.color,
    ));

    if (tower.level < 2) {
      const cost = this.upgradeCost(tower);
      const upgrade = this.createButton(panelX - 122, panelY + 18, 116, 58, "升级", `${cost}金 · 射程+25%`, COLORS.gold, () => this.upgradeTower(tower), 8002);
      upgrade.container.setAlpha(this.gold >= cost ? 1 : .42);
      this.menuObjects.push(upgrade.container);
    } else {
      const max = this.createButton(panelX - 122, panelY + 18, 116, 58, "已精炼", `射程 ${Math.round(range)}`, COLORS.jade, () => undefined, 8002);
      max.container.disableInteractive().setAlpha(.55);
      this.menuObjects.push(max.container);
    }

    if (tower.kind === "barracks") {
      const rally = this.createButton(panelX, panelY + 18, 116, 58, "集合点", "点击道路", COLORS.jade, () => {
        this.closeMenu();
        this.rallyTower = tower;
        this.selectCommand("rally");
        const rallyRange = this.towerRange(tower);
        this.rangePreview.setPosition(site.x, site.y).setRadius(rallyRange).setDisplaySize(rallyRange * 2, rallyRange * 2)
          .setFillStyle(COLORS.jade, .1).setStrokeStyle(4, COLORS.paleJade, .92).setVisible(true);
      }, 8002);
      this.menuObjects.push(rally.container);
    }

    const sellX = tower.kind === "barracks" ? panelX + 122 : panelX + 60;
    const sell = this.createButton(sellX, panelY + 18, 116, 58, "拆除", `返还 ${this.sellValue(tower)}`, COLORS.cinnabar, () => this.sellTower(tower), 8002);
    this.menuObjects.push(sell.container);
  }

  private createPopupPanel(
    x: number,
    y: number,
    width: number,
    height: number,
    heading: string,
    accent: number,
  ): Phaser.GameObjects.GameObject[] {
    const backing = this.add.graphics().setDepth(8000);
    this.drawChamferedPlate(backing, x - width / 2 + 5, y - height / 2 + 7, width, height, 13, UI_COLORS.void, .5, UI_COLORS.void, 0, 0);
    this.drawChamferedPlate(backing, x - width / 2, y - height / 2, width, height, 13, UI_COLORS.parchmentLight, .99, UI_COLORS.cedar, .96, 2.5);
    this.drawChamferedPlate(backing, x - width / 2 + 6, y - height / 2 + 6, width - 12, height - 12, 8, UI_COLORS.parchment, .2, UI_COLORS.brass, .38, 1);
    backing.fillStyle(accent, .92);
    backing.fillTriangle(x - width / 2 + 7, y - height / 2 + 7, x - width / 2 + 31, y - height / 2 + 7, x - width / 2 + 7, y - height / 2 + 31);
    backing.lineStyle(1, UI_COLORS.cedar, .34);
    backing.lineBetween(x - width / 2 + 22, y - height / 2 + 42, x + width / 2 - 22, y - height / 2 + 42);
    const headingText = this.add.text(x, y - height / 2 + 12, heading, {
      fontFamily: DISPLAY_FONT,
      fontSize: "17px", color: "#2d382f", letterSpacing: 1,
    }).setDepth(8001);
    headingText.setOrigin(.5, 0);
    return [backing, headingText];
  }

  private closeMenu(): void {
    for (const object of this.menuObjects) object.destroy();
    this.menuObjects = [];
    this.rangePreview?.setVisible(false);
  }

  private buildTower(site: BuildSite, kind: TowerKind): void {
    const definition = TOWERS[kind];
    this.gold -= definition.cost;
    const display = this.createTowerDisplay(site.x, site.y, definition, kind);
    const emblem = display.getByName("emblem") as Phaser.GameObjects.Text;
    const levelText = display.getByName("level") as Phaser.GameObjects.Text;
    const artSprite = display.getByName("art") as Phaser.GameObjects.Sprite;
    const nearest = this.nearestRoutePoint({ x: site.x, y: site.y });
    const route = this.routes[nearest.routeId];
    const rally = route.pointAt(Math.min(route.length, nearest.distance + 48));
    const tower: TowerEntity = {
      site, kind, definition, level: 1, display, emblem, levelText, artSprite,
      reload: .2, scanTimer: 0, soldiers: [], rally,
    };
    site.tower = tower;
    this.towers.push(tower);
    site.siteShadow.setVisible(false);
    site.marker.setVisible(false);
    site.inner.setVisible(false);
    site.glyph.setVisible(false);
    if (kind === "barracks") {
      artSprite.stop().setFrame(0);
      for (let index = 0; index < 2; index += 1) {
        const formation = this.soldierFormationOffset(index);
        const soldier = this.createUnit({
          x: site.x + formation.x, y: site.y + 8 + formation.y, hero: false, tower,
        });
        soldier.destinationX = rally.x + formation.x;
        soldier.destinationY = rally.y + formation.y;
        tower.soldiers.push(soldier);
      }
    }
    this.closeMenu();
    this.spawnEffect(site.x, site.y, definition.color, 24, 66, .45);
    this.audio.play("build");
    if (this.tutorialStep === 0) {
      this.tutorialStep = 1;
      this.setTutorial("布防完成。点击右下角朱砂军令，开始第一波");
    }
  }

  private createTowerDisplay(x: number, y: number, definition: TowerDefinition, kind: TowerKind): Phaser.GameObjects.Container {
    const artConfig = TOWER_ART[kind];
    const foundation = this.add.graphics().setName("foundation");
    const outerSoil = [
      new Phaser.Math.Vector2(-42, 17), new Phaser.Math.Vector2(-35, 9), new Phaser.Math.Vector2(-20, 6),
      new Phaser.Math.Vector2(-5, 8), new Phaser.Math.Vector2(12, 5), new Phaser.Math.Vector2(31, 10),
      new Phaser.Math.Vector2(42, 17), new Phaser.Math.Vector2(33, 24), new Phaser.Math.Vector2(12, 25),
      new Phaser.Math.Vector2(-8, 23), new Phaser.Math.Vector2(-30, 26), new Phaser.Math.Vector2(-43, 21),
    ];
    const packedSoil = [
      new Phaser.Math.Vector2(-33, 16), new Phaser.Math.Vector2(-25, 10), new Phaser.Math.Vector2(-8, 9),
      new Phaser.Math.Vector2(8, 8), new Phaser.Math.Vector2(29, 12), new Phaser.Math.Vector2(35, 18),
      new Phaser.Math.Vector2(22, 21), new Phaser.Math.Vector2(3, 20), new Phaser.Math.Vector2(-17, 22),
      new Phaser.Math.Vector2(-34, 20),
    ];
    // A low, irregular soil patch gives the stone plinth a real contact plane
    // with the forest floor instead of looking like a dark floating island.
    foundation.fillStyle(0x101a13, .58);
    foundation.fillPoints(outerSoil, true);
    foundation.fillStyle(0x303a2d, .84);
    foundation.fillPoints(outerSoil.map((point) => new Phaser.Math.Vector2(point.x, point.y - 2)), true);
    foundation.fillStyle(0x4b5641, .68);
    foundation.fillPoints(packedSoil, true);
    foundation.fillStyle(0x748066, .48);
    foundation.fillEllipse(-28, 13, 10, 5);
    foundation.fillEllipse(24, 16, 12, 5);
    foundation.fillEllipse(-7, 20, 8, 4);
    const groundVariant = Math.abs(Math.round(x * .17 + y * .11)) % 3;
    foundation.setAngle([-2.2, 1.4, 0][groundVariant]).setScale([.96, 1.04, 1][groundVariant], [1.03, .96, 1][groundVariant]);
    const shadow = this.add.ellipse(0, 14, 55, 15, 0x070d09, .54);
    const base = this.add.rectangle(0, 10, 52, 42, 0x66563f, 1).setStrokeStyle(2, 0x372f27, .9).setVisible(false);
    const roof = this.add.triangle(0, -18, 0, 30, 30, 0, 60, 30, definition.color, 1)
      .setStrokeStyle(2, 0x332c25, .8).setVisible(false);
    const emblem = this.add.text(0, -1, definition.shortName, {
      fontFamily: DISPLAY_FONT, fontSize: "22px", color: "#f2dfbd",
    }).setOrigin(.5).setName("emblem").setVisible(false);
    const art = this.add.sprite(0, artConfig.y, `${kind}-atlas`, 0)
      .setScale(artConfig.scale)
      .setTint(0xe2e8dc)
      .setName("art")
      .setVisible(true);
    const groundLip = this.add.graphics().setName("ground-lip");
    groundLip.fillStyle(0x1b261b, .84);
    groundLip.fillTriangle(-38, 25, -18, 17, -8, 28);
    groundLip.fillTriangle(-17, 28, 3, 18, 18, 28);
    groundLip.fillTriangle(10, 27, 25, 17, 39, 24);
    groundLip.fillStyle(0x5d6b4d, .72);
    groundLip.fillCircle(-31, 22, 2.4);
    groundLip.fillCircle(14, 23, 2.2);
    groundLip.fillCircle(31, 22, 1.8);
    groundLip.lineStyle(1.5, 0x667652, .72);
    groundLip.lineBetween(-22, 25, -19, 15);
    groundLip.lineBetween(3, 26, 6, 16);
    groundLip.lineBetween(26, 24, 29, 15);
    groundLip.setAngle([-1.2, .8, 0][groundVariant]).setScale([.97, 1.03, 1][groundVariant], 1);
    const level = this.add.text(31, 26, "Ⅰ", {
      fontFamily: UI_FONT, fontSize: "10px", color: "#e7c66d", fontStyle: "700",
    }).setOrigin(.5).setName("level").setVisible(false);
    return this.add.container(x, y - 12, [foundation, shadow, base, roof, emblem, art, groundLip, level]).setDepth(WORLD_DEPTH_BASE + y + .1);
  }

  private upgradeTower(tower: TowerEntity): void {
    const cost = this.upgradeCost(tower);
    if (tower.level >= 2 || this.gold < cost) {
      this.setTutorial(tower.level >= 2 ? "这座建筑已经完成首关最高精炼" : "金币不足，暂时无法升级");
      return;
    }
    const oldRange = this.towerRange(tower);
    this.gold -= cost;
    tower.level = 2;
    tower.levelText.setText("Ⅱ").setScale(1.2).setVisible(false);
    tower.emblem.setColor("#fff0c5");
    if (tower.artSprite) {
      const artConfig = TOWER_ART[tower.kind];
      tower.artSprite.stop();
      tower.artSprite.setPosition(0, artConfig.upgradedY ?? artConfig.y).setFrame(4);
    }
    for (const soldier of tower.soldiers) {
      soldier.maxHealth = 145;
      soldier.health = soldier.maxHealth;
      soldier.damage = 22;
    }
    this.spawnEffect(tower.site.x, tower.site.y, COLORS.gold, 30, 78, .55);
    this.audio.play("upgrade");
    this.closeMenu();
    const upgradedRange = this.towerRange(tower);
    this.showTowerRangeUpgrade(tower, oldRange, upgradedRange);
    this.setTutorial(`${tower.definition.name}精炼完成：伤害提升，攻击范围 +25%`);
  }

  private showTowerRangeUpgrade(tower: TowerEntity, oldRange: number, upgradedRange: number): void {
    const x = tower.site.x;
    const y = tower.site.y;
    const oldRing = this.add.circle(x, y, oldRange, COLORS.paleJade, .025)
      .setStrokeStyle(2, COLORS.paleJade, .68)
      .setDepth(5890);
    const upgradedRing = this.add.circle(x, y, upgradedRange, UI_COLORS.brassBright, .09)
      .setStrokeStyle(5, UI_COLORS.brassBright, .96)
      .setScale(oldRange / upgradedRange)
      .setName("tower-upgrade-range")
      .setDepth(5891);
    const labelY = Phaser.Math.Clamp(y - upgradedRange - 23, 72, GAME_HEIGHT - 96);
    const label = this.add.text(x, labelY, `射程  ${Math.round(oldRange)}  →  ${Math.round(upgradedRange)}   +25%`, {
      fontFamily: UI_FONT, fontSize: "13px", color: "#fff0c5", fontStyle: "700", resolution: UI_TEXT_RESOLUTION,
      backgroundColor: "#6d4d2e", padding: { x: 10, y: 5 }, stroke: "#2f241a", strokeThickness: 2,
    }).setOrigin(.5).setDepth(5892);
    this.tweens.add({ targets: oldRing, alpha: 0, duration: 420, ease: "Sine.out", onComplete: () => oldRing.destroy() });
    this.tweens.add({
      targets: upgradedRing, scale: 1, alpha: 0, duration: 1450, ease: "Cubic.out",
      onComplete: () => upgradedRing.destroy(),
    });
    this.tweens.add({
      targets: label, y: labelY - 10, alpha: 0, delay: 620, duration: 850, ease: "Sine.in",
      onComplete: () => label.destroy(),
    });
  }

  private sellTower(tower: TowerEntity): void {
    this.gold += this.sellValue(tower);
    for (const soldier of tower.soldiers) this.removeUnit(soldier);
    tower.display.destroy(true);
    tower.site.tower = undefined;
    tower.site.siteShadow.setVisible(true);
    tower.site.marker.setVisible(true).setAlpha(1);
    tower.site.inner.setVisible(true).setAlpha(1);
    tower.site.glyph.setVisible(true);
    this.towers = this.towers.filter((candidate) => candidate !== tower);
    this.spawnEffect(tower.site.x, tower.site.y, COLORS.smoke, 18, 62, .4);
    this.audio.play("sell");
    this.closeMenu();
  }

  private upgradeCost(tower: TowerEntity): number {
    return Math.round(tower.definition.cost * .82);
  }

  private sellValue(tower: TowerEntity): number {
    const spent = tower.definition.cost + (tower.level > 1 ? this.upgradeCost(tower) : 0);
    return Math.round(spent * .62);
  }

  private updateTower(tower: TowerEntity, delta: number): void {
    if (tower.kind === "barracks") return;
    tower.reload -= delta;
    tower.scanTimer -= delta;
    const range = this.towerRange(tower);
    if (tower.target && (!tower.target.active || Phaser.Math.Distance.Between(tower.site.x, tower.site.y, tower.target.x, tower.target.y) > range)) {
      tower.target = undefined;
    }
    if (tower.scanTimer <= 0) {
      tower.scanTimer = .12;
      tower.target = this.findTowerTarget(tower, range);
    }
    if (tower.reload <= 0 && tower.target) {
      this.fireTower(tower, tower.target);
      tower.reload = tower.definition.cooldown * (tower.level === 2 ? .82 : 1);
    }
  }

  private findTowerTarget(tower: TowerEntity, range: number): EnemyEntity | undefined {
    let best: EnemyEntity | undefined;
    let bestProgress = -1;
    for (const enemy of this.enemies) {
      if (!enemy.active) continue;
      if (enemy.definition.flying && !tower.definition.canTargetAir) continue;
      if (Phaser.Math.Distance.Between(tower.site.x, tower.site.y, enemy.x, enemy.y) > range) continue;
      const progress = enemy.distance / enemy.route.length;
      if (progress > bestProgress) {
        best = enemy;
        bestProgress = progress;
      }
    }
    return best;
  }

  private towerMuzzlePosition(tower: TowerEntity, target: EnemyEntity): RoutePoint {
    const art = TOWER_ART[tower.kind];
    const source = tower.level === 2 ? (art.upgradedMuzzle ?? art.muzzle) : art.muzzle;
    const localX = (source.x - 128) * ART_ATLAS_SCALE * art.scale;
    const artY = tower.level === 2 ? (art.upgradedY ?? art.y) : art.y;
    const localY = (source.y - 170.5) * ART_ATLAS_SCALE * art.scale + artY;
    const facingRight = target.x > tower.site.x;
    // The tower display is rooted at site.y - 12 and the sprite is centred on
    // the 256x341 atlas cell. Flip the measured local x around the sprite centre
    // when the weapon aims to the right.
    return {
      x: tower.site.x + (facingRight ? -localX : localX),
      y: tower.site.y - 12 + localY,
    };
  }

  private fireTower(tower: TowerEntity, target: EnemyEntity): void {
    const levelMultiplier = tower.level === 2 ? 1.52 : 1;
    const projectile = this.acquireProjectile();
    projectile.active = true;
    projectile.target = target;
    const muzzle = this.towerMuzzlePosition(tower, target);
    projectile.x = muzzle.x;
    projectile.y = muzzle.y;
    projectile.previousX = projectile.x;
    projectile.previousY = projectile.y;
    projectile.targetX = target.x;
    projectile.targetY = target.y;
    projectile.damage = tower.definition.damage * levelMultiplier;
    projectile.damageType = tower.definition.damageType;
    projectile.splashRadius = tower.definition.splashRadius * (tower.level === 2 ? 1.16 : 1);
    projectile.speed = tower.kind === "crossbow" ? 560 : tower.kind === "rune" ? 390 : 310;
    projectile.color = tower.kind === "rune" ? COLORS.magic : tower.kind === "bombard" ? 0xdd8045 : COLORS.parchment;
    projectile.display.setPosition(projectile.x, projectile.y).setFillStyle(projectile.color, 1).setVisible(true);
    projectile.display.setRadius(tower.kind === "bombard" ? 7 : 4).setDisplaySize(tower.kind === "bombard" ? 14 : 8, tower.kind === "bombard" ? 14 : 8);
    if (tower.artSprite) {
      const artSprite = tower.artSprite;
      artSprite.setFlipX(tower.kind !== "rune" && target.x > tower.site.x);
      artSprite.play(`${tower.kind}-fire-${tower.level}`, true);
      artSprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        if (artSprite.active) artSprite.stop().setFrame(tower.level === 2 ? 4 : 0);
      });
    }
    this.audio.play(tower.kind === "crossbow" ? "crossbow" : tower.kind === "rune" ? "rune" : "bombard");
  }

  private acquireProjectile(): ProjectileEntity {
    const pooled = this.projectiles.find((projectile) => !projectile.active);
    if (pooled) return pooled;
    const display = this.add.circle(0, 0, 4, COLORS.parchment).setDepth(3300).setVisible(false);
    const projectile: ProjectileEntity = {
      active: false, display, x: 0, y: 0, previousX: 0, previousY: 0,
      targetX: 0, targetY: 0, speed: 0, damage: 0, damageType: "physical", splashRadius: 0, color: COLORS.parchment,
    };
    this.projectiles.push(projectile);
    return projectile;
  }

  private updateProjectile(projectile: ProjectileEntity, delta: number): void {
    projectile.previousX = projectile.x;
    projectile.previousY = projectile.y;
    if (projectile.target?.active) {
      projectile.targetX = projectile.target.x;
      projectile.targetY = projectile.target.y;
    }
    const dx = projectile.targetX - projectile.x;
    const dy = projectile.targetY - projectile.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= projectile.speed * delta + 8) {
      this.impactProjectile(projectile);
      return;
    }
    projectile.x += dx / distance * projectile.speed * delta;
    projectile.y += dy / distance * projectile.speed * delta;
  }

  private impactProjectile(projectile: ProjectileEntity): void {
    const target = projectile.target;
    if (target?.active) {
      if (projectile.splashRadius > 0) {
        for (const enemy of this.enemies) {
          if (!enemy.active || enemy.definition.flying) continue;
          const distance = Phaser.Math.Distance.Between(target.x, target.y, enemy.x, enemy.y);
          if (distance <= projectile.splashRadius) this.damageEnemy(enemy, projectile.damage, projectile.damageType);
        }
      } else {
        this.damageEnemy(target, projectile.damage, projectile.damageType);
      }
      this.spawnEffect(target.x, target.y, projectile.color, 7, projectile.splashRadius || 28, .26);
      this.audio.play("hit");
    }
    projectile.active = false;
    projectile.target = undefined;
    projectile.display.setVisible(false);
  }

  private routePointWithOffset(route: PolyRoute, distance: number, offset: number): RoutePoint {
    const point = route.pointAt(distance);
    if (Math.abs(offset) < .01) return point;
    const before = route.pointAt(Math.max(0, distance - 6));
    const after = route.pointAt(Math.min(route.length, distance + 6));
    const tangentX = after.x - before.x;
    const tangentY = after.y - before.y;
    const tangentLength = Math.hypot(tangentX, tangentY) || 1;
    return {
      x: point.x - tangentY / tangentLength * offset,
      y: point.y + tangentX / tangentLength * offset,
    };
  }

  private spawnEnemy(kind: EnemyKind, routeId: RouteId): EnemyEntity {
    const baseDefinition = ENEMIES[kind];
    const difficulty = this.currentLevel.difficulty;
    const definition: EnemyDefinition = {
      ...baseDefinition,
      health: Math.round(baseDefinition.health * difficulty.healthMultiplier),
      speed: baseDefinition.speed * difficulty.speedMultiplier,
      reward: Math.max(1, Math.round(baseDefinition.reward * difficulty.rewardMultiplier)),
      leakDamage: Math.max(1, Math.round(baseDefinition.leakDamage * difficulty.attackMultiplier)),
      attackDamage: Math.round(baseDefinition.attackDamage * difficulty.attackMultiplier),
    };
    const route = this.routes[routeId];
    const start = route.pointAt(0);
    let enemy = this.enemies.find((candidate) => !candidate.active);
    if (!enemy) {
      const visual = this.createEnemyVisual();
      enemy = {
        ...visual, id: this.nextEnemyId++, active: false, kind, definition, routeId, route,
        distance: 0, laneOffset: 0, x: start.x, y: start.y, previousX: start.x, previousY: start.y,
        health: definition.health, attackTimer: definition.attackCooldown, healTimer: 1.4,
        animationLockUntil: 0, walkDistance: 0, isWalking: false,
      };
      this.enemies.push(enemy);
    }
    enemy.active = true;
    enemy.kind = kind;
    enemy.definition = definition;
    enemy.routeId = routeId;
    enemy.route = route;
    enemy.distance = 0;
    enemy.laneOffset = ENEMY_LANES[enemy.id % ENEMY_LANES.length];
    const laneStart = this.routePointWithOffset(route, 0, enemy.laneOffset);
    enemy.x = laneStart.x;
    enemy.y = laneStart.y - (definition.flying ? 22 : 0);
    enemy.previousX = enemy.x;
    enemy.previousY = enemy.y;
    enemy.health = definition.health;
    enemy.attackTimer = definition.attackCooldown;
    enemy.healTimer = 1.4;
    enemy.animationLockUntil = 0;
    enemy.walkDistance = 0;
    enemy.isWalking = true;
    enemy.blockedBy = undefined;
    const artConfig = ENEMY_ART[kind];
    enemy.body.setFillStyle(definition.color, 1).setRadius(definition.radius).setDisplaySize(definition.radius * 2, definition.radius * 2);
    enemy.body.setVisible(false);
    enemy.badge.setText(ENEMY_BADGES[kind]).setFontSize(kind === "brute" ? 21 : 15);
    enemy.badge.setVisible(false);
    enemy.wings[0].setVisible(false);
    enemy.wings[1].setVisible(false);
    enemy.sprite.stop()
      .setTexture(`${kind}-atlas`, 0)
      .setPosition(0, artConfig.y)
      .setScale(artConfig.scale)
      .setVisible(true);
    this.setArtFacing(enemy, false);
    enemy.sprite.stop().setFrame(0);
    enemy.shadow.setDisplaySize(definition.radius * 2.2, definition.radius * .75);
    enemy.healthBack.setPosition(-artConfig.healthWidth / 2, artConfig.healthY);
    enemy.healthFill.setPosition(-artConfig.healthWidth / 2, artConfig.healthY);
    enemy.healthBack.setDisplaySize(artConfig.healthWidth, 5);
    enemy.healthBack.setVisible(false);
    enemy.healthFill.setVisible(false);
    enemy.display.setVisible(true).setActive(true).setAlpha(1).setScale(1);
    return enemy;
  }

  runStressProbe(count = 150): void {
    if (!import.meta.env.DEV) return;
    this.started = true;
    const kinds: EnemyKind[] = ["raider", "runner", "shield", "shaman", "wing", "brute"];
    for (let index = 0; index < count; index += 1) {
      const routeId: RouteId = index % 2 === 0 ? "north" : "south";
      const enemy = this.spawnEnemy(kinds[index % kinds.length], routeId);
      enemy.distance = (index / count) * enemy.route.length * .72;
      const point = this.routePointWithOffset(enemy.route, enemy.distance, enemy.laneOffset);
      enemy.x = point.x;
      enemy.y = point.y - (enemy.definition.flying ? 22 : 0);
      enemy.previousX = enemy.x;
      enemy.previousY = enemy.y;
    }
  }

  getDiagnostics(): { activeEnemies: number; pooledEnemies: number; activeProjectiles: number; units: number; fps: number } {
    return {
      activeEnemies: this.enemies.filter((enemy) => enemy.active).length,
      pooledEnemies: this.enemies.length,
      activeProjectiles: this.projectiles.filter((projectile) => projectile.active).length,
      units: this.units.filter((unit) => unit.active).length,
      fps: Math.round(this.game.loop.actualFps || 0),
    };
  }

  private createEnemyVisual(): EnemyVisual {
    const shadow = this.add.ellipse(0, 15, 42, 14, 0x07100b, .4);
    const sprite = this.add.sprite(0, -30, "raider-atlas", 0).setScale(.24).setVisible(false);
    const artRoot = this.add.container(0, 0, [sprite]);
    const leftWing = this.add.ellipse(-19, -4, 25, 12, 0xc7b797, .85).setAngle(-24).setVisible(false);
    const rightWing = this.add.ellipse(19, -4, 25, 12, 0xc7b797, .85).setAngle(24).setVisible(false);
    const body = this.add.circle(0, 0, 20, 0x8f5c43).setStrokeStyle(2, 0x2f2a22, .9);
    const badge = this.add.text(0, -1, "匪", {
      fontFamily: DISPLAY_FONT, fontSize: "15px", color: "#f3e5c7",
    }).setOrigin(.5);
    const healthBack = this.add.rectangle(-24, -32, 48, 5, 0x281c18, .9).setOrigin(0, .5).setVisible(false);
    const healthFill = this.add.rectangle(-24, -32, 48, 5, COLORS.health, 1).setOrigin(0, .5).setVisible(false);
    const display = this.add.container(0, 0, [shadow, leftWing, rightWing, body, badge, artRoot, healthBack, healthFill])
      .setDepth(WORLD_DEPTH_BASE).setVisible(false);
    return { display, artRoot, shadow, sprite, wings: [leftWing, rightWing], body, badge, healthBack, healthFill };
  }

  private updateEnemy(enemy: EnemyEntity, delta: number): void {
    enemy.previousX = enemy.x;
    enemy.previousY = enemy.y;
    if (enemy.blockedBy && enemy.blockedBy.active) {
      enemy.attackTimer -= delta;
      if (enemy.attackTimer <= 0) {
        enemy.attackTimer = enemy.definition.attackCooldown;
        this.damageUnit(enemy.blockedBy, enemy.definition.attackDamage);
      }
    } else {
      enemy.blockedBy = undefined;
      enemy.distance += enemy.definition.speed * delta;
      const point = this.routePointWithOffset(enemy.route, enemy.distance, enemy.laneOffset);
      enemy.x = point.x;
      enemy.y = point.y - (enemy.definition.flying ? 22 : 0);
    }
    const movedDistance = Phaser.Math.Distance.Between(enemy.previousX, enemy.previousY, enemy.x, enemy.y);
    enemy.isWalking = !enemy.blockedBy && movedDistance > .01;
    if (enemy.isWalking) enemy.walkDistance += movedDistance;
    if (enemy.kind === "shaman") {
      enemy.healTimer -= delta;
      if (enemy.healTimer <= 0) {
        enemy.healTimer = 1.7;
        let healed = false;
        for (const ally of this.enemies) {
          if (!ally.active || ally === enemy || ally.health >= ally.definition.health) continue;
          if (Phaser.Math.Distance.Between(enemy.x, enemy.y, ally.x, ally.y) > 92) continue;
          ally.health = Math.min(ally.definition.health, ally.health + 13);
          healed = true;
        }
        if (healed) {
          this.spawnEffect(enemy.x, enemy.y, 0x8e9ed2, 14, 48, .32);
          enemy.sprite.play("shaman-attack", true);
          enemy.animationLockUntil = this.gameTime + .48;
        }
      }
    }

    if (enemy.blockedBy && Math.abs(enemy.blockedBy.x - enemy.x) > .01) this.setArtFacing(enemy, enemy.blockedBy.x > enemy.x);
    else if (Math.abs(enemy.x - enemy.previousX) > .01) this.setArtFacing(enemy, enemy.x > enemy.previousX);
    if (this.gameTime >= enemy.animationLockUntil) {
      if (enemy.blockedBy) {
        const animation = `${enemy.kind}-attack`;
        // A walk-frame handoff can stop the previous attack while Phaser keeps
        // its animation key. Restart whenever the key is stale or no longer
        // playing, otherwise the final brute can freeze on a walk frame after
        // its first interception.
        if (enemy.sprite.anims.currentAnim?.key !== animation || !enemy.sprite.anims.isPlaying) {
          enemy.sprite.play(animation, true);
        }
      } else if (enemy.isWalking) {
        this.setWalkFrame(enemy, enemy.kind, enemy.walkDistance);
      } else {
        if (enemy.sprite.anims.isPlaying || Number(enemy.sprite.frame.name) !== UNIT_IDLE_FRAME) {
          enemy.sprite.stop().setFrame(UNIT_IDLE_FRAME);
        }
      }
    }

    if (enemy.distance >= enemy.route.length) this.leakEnemy(enemy);
  }

  private damageEnemy(enemy: EnemyEntity, amount: number, type: DamageType): void {
    if (!enemy.active) return;
    const reduction = type === "physical" ? enemy.definition.armor : type === "magic" ? enemy.definition.magicResistance : 0;
    enemy.health -= type === "true" ? amount : mitigateDamage(amount, reduction);
    if (enemy.health <= 0) this.killEnemy(enemy);
  }

  private killEnemy(enemy: EnemyEntity): void {
    this.gold += enemy.definition.reward;
    this.kills += 1;
    this.spawnEffect(enemy.x, enemy.y, enemy.definition.color, 8, enemy.definition.radius * 1.8, .32);
    this.spawnEnemyDeath(enemy);
    this.deactivateEnemy(enemy);
  }

  private leakEnemy(enemy: EnemyEntity): void {
    this.lives = Math.max(0, this.lives - enemy.definition.leakDamage);
    this.spawnEffect(48, 380, COLORS.danger, 20, 78, .46);
    this.audio.play("leak");
    this.deactivateEnemy(enemy);
    this.setTutorial(`${enemy.definition.name}突破关门，损失 ${enemy.definition.leakDamage} 点守备`);
    if (this.lives <= 0) this.finish(false);
  }

  private deactivateEnemy(enemy: EnemyEntity): void {
    if (enemy.blockedBy) enemy.blockedBy.target = undefined;
    enemy.blockedBy = undefined;
    enemy.active = false;
    enemy.display.setVisible(false).setActive(false);
  }

  private spawnEnemyDeath(enemy: EnemyEntity): void {
    const artConfig = ENEMY_ART[enemy.kind];
    let sprite = this.deathSpritePool.find((candidate) => !candidate.visible);
    if (!sprite) {
      sprite = this.add.sprite(0, 0, `${enemy.kind}-atlas`, 12).setVisible(false);
      this.deathSpritePool.push(sprite);
    }
    sprite.off("animationcomplete");
    sprite.stop()
      .setTexture(`${enemy.kind}-atlas`, 12)
      .setScale(artConfig.scale)
      .setFlipX(this.isFacingRight(enemy))
      .setPosition(enemy.x, enemy.y + artConfig.y)
      .setDepth(WORLD_DEPTH_BASE + enemy.y + .2)
      .setAlpha(1)
      .setVisible(true)
      .play(`${enemy.kind}-fall`, true);
    sprite.once("animationcomplete", () => sprite?.setVisible(false));
  }

  private createUnit(options: { x: number; y: number; hero: boolean; tower?: TowerEntity; temporary?: boolean }): UnitEntity {
    const isHero = options.hero;
    const artKind = isHero ? "hero" : "soldier";
    const art = UNIT_ART[artKind];
    const healthWidth = isHero ? 52 : 44;
    const healthY = isHero ? -65 : -55;
    const shadow = this.add.ellipse(0, 11, isHero ? 42 : 30, isHero ? 14 : 11, 0x06100a, .42);
    const body = this.add.rectangle(0, 0, isHero ? 28 : 21, isHero ? 38 : 29, isHero ? COLORS.cinnabar : 0x6e7c52, 1)
      .setStrokeStyle(2, 0x2d3025, .9).setVisible(false);
    const badge = this.add.text(0, -1, isHero ? "侠" : "勇", {
      fontFamily: DISPLAY_FONT, fontSize: isHero ? "17px" : "13px", color: "#f3e3c0",
    }).setOrigin(.5).setVisible(false);
    const sprite = this.add.sprite(0, art.y, `${artKind}-atlas`, UNIT_IDLE_FRAME).setScale(art.scale);
    const artRoot = this.add.container(0, 0, [sprite]);
    const healthBack = this.add.rectangle(-healthWidth / 2, healthY, healthWidth, 4, 0x251c17, .9).setOrigin(0, .5);
    const healthFill = this.add.rectangle(-healthWidth / 2, healthY, healthWidth, 4, COLORS.health, 1).setOrigin(0, .5);
    const selection = this.add.circle(0, 11, isHero ? 28 : 21, COLORS.gold, .05)
      .setStrokeStyle(2, COLORS.gold, .8).setVisible(false);
    const display = this.add.container(options.x, options.y, [shadow, selection, body, badge, artRoot, healthBack, healthFill])
      .setDepth(WORLD_DEPTH_BASE + options.y);
    const unit: UnitEntity = {
      id: this.nextUnitId++, display, artRoot, shadow, sprite, body, badge, healthBack, healthFill, selection,
      active: true, isHero, temporary: options.temporary ?? false, tower: options.tower,
      x: options.x, y: options.y, previousX: options.x, previousY: options.y,
      destinationX: options.x, destinationY: options.y,
      health: isHero ? 320 : 105, maxHealth: isHero ? 320 : 105,
      damage: isHero ? 34 : 16, speed: isHero ? 128 : 92,
      attackCooldown: isHero ? .78 : .92, attackTimer: .2,
      animationLockUntil: 0, walkDistance: 0, isWalking: false,
      respawnAt: 0, expiresAt: Number.POSITIVE_INFINITY,
    };
    if (isHero) {
      display.setSize(64, 64).setInteractive();
      display.on("pointerdown", () => this.selectCommand("hero"));
    }
    this.units.push(unit);
    return unit;
  }

  private updateUnit(unit: UnitEntity, delta: number): void {
    if (!unit.active) {
      if (unit.temporary || this.gameTime < unit.respawnAt) return;
      if (!unit.isHero && (!unit.tower || unit.tower.site.tower !== unit.tower)) return;
      this.respawnUnit(unit);
      return;
    }
    if (unit.temporary && this.gameTime >= unit.expiresAt) {
      this.removeUnit(unit);
      return;
    }

    unit.previousX = unit.x;
    unit.previousY = unit.y;
    unit.isWalking = false;
    unit.attackTimer -= delta;
    if (unit.target && (!unit.target.active || unit.target.definition.flying || Phaser.Math.Distance.Between(unit.x, unit.y, unit.target.x, unit.target.y) > 112)) {
      if (unit.target.blockedBy === unit) unit.target.blockedBy = undefined;
      unit.target = undefined;
    }
    if (!unit.target) unit.target = this.findUnitTarget(unit);

    if (unit.target) {
      const target = unit.target;
      const dx = target.x - unit.x;
      const dy = target.y - unit.y;
      const distance = Math.hypot(dx, dy);
      const engageDistance = target.definition.radius + (unit.isHero ? 17 : 13);
      if (distance > engageDistance) {
        this.moveUnit(unit, target.x, target.y, delta);
      } else if (!target.blockedBy || target.blockedBy === unit) {
        target.blockedBy = unit;
        if (unit.attackTimer <= 0) {
          unit.attackTimer = unit.attackCooldown;
          unit.isWalking = false;
          this.setArtFacing(unit, target.x > unit.x);
          unit.sprite.play(`${unit.isHero ? "hero" : "soldier"}-attack`, true);
          unit.animationLockUntil = this.gameTime + .46;
          this.damageEnemy(target, unit.damage, "physical");
          this.spawnEffect(target.x, target.y, COLORS.parchment, 4, 18, .18);
        }
      } else {
        unit.target = undefined;
      }
    } else {
      this.moveUnit(unit, unit.destinationX, unit.destinationY, delta);
    }

    const movedX = unit.x - unit.previousX;
    const movedY = unit.y - unit.previousY;
    const movedDistance = Math.hypot(movedX, movedY);
    if (this.gameTime >= unit.animationLockUntil) {
      if (movedDistance > .08) {
        unit.isWalking = true;
        unit.walkDistance += movedDistance;
        if (Math.abs(movedX) > .01) this.setArtFacing(unit, movedX > 0);
        this.setWalkFrame(unit, unit.isHero ? "hero" : "soldier", unit.walkDistance);
      } else {
        unit.sprite.stop().setFrame(UNIT_IDLE_FRAME);
      }
    }
  }

  private findUnitTarget(unit: UnitEntity): EnemyEntity | undefined {
    let best: EnemyEntity | undefined;
    let bestDistance = Number.POSITIVE_INFINITY;
    const radius = unit.isHero ? 92 : 70;
    for (const enemy of this.enemies) {
      if (!enemy.active || enemy.definition.flying || (enemy.blockedBy && enemy.blockedBy !== unit)) continue;
      const distance = Phaser.Math.Distance.Between(unit.x, unit.y, enemy.x, enemy.y);
      if (distance <= radius && distance < bestDistance) {
        best = enemy;
        bestDistance = distance;
      }
    }
    return best;
  }

  private moveUnit(unit: UnitEntity, x: number, y: number, delta: number): void {
    const dx = x - unit.x;
    const dy = y - unit.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 2) return;
    const travel = Math.min(distance, unit.speed * delta);
    unit.x += dx / distance * travel;
    unit.y += dy / distance * travel;
  }

  private resolveUnitSpacing(): void {
    const activeUnits = this.units.filter((unit) => unit.active);
    for (let leftIndex = 0; leftIndex < activeUnits.length; leftIndex += 1) {
      const left = activeUnits[leftIndex];
      for (let rightIndex = leftIndex + 1; rightIndex < activeUnits.length; rightIndex += 1) {
        const right = activeUnits[rightIndex];
        const minimum = left.isHero || right.isHero ? 50 : 42;
        let dx = right.x - left.x;
        let dy = right.y - left.y;
        let distance = Math.hypot(dx, dy);
        if (distance >= minimum) continue;
        if (distance < .01) {
          const angle = ((left.id * 37 + right.id * 17) % 360) * Math.PI / 180;
          dx = Math.cos(angle);
          dy = Math.sin(angle);
          distance = 1;
        }
        const leftSettled = !left.target && Phaser.Math.Distance.Between(left.x, left.y, left.destinationX, left.destinationY) < 6;
        const rightSettled = !right.target && Phaser.Math.Distance.Between(right.x, right.y, right.destinationX, right.destinationY) < 6;
        const push = Math.min(2.4, (minimum - distance) * .5);
        const normalX = dx / distance;
        const normalY = dy / distance;
        const leftPushX = -normalX * push;
        const leftPushY = -normalY * push;
        const rightPushX = normalX * push;
        const rightPushY = normalY * push;
        left.x = Phaser.Math.Clamp(left.x + leftPushX, 54, GAME_WIDTH - 54);
        left.y = Phaser.Math.Clamp(left.y + leftPushY, 80, GAME_HEIGHT - 66);
        right.x = Phaser.Math.Clamp(right.x + rightPushX, 54, GAME_WIDTH - 54);
        right.y = Phaser.Math.Clamp(right.y + rightPushY, 80, GAME_HEIGHT - 66);
        if (leftSettled) {
          left.destinationX = Phaser.Math.Clamp(left.destinationX + leftPushX, 54, GAME_WIDTH - 54);
          left.destinationY = Phaser.Math.Clamp(left.destinationY + leftPushY, 80, GAME_HEIGHT - 66);
        }
        if (rightSettled) {
          right.destinationX = Phaser.Math.Clamp(right.destinationX + rightPushX, 54, GAME_WIDTH - 54);
          right.destinationY = Phaser.Math.Clamp(right.destinationY + rightPushY, 80, GAME_HEIGHT - 66);
        }
      }
    }
  }

  private soldierFormationOffset(index: number): RoutePoint {
    return index % 2 === 0 ? { x: -25, y: -9 } : { x: 25, y: 9 };
  }

  private damageUnit(unit: UnitEntity, amount: number): void {
    if (!unit.active) return;
    unit.health -= amount;
    if (unit.health > 0) return;
    if (unit.target?.blockedBy === unit) unit.target.blockedBy = undefined;
    unit.target = undefined;
    unit.active = false;
    unit.isWalking = false;
    unit.selection.setVisible(false);
    unit.healthBack.setVisible(false);
    unit.healthFill.setVisible(false);
    const art = UNIT_ART[unit.isHero ? "hero" : "soldier"];
    unit.sprite.setCrop().setPosition(0, art.y).setAngle(0).setScale(art.scale).setFlipX(false);
    unit.shadow.setX(0).setScale(1);
    unit.sprite.off("animationcomplete");
    unit.sprite.play(`${unit.isHero ? "hero" : "soldier"}-fall`, true);
    unit.sprite.once("animationcomplete", () => {
      if (!unit.active) unit.display.setVisible(false);
    });
    unit.respawnAt = this.gameTime + (unit.isHero ? HERO_RESPAWN_SECONDS : 7);
    this.spawnEffect(unit.x, unit.y, COLORS.danger, 8, 38, .35);
    if (unit.isHero) this.setTutorial("巡守负伤，10 秒后在关门处重新出战");
  }

  private respawnUnit(unit: UnitEntity): void {
    const formationIndex = unit.tower ? Math.max(0, unit.tower.soldiers.indexOf(unit)) : 0;
    const formation = this.soldierFormationOffset(formationIndex);
    const homeX = unit.isHero ? 150 : (unit.tower?.site.x ?? unit.destinationX) + formation.x;
    const homeY = unit.isHero ? 330 : (unit.tower?.site.y ?? unit.destinationY) + 8 + formation.y;
    unit.active = true;
    unit.health = unit.maxHealth;
    unit.x = homeX;
    unit.y = homeY;
    unit.previousX = homeX;
    unit.previousY = homeY;
    unit.animationLockUntil = 0;
    unit.walkDistance = 0;
    unit.isWalking = false;
    unit.sprite.off("animationcomplete").stop().setFrame(UNIT_IDLE_FRAME);
    unit.healthBack.setVisible(true);
    unit.healthFill.setVisible(true);
    unit.display.setVisible(true);
    this.spawnEffect(homeX, homeY, unit.isHero ? COLORS.cinnabar : COLORS.jade, 8, 42, .4);
  }

  private removeUnit(unit: UnitEntity): void {
    if (unit.target?.blockedBy === unit) unit.target.blockedBy = undefined;
    unit.target = undefined;
    unit.active = false;
    unit.isWalking = false;
    unit.walkDistance = 0;
    unit.sprite.off("animationcomplete").stop().setFrame(UNIT_IDLE_FRAME);
    unit.display.setVisible(false);
    unit.respawnAt = Number.POSITIVE_INFINITY;
  }

  private spawnReinforcements(x: number, y: number): void {
    for (let index = 0; index < 2; index += 1) {
      const formation = this.soldierFormationOffset(index);
      let unit = this.units.find((candidate) => candidate.temporary && !candidate.active && candidate !== this.hero);
      if (!unit) unit = this.createUnit({ x, y, hero: false, temporary: true });
      unit.active = true;
      unit.temporary = true;
      unit.tower = undefined;
      unit.health = 88;
      unit.maxHealth = 88;
      unit.damage = 14;
      unit.x = x + formation.x;
      unit.y = y + formation.y;
      unit.previousX = unit.x;
      unit.previousY = unit.y;
      unit.destinationX = unit.x;
      unit.destinationY = unit.y;
      unit.expiresAt = this.gameTime + 14;
      unit.respawnAt = Number.POSITIVE_INFINITY;
      unit.animationLockUntil = 0;
      unit.walkDistance = 0;
      unit.isWalking = false;
      unit.target = undefined;
      unit.sprite.off("animationcomplete").stop().setFrame(UNIT_IDLE_FRAME);
      unit.healthBack.setVisible(true);
      unit.healthFill.setVisible(true);
      unit.display.setVisible(true);
    }
    this.spawnEffect(x, y, COLORS.jade, 18, 62, .5);
    this.audio.play("reinforce");
    this.audio.playVoice("reinforce");
  }

  private startNextWave(manual: boolean): void {
    const waves = this.currentLevel.waves;
    if (!this.started || this.pausedByPlayer || this.ended || !this.waveReady || this.currentWave >= waves.length - 1) return;
    if (manual && this.currentWave >= 0 && this.intermission > 0) {
      const bonus = Math.max(2, Math.ceil(this.intermission) * 2);
      this.gold += bonus;
      this.setTutorial(`提前启令，获得 ${bonus} 金`);
    }
    this.currentWave += 1;
    this.waveActive = true;
    this.waveReady = false;
    this.waveClock = 0;
    this.intermission = 0;
    const wave = waves[this.currentWave];
    this.spawnQueue = [];
    for (const group of wave.groups) {
      const delay = group.delay ?? 0;
      for (let index = 0; index < group.count; index += 1) {
        this.spawnQueue.push({
          at: delay + index * group.interval * this.currentLevel.difficulty.spawnIntervalMultiplier,
          route: group.route,
          kind: group.kind,
        });
      }
    }
    this.spawnQueue.sort((left, right) => left.at - right.at);
    this.showBanner(`第 ${this.currentWave + 1} 波`, wave.title, wave.hint ?? "守住道路合流点，谨防两路同时突破");
    this.audio.play("wave");
    if ([0, Math.floor(waves.length / 2), waves.length - 1].includes(this.currentWave)) this.audio.playVoice("wave-alert");
    if (this.currentWave === 0 && this.tutorialStep <= 1) {
      this.tutorialStep = 2;
      this.setTutorial("点击巡守英雄，再点击地图即可调遣位置");
    }
    const secondaryWave = this.currentLevel.secondaryRouteWave;
    if (secondaryWave > 0 && this.currentWave === secondaryWave - 1) {
      this.tweens.add({ targets: this.southGateMarker, scaleX: 1.12, scaleY: 1.12, duration: 350, yoyo: true, repeat: 5 });
    }
    if (secondaryWave > 0 && this.currentWave === secondaryWave) {
      this.southGateMarker.setVisible(false);
      this.spawnEffect(this.currentLevel.secondaryGate.x, this.currentLevel.secondaryGate.y, COLORS.cinnabar, 24, 86, .65);
    }
  }

  private completeWave(): void {
    this.waveActive = false;
    if (this.currentWave >= this.currentLevel.waves.length - 1) {
      this.finish(true);
      return;
    }
    this.waveReady = true;
    this.intermission = this.currentLevel.difficulty.intermissionSeconds;
    this.gold += this.currentLevel.difficulty.waveReward;
    this.setTutorial(`第 ${this.currentWave + 1} 波守住了，整备奖励 ${this.currentLevel.difficulty.waveReward} 金`);
  }

  private selectCommand(mode: Exclude<CommandMode, null>): void {
    if (!this.started || this.pausedByPlayer || this.ended) return;
    if (mode === "lightning" && this.lightningCooldown > 0) return;
    if (mode === "reinforce" && this.reinforceCooldown > 0) return;
    if (mode === "hero" && !this.hero.active) return;
    this.closeMenu();
    this.commandMode = this.commandMode === mode ? null : mode;
    this.hero.selection.setVisible(this.commandMode === "hero");
    const messages: Record<Exclude<CommandMode, null>, string> = {
      hero: "点击地图，调遣巡守英雄",
      lightning: "点击敌群位置，落下范围符雷",
      reinforce: "点击道路，召集两名临时乡勇",
      rally: "点击兵营范围内的道路，设置集合点",
    };
    if (this.commandMode) this.setTutorial(messages[this.commandMode]);
  }

  private handleMapTap(x: number, y: number): void {
    if (!this.started || this.pausedByPlayer || this.ended) return;
    if (!this.commandMode) {
      this.closeMenu();
      return;
    }
    if (this.commandMode === "hero") {
      this.hero.destinationX = Phaser.Math.Clamp(x, 70, GAME_WIDTH - 70);
      this.hero.destinationY = Phaser.Math.Clamp(y, 92, GAME_HEIGHT - 82);
      if (this.hero.target?.blockedBy === this.hero) this.hero.target.blockedBy = undefined;
      this.hero.target = undefined;
      this.clearCommand();
      return;
    }
    if (this.commandMode === "lightning") {
      let hits = 0;
      for (const enemy of this.enemies) {
        if (!enemy.active || Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y) > LIGHTNING_RADIUS) continue;
        this.damageEnemy(enemy, LIGHTNING_DAMAGE, "true");
        enemy.sprite.setTint(0xcce5ff);
        this.time.delayedCall(170, () => enemy.sprite.clearTint());
        hits += 1;
      }
      this.spawnLightningEffect(x, y);
      this.lightningCooldown = LIGHTNING_COOLDOWN_SECONDS;
      this.audio.play("lightning");
      this.audio.playVoice("lightning");
      this.setTutorial(hits > 0 ? `符雷命中 ${hits} 个敌人` : "符雷落空，下次等待敌群聚集");
      this.clearCommand();
      return;
    }
    if (this.commandMode === "reinforce") {
      const nearest = this.nearestRoutePoint({ x, y });
      if (nearest.offset > 115) {
        this.setTutorial("援军只能部署在道路附近");
        return;
      }
      this.spawnReinforcements(nearest.x, nearest.y);
      this.reinforceCooldown = REINFORCE_COOLDOWN_SECONDS;
      this.clearCommand();
      return;
    }
    if (this.commandMode === "rally" && this.rallyTower) {
      const distance = Phaser.Math.Distance.Between(this.rallyTower.site.x, this.rallyTower.site.y, x, y);
      const nearest = this.nearestRoutePoint({ x, y });
      if (distance > this.towerRange(this.rallyTower) || nearest.offset > 90) {
        this.setTutorial("集合点必须位于兵营守备范围内的道路上");
        return;
      }
      this.rallyTower.rally = { x: nearest.x, y: nearest.y };
      this.rallyTower.soldiers.forEach((soldier, index) => {
        const formation = this.soldierFormationOffset(index);
        if (soldier.target?.blockedBy === soldier) soldier.target.blockedBy = undefined;
        soldier.target = undefined;
        soldier.destinationX = nearest.x + formation.x;
        soldier.destinationY = nearest.y + formation.y;
      });
      this.spawnEffect(nearest.x, nearest.y, COLORS.jade, 12, 45, .4);
      this.rallyTower = undefined;
      this.clearCommand();
    }
  }

  private castHeroSkill(): void {
    if (!this.started || this.pausedByPlayer || this.ended || !this.hero.active || this.heroSkillCooldown > 0) return;
    let hits = 0;
    for (const enemy of this.enemies) {
      if (!enemy.active || Phaser.Math.Distance.Between(this.hero.x, this.hero.y, enemy.x, enemy.y) > 105) continue;
      this.damageEnemy(enemy, 96, "true");
      hits += 1;
    }
    this.heroSkillCooldown = HERO_SKILL_COOLDOWN_SECONDS;
    this.spawnEffect(this.hero.x, this.hero.y, COLORS.cinnabar, 20, 108, .48);
    if (hits > 0) {
      this.hero.isWalking = false;
      this.hero.sprite.play("hero-attack", true);
      this.hero.animationLockUntil = this.gameTime + .46;
      this.audio.play("hero");
    }
    this.setTutorial(hits > 0 ? `巡守横扫命中 ${hits} 个敌人` : "巡守附近没有敌人，技能未释放");
    if (hits === 0) this.heroSkillCooldown = 0;
  }

  private clearCommand(): void {
    this.commandMode = null;
    this.rallyTower = undefined;
    this.hero.selection.setVisible(false);
    this.commandCursor.setVisible(false);
    this.lightningReticle?.setVisible(false);
    this.rangePreview?.setVisible(false);
  }

  private nearestRoutePoint(point: RoutePoint): RoutePoint & { routeId: RouteId; distance: number; offset: number } {
    const north = this.routes.north.nearestPoint(point);
    const south = this.routes.south.nearestPoint(point);
    return north.offset <= south.offset
      ? { ...north, routeId: "north" }
      : { ...south, routeId: "south" };
  }

  private spawnLightningEffect(x: number, y: number): void {
    const flash = this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0xd8e9ff, .2)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(3388);
    const impactArea = this.add.circle(x, y, LIGHTNING_RADIUS, COLORS.magic, .18)
      .setStrokeStyle(6, 0xe4efff, .98)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setName("lightning-impact-area")
      .setDepth(3450);
    const sigil = this.add.graphics().setPosition(x, y).setName("lightning-sigil").setDepth(3451);
    sigil.fillStyle(COLORS.magic, .16).fillCircle(0, 0, LIGHTNING_RADIUS - 8);
    sigil.lineStyle(3, 0xf1d779, .94).strokeCircle(0, 0, LIGHTNING_RADIUS - 11);
    sigil.lineStyle(2, 0xdceaff, .82).strokeCircle(0, 0, 82);
    sigil.lineStyle(1.5, 0xc6dcff, .72).strokeCircle(0, 0, 47);
    for (let index = 0; index < 16; index += 1) {
      const angle = index / 16 * Math.PI * 2;
      const inner = index % 2 === 0 ? 87 : 94;
      const outer = index % 4 === 0 ? LIGHTNING_RADIUS + 14 : LIGHTNING_RADIUS - 2;
      sigil.lineStyle(index % 4 === 0 ? 3 : 1.5, index % 4 === 0 ? 0xf4dc87 : 0xdceaff, .9);
      sigil.lineBetween(Math.cos(angle) * inner, Math.sin(angle) * inner, Math.cos(angle) * outer, Math.sin(angle) * outer);
    }

    const boltGlow = this.add.graphics().setPosition(x, y).setBlendMode(Phaser.BlendModes.ADD).setDepth(3460);
    const boltCore = this.add.graphics().setPosition(x, y).setBlendMode(Phaser.BlendModes.ADD)
      .setName("lightning-bolts").setDepth(3461);
    const boltPaths: readonly RoutePoint[][] = [
      [{ x: -42, y: -290 }, { x: -16, y: -238 }, { x: -34, y: -186 }, { x: 7, y: -137 }, { x: -13, y: -78 }, { x: 0, y: 0 }],
      [{ x: 48, y: -248 }, { x: 25, y: -201 }, { x: 52, y: -157 }, { x: 24, y: -111 }, { x: 43, y: -58 }, { x: 27, y: 4 }],
      [{ x: -92, y: -202 }, { x: -68, y: -162 }, { x: -86, y: -119 }, { x: -54, y: -78 }, { x: -69, y: -37 }, { x: -49, y: 8 }],
    ];
    const drawBoltPaths = (graphics: Phaser.GameObjects.Graphics, width: number, color: number, alpha: number): void => {
      graphics.lineStyle(width, color, alpha);
      for (const path of boltPaths) {
        graphics.beginPath();
        graphics.moveTo(path[0].x, path[0].y);
        for (let index = 1; index < path.length; index += 1) graphics.lineTo(path[index].x, path[index].y);
        graphics.strokePath();
      }
    };
    drawBoltPaths(boltGlow, 14, COLORS.magic, .48);
    drawBoltPaths(boltCore, 4, 0xf5f8ff, 1);

    const sparks = this.add.graphics().setPosition(x, y).setBlendMode(Phaser.BlendModes.ADD).setDepth(3455);
    for (let index = 0; index < 18; index += 1) {
      const angle = index / 18 * Math.PI * 2 + (index % 2) * .08;
      const inner = 18 + index % 4 * 6;
      const outer = 52 + index % 5 * 11;
      sparks.lineStyle(index % 3 === 0 ? 4 : 2, index % 3 === 0 ? 0xf4d779 : 0xd9e9ff, .94);
      sparks.lineBetween(Math.cos(angle) * inner, Math.sin(angle) * inner, Math.cos(angle) * outer, Math.sin(angle) * outer);
    }
    const impact = this.add.circle(x, y, 28, 0xf2f6ff, .92)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(3462);

    this.cameras.main.shake(130, .0025);
    this.tweens.add({ targets: flash, alpha: 0, duration: 210, ease: "Quad.out", onComplete: () => flash.destroy() });
    this.tweens.add({ targets: [boltGlow, boltCore], alpha: 0, duration: 360, ease: "Quad.in", onComplete: () => {
      boltGlow.destroy();
      boltCore.destroy();
    } });
    this.tweens.add({ targets: impact, scale: 2.4, alpha: 0, duration: 480, ease: "Cubic.out", onComplete: () => impact.destroy() });
    this.tweens.add({ targets: sparks, scale: 1.45, angle: 18, alpha: 0, duration: 720, ease: "Cubic.out", onComplete: () => sparks.destroy() });
    this.tweens.add({
      targets: impactArea, scale: 1.08, alpha: 0, duration: 1200, ease: "Sine.out",
      onComplete: () => impactArea.destroy(),
    });
    this.tweens.add({
      targets: sigil, scale: 1.1, angle: 24, alpha: 0, duration: 1350, ease: "Cubic.out",
      onComplete: () => sigil.destroy(),
    });
  }

  private createEffect(): EffectEntity {
    const display = this.add.circle(0, 0, 10, COLORS.gold, .05)
      .setStrokeStyle(3, COLORS.gold, .8).setDepth(3400).setVisible(false);
    const effect: EffectEntity = { active: false, display, x: 0, y: 0, life: 0, duration: .3, startRadius: 8, endRadius: 40 };
    this.effects.push(effect);
    return effect;
  }

  private spawnEffect(x: number, y: number, color: number, startRadius: number, endRadius: number, duration: number): void {
    const effect = this.effects.find((candidate) => !candidate.active) ?? this.createEffect();
    effect.active = true;
    effect.x = x;
    effect.y = y;
    effect.life = 0;
    effect.duration = duration;
    effect.startRadius = startRadius;
    effect.endRadius = endRadius;
    effect.display.setPosition(x, y).setRadius(startRadius).setDisplaySize(startRadius * 2, startRadius * 2)
      .setFillStyle(color, .05).setStrokeStyle(3, color, .85).setAlpha(1).setVisible(true);
  }

  private updateEffect(effect: EffectEntity, delta: number): void {
    effect.life += delta;
    const progress = Math.min(1, effect.life / effect.duration);
    const radius = Phaser.Math.Linear(effect.startRadius, effect.endRadius, progress);
    effect.display.setRadius(radius).setDisplaySize(radius * 2, radius * 2).setAlpha(1 - progress);
    if (progress >= 1) {
      effect.active = false;
      effect.display.setVisible(false);
    }
  }

  private renderEntities(alpha: number): void {
    for (const enemy of this.enemies) {
      if (!enemy.active) continue;
      const x = Phaser.Math.Linear(enemy.previousX, enemy.x, alpha);
      const y = Phaser.Math.Linear(enemy.previousY, enemy.y, alpha);
      enemy.display.setPosition(x, y).setDepth(WORLD_DEPTH_BASE + y);
      if (enemy.body.visible) enemy.body.setScale(1 + Math.sin(this.gameTime * 8 + enemy.id) * .035);
      if (enemy.sprite.visible) {
        if (enemy.sprite.anims.timeScale !== this.speed) enemy.sprite.anims.timeScale = this.speed;
        const art = ENEMY_ART[enemy.kind];
        this.renderNativeActor(enemy, art.y, art.scale, enemy.kind, enemy.isWalking && this.gameTime >= enemy.animationLockUntil);
      }
      if (enemy.definition.flying) {
        const flap = .75 + Math.sin(this.gameTime * 13 + enemy.id) * .25;
        enemy.wings[0].setScale(1, flap);
        enemy.wings[1].setScale(1, flap);
      }
      const ratio = Math.max(0, enemy.health / enemy.definition.health);
      const showHealth = ratio < .999 || enemy.kind === "brute";
      const healthWidth = ENEMY_ART[enemy.kind].healthWidth;
      if (enemy.healthBack.visible !== showHealth) enemy.healthBack.setVisible(showHealth);
      if (showHealth) {
        if (!enemy.healthFill.visible) enemy.healthFill.setVisible(true);
        enemy.healthFill.setDisplaySize(healthWidth * ratio, 5);
      } else if (enemy.healthFill.visible) {
        enemy.healthFill.setVisible(false);
      }
    }
    for (const unit of this.units) {
      if (!unit.active) continue;
      const x = Phaser.Math.Linear(unit.previousX, unit.x, alpha);
      const y = Phaser.Math.Linear(unit.previousY, unit.y, alpha);
      unit.display.setPosition(x, y).setDepth(WORLD_DEPTH_BASE + y);
      if (unit.body.visible) unit.body.setAngle(Math.sin(this.gameTime * 7 + unit.id) * 1.8);
      if (unit.sprite.anims.timeScale !== this.speed) unit.sprite.anims.timeScale = this.speed;
      const unitKind = unit.isHero ? "hero" : "soldier";
      const unitArt = UNIT_ART[unitKind];
      const unitBaseY = unitArt.y;
      const unitScale = unitArt.scale;
      this.renderNativeActor(unit, unitBaseY, unitScale, unitKind, unit.isWalking && this.gameTime >= unit.animationLockUntil);
      const healthWidth = unit.isHero ? 52 : 44;
      const healthRatio = Math.max(0, unit.health / unit.maxHealth);
      const showHealth = unit.isHero || healthRatio < .999;
      if (unit.healthBack.visible !== showHealth) unit.healthBack.setVisible(showHealth);
      if (showHealth) {
        if (!unit.healthFill.visible) unit.healthFill.setVisible(true);
        unit.healthFill.setDisplaySize(healthWidth * healthRatio, 4);
      } else if (unit.healthFill.visible) {
        unit.healthFill.setVisible(false);
      }
    }
    for (const projectile of this.projectiles) {
      if (!projectile.active) continue;
      const x = Phaser.Math.Linear(projectile.previousX, projectile.x, alpha);
      const y = Phaser.Math.Linear(projectile.previousY, projectile.y, alpha);
      projectile.display.setPosition(x, y).setDepth(3300 + y);
    }
  }

  private renderNativeActor(
    visual: GaitVisual & { sprite: Phaser.GameObjects.Sprite; shadow: Phaser.GameObjects.Ellipse },
    baseY: number,
    baseScale: number,
    kind: ActorKind,
    walking: boolean,
  ): void {
    // The source atlases contain a complete eight-frame walk cycle. Keep the
    // native frame intact so both feet, body and weapon share the same weight
    // shift; when an actor stops, return to the clean contact/idle frame.
    if (!walking && visual.sprite.anims.currentAnim?.key?.endsWith("-walk")) {
      visual.sprite.stop().setFrame(UNIT_IDLE_FRAME);
    }
    // All native atlas frames are complete cells; avoid touching Phaser's
    // transform setters when the value is already correct in the stress case.
    const frame = Number(visual.sprite.frame.name);
    const registration = walking && frame >= 0 && frame < 8 ? WALK_FRAME_Y_OFFSETS[kind][frame] * ART_ATLAS_SCALE : 0;
    const registeredY = baseY + registration * baseScale;
    if (visual.sprite.x !== 0 || visual.sprite.y !== registeredY) visual.sprite.setPosition(0, registeredY);
    if (visual.sprite.angle !== 0) visual.sprite.setAngle(0);
    if (visual.sprite.scaleX !== baseScale || visual.sprite.scaleY !== baseScale) visual.sprite.setScale(baseScale);
    if (visual.sprite.flipX) visual.sprite.setFlipX(false);
    if (!visual.sprite.visible) visual.sprite.setVisible(true);
    if (visual.shadow.x !== 0) visual.shadow.setX(0);
    if (visual.shadow.scaleX !== 1 || visual.shadow.scaleY !== 1) visual.shadow.setScale(1);
  }

  private setWalkFrame(visual: GaitVisual, kind: ActorKind, walkDistance: number): void {
    const stride = WALK_STRIDE[kind];
    const frame = Math.floor(walkDistance / (stride / 8)) % 8;
    if (visual.sprite.anims.isPlaying || Number(visual.sprite.frame.name) !== frame) {
      visual.sprite.stop().setFrame(frame);
    }
  }

  private setArtFacing(visual: GaitVisual, right: boolean): void {
    const scaleX = right ? -1 : 1;
    if (visual.artRoot.scaleX !== scaleX || visual.artRoot.scaleY !== 1) visual.artRoot.setScale(scaleX, 1);
    if (visual.sprite.flipX) visual.sprite.setFlipX(false);
  }

  private isFacingRight(visual: GaitVisual): boolean {
    return visual.artRoot.scaleX < 0;
  }

  private updateCommandCursor(): void {
    if (!this.commandMode || !this.started || this.pausedByPlayer || this.ended) {
      this.commandCursor?.setVisible(false);
      this.lightningReticle?.setVisible(false);
      return;
    }
    const pointer = this.input.activePointer;
    const colors: Record<Exclude<CommandMode, null>, number> = {
      hero: COLORS.gold, lightning: COLORS.magic, reinforce: COLORS.jade, rally: COLORS.paleJade,
    };
    const radii: Record<Exclude<CommandMode, null>, number> = {
      hero: 34, lightning: LIGHTNING_RADIUS, reinforce: 46, rally: 38,
    };
    const color = colors[this.commandMode];
    const radius = radii[this.commandMode];
    this.commandCursor.setPosition(pointer.worldX, pointer.worldY).setRadius(radius).setDisplaySize(radius * 2, radius * 2)
      .setFillStyle(color, this.commandMode === "lightning" ? .14 : .06)
      .setStrokeStyle(this.commandMode === "lightning" ? 5 : 3, this.commandMode === "lightning" ? 0xd9e8ff : color, .92)
      .setVisible(true);
    this.lightningReticleLabel.setY(pointer.worldY < LIGHTNING_RADIUS + 85 ? LIGHTNING_RADIUS + 25 : -LIGHTNING_RADIUS - 25);
    this.lightningReticle.setPosition(pointer.worldX, pointer.worldY).setVisible(this.commandMode === "lightning");
  }

  private updateHud(): void {
    const waves = this.currentLevel.waves;
    this.livesText.setText(String(this.lives).padStart(2, "0"));
    this.goldText.setText(String(this.gold).padStart(3, "0"));
    this.waveText.setText(`${String(Math.max(0, this.currentWave + 1)).padStart(2, "0")} / ${waves.length}`);
    this.pauseButton.title.setText(this.pausedByPlayer ? "▶" : "Ⅱ");
    this.audioButton.title.setText(this.audio.isEnabled ? "♪" : "╳");
    this.audioButton.container.setAlpha(this.audio.isEnabled ? 1 : .55);
    this.speedButton.title.setText(`${this.speed}×`);

    if (this.ended) {
      this.stateText.setText(this.victory ? "雾潮已退" : "关门失守").setColor(this.victory ? "#fff0ce" : "#ffd2c5");
    } else if (this.pausedByPlayer) {
      this.stateText.setText("战局暂停").setColor("#fff0ce");
    } else if (!this.started) {
      this.stateText.setText(`${String(this.currentLevel.number).padStart(2, "0")} · ${this.currentLevel.name}`).setColor("#eff1d2");
    } else if (this.waveActive) {
      this.stateText.setText(waves[this.currentWave]?.title ?? "交战中").setColor("#fff0ce");
    } else {
      this.stateText.setText(`${this.currentLevel.name} · 整备`).setColor("#eff1d2");
    }

    if (this.waveReady && this.currentWave < waves.length - 1) {
      const next = this.currentWave + 2;
      this.waveButton.title.setText(this.currentWave < 0 ? "第一波" : `第 ${next} 波`);
      this.waveButton.detail.setText(this.currentWave < 0 ? "朱砂军令" : `提前 +${Math.max(2, Math.ceil(this.intermission) * 2)} 金`);
      this.waveButton.container.setAlpha(1);
    } else {
      this.waveButton.title.setText(this.currentWave >= waves.length - 1 ? "终阵" : "交战中");
      this.waveButton.detail.setText(this.waveActive ? `场上 ${this.enemies.filter((enemy) => enemy.active).length}` : "等待结算");
      this.waveButton.container.setAlpha(.48);
    }

    this.updateCooldownButton(this.lightningButton, this.lightningCooldown, LIGHTNING_COOLDOWN_SECONDS, "点击地图");
    this.updateCooldownButton(this.reinforceButton, this.reinforceCooldown, REINFORCE_COOLDOWN_SECONDS, "点击道路");
    if (!this.hero.active) {
      const remaining = Math.max(0, this.hero.respawnAt - this.gameTime);
      this.updateCooldownButton(this.heroButton, remaining, HERO_RESPAWN_SECONDS, "桥头横扫", "负伤");
    } else {
      this.updateCooldownButton(this.heroButton, this.heroSkillCooldown, HERO_SKILL_COOLDOWN_SECONDS, "桥头横扫");
    }

    this.setButtonSelected(this.lightningButton, this.commandMode === "lightning");
    this.setButtonSelected(this.reinforceButton, this.commandMode === "reinforce");
    this.setButtonSelected(this.moveHeroButton, this.commandMode === "hero");
  }

  private updateCooldownButton(
    button: ActionButton,
    cooldown: number,
    total: number,
    readyDetail: string,
    coolingLabel = "冷却",
  ): void {
    const remaining = Math.max(0, cooldown);
    const ready = remaining <= 0;
    const renderKey = ready ? `ready:${readyDetail}` : `${coolingLabel}:${Math.ceil(remaining * 10)}`;
    if (button.cooldownRenderKey === renderKey) return;
    button.cooldownRenderKey = renderKey;

    button.container.setAlpha(1);
    button.detail.setText(ready ? readyDetail : `${coolingLabel} · ${remaining.toFixed(1)}秒`);
    button.cooldownText?.setText(`${Math.ceil(remaining)}`).setVisible(!ready);

    const graphic = button.cooldownGraphic;
    if (!graphic) return;
    graphic.clear();
    if (ready) {
      graphic.setVisible(false);
      return;
    }

    const iconY = -15;
    const radius = 21;
    const progress = Phaser.Math.Clamp(1 - remaining / Math.max(.001, total), 0, 1);
    const startAngle = -Math.PI / 2;
    const endAngle = startAngle + Math.PI * 2 * progress;
    const barX = -button.width / 2 + 7;
    const barY = button.height / 2 - 4;
    const barWidth = button.width - 14;

    graphic.setVisible(true);
    graphic.fillStyle(UI_COLORS.void, .76).fillCircle(0, iconY, radius);
    graphic.lineStyle(2.5, UI_COLORS.parchmentShade, .55).strokeCircle(0, iconY, radius - 1.5);
    if (progress > .001) {
      graphic.lineStyle(3.5, button.color, .98);
      graphic.beginPath();
      graphic.arc(0, iconY, radius - 1.5, startAngle, endAngle, false);
      graphic.strokePath();
      graphic.fillStyle(UI_COLORS.parchmentLight, .96).fillCircle(
        Math.cos(endAngle) * (radius - 1.5),
        iconY + Math.sin(endAngle) * (radius - 1.5),
        1.8,
      );
    }
    graphic.fillStyle(UI_COLORS.void, .64).fillRect(barX, barY, barWidth, 2);
    graphic.fillStyle(button.color, .98).fillRect(barX, barY, barWidth * progress, 2);
  }

  private setTutorial(message: string): void {
    this.tutorialText.setText(message);
    this.tutorialContainer.setVisible(true).setAlpha(0).setY(this.tutorialRestY + 8);
    this.tweens.killTweensOf(this.tutorialContainer);
    this.tweens.add({
      targets: this.tutorialContainer, alpha: 1, y: this.tutorialRestY, duration: 180, ease: "Sine.out",
      onComplete: () => {
        this.tweens.add({ targets: this.tutorialContainer, alpha: .18, delay: 4000, duration: 650 });
      },
    });
  }

  private showBanner(kicker: string, title: string, hint: string): void {
    const panel = this.add.graphics();
    this.drawChamferedPlate(panel, -231, -41, 472, 92, 13, UI_COLORS.void, .42, UI_COLORS.void, 0, 0);
    this.drawChamferedPlate(panel, -236, -47, 472, 92, 13, UI_COLORS.parchmentLight, .99, UI_COLORS.cedar, .96, 2);
    this.drawChamferedPlate(panel, -229, -40, 458, 78, 8, UI_COLORS.parchment, .22, UI_COLORS.brass, .36, 1);
    panel.fillStyle(UI_COLORS.jade, .9);
    panel.fillTriangle(-236, -34, -198, -47, -236, 4);
    panel.lineStyle(1, UI_COLORS.cedar, .28);
    panel.lineBetween(-146, 2, 208, 2);
    const seal = this.add.rectangle(-188, -1, 58, 58, UI_COLORS.cinnabar, 1)
      .setStrokeStyle(2, UI_COLORS.brassBright, .9).setAngle(-3);
    const kickerText = this.add.text(-188, -2, kicker.replace("第 ", "").replace(" 波", ""), {
      fontFamily: DISPLAY_FONT, fontSize: "28px", color: "#fff0cf",
    }).setOrigin(.5).setAngle(-3);
    const titleText = this.add.text(-142, -36, title, {
      fontFamily: DISPLAY_FONT, fontSize: "26px", color: "#2b382f",
    });
    const hintText = this.add.text(-142, 10, hint, {
      fontFamily: UI_FONT, fontSize: "12px", color: "#586151", fontStyle: "600",
    });
    const container = this.add.container(640, 126, [panel, seal, kickerText, titleText, hintText])
      .setDepth(8500).setAlpha(0).setScale(.96).setY(114);
    this.tweens.add({
      targets: container, alpha: 1, scale: 1, y: 126, duration: 200, hold: 1850, yoyo: true, ease: "Sine.out",
      onComplete: () => container.destroy(true),
    });
  }

  private togglePause(): void {
    if (!this.started || this.ended) return;
    this.pausedByPlayer = !this.pausedByPlayer;
    this.audio.setPaused(this.pausedByPlayer);
    for (const enemy of this.enemies) {
      if (!enemy.sprite.visible) continue;
      if (this.pausedByPlayer) enemy.sprite.anims.pause();
      else enemy.sprite.anims.resume();
    }
    for (const unit of this.units) {
      if (!unit.sprite.visible) continue;
      if (this.pausedByPlayer) unit.sprite.anims.pause();
      else unit.sprite.anims.resume();
    }
    for (const tower of this.towers) {
      if (!tower.artSprite?.visible) continue;
      if (this.pausedByPlayer) tower.artSprite.anims.pause();
      else tower.artSprite.anims.resume();
    }
    for (const sprite of this.deathSpritePool) {
      if (!sprite.visible) continue;
      if (this.pausedByPlayer) sprite.anims.pause();
      else sprite.anims.resume();
    }
    this.closeMenu();
    this.clearCommand();
    this.setTutorial(this.pausedByPlayer ? "战局暂停，点击继续或按 ESC 恢复" : "战局继续");
  }

  private toggleSpeed(): void {
    this.setSpeed(this.speed === 1 ? 2 : 1);
  }

  private toggleAudio(): void {
    const enabled = this.audio.toggle();
    if (enabled) window.setTimeout(() => this.audio.play("ui"), 80);
    this.setTutorial(enabled ? "背景音乐、战斗音效与军令语音已开启" : "声音已关闭，再次点击可恢复");
    this.updateHud();
  }

  private setSpeed(speed: 1 | 2): void {
    if (!this.started || this.ended) return;
    this.speed = speed;
    for (const tower of this.towers) if (tower.artSprite) tower.artSprite.anims.timeScale = speed;
    for (const sprite of this.deathSpritePool) sprite.anims.timeScale = speed;
  }

  private finish(victory: boolean): void {
    if (this.ended) return;
    this.ended = true;
    this.victory = victory;
    this.waveActive = false;
    this.waveReady = false;
    this.clearCommand();
    this.closeMenu();
    this.audio.setPaused(false);
    this.audio.playVoice(victory ? "victory" : "defeat");
    const startingLives = this.currentLevel.difficulty.startingLives;
    const stars = victory
      ? (this.lives >= Math.ceil(startingLives * .75) ? 3 : this.lives >= Math.ceil(startingLives * .4) ? 2 : 1)
      : 0;
    const progress = this.readCampaignProgress();
    const previousBest = progress.bestStars[this.currentLevel.id] ?? 0;
    if (stars > previousBest) progress.bestStars[this.currentLevel.id] = stars;
    if (victory) progress.unlockedLevel = Math.min(LEVELS.length - 1, Math.max(progress.unlockedLevel, this.selectedLevelIndex + 1));
    this.saveCampaignProgress(progress);

    const shade = this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, UI_COLORS.void, .64)
      .setInteractive().setDepth(9000);
    const accent = victory ? UI_COLORS.brass : UI_COLORS.cinnabar;
    const panel = this.add.graphics().setDepth(9001);
    this.drawChamferedPlate(panel, 329, 164, 632, 402, 21, UI_COLORS.void, .48, UI_COLORS.void, 0, 0);
    this.drawChamferedPlate(panel, 322, 156, 632, 402, 21, UI_COLORS.parchmentLight, 1, UI_COLORS.cedar, .98, 3);
    this.drawChamferedPlate(panel, 332, 166, 612, 382, 14, UI_COLORS.parchment, .28, UI_COLORS.brass, .45, 1);
    panel.fillStyle(victory ? UI_COLORS.jade : UI_COLORS.cinnabar, .94);
    panel.fillPoints([
      new Phaser.Math.Vector2(322, 177), new Phaser.Math.Vector2(343, 156),
      new Phaser.Math.Vector2(954, 156), new Phaser.Math.Vector2(934, 279),
      new Phaser.Math.Vector2(342, 279), new Phaser.Math.Vector2(322, 255),
    ], true);
    panel.fillStyle(accent, .95);
    panel.fillTriangle(322, 177, 382, 156, 322, 237);
    panel.lineStyle(1, UI_COLORS.cedar, .34);
    panel.lineBetween(365, 316, 912, 316);
    panel.lineBetween(365, 435, 912, 435);
    panel.fillStyle(UI_COLORS.brass, .82);
    for (const [x, y] of [[343, 177], [933, 177], [343, 537], [933, 537]] as const) panel.fillRect(x - 2, y - 2, 4, 4);

    const eyebrow = this.add.text(640, 180, victory ? `${this.currentLevel.englishName}  ·  PASS SECURED` : `${this.currentLevel.englishName}  ·  LINE BROKEN`, {
      fontFamily: UI_FONT, fontSize: "10px", color: "#e9dcb6", fontStyle: "700", letterSpacing: 2,
      resolution: UI_TEXT_RESOLUTION,
    }).setOrigin(.5).setDepth(9002);
    const title = this.add.text(640, 204, victory ? `${this.currentLevel.name}守住` : `${this.currentLevel.name}失守`, {
      fontFamily: DISPLAY_FONT, fontSize: "46px", color: "#fff0ce", resolution: UI_TEXT_RESOLUTION,
    }).setOrigin(.5).setDepth(9002);
    const starText = victory ? `${"◆".repeat(stars)}${"◇".repeat(3 - stars)}` : "◇◇◇";
    const starsLabel = this.add.text(640, 290, starText, {
      fontFamily: UI_FONT, fontSize: "28px", color: "#aa792f", fontStyle: "700", letterSpacing: 9,
      resolution: UI_TEXT_RESOLUTION,
    }).setOrigin(.5).setDepth(9002);
    const metricStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: UI_FONT, fontSize: "14px", color: "#4f594d", fontStyle: "600", align: "center", fixedWidth: 150,
      resolution: UI_TEXT_RESOLUTION,
    };
    const heroArt = this.add.sprite(416, 380, "hero-atlas", victory ? 8 : 14)
      .setScale(.68 / ART_ATLAS_SCALE).setFlipX(true).setDepth(9002);
    const livesMetric = this.add.text(532, 347, `守备\n${String(this.lives).padStart(2, "0")}`, metricStyle)
      .setOrigin(.5, 0).setDepth(9002).setLineSpacing(7);
    const killsMetric = this.add.text(682, 347, `击退\n${String(this.kills).padStart(3, "0")}`, metricStyle)
      .setOrigin(.5, 0).setDepth(9002).setLineSpacing(7);
    const bestMetric = this.add.text(832, 347, `最高评价\n${Math.max(previousBest, stars)} 星`, metricStyle)
      .setOrigin(.5, 0).setDepth(9002).setLineSpacing(7);
    const restart = this.createButton(640, 484, 218, 62, "重新布防", "再试一次", accent, () => {
      this.scene.restart({ levelIndex: this.selectedLevelIndex });
    }, 9003, "primary");
    void shade; void panel; void eyebrow; void title; void starsLabel; void heroArt;
    void livesMetric; void killsMetric; void bestMetric; void restart;

    const nextIndex = this.selectedLevelIndex + 1;
    if (victory && nextIndex < LEVELS.length) {
      this.createButton(848, 484, 172, 62, "下一关", LEVELS[nextIndex].name, LEVELS[nextIndex].theme.accent, () => {
        this.scene.restart({ levelIndex: nextIndex });
      }, 9003, "primary");
    }
  }
}
