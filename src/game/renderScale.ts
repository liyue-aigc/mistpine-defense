import { GAME_HEIGHT, GAME_WIDTH } from "./data";

/**
 * Render the fixed 1280x720 world into a denser backing buffer, then let the
 * CSS frame scale that buffer to the available desktop window.  The minimum
 * 1.25x is intentional: a normal 1x desktop display otherwise has to enlarge
 * the old 1280px canvas, which is the main source of the soft UI and sprites.
 * A 1.5x cap keeps the extra fill cost bounded for high-DPI monitors.
 */
export const RENDER_SCALE = typeof window === "undefined"
  ? 1
  : Math.min(1.5, Math.max(1.25, Number.isFinite(window.devicePixelRatio) ? window.devicePixelRatio : 1));

export const RENDER_WIDTH = Math.round(GAME_WIDTH * RENDER_SCALE);
export const RENDER_HEIGHT = Math.round(GAME_HEIGHT * RENDER_SCALE);

