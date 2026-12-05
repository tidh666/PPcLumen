/* LUMEN KEEP — map.js: dungeon grid + spawn data */
(function () {
  'use strict';

  // Grid legend: 1 = wall, 0 = floor
  const MAP_STR = [
    '11111111111111111111111111',
    '10000000010000000000000001',
    '10110111010111101111011101',
    '10100010000100001000010001',
    '10111011101011101011011101',
    '10000000100000100001000001',
    '11111011111110111111111101',
    '10000000000000000000000001',
    '10111111101111111101111101',
    '10100000101000000101000101',
    '10101110101011110101010101',
    '10001000100010000100010101',
    '11101011111110111111010101',
    '10001010000000100000010101',
    '10111010111111101111110101',
    '10100010100000101000000101',
    '10101110101110101011111101',
    '10101000101010001010000001',
    '10001011101011111010111101',
    '11111010001000000010100001',
    '10000010111111111110101111',
    '10111110100000000000101001',
    '10100000101111111111101001',
    '10001111101000000000001001',
    '11111111111111111111111111'
  ];

  const MAP = {
    w: MAP_STR[0].length,
    h: MAP_STR.length,
    grid: MAP_STR.map(r => r.split('').map(Number)),
    isWall(cx, cy) {
      if (cx < 0 || cy < 0 || cx >= this.w || cy >= this.h) return true;
      return this.grid[cy][cx] === 1;
    },
    // find a random floor cell far enough from a reference cell
    randomFloor(minDistFrom, rng) {
      for (let tries = 0; tries < 500; tries++) {
        const cx = 1 + Math.floor(rng() * (this.w - 2));
        const cy = 1 + Math.floor(rng() * (this.h - 2));
        if (this.isWall(cx, cy)) continue;
        if (minDistFrom) {
          const d = Math.abs(cx - minDistFrom.x) + Math.abs(cy - minDistFrom.y);
          if (d < minDistFrom.minDist) continue;
        }
        return { x: cx, y: cy };
      }
      return { x: 1, y: 1 };
    }
  };

  window.LUMEN_MAP = MAP;
})();