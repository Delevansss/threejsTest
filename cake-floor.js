"use strict";

function createCakeFloor({map, game, width, height, right, originX, isClear, savedDepletion, refreshDistantCakes}) {
  const spacingX = 29, spacingY = 25, firstY = 97, rows = 18, spriteSize = 22;
  const stackSize = 50, visibleLayers = 4;
  const cellCount = rows * 2;
  const densityStart = originX - 3000;
  const refreshBoundary = originX - 3500;
  const lastColumn = Math.floor((right - 10) / spacingX);
  const fullColumn = (1 << rows) - 1;
  const depleted = new Map();
  const cellSeed = (column, row) => (Math.imul(column, 73856093) ^ Math.imul(row, 19349663)) >>> 0;
  const cellX = (column, row, seed) => column * spacingX + (row >= rows ? spacingX / 2 : 0) + seed % 13 - 6;

  for (const entry of Array.isArray(savedDepletion) ? savedDepletion : []) {
    if (!Array.isArray(entry) || !Number.isSafeInteger(entry[0]) || entry[0] > lastColumn) continue;
    const [column, used] = entry;
    const oldMask = Number.isInteger(used) && used > 0 && used <= fullColumn;
    if (!oldMask && !Array.isArray(used)) continue;
    const counts = Array.from({length: cellCount}, (_, row) => {
      // v51 marked cleared original cells with bits instead of counts.
      const count = oldMask ? (row < rows && used & (1 << row) ? stackSize : 0) : used[row];
      if (!Number.isInteger(count) || count <= 0) return 0;
      if (refreshDistantCakes && cellX(column, row, cellSeed(column, row)) < refreshBoundary) return 0;
      return Math.min(stackSize, count);
    });
    if (counts.some(Boolean)) depleted.set(column, counts);
  }
  const canvas = document.createElement("canvas");
  canvas.id = "cake-floor";
  canvas.width = width / 2;
  canvas.height = height / 2;
  canvas.setAttribute("aria-hidden", "true");
  map.append(canvas);
  const pen = canvas.getContext("2d");
  pen.imageSmoothingEnabled = false;
  const spritePixels = spriteSize / 2;
  const sprites = Array.from({length: 4}, (_, tier) => {
    const cake = FactoryArt.create("smallCake", {tier});
    return Array.from({length: visibleLayers}, (_, layers) => {
      const stack = document.createElement("canvas");
      stack.width = spritePixels;
      stack.height = spritePixels + layers;
      const paint = stack.getContext("2d");
      paint.imageSmoothingEnabled = false;
      for (let layer = layers; layer >= 0; layer--) paint.drawImage(cake, 0, layer, spritePixels, spritePixels);
      return stack;
    });
  });
  const layerIndex = count => Math.ceil(count * visibleLayers / stackSize) - 1;
  let cameraX = 0;
  let dirty = true;

  function* remaining(left, right) {
    const start = Math.ceil((left - spacingX / 2 - 6) / spacingX);
    const end = Math.min(lastColumn, Math.floor((right + 6) / spacingX));
    for (let column = start; column <= end; column++) {
      const used = depleted.get(column);
      const limit = column * spacingX + spacingX / 2 - 6 < densityStart ? cellCount : rows;
      for (let row = 0; row < limit; row++) {
        const count = stackSize - (used?.[row] ?? 0);
        if (!count) continue;
        const seed = cellSeed(column, row);
        const x = cellX(column, row, seed);
        if (x < left || x > right) continue;
        const extra = row >= rows;
        if (extra) {
          // Add interleaved piles progressively while retaining each original pile's save coordinates.
          const depth = x < densityStart ? densityStart - x : 0;
          const densitySeed = Math.imul(seed ^ (seed >>> 16), 0x7feb352d) >>> 0;
          if (densitySeed / 4294967296 >= depth / (depth + 1800)) continue;
        }
        const y = firstY + (row % rows) * spacingY + (extra ? spacingY / 2 : 0) + ((seed >>> 9) % 9) - 4;
        if (isClear(x, y)) yield {column, row, x, y, count, flavor: (seed >>> 12) % sprites.length};
      }
    }
  }

  function paint(viewLeft) {
    if (!dirty && viewLeft === cameraX) return;
    cameraX = viewLeft;
    dirty = false;
    pen.clearRect(0, 0, canvas.width, canvas.height);
    const cakes = [...remaining(cameraX - spriteSize, cameraX + width + spriteSize)].sort((a, b) => a.y - b.y);
    for (const cake of cakes) {
      const layers = layerIndex(cake.count);
      pen.drawImage(sprites[cake.flavor][layers], Math.round((cake.x - cameraX - spriteSize / 2) / 2),
        Math.round((cake.y - spriteSize + 4) / 2) - layers);
    }
  }

  const reach = () => game.getTool(game.state.tool).reach;

  function distance(a, b) {
    return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  }

  function closest(point, radius, aim = false) {
    let bestDistance = radius ** 2;
    let closestCake = null;
    for (const cake of remaining(point.x - radius, point.x + radius)) {
      const lift = aim ? 7 + 2 * layerIndex(cake.count) : 0;
      const score = (point.x - cake.x) ** 2 + (point.y - cake.y + lift) ** 2;
      if (score > bestDistance) continue;
      bestDistance = score;
      closestCake = cake;
    }
    return closestCake;
  }

  function targetAt(point) {
    return closest(point, 15, true);
  }

  function take(position, target, amount, radius = reach()) {
    const spread = 18 + 20 * Math.sqrt(amount);
    const candidates = [];
    const left = Math.max(position.x - radius, target.x - spread);
    const right = Math.min(position.x + radius, target.x + spread);
    for (const cake of remaining(left, right)) {
      if (distance(cake, position) > radius ** 2) continue;
      const score = distance(cake, target);
      if (score <= spread ** 2) candidates.push({cake, score});
    }
    candidates.sort((a, b) => a.score - b.score);
    let eaten = 0;
    for (const {cake: {column, row, count}} of candidates) {
      const bites = Math.min(amount - eaten, count);
      let used = depleted.get(column);
      if (!used) {
        used = Array(cellCount).fill(0);
        depleted.set(column, used);
      }
      used[row] += bites;
      eaten += bites;
      if (eaten === amount) break;
    }
    if (eaten) {
      dirty = true;
      paint(cameraX);
    }
    return eaten;
  }

  return {
    paint, targetAt, take,
    isInReach: (position, target) => distance(position, target) <= reach() ** 2,
    nearest: (position, radius = reach()) => closest(position, radius),
    getDepletion: () => [...depleted],
    reset() { depleted.clear(); dirty = true; },
  };
}
