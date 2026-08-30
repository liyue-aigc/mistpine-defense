import Phaser from "phaser";
import "./styles.css";
import { MistpineScene } from "./game/MistpineScene";
import { RENDER_HEIGHT, RENDER_WIDTH } from "./game/renderScale";

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.WEBGL,
  parent: "game",
  width: RENDER_WIDTH,
  height: RENDER_HEIGHT,
  backgroundColor: "#18251e",
  antialias: true,
  roundPixels: false,
  render: {
    antialias: true,
    powerPreference: "high-performance",
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: RENDER_WIDTH,
    height: RENDER_HEIGHT,
  },
  scene: [MistpineScene],
};

await Promise.race([
  Promise.all([
    document.fonts.load('700 18px "Mistpine UI"', "守备军资波次"),
    document.fonts.load('400 42px "Mistpine Display"', "雾松关军令"),
  ]),
  new Promise<void>((resolve) => window.setTimeout(resolve, 2400)),
]);

const game = new Phaser.Game(config);

declare global {
  interface Window {
    __MISTPINE_GAME__?: Phaser.Game;
  }
}

if (import.meta.env.DEV) window.__MISTPINE_GAME__ = game;

window.addEventListener("contextmenu", (event) => event.preventDefault());

export default game;
