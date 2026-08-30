import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const sourceDirectory = path.join(root, "public", "assets", "art");
const outputPath = path.join(sourceDirectory, "gait-parts-atlas.png");
const cellWidth = 200;
const cellHeight = 204;
const sourceColumns = 4;
const sourceRows = 4;
const outputColumns = 6;
const outputRows = 3;
const solidAlphaThreshold = 24;

const actors = [
  {
    kind: "hero", frame: 11,
    rear: {
      x: 126, y: 122, width: 68, height: 82, seedX: 149, seedY: 139,
      polygon: [[126, 132], [147, 130], [156, 145], [165, 152], [181, 158], [190, 165], [188, 194], [151, 194], [143, 170], [130, 160], [126, 151]],
    },
    front: {
      x: 57, y: 122, width: 73, height: 82, seedX: 101, seedY: 139,
      polygon: [[87, 124], [130, 126], [130, 154], [117, 193], [76, 193], [73, 168], [86, 143]],
    },
  },
  {
    kind: "soldier", frame: 11,
    rear: { x: 109, y: 126, width: 66, height: 78, seedX: 137, seedY: 141 },
    front: { x: 51, y: 126, width: 62, height: 78, seedX: 88, seedY: 141 },
  },
  {
    kind: "raider", frame: 11,
    rear: { x: 122, y: 126, width: 62, height: 78, seedX: 145, seedY: 140 },
    front: { x: 61, y: 126, width: 65, height: 78, seedX: 95, seedY: 140 },
  },
  {
    kind: "shield", frame: 11,
    rear: { x: 125, y: 125, width: 69, height: 79, seedX: 149, seedY: 140 },
    front: { x: 58, y: 125, width: 71, height: 79, seedX: 94, seedY: 140 },
  },
  {
    kind: "shaman", frame: 0,
    rear: { x: 104, y: 148, width: 43, height: 56, seedX: 119, seedY: 157 },
    front: { x: 67, y: 148, width: 41, height: 56, seedX: 92, seedY: 157 },
    accessory: { x: 28, y: 145, width: 45, height: 59, seedX: 55, seedY: 164 },
  },
  {
    kind: "brute", frame: 0,
    rear: { x: 118, y: 124, width: 57, height: 80, seedX: 141, seedY: 139 },
    front: { x: 62, y: 124, width: 59, height: 80, seedX: 96, seedY: 139 },
    accessory: { x: 0, y: 132, width: 66, height: 72, seedX: 43, seedY: 151 },
  },
];

