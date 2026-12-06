import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildShareIntent } from '../src/share.ts';

test('the X Web Intent contains the complete share draft', () => {
  const intent = new URL(buildShareIntent('2026-12-07', '増発デー', {
    score: 128, delivered: 85, elapsedSeconds: 180,
  }));

  assert.equal(intent.origin + intent.pathname, 'https://twitter.com/intent/tweet');
  assert.equal(intent.searchParams.get('text'),
    '今日の路線図（12/7）増発デーでスコア128点・届けた乗客85人！ #今日の路線図 https://ke-san0705.github.io/TodayRouteMap/');
});

test('the draft fits in 280 weighted characters even with large scores', () => {
  const intent = new URL(buildShareIntent('2026-12-31', '遅延デー', {
    score: Number.MAX_SAFE_INTEGER, delivered: Number.MAX_SAFE_INTEGER, elapsedSeconds: 180,
  }));
  const draft = intent.searchParams.get('text');
  assert.ok(draft.includes('（12/31）遅延デー'));

  // Counting every character as two, including the URL, bounds X's weighted length from above.
  assert.ok([...draft].length * 2 <= 280);
});
