import { chromium } from "playwright-core";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createServer } from "vite";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outputDirectory = path.join(root, "tmp");
await mkdir(outputDirectory, { recursive: true });

const localServer = process.env.MISTPINE_URL ? undefined : await createServer({
  root,
  logLevel: "error",
  server: { host: "127.0.0.1", port: 4178, strictPort: true },
});
if (localServer) await localServer.listen();
const gameUrl = process.env.MISTPINE_URL ?? "http://127.0.0.1:4178/";

const browser = await chromium.launch({
  headless: true,
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  args: ["--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
});

const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on("console", (message) => {
  if (message.type() === "error") errors.push(`console: ${message.text()}`);
});
page.on("pageerror", (error) => errors.push(`page: ${error.message}`));

await page.goto(gameUrl, { waitUntil: "networkidle" });
await page.waitForSelector("canvas");

const gameTapOn = async (targetPage, x, y) => {
  const box = await targetPage.locator("canvas").boundingBox();
  if (!box) throw new Error("Canvas has no bounding box");
  await targetPage.mouse.click(box.x + x / 1280 * box.width, box.y + y / 720 * box.height);
  await targetPage.waitForTimeout(120);
};
const gameTap = (x, y) => gameTapOn(page, x, y);

await gameTap(640, 510); // enter
await gameTap(925, 145); // open a northern build site
await page.screenshot({ path: path.join(outputDirectory, "build-menu.png") });
await gameTap(751, 271); // build crossbow
await gameTap(842, 558); // open a southern build site on dry ground
await gameTap(662, 466); // build crossbow from the upward menu
await gameTap(1170, 652); // call wave one
await page.waitForTimeout(2400);
await page.screenshot({ path: path.join(outputDirectory, "desktop-wave.png") });
const artSnapshot = await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  const enemyKinds = ["raider", "runner", "shield", "shaman", "wing", "brute"];
  const towerKinds = ["crossbow", "rune", "bombard", "barracks"];
  const textures = [
    "mistpine-terrain",
    ...enemyKinds.map((kind) => `${kind}-atlas`),
    ...towerKinds.map((kind) => `${kind}-atlas`),
    "hero-atlas",
    "soldier-atlas",
  ];
  const animations = [
    ...enemyKinds.flatMap((kind) => [`${kind}-walk`, `${kind}-attack`, `${kind}-fall`]),
    ...["crossbow", "rune", "bombard"].flatMap((kind) => [`${kind}-fire-1`, `${kind}-fire-2`]),
    ...["hero", "soldier"].flatMap((kind) => [`${kind}-walk`, `${kind}-attack`, `${kind}-fall`]),
  ];
  return {
    textures: textures.every((key) => scene?.textures.exists(key)),
    animations: animations.every((key) => scene?.anims.exists(key)),
    animatedRaiders: scene?.enemies?.filter((enemy) => enemy.active && enemy.kind === "raider" && enemy.sprite.visible).length ?? 0,
    artTowers: scene?.towers?.filter((tower) => tower.kind === "crossbow" && tower.artSprite?.visible).length ?? 0,
    audioRunning: scene?.audio?.context?.state === "running",
    uiFont: document.fonts.check('700 18px "Mistpine UI"', "守备军资波次"),
    displayFont: document.fonts.check('400 42px "Mistpine Display"', "雾松关军令"),
    enemyDirections: scene?.enemies?.filter((enemy) => enemy.active).every((enemy) => {
      const deltaX = enemy.x - enemy.previousX;
      return Math.abs(deltaX) < .01 || (enemy.artRoot.scaleX < 0) === (deltaX > 0);
    }) ?? false,
    cleanMirroring: scene?.enemies?.filter((enemy) => enemy.active).every((enemy) => (
      !enemy.sprite.flipX
    )) ?? false,
    towerDirections: scene?.towers?.filter((tower) => tower.target?.active).every((tower) => (
      tower.kind === "rune" || tower.artSprite?.flipX === (tower.target.x > tower.site.x)
    )) ?? false,
    sharedDepthSort: (
      scene?.enemies?.filter((enemy) => enemy.active).every((enemy) => Math.abs(enemy.display.depth - (2000 + enemy.display.y)) < .01)
      && scene?.units?.filter((unit) => unit.active).every((unit) => Math.abs(unit.display.depth - (2000 + unit.display.y)) < .01)
      && scene?.towers?.every((tower) => Math.abs(tower.display.depth - (2000 + tower.site.y + .1)) < .01)
    ) ?? false,
  };
});
if (!artSnapshot.textures || !artSnapshot.animations || artSnapshot.animatedRaiders < 1 || artSnapshot.artTowers < 2
  || !artSnapshot.audioRunning || !artSnapshot.uiFont || !artSnapshot.displayFont
  || !artSnapshot.enemyDirections || !artSnapshot.cleanMirroring || !artSnapshot.towerDirections || !artSnapshot.sharedDepthSort) {
  errors.push(`art pipeline failed: ${JSON.stringify(artSnapshot)}`);
}
const towerRangeSnapshot = await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  const tower = scene?.towers?.find((candidate) => candidate.kind === "crossbow");
  if (!scene || !tower) return undefined;
  for (const enemy of scene.enemies) {
    enemy.active = false;
    enemy.display.setVisible(false);
  }
  const before = scene.towerRange(tower);
  scene.gold += scene.upgradeCost(tower);
  scene.upgradeTower(tower);
  const after = scene.towerRange(tower);
  const probe = scene.spawnEnemy("raider", "north");
  probe.x = tower.site.x + before + 12;
  probe.y = tower.site.y;
  probe.previousX = probe.x;
  probe.previousY = probe.y;
  tower.target = undefined;
  tower.scanTimer = 0;
  tower.reload = 99;
  scene.updateTower(tower, 1 / 30);
  const acquiredBeyondBaseRange = tower.target === probe;
  probe.active = false;
  probe.display.setVisible(false);
  return {
    before,
    after,
    ratio: after / before,
    acquiredBeyondBaseRange,
    comparisonRing: scene.children.list.some((child) => child?.name === "tower-upgrade-range"),
  };
});
await page.waitForTimeout(80);
await page.screenshot({ path: path.join(outputDirectory, "tower-upgrade-range.png") });
if (!towerRangeSnapshot || Math.abs(towerRangeSnapshot.ratio - 1.25) > .001
  || !towerRangeSnapshot.acquiredBeyondBaseRange || !towerRangeSnapshot.comparisonRing) {
  errors.push(`tower range upgrade failed: ${JSON.stringify(towerRangeSnapshot)}`);
}
const gaitContactA = await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  const hero = scene?.hero;
  if (!scene || !hero) return undefined;
  scene.pausedByPlayer = true;
  hero.x = 510;
  hero.y = 382;
  hero.previousX = hero.x;
  hero.previousY = hero.y;
  hero.isWalking = true;
  hero.animationLockUntil = 0;
  scene.setArtFacing(hero, false);
  hero.display.setScale(2);
  hero.sprite.play("hero-walk", true).stop().setFrame(0);
  scene.renderEntities(1);
  return {
    frame: Number(hero.sprite.frame.name),
    texture: hero.sprite.texture.key,
    childCount: hero.artRoot.list.length,
    walking: hero.isWalking,
    facingRight: hero.artRoot.scaleX < 0,
    spriteFlipX: hero.sprite.flipX,
  };
});
await page.screenshot({ path: path.join(outputDirectory, "gait-contact-a.png"), clip: { x: 370, y: 215, width: 280, height: 300 } });
const gaitPassingA = await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  const hero = scene?.hero;
  if (!scene || !hero) return undefined;
  hero.sprite.setFrame(2);
  scene.renderEntities(1);
  return {
    frame: Number(hero.sprite.frame.name),
    texture: hero.sprite.texture.key,
    childCount: hero.artRoot.list.length,
  };
});
await page.screenshot({ path: path.join(outputDirectory, "gait-passing-a.png"), clip: { x: 370, y: 215, width: 280, height: 300 } });
const gaitContactB = await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  const hero = scene?.hero;
  if (!scene || !hero) return undefined;
  hero.sprite.setFrame(4);
  scene.renderEntities(1);
  return {
    frame: Number(hero.sprite.frame.name),
    texture: hero.sprite.texture.key,
    childCount: hero.artRoot.list.length,
  };
});
await page.screenshot({ path: path.join(outputDirectory, "gait-contact-b.png"), clip: { x: 370, y: 215, width: 280, height: 300 } });
const gaitPassingRight = await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  const hero = scene?.hero;
  if (!scene || !hero) return undefined;
  scene.setArtFacing(hero, true);
  hero.sprite.setFrame(6);
  scene.renderEntities(1);
  return {
    facingRight: hero.artRoot.scaleX < 0,
    spriteFlipX: hero.sprite.flipX,
    frame: Number(hero.sprite.frame.name),
    texture: hero.sprite.texture.key,
    childCount: hero.artRoot.list.length,
  };
});
await page.screenshot({ path: path.join(outputDirectory, "gait-passing-right.png"), clip: { x: 370, y: 215, width: 280, height: 300 } });
if (!gaitContactA || !gaitPassingA || !gaitContactB || !gaitPassingRight
  || gaitContactA.frame !== 0 || gaitPassingA.frame !== 2 || gaitContactB.frame !== 4
  || gaitPassingRight.frame !== 6 || gaitContactA.childCount !== 1
  || gaitPassingA.childCount !== 1 || gaitContactB.childCount !== 1 || gaitPassingRight.childCount !== 1
  || !gaitPassingRight.facingRight || gaitPassingRight.spriteFlipX
  || [gaitContactA, gaitPassingA, gaitContactB, gaitPassingRight].some((entry) => entry.texture !== "hero-atlas")) {
  errors.push(`native gait failed: ${JSON.stringify({ gaitContactA, gaitPassingA, gaitContactB, gaitPassingRight })}`);
}
const gaitTravel = await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  const hero = scene?.hero;
  if (!scene || !hero) return undefined;
  for (const enemy of scene.enemies) {
    enemy.active = false;
    enemy.display.setVisible(false);
  }
  hero.x = 500; hero.y = 382; hero.previousX = 500; hero.previousY = 382;
  hero.destinationX = 640; hero.destinationY = 382;
  hero.target = undefined; hero.walkDistance = 0; hero.animationLockUntil = 0;
  hero.sprite.stop().setFrame(0);
  const step = 58 / 8 / hero.speed;
  scene.updateUnit(hero, step);
  const firstFrame = Number(hero.sprite.frame.name);
  scene.updateUnit(hero, step);
  const secondFrame = Number(hero.sprite.frame.name);
  return { firstFrame, secondFrame, firstY: hero.sprite.y, childCount: hero.artRoot.list.length };
});
if (!gaitTravel || gaitTravel.firstFrame !== 1 || gaitTravel.secondFrame !== 2 || gaitTravel.childCount !== 1) {
  errors.push(`distance-driven gait failed: ${JSON.stringify(gaitTravel)}`);
}
const bossAttackSnapshot = await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  const hero = scene?.hero;
  if (!scene || !hero) return undefined;
  const brute = scene.spawnEnemy("brute", "north");
  brute.x = hero.x + 30; brute.y = hero.y; brute.previousX = brute.x; brute.previousY = brute.y;
  brute.blockedBy = hero; brute.attackTimer = 0; brute.animationLockUntil = 0;
  scene.updateEnemy(brute, 1 / 30);
  const first = { key: brute.sprite.anims.currentAnim?.key, playing: brute.sprite.anims.isPlaying, frame: Number(brute.sprite.frame.name) };
  // Simulate the walk controller interrupting the attack, then intercept the
  // same boss again. The second contact must restart the same animation key.
  brute.sprite.stop().setFrame(2);
  brute.attackTimer = 0;
  scene.updateEnemy(brute, 1 / 30);
  const second = { key: brute.sprite.anims.currentAnim?.key, playing: brute.sprite.anims.isPlaying, frame: Number(brute.sprite.frame.name) };
  brute.active = false;
  brute.display.setVisible(false);
  return { first, second };
});
if (!bossAttackSnapshot
  || bossAttackSnapshot.first.key !== "brute-attack" || !bossAttackSnapshot.first.playing
  || bossAttackSnapshot.second.key !== "brute-attack" || !bossAttackSnapshot.second.playing
  || bossAttackSnapshot.second.frame < 8 || bossAttackSnapshot.second.frame > 11) {
  errors.push(`boss attack animation failed: ${JSON.stringify(bossAttackSnapshot)}`);
}
const gaitLineup = await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  if (!scene) return undefined;
  for (const enemy of scene.enemies) {
    enemy.active = false;
    enemy.display.setVisible(false);
  }
  const entries = [];
  const hero = scene.hero;
  hero.x = 150; hero.y = 410; hero.previousX = 150; hero.previousY = 410;
  hero.isWalking = true; hero.display.setScale(1.55); hero.sprite.play("hero-walk", true).stop().setFrame(2);
  scene.setArtFacing(hero, false);
  entries.push(["hero", hero, 58]);
  const soldier = scene.createUnit({ x: 315, y: 410, hero: false });
  soldier.isWalking = true; soldier.display.setScale(1.55); soldier.sprite.play("soldier-walk", true).stop().setFrame(2);
  scene.setArtFacing(soldier, false);
  entries.push(["soldier", soldier, 52]);
  const specs = [["raider", 485, 50], ["shield", 655, 48], ["shaman", 825, 50], ["brute", 1035, 62]];
  for (const [kind, x, stride] of specs) {
    const enemy = scene.spawnEnemy(kind, "north");
    enemy.x = x; enemy.y = 410; enemy.previousX = x; enemy.previousY = 410;
    enemy.isWalking = true; enemy.animationLockUntil = 0; enemy.sprite.play(`${kind}-walk`, true).stop().setFrame(2);
    enemy.display.setScale(kind === "brute" ? 1.25 : 1.5);
    scene.setArtFacing(enemy, false);
    entries.push([kind, enemy, stride]);
  }
  scene.renderEntities(1);
  window.__MISTPINE_GAIT_LINEUP__ = entries;
  return entries.map(([kind, actor]) => ({
    kind,
    frame: Number(actor.sprite.frame.name),
    nativeTexture: actor.sprite.texture.key === `${kind === "hero" || kind === "soldier" ? kind : kind}-atlas`,
    childCount: actor.artRoot.list.length,
  }));
});
await page.screenshot({ path: path.join(outputDirectory, "gait-lineup-a.png"), clip: { x: 0, y: 220, width: 1280, height: 330 } });
const gaitLineupReturn = await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  for (const [, actor, stride] of window.__MISTPINE_GAIT_LINEUP__ ?? []) {
    actor.sprite.setFrame(6);
    scene?.setArtFacing(actor, true);
  }
  scene?.renderEntities(1);
  return (window.__MISTPINE_GAIT_LINEUP__ ?? []).map(([kind, actor]) => ({
    kind,
    frame: Number(actor.sprite.frame.name),
    facingRight: actor.artRoot.scaleX < 0,
    spriteFlipX: actor.sprite.flipX,
    childCount: actor.artRoot.list.length,
  }));
});
await page.screenshot({ path: path.join(outputDirectory, "gait-lineup-right.png"), clip: { x: 0, y: 220, width: 1280, height: 330 } });
if (!gaitLineup || gaitLineup.length !== 6 || gaitLineup.some((entry) => (
  entry.frame !== 2 || !entry.nativeTexture || entry.childCount !== 1
)) || gaitLineupReturn.some((entry) => (
  entry.frame !== 6 || entry.facingRight !== true || entry.spriteFlipX || entry.childCount !== 1
))) {
  errors.push(`native gait lineup failed: ${JSON.stringify({ gaitLineup, gaitLineupReturn })}`);
}
const gaitCycle = await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  if (!scene) return undefined;
  for (const [, actor] of window.__MISTPINE_GAIT_LINEUP__ ?? []) actor.display.setVisible(false);
  const groups = [];
  for (const [kind, y, stride, facingRight] of [["hero", 320, 58, true], ["soldier", 510, 52, true]]) {
    const actors = [];
    for (let phaseIndex = 0; phaseIndex < 8; phaseIndex += 1) {
      const actor = scene.createUnit({ x: 110 + phaseIndex * 152, y, hero: kind === "hero" });
      actor.previousX = actor.x;
      actor.previousY = actor.y;
      actor.isWalking = true;
      actor.animationLockUntil = 0;
      actor.display.setScale(1.22);
      scene.setArtFacing(actor, facingRight);
      actor.sprite.play(`${kind}-walk`, true).stop().setFrame(phaseIndex);
      actors.push(actor);
    }
    groups.push({ kind, facingRight, actors });
  }
  scene.renderEntities(1);
  window.__MISTPINE_GAIT_CYCLE__ = groups;
  return groups.map((group) => ({
    kind: group.kind,
    facingRight: group.actors.every((actor) => (actor.artRoot.scaleX < 0) === group.facingRight),
    frames: group.actors.map((actor) => Number(actor.sprite.frame.name)),
    nativeFrames: group.actors.every((actor) => actor.sprite.texture.key === `${group.kind}-atlas`),
    singleSpriteRoot: group.actors.every((actor) => actor.artRoot.list.length === 1),
  }));
});
await page.screenshot({ path: path.join(outputDirectory, "gait-cycle-8-poses.png"), clip: { x: 0, y: 170, width: 1280, height: 470 } });
if (!gaitCycle || gaitCycle.length !== 2 || gaitCycle.some((entry) => (
  !entry.facingRight || !entry.nativeFrames || !entry.singleSpriteRoot
  || entry.frames.join(",") !== "0,1,2,3,4,5,6,7"
))) {
  errors.push(`native eight-pose gait failed: ${JSON.stringify(gaitCycle)}`);
}
await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  for (const group of window.__MISTPINE_GAIT_CYCLE__ ?? []) {
    for (const actor of group.actors) actor.display.setVisible(false);
  }
  if (scene) scene.pausedByPlayer = false;
});
await page.evaluate(() => window.__MISTPINE_GAME__?.scene.getScene("mistpine").finish(true));
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(outputDirectory, "victory-panel.png") });
const campaignUnlock = await page.evaluate(() => {
  const progress = JSON.parse(localStorage.getItem("mistpine-defense-campaign-v2") ?? "{}");
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  return {
    unlockedLevel: progress.unlockedLevel,
    firstStageStars: progress.bestStars?.["mistpine-pass"],
    nextStageButton: scene?.children?.list?.some((child) => (
      child?.text === "下一关" || child?.list?.some?.((nested) => nested?.text === "下一关")
    )) ?? false,
  };
});
if (campaignUnlock.unlockedLevel < 1 || campaignUnlock.firstStageStars < 1 || !campaignUnlock.nextStageButton) {
  errors.push(`campaign unlock failed: ${JSON.stringify(campaignUnlock)}`);
}
await gameTap(640, 460); // restart from victory summary
await page.waitForTimeout(500);
await gameTap(640, 510);
await gameTap(925, 145);
await gameTap(867, 271); // rune tower
await gameTap(842, 558);
await gameTap(902, 466); // bombard tower
await gameTap(557, 515);
await gameTap(737, 423); // barracks and two blocking soldiers
await page.waitForFunction(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  const barracks = scene?.towers?.find((tower) => tower.kind === "barracks");
  return barracks?.soldiers?.length === 2 && barracks.soldiers.every((soldier) => (
    Math.hypot(soldier.x - soldier.destinationX, soldier.y - soldier.destinationY) < 2.1
    && !soldier.sprite.anims.isPlaying
    && Number(soldier.sprite.frame.name) === 0
  ));
}, undefined, { timeout: 5000 });
const idleBarracksSnapshot = await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  const barracks = scene?.towers?.find((tower) => tower.kind === "barracks");
  return {
    buildingStatic: Boolean(barracks && !barracks.artSprite?.anims.isPlaying && Number(barracks.artSprite?.frame.name) === 0),
    soldiersSettled: barracks?.soldiers?.length === 2 && barracks.soldiers.every((soldier) => (
      Math.hypot(soldier.x - soldier.destinationX, soldier.y - soldier.destinationY) < 2.1
      && !soldier.sprite.anims.isPlaying
      && Number(soldier.sprite.frame.name) === 0
    )),
    grounded: scene?.towers?.every((tower) => (
      tower.display.getByName("foundation")?.visible
      && tower.display.getByName("ground-lip")?.visible
      && !tower.site.siteShadow.visible
      && !tower.site.marker.visible
      && !tower.site.inner.visible
    )) ?? false,
  };
});
if (!idleBarracksSnapshot.buildingStatic || !idleBarracksSnapshot.soldiersSettled || !idleBarracksSnapshot.grounded) {
  errors.push(`idle/grounding regression: ${JSON.stringify(idleBarracksSnapshot)}`);
}
const barracksUpgradeSnapshot = await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  const barracks = scene?.towers?.find((tower) => tower.kind === "barracks");
  if (!scene || !barracks) return undefined;
  barracks.soldiers.forEach((soldier, index) => {
    soldier.health = 18 + index * 11;
  });
  scene.gold += scene.upgradeCost(barracks);
  scene.upgradeTower(barracks);
  return {
    level: barracks.level,
    soldiers: barracks.soldiers.map((soldier) => ({ health: soldier.health, maxHealth: soldier.maxHealth })),
  };
});
if (!barracksUpgradeSnapshot || barracksUpgradeSnapshot.level !== 2
  || barracksUpgradeSnapshot.soldiers.length !== 2
  || barracksUpgradeSnapshot.soldiers.some((soldier) => soldier.health !== 145 || soldier.maxHealth !== 145)) {
  errors.push(`barracks upgrade healing failed: ${JSON.stringify(barracksUpgradeSnapshot)}`);
}
const muzzleSnapshot = await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  if (!scene) return undefined;
  const target = scene.spawnEnemy("raider", "north");
  const result = scene.towers.filter((tower) => tower.kind === "crossbow" || tower.kind === "bombard").map((tower) => {
    target.x = tower.site.x - 100; target.y = tower.site.y;
    const left = scene.towerMuzzlePosition(tower, target);
    target.x = tower.site.x + 100;
    const right = scene.towerMuzzlePosition(tower, target);
    return {
      kind: tower.kind,
      leftOffset: left.x - tower.site.x,
      rightOffset: right.x - tower.site.x,
      yOffset: left.y - tower.site.y,
    };
  });
  target.active = false; target.display.setVisible(false);
  return result;
});
if (!muzzleSnapshot || muzzleSnapshot.some((entry) => (
  Math.abs(entry.leftOffset) < 10 || Math.abs(entry.rightOffset) < 10
  || Math.sign(entry.leftOffset) === Math.sign(entry.rightOffset)
  || entry.yOffset > -35
))) {
  errors.push(`muzzle alignment regression: ${JSON.stringify(muzzleSnapshot)}`);
}
await gameTap(1170, 652);
await page.waitForTimeout(1400);
await gameTap(150, 330);
await gameTap(300, 390); // move hero
await gameTap(150, 674);
await gameTap(520, 418); // reinforcements on the road
await gameTap(54, 674);
const canvasBox = await page.locator("canvas").boundingBox();
if (!canvasBox) throw new Error("Canvas has no bounding box for lightning reticle");
await page.mouse.move(canvasBox.x + 1100 / 1280 * canvasBox.width, canvasBox.y + 200 / 720 * canvasBox.height);
await page.waitForTimeout(180);
const lightningAimSnapshot = await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  return {
    commandMode: scene?.commandMode,
    cursorRadius: scene?.commandCursor?.radius,
    cursorFillAlpha: scene?.commandCursor?.fillAlpha,
    reticleVisible: scene?.lightningReticle?.visible,
    reticleChildren: scene?.lightningReticle?.list?.length,
    labelY: scene?.lightningReticleLabel?.y,
  };
});
await page.screenshot({ path: path.join(outputDirectory, "lightning-reticle.png") });
if (lightningAimSnapshot.commandMode !== "lightning" || lightningAimSnapshot.cursorRadius !== 126
  || lightningAimSnapshot.cursorFillAlpha < .1 || !lightningAimSnapshot.reticleVisible
  || lightningAimSnapshot.reticleChildren < 4 || lightningAimSnapshot.labelY < 0) {
  errors.push(`lightning targeting failed: ${JSON.stringify(lightningAimSnapshot)}`);
}
await gameTap(1100, 200); // lightning on the active wave
const lightningImpactSnapshot = await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  const area = scene?.children?.list?.find((child) => child?.name === "lightning-impact-area");
  return {
    areaVisible: Boolean(area?.visible && area?.radius === 126),
    areaStroke: area?.lineWidth,
    boltsVisible: scene?.children?.list?.some((child) => child?.name === "lightning-bolts" && child.visible),
    commandCleared: scene?.commandMode === null && !scene?.lightningReticle?.visible,
  };
});
await page.screenshot({ path: path.join(outputDirectory, "lightning-impact.png") });
if (!lightningImpactSnapshot.areaVisible || lightningImpactSnapshot.areaStroke < 5
  || !lightningImpactSnapshot.boltsVisible || !lightningImpactSnapshot.commandCleared) {
  errors.push(`lightning impact failed: ${JSON.stringify(lightningImpactSnapshot)}`);
}
const cooldownUiSnapshot = await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  if (!scene) return undefined;
  scene.updateHud();
  const inspect = (button) => ({
    detail: button.detail.text,
    countdown: button.cooldownText?.text,
    countdownVisible: button.cooldownText?.visible,
    progressVisible: button.cooldownGraphic?.visible,
    alpha: button.container.alpha,
    detailBottom: button.detail.y + button.detail.displayHeight / 2,
    accentLineY: button.height / 2 - 4,
  });
  return {
    lightning: inspect(scene.lightningButton),
    reinforce: inspect(scene.reinforceButton),
    heroReady: inspect(scene.heroButton),
  };
});
await page.screenshot({ path: path.join(outputDirectory, "skill-cooldowns.png"), clip: { x: 0, y: 600, width: 420, height: 120 } });
if (!cooldownUiSnapshot
  || !cooldownUiSnapshot.lightning.detail.includes("冷却")
  || !/^[1-9]\d*$/.test(cooldownUiSnapshot.lightning.countdown ?? "")
  || !cooldownUiSnapshot.lightning.countdownVisible || !cooldownUiSnapshot.lightning.progressVisible
  || !cooldownUiSnapshot.reinforce.detail.includes("冷却")
  || !cooldownUiSnapshot.reinforce.countdownVisible || !cooldownUiSnapshot.reinforce.progressVisible
  || cooldownUiSnapshot.lightning.alpha < .99 || cooldownUiSnapshot.reinforce.alpha < .99
  || cooldownUiSnapshot.heroReady.countdownVisible || cooldownUiSnapshot.heroReady.progressVisible
  || [cooldownUiSnapshot.lightning, cooldownUiSnapshot.reinforce, cooldownUiSnapshot.heroReady]
    .some((button) => button.detailBottom >= button.accentLineY)) {
  errors.push(`skill cooldown UI failed: ${JSON.stringify(cooldownUiSnapshot)}`);
}
await page.waitForTimeout(1200);
await page.screenshot({ path: path.join(outputDirectory, "systems-smoke.png") });
const systemsSnapshot = await page.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  const towerKinds = new Set(scene?.towers?.map((tower) => tower.kind));
  const hero = scene?.units?.find((unit) => unit.isHero);
  const soldiers = scene?.units?.filter((unit) => !unit.isHero && unit.active) ?? [];
  return {
    allTowerKinds: ["rune", "bombard", "barracks"].every((kind) => towerKinds.has(kind)),
    towerArt: scene?.towers?.every((tower) => tower.artSprite?.visible && tower.artSprite.texture.key === `${tower.kind}-atlas`) ?? false,
    heroArt: Boolean(hero?.active && hero.sprite?.visible && hero.sprite.texture.key === "hero-atlas"),
    soldierArt: soldiers.length >= 2 && soldiers.every((unit) => unit.sprite?.visible && unit.sprite.texture.key === "soldier-atlas"),
  };
});
if (!systemsSnapshot.allTowerKinds || !systemsSnapshot.towerArt || !systemsSnapshot.heroArt || !systemsSnapshot.soldierArt) {
  errors.push(`full art integration failed: ${JSON.stringify(systemsSnapshot)}`);
}

