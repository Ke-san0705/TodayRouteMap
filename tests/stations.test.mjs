import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  generateStations,
  getDailySeed,
  MAP_WIDTH,
  MAP_HEIGHT,
  MIN_STATION_DISTANCE,
} from '../src/stations.ts';

test('the daily seed rolls over at midnight in Japan', () => {
  assert.equal(getDailySeed(new Date('2026-12-05T14:59:59Z')), '2026-12-05');
  assert.equal(getDailySeed(new Date('2026-12-05T15:00:00Z')), '2026-12-06');
});

test('a date seed reproduces station IDs, coordinates and symbols', () => {
  const seed = '2026-12-06';
  const stations = generateStations(seed);
  const tomorrow = generateStations('2026-12-07');

  assert.deepEqual(generateStations(seed), stations);
  assert.notDeepEqual(tomorrow.map(({ x, y }) => [x, y]), stations.map(({ x, y }) => [x, y]));
});

test('daily layouts keep stations inside the map and separated', () => {
  const counts = new Set();
  const symbolCounts = new Set();

  for (let day = 0; day < 366; day++) {
    const date = new Date(Date.UTC(2028, 0, day + 1));
    const seed = getDailySeed(date);
    const stations = generateStations(seed);
    const count = stations.length;
    const symbolCount = new Set(stations.map(({ symbol }) => symbol)).size;

    assert.ok(count >= 8 && count <= 12, seed);
    assert.ok(symbolCount === 3 || symbolCount === 4, seed);
    assert.equal(new Set(stations.map(({ id }) => id)).size, count, seed);
    counts.add(count);
    symbolCounts.add(symbolCount);

    for (const [index, station] of stations.entries()) {
      assert.ok(station.x >= 18 && station.x <= MAP_WIDTH - 18, seed);
      assert.ok(station.y >= 18 && station.y <= MAP_HEIGHT - 18, seed);
      for (const other of stations.slice(index + 1)) {
        assert.ok(Math.hypot(station.x - other.x, station.y - other.y) >= MIN_STATION_DISTANCE, seed);
      }
    }
  }

  assert.equal(counts.size, 5);
  assert.equal(symbolCounts.size, 2);
});
