import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getDailyEvent, NORMAL_RULES } from '../src/dailyEvent.ts';
import { getDailySeed } from '../src/stations.ts';

test('the daily event is deterministic for each seed and both events appear over 60 days', () => {
  const counts = new Map();
  for (let day = 1; day <= 60; day++) {
    const seed = getDailySeed(new Date(Date.UTC(2026, 11, day)));
    const event = getDailyEvent(seed);
    assert.deepEqual(getDailyEvent(seed), event);
    counts.set(event.name, (counts.get(event.name) ?? 0) + 1);
  }

  assert.deepEqual([...counts.keys()].sort(), ['増発デー', '遅延デー']);
  for (const count of counts.values()) assert.ok(count >= 15 && count <= 45);
});

test('daily events resolve the specified rules', () => {
  assert.deepEqual(NORMAL_RULES, {
    spawnIntervalMultiplier: 1,
    trainSpeedMultiplier: 1,
    waitingCapacity: 5,
    congestionSeconds: 10,
    scoreMultiplier: 1,
  });
  const expected = {
    増発デー: {
      spawnIntervalMultiplier: 0.7,
      trainSpeedMultiplier: 1,
      waitingCapacity: 5,
      congestionSeconds: 10,
      scoreMultiplier: 1.5,
    },
    遅延デー: {
      spawnIntervalMultiplier: 1,
      trainSpeedMultiplier: 0.75,
      waitingCapacity: 7,
      congestionSeconds: 15,
      scoreMultiplier: 1,
    },
  };
  for (let day = 1; day <= 60; day++) {
    const seed = getDailySeed(new Date(Date.UTC(2026, 11, day)));
    const event = getDailyEvent(seed);
    assert.deepEqual(event.rules, expected[event.name]);
  }
});