const desktopLayouts = [
  { width: 1440, height: 900, name: "desktop-16x10" },
  { width: 1920, height: 900, name: "desktop-ultrawide" },
];
for (const layout of desktopLayouts) {
  const desktopPage = await browser.newPage({ viewport: { width: layout.width, height: layout.height }, deviceScaleFactor: 1 });
  desktopPage.on("pageerror", (error) => errors.push(`${layout.name}: ${error.message}`));
  await desktopPage.goto(gameUrl, { waitUntil: "networkidle" });
  await desktopPage.waitForSelector("canvas");
  const metrics = await desktopPage.evaluate(() => {
    const frame = document.querySelector(".game-frame")?.getBoundingClientRect();
    const canvas = document.querySelector("canvas")?.getBoundingClientRect();
    return frame && canvas ? {
      frame: { x: frame.x, y: frame.y, width: frame.width, height: frame.height },
      canvas: { x: canvas.x, y: canvas.y, width: canvas.width, height: canvas.height },
      portraitGuardRemoved: document.querySelector(".portrait-warning") === null,
    } : undefined;
  });
  const expectedWidth = Math.min(layout.width, layout.height * 16 / 9);
  const expectedHeight = Math.min(layout.height, layout.width * 9 / 16);
  if (!metrics
    || Math.abs(metrics.frame.width - expectedWidth) > 2
    || Math.abs(metrics.frame.height - expectedHeight) > 2
    || Math.abs(metrics.frame.x - (layout.width - expectedWidth) / 2) > 2
    || Math.abs(metrics.frame.y - (layout.height - expectedHeight) / 2) > 2
    || Math.abs(metrics.frame.width / metrics.frame.height - 16 / 9) > .005
    || metrics.canvas.width > metrics.frame.width + .1
    || metrics.canvas.height > metrics.frame.height + .1
    || !metrics.portraitGuardRemoved) {
    errors.push(`desktop layout failed (${layout.name}): ${JSON.stringify(metrics)}`);
  }
  await desktopPage.screenshot({ path: path.join(outputDirectory, `${layout.name}.png`) });
  await desktopPage.close();
}

