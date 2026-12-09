import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { consumeOfficialPlay, isOfficialAvailable } from '../src/officialPlay.ts';
import { getDailySeed } from '../src/stations.ts';

test('starting consumes the JST day even without completing the run', () => {
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
  const today = getDailySeed(new Date('2026-12-09T14:59:59Z'));
  const tomorrow = getDailySeed(new Date('2026-12-09T15:00:00Z'));

  assert.equal(isOfficialAvailable(today, storage), true);
  assert.equal(consumeOfficialPlay(today, storage), true);
  assert.equal(data.get('trm_official_2026-12-09'), '1');
  assert.equal(isOfficialAvailable(today, storage), false);
  assert.equal(consumeOfficialPlay(today, storage), false);
  assert.equal(isOfficialAvailable(tomorrow, storage), true);
  assert.equal(consumeOfficialPlay(tomorrow, storage), true);
});

test('only the official result renders the editable registration form', async (t) => {
  globalThis.localStorage = { getItem: () => '東京' };
  t.after(() => { delete globalThis.localStorage; });
  const vite = await createServer({
    server: { middlewareMode: true, ws: false },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  t.after(() => vite.close());
  const { ResultRegistration } = await vite.ssrLoadModule('/src/ScoreRegistration.tsx');
  const props = { day: '2026-12-09', stats: { score: 9, delivered: 6, elapsedSeconds: 120 } };
  const render = (mode) => renderToStaticMarkup(createElement(ResultRegistration, { ...props, mode }));
  const official = render('official');
  assert.match(official, /<input[^>]*value="東京"/);
  assert.match(official, /スコアを登録/);
  assert.equal(render('practice'), '');
});
