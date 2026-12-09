import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let vite;
let RankingPanel;

before(async () => {
  vite = await createServer({
    server: { middlewareMode: true, ws: false },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ RankingPanel } = await vite.ssrLoadModule('/src/DailyRanking.tsx'));
});

after(() => vite?.close());

function render(state) {
  return renderToStaticMarkup(createElement(RankingPanel, { state }));
}

function entry(nickname, score, delivered, time = '00:00:00') {
  return { nickname, score, delivered, created_at: `2026-12-09T${time}Z` };
}

test('displays the first ten RPC rows in score, delivered and registration order', () => {
  const entries = [
    entry('Higher score', 30, 5),
    entry('More delivered', 20, 12),
    entry('Earlier registration', 20, 10, '00:00:01'),
    entry('Later registration', 20, 10, '00:00:02'),
    ...Array.from({ length: 6 }, (_, index) => entry(`Player ${index + 5}`, 19 - index, 9)),
    entry('Eleventh player', 10, 8),
  ];

  const html = render({ status: 'ready', entries, registration: null });
  assert.match(html, /今日のランキング/);
  assert.match(html, /順位.*ニックネーム.*スコア.*届けた人数/);
  const rows = [...html.matchAll(/<tr><td>(\d+) 位<\/td><td>([^<]+)<\/td><td>(\d+)<\/td><td>(\d+) 人<\/td><\/tr>/g)];
  assert.deepEqual(rows.map(([, rank, nickname, score, delivered]) =>
    [Number(rank), nickname, Number(score), Number(delivered)]),
  entries.slice(0, 10).map((row, index) => [index + 1, row.nickname, row.score, row.delivered]));
  assert.doesNotMatch(html, /Eleventh player|ranking-mine|<tfoot>/);
});

test('highlights only the registered rank when several rows share a nickname and score', () => {
  const entries = [entry('東京', 20, 10), entry('東京', 20, 10, '00:00:01')];
  const registration = { rank: 2, score: 20, delivered: 10 };
  const html = render({ status: 'ready', entries, registration });

  assert.match(html, /<tr><td>1 位<\/td><td>東京<\/td>/);
  assert.match(html, /<tr class="ranking-mine"><td>2 位<\/td><td>東京<small>（自分）<\/small>/);
  assert.doesNotMatch(html, /<tfoot>/);
});

test('shows the registered rank below the top ten even beyond the RPC row limit', () => {
  const entries = Array.from({ length: 10 }, (_, index) => entry(`Player ${index + 1}`, 20 - index, 10));
  const html = render({
    status: 'ready',
    entries,
    registration: { rank: 51, score: 5, delivered: 3 },
  });

  assert.match(html, /<\/tbody><tfoot><tr class="ranking-mine"><td>51 位<\/td><td>自分<\/td><td>5<\/td><td>3 人<\/td>/);
});

test('displays an empty day, loading, and failure without placeholder rankings', () => {
  for (const [state, message] of [
    [{ status: 'ready', entries: [], registration: null }, /まだ登録がありません/],
    [{ status: 'loading' }, /role="status">読み込み中/],
    [{ status: 'error' }, /role="status">取得できませんでした/],
  ]) {
    const html = render(state);
    assert.match(html, message);
    assert.doesNotMatch(html, /<table|ranking-mine/);
  }
});