// Every campaign map is rendered from its own route/build-site/theme config.
// Open each stage directly so regressions cannot hide behind progression locks.
const campaignPage = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
campaignPage.on("pageerror", (error) => errors.push(`campaign: ${error.message}`));
await campaignPage.goto(gameUrl, { waitUntil: "networkidle" });
await campaignPage.waitForSelector("canvas");
await campaignPage.waitForFunction(() => Boolean(window.__MISTPINE_GAME__?.scene.getScene("mistpine")?.hero));
const campaignSnapshots = [];
for (let levelIndex = 0; levelIndex < 4; levelIndex += 1) {
  await campaignPage.evaluate((index) => {
    window.__MISTPINE_GAME__?.scene.getScene("mistpine")?.scene.restart({ levelIndex: index });
  }, levelIndex);
  await campaignPage.waitForTimeout(150);
  await campaignPage.waitForFunction((index) => {
    const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
    return scene?.currentLevel?.number === index + 1 && scene?.hero?.x === scene?.currentLevel?.heroStart?.x;
  }, levelIndex);
  if (levelIndex === 0) {
    await campaignPage.screenshot({ path: path.join(outputDirectory, "campaign-selector.png") });
  }
  await gameTapOn(campaignPage, 640, 510);
  await campaignPage.waitForFunction(() => window.__MISTPINE_GAME__?.scene.getScene("mistpine")?.started === true);
  const snapshot = await campaignPage.evaluate(() => {
    const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
    if (!scene) return undefined;
    const probe = scene.spawnEnemy("raider", "north");
    const result = {
      id: scene.currentLevel.id,
      number: scene.currentLevel.number,
      waveCount: scene.currentLevel.waves.length,
      buildSiteCount: scene.currentLevel.buildSites.length,
      bridgeCount: scene.currentLevel.bridges.length,
      waterwayCount: scene.currentLevel.waterways.length,
      startingGold: scene.gold,
      startingLives: scene.lives,
      raiderHealth: probe.health,
      routeSignature: ["north", "south"].map((routeId) => (
        scene.currentLevel.routes[routeId].map((point) => `${point.x},${point.y}`).join("|")
      )).join("::"),
    };
    probe.active = false;
    probe.display.setVisible(false);
    return result;
  });
  campaignSnapshots.push(snapshot);
  await campaignPage.screenshot({ path: path.join(outputDirectory, `campaign-map-${levelIndex + 1}.png`) });
  const firstSite = await campaignPage.evaluate(() => {
    const site = window.__MISTPINE_GAME__?.scene.getScene("mistpine")?.currentLevel?.buildSites?.[0];
    return site ? { x: site.x, y: site.y } : undefined;
  });
  if (!firstSite) {
    errors.push(`campaign stage ${levelIndex + 1} has no interactive build site`);
  } else {
    await gameTapOn(campaignPage, firstSite.x, firstSite.y);
    const panelX = Math.max(270, Math.min(1010, firstSite.x));
    const panelY = Math.max(165, Math.min(580, firstSite.y + (firstSite.y < 360 ? 118 : -118)));
    await gameTapOn(campaignPage, panelX - 180, panelY + 26);
    await campaignPage.waitForFunction(() => window.__MISTPINE_GAME__?.scene.getScene("mistpine")?.towers?.length === 1);
  }
}
await campaignPage.close();
if (campaignSnapshots.some((snapshot, index) => (
  !snapshot || snapshot.number !== index + 1 || snapshot.waveCount < 10
  || snapshot.buildSiteCount < 11 || snapshot.bridgeCount < 1 || snapshot.waterwayCount < 1
))) {
  errors.push(`campaign map config failed: ${JSON.stringify(campaignSnapshots)}`);
}
if (new Set(campaignSnapshots.map((snapshot) => snapshot?.routeSignature)).size !== 4
  || campaignSnapshots.some((snapshot, index) => index > 0 && (
    (snapshot?.raiderHealth ?? 0) <= (campaignSnapshots[index - 1]?.raiderHealth ?? 0)
    || (snapshot?.startingGold ?? Infinity) >= (campaignSnapshots[index - 1]?.startingGold ?? -Infinity)
    || (snapshot?.startingLives ?? Infinity) >= (campaignSnapshots[index - 1]?.startingLives ?? -Infinity)
  ))) {
  errors.push(`campaign difficulty progression failed: ${JSON.stringify(campaignSnapshots)}`);
}

