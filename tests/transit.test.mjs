import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advanceTransit, commitRoute, createTransit, trainProgress } from '../src/transit.ts';

const stations = [
  { id: 1, x: 40, y: 40, symbol: 'circle' },
  { id: 2, x: 125, y: 40, symbol: 'square' },
  { id: 3, x: 210, y: 40, symbol: 'triangle' },
  { id: 4, x: 295, y: 40, symbol: 'diamond' },
];
const [a, b, c, d] = stations;

test('up to three routes can share stops and extend at either end without duplicating stops', () => {
  const simulation = createTransit(stations, '2026-12-06');
  assert.equal(commitRoute(simulation, 0, [b, b]), false);
  assert.equal(commitRoute(simulation, 0, [b, c]), true);
  assert.equal(commitRoute(simulation, 0, [b, a]), true);
  assert.equal(commitRoute(simulation, 0, [c, d]), true);
  assert.deepEqual(simulation.routes[0].stops, [a, b, c, d]);
  assert.equal(simulation.routes[0].train.station, b);
  assert.equal(commitRoute(simulation, 0, [b, d]), false);
  assert.equal(commitRoute(simulation, 0, [d, a]), false);
  assert.equal(commitRoute(simulation, 1, [a, d]), true);
  assert.equal(commitRoute(simulation, 2, [d, b]), true);
  assert.equal(commitRoute(simulation, 3, [b, c]), false);
});

test('trains stop at every station, board reachable passengers and unload only at the matching symbol', () => {
  const simulation = createTransit(stations, '2026-12-06');
  for (const queue of simulation.queues.values()) queue.length = 0;
  simulation.untilSpawn = 100;
  const queue = simulation.queues.get(a.id);
  queue.push('diamond', 'triangle');

  commitRoute(simulation, 0, [a, b, c]);
  const [route] = simulation.routes;
  const { train } = route;

  advanceTransit(simulation, 0.5);
  assert.equal(train.next, null);
  assert.deepEqual(queue, ['diamond']);
  assert.deepEqual(train.passengers, ['triangle']);
  advanceTransit(simulation, 0.75);
  assert.equal(train.next, b);
  assert.equal(trainProgress(route), 0.5);
  advanceTransit(simulation, 0.5);
  assert.equal(train.station, b);
  assert.equal(train.next, null);
  assert.deepEqual(train.passengers, ['triangle']);
  advanceTransit(simulation, 1.75);
  assert.equal(train.station, c);
  assert.equal(train.next, null);
  assert.deepEqual(train.passengers, []);
  advanceTransit(simulation, 0.75);
  assert.equal(train.next, b);
  advanceTransit(simulation, 2.75);
  assert.equal(train.next, null);
  advanceTransit(simulation, 0.75);
  assert.equal(train.station, a);
  assert.equal(train.next, b);
});

test('passenger spawning is repeatable for a seed and always targets a different station type', () => {
  const first = createTransit(stations, '2026-12-06');
  const second = createTransit(stations, '2026-12-06');
  assert.equal([...first.queues.values()].flat().length, 1);
  advanceTransit(first, 12);
  advanceTransit(second, 5);
  advanceTransit(second, 7);
  assert.deepEqual(first.queues, second.queues);
  assert.equal([...first.queues.values()].flat().length, 7);
  for (const station of stations) {
    assert.ok(first.queues.get(station.id).every((symbol) => symbol !== station.symbol));
  }
});
