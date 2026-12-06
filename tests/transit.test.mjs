import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  advanceTransit, commitRoute, createTransit, getPlayStats, trainProgress,
} from '../src/transit.ts';

import { getDailyEvent, NORMAL_RULES } from '../src/dailyEvent.ts';

const { waitingCapacity: WAITING_CAPACITY, congestionSeconds: CONGESTION_SECONDS } = NORMAL_RULES;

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
  assert.equal(getPlayStats(simulation).score, 0);
  advanceTransit(simulation, 1.75);
  assert.equal(train.station, c);
  assert.equal(train.next, null);
  assert.deepEqual(train.passengers, []);
  assert.deepEqual(getPlayStats(simulation), { score: 1, delivered: 1, elapsedSeconds: 3 });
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


test('congestion clears at the limit and a later excess starts a fresh countdown', () => {
  const simulation = createTransit(stations, '2026-12-06');
  simulation.untilSpawn = 100;
  const queue = simulation.queues.get(a.id);
  queue.splice(0, queue.length, ...Array(WAITING_CAPACITY).fill('square'));
  advanceTransit(simulation, 1);
  assert.equal(simulation.overcrowdedSince.size, 0);

  queue.push('square');
  advanceTransit(simulation, CONGESTION_SECONDS - 1);
  assert.equal(simulation.overcrowdedSince.get(a.id), 1);
  assert.equal(simulation.gameOver, false);

  commitRoute(simulation, 0, [a, b]);
  advanceTransit(simulation, 1);
  assert.equal(simulation.overcrowdedSince.size, 0);
  assert.equal(simulation.gameOver, false);

  const secondQueue = simulation.queues.get(c.id);
  secondQueue.splice(0, secondQueue.length, ...Array(WAITING_CAPACITY + 1).fill('square'));
  advanceTransit(simulation, CONGESTION_SECONDS - 1);
  assert.equal(simulation.gameOver, false);
  assert.equal(simulation.overcrowdedSince.get(c.id), CONGESTION_SECONDS + 1);

  advanceTransit(simulation, 2);
  assert.equal(simulation.gameOver, true);
  const result = getPlayStats(simulation);
  assert.deepEqual(result, { score: 6, delivered: 6, elapsedSeconds: CONGESTION_SECONDS * 2 + 1 });
  advanceTransit(simulation, 100);
  assert.deepEqual(getPlayStats(simulation), result);
});

test('regular spawns exceed capacity and the earliest continuously congested station ends play', () => {
  const simulation = createTransit([a, b], '2026-12-06');
  advanceTransit(simulation, 100);
  assert.equal(simulation.gameOver, true);
  assert.ok(simulation.overcrowdedSince.size > 0);
  const firstExcess = Math.min(...simulation.overcrowdedSince.values());
  assert.equal(simulation.elapsed, firstExcess + CONGESTION_SECONDS);
  assert.ok([...simulation.queues.values()].some((queue) => queue.length > WAITING_CAPACITY));
});

test('増発デー shortens every spawn interval and keeps half points internally', () => {
  const seed = '2026-12-02';
  const simulation = createTransit([a, b], seed, getDailyEvent(seed).rules);
  assert.equal(simulation.untilSpawn, 1.4);
  advanceTransit(simulation, 1.4);
  assert.equal([...simulation.queues.values()].flat().length, 2);
  assert.equal(simulation.untilSpawn, 1.4);
  advanceTransit(simulation, 1.4);
  assert.equal([...simulation.queues.values()].flat().length, 3);

  for (const queue of simulation.queues.values()) queue.length = 0;
  simulation.untilSpawn = 100;
  const queue = simulation.queues.get(a.id);
  queue.push('square');
  commitRoute(simulation, 0, [a, b]);
  advanceTransit(simulation, 1.75);
  assert.equal(simulation.score, 1.5);
  assert.equal(getPlayStats(simulation).score, 1);

  queue.push('square');
  advanceTransit(simulation, 3.5);
  assert.equal(simulation.delivered, 2);
  assert.equal(getPlayStats(simulation).score, 3);
});

test('遅延デー slows train travel without changing the score per passenger', () => {
  const seed = '2026-12-01';
  const { rules } = getDailyEvent(seed);
  const simulation = createTransit([a, b], seed, rules);
  for (const queue of simulation.queues.values()) queue.length = 0;
  simulation.untilSpawn = 100;
  simulation.queues.get(a.id).push('square');
  commitRoute(simulation, 0, [a, b]);
  const [route] = simulation.routes;
  advanceTransit(simulation, 1.75);
  assert.equal(trainProgress(route, rules.trainSpeedMultiplier), 0.75);
  assert.equal(simulation.delivered, 0);
  advanceTransit(simulation, 0.34);
  assert.equal(getPlayStats(simulation).score, 1);
});

test('遅延デー permits seven waiting passengers and ends after 15 seconds above the limit', () => {
  const seed = '2026-12-01';
  const simulation = createTransit([a, b], seed, getDailyEvent(seed).rules);
  for (const queue of simulation.queues.values()) queue.length = 0;
  simulation.untilSpawn = 100;
  const queue = simulation.queues.get(a.id);
  queue.push(...Array(7).fill('square'));
  advanceTransit(simulation, 15);
  assert.equal(simulation.overcrowdedSince.size, 0);
  assert.equal(simulation.gameOver, false);
  queue.push('square');
  advanceTransit(simulation, 14);
  assert.equal(simulation.overcrowdedSince.has(a.id), true);
  assert.equal(simulation.gameOver, false);
  advanceTransit(simulation, 1);
  assert.equal(simulation.gameOver, true);
});