// The stress probe measures one real game tab. Close the functional combat
// tab so its RAF loop does not compete with the probe in headless CI.
await page.close();
const stress = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
stress.on("pageerror", (error) => errors.push(`stress: ${error.message}`));
await stress.goto(`${gameUrl}${gameUrl.includes("?") ? "&" : "?"}level=4`, { waitUntil: "networkidle" });
await stress.waitForSelector("canvas");
await stress.waitForFunction(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  return scene?.currentLevel?.number === 4 && scene?.hero?.x === scene?.currentLevel?.heroStart?.x;
});
await gameTapOn(stress, 640, 510);
await stress.waitForFunction(() => window.__MISTPINE_GAME__?.scene.getScene("mistpine")?.started === true);
const stressSnapshot = await stress.evaluate(() => {
  const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
  scene?.runStressProbe(150);
  const diagnostics = scene?.getDiagnostics();
  const activeEnemies = scene?.enemies?.filter((enemy) => enemy.active) ?? [];
  return {
    ...diagnostics,
    allEnemyKinds: ["raider", "runner", "shield", "shaman", "wing", "brute"]
      .every((kind) => activeEnemies.some((enemy) => enemy.kind === kind)),
    atlasSprites: activeEnemies.every((enemy) => enemy.sprite.visible && enemy.sprite.texture.key === `${enemy.kind}-atlas`),
  };
});
if (!stressSnapshot || stressSnapshot.activeEnemies < 150 || !stressSnapshot.allEnemyKinds || !stressSnapshot.atlasSprites) {
  errors.push(`stress art probe failed: ${JSON.stringify(stressSnapshot)}`);
}
// Give the renderer one full warm-up window after the 150-enemy probe before
// sampling actualFps; the first second includes texture upload and shader setup.
await stress.waitForTimeout(1800);
const settledStressFps = await stress.evaluate(() => (
  window.__MISTPINE_GAME__?.scene.getScene("mistpine")?.getDiagnostics()?.fps ?? 0
));
if (settledStressFps < 24) errors.push(`stress frame rate below 24 FPS: ${settledStressFps}`);
await stress.screenshot({ path: path.join(outputDirectory, "stress-150.png") });

await browser.close();
if (localServer) await localServer.close();

if (errors.length > 0) {
  throw new Error(errors.join("\n"));
}

console.log(`E2E smoke passed: desktop combat, native eight-frame gait, clean right-facing mirroring, muzzle anchors, desktop 16:9 layouts; stress ${settledStressFps} FPS`);