const decode = (kind) => {
  const sourcePath = path.join(sourceDirectory, `${kind}-atlas.webp`);
  const result = spawnSync("ffmpeg", [
    "-v", "error", "-i", sourcePath,
    "-f", "rawvideo", "-pix_fmt", "rgba", "pipe:1",
  ], { encoding: null, maxBuffer: 32 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(result.stderr?.toString() || `Unable to decode ${sourcePath}`);
  const expected = sourceColumns * cellWidth * sourceRows * cellHeight * 4;
  if (result.stdout.length !== expected) throw new Error(`Unexpected decoded size for ${kind}: ${result.stdout.length}, expected ${expected}`);
  return result.stdout;
};

const sourcePixelOffset = (frame, x, y) => {
  const frameX = frame % sourceColumns;
  const frameY = Math.floor(frame / sourceColumns);
  const sourceWidth = sourceColumns * cellWidth;
  return ((frameY * cellHeight + y) * sourceWidth + frameX * cellWidth + x) * 4;
};

const isInsidePolygon = (pointX, pointY, polygon) => {
  if (!polygon) return true;
  let inside = false;
  for (let left = 0, right = polygon.length - 1; left < polygon.length; right = left, left += 1) {
    const [leftX, leftY] = polygon[left];
    const [rightX, rightY] = polygon[right];
    const crosses = (leftY > pointY) !== (rightY > pointY)
      && pointX < (rightX - leftX) * (pointY - leftY) / (rightY - leftY) + leftX;
    if (crosses) inside = !inside;
  }
  return inside;
};

const findComponents = (source, frame, region) => {
  const { x, y, width, height } = region;
  const visited = new Uint8Array(width * height);
  const components = [];
  const neighbours = [-1, 0, 1];

  for (let localY = 0; localY < height; localY += 1) {
    for (let localX = 0; localX < width; localX += 1) {
      const start = localY * width + localX;
      if (visited[start]) continue;
      visited[start] = 1;
      if (!isInsidePolygon(x + localX, y + localY, region.polygon)) continue;
      const sourceOffset = sourcePixelOffset(frame, x + localX, y + localY);
      if (source[sourceOffset + 3] < solidAlphaThreshold) continue;

      const pixels = [];
      const stack = [start];
      let minSeedDistance = Number.POSITIVE_INFINITY;
      while (stack.length > 0) {
        const index = stack.pop();
        const pixelX = index % width;
        const pixelY = Math.floor(index / width);
        pixels.push(index);
        const distance = (x + pixelX - region.seedX) ** 2 + (y + pixelY - region.seedY) ** 2;
        minSeedDistance = Math.min(minSeedDistance, distance);

        for (const yStep of neighbours) {
          for (const xStep of neighbours) {
            if (xStep === 0 && yStep === 0) continue;
            const nextX = pixelX + xStep;
            const nextY = pixelY + yStep;
            if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) continue;
            const next = nextY * width + nextX;
            if (visited[next]) continue;
            visited[next] = 1;
            if (!isInsidePolygon(x + nextX, y + nextY, region.polygon)) continue;
            const nextOffset = sourcePixelOffset(frame, x + nextX, y + nextY);
            if (source[nextOffset + 3] >= solidAlphaThreshold) stack.push(next);
          }
        }
      }
      components.push({ pixels, minSeedDistance });
    }
  }
  return components;
};

const copyPart = (source, frame, region, target, targetColumn, targetRow) => {
  if (!region) return;
  const components = findComponents(source, frame, region);
  if (process.env.GAIT_PARTS_REPORT) {
    const report = components
      .map((component) => `${component.pixels.length}@${Math.round(Math.sqrt(component.minSeedDistance))}`)
      .sort((left, right) => Number.parseInt(right) - Number.parseInt(left))
      .join(",");
    process.stdout.write(`[${report}] `);
  }
  const nearSeed = components.filter((component) => component.minSeedDistance <= 18 ** 2);
  const candidates = nearSeed.length > 0 ? nearSeed : components;
  const chosen = candidates.sort((left, right) => right.pixels.length - left.pixels.length)[0];
  if (!chosen) {
    process.stdout.write(`${targetColumn}:${targetRow} empty  `);
    return;
  }

  const targetWidth = outputColumns * cellWidth;
  const keep = new Uint8Array(region.width * region.height);
  for (const index of chosen.pixels) {
    const pixelX = index % region.width;
    const pixelY = Math.floor(index / region.width);
    for (let yStep = -2; yStep <= 2; yStep += 1) {
      for (let xStep = -2; xStep <= 2; xStep += 1) {
        const nextX = pixelX + xStep;
        const nextY = pixelY + yStep;
        if (nextX >= 0 && nextX < region.width && nextY >= 0 && nextY < region.height) keep[nextY * region.width + nextX] = 1;
      }
    }
  }
  let copiedPixels = 0;
  for (let index = 0; index < keep.length; index += 1) {
    if (!keep[index]) continue;
    const localX = index % region.width;
    const localY = Math.floor(index / region.width);
    const cellX = region.x + localX;
    const cellY = region.y + localY;
    if (!isInsidePolygon(cellX, cellY, region.polygon)) continue;
    const sourceOffset = sourcePixelOffset(frame, cellX, cellY);
    if (source[sourceOffset + 3] <= 1) continue;
    const targetOffset = ((targetRow * cellHeight + cellY) * targetWidth + targetColumn * cellWidth + cellX) * 4;
    source.copy(target, targetOffset, sourceOffset, sourceOffset + 4);
    copiedPixels += 1;
  }
  process.stdout.write(`${targetColumn}:${targetRow} ${copiedPixels} px  `);
};

const output = Buffer.alloc(outputColumns * cellWidth * outputRows * cellHeight * 4);
for (let column = 0; column < actors.length; column += 1) {
  const actor = actors[column];
  const source = decode(actor.kind);
  copyPart(source, actor.frame, actor.rear, output, column, 0);
  copyPart(source, actor.frame, actor.front, output, column, 1);
  copyPart(source, actor.frame, actor.accessory, output, column, 2);
  process.stdout.write(`${actor.kind}\n`);
}

const encoded = spawnSync("ffmpeg", [
  "-y", "-v", "error",
  "-f", "rawvideo", "-pix_fmt", "rgba", "-s:v", `${outputColumns * cellWidth}x${outputRows * cellHeight}`,
  "-i", "pipe:0", "-frames:v", "1",
  "-c:v", "png", "-compression_level", "9",
  outputPath,
], { input: output, encoding: null, maxBuffer: 32 * 1024 * 1024 });
if (encoded.status !== 0) throw new Error(encoded.stderr?.toString() || `Unable to encode ${outputPath}`);
process.stdout.write(`Wrote ${outputPath}\n`);
