import { chromium } from "playwright-core";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createServer } from "vite";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const levelIndex = Math.max(0, Math.min(3, Number(process.argv[2] ?? 3) || 0));
const skipRestart = process.argv.includes("--no-restart");
const skipSpawn = process.argv.includes("--no-spawn");
const server = await createServer({ root, logLevel: "error", server: { host: "127.0.0.1", port: 4179, strictPort: true } });
await server.listen();
const browser = await chromium.launch({
  headless: true,
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  args: ["--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
await page.goto(`http://127.0.0.1:4179/?level=${levelIndex + 1}`, { waitUntil: "networkidle" });
await page.waitForFunction(() => Boolean(window.__MISTPINE_GAME__?.scene.getScene("mistpine")?.hero));
if (!skipRestart) {
  await page.evaluate((index) => window.__MISTPINE_GAME__?.scene.getScene("mistpine")?.scene.restart({ levelIndex: index }), levelIndex);
  await page.waitForFunction(() => {
    const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
    return scene?.hero?.x === scene?.currentLevel?.heroStart?.x;
  });
}
await page.waitForTimeout(1500);
const preFps = await page.evaluate(() => window.__MISTPINE_GAME__?.scene.getScene("mistpine")?.getDiagnostics()?.fps ?? 0);
if (!skipSpawn) {
  await page.evaluate(() => {
    const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
    scene.started = true;
    scene.runStressProbe(150);
  });
}
const samples = [];
for (const wait of [1000, 1500, 2500, 3000]) {
  await page.waitForTimeout(wait);
  samples.push(await page.evaluate(() => {
    const scene = window.__MISTPINE_GAME__?.scene.getScene("mistpine");
    return { fps: scene?.getDiagnostics()?.fps ?? 0, children: scene?.children?.list?.length ?? 0 };
  }));
}
console.log(JSON.stringify({ level: levelIndex + 1, skipRestart, skipSpawn, preFps, samples }));
await browser.close();
await server.close();
