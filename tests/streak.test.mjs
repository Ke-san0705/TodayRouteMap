import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { getDailySeed } from '../src/stations.ts';

let vite;
let Streak;
let getDailyStatus;
let submitScore;
let RegisteredResult;

before(async () => {
  vite = await createServer({
    server: { middlewareMode: true, ws: false },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ Streak, getDailyStatus } = await vite.ssrLoadModule('/src/DailyStatus.tsx'));
  ({ submitScore } = await vite.ssrLoadModule('/src/supabase.ts'));
  ({ RegisteredResult } = await vite.ssrLoadModule('/src/ScoreRegistration.tsx'));
});

after(() => vite?.close());

function render(status) {
  return renderToStaticMarkup(createElement(Streak, { status }));
}

test('shows only positive streaks from a successful status response', () => {
  for (const [streak, html] of [[0, ''], [1, '<p>1日連続</p>'], [5, '<p>5日連続</p>']]) {
    assert.equal(render({ kind: 'ready', value: { registration: null, total: 0, streak } }), html);
  }
  assert.equal(render({ kind: 'loading' }), '');
  assert.equal(render({ kind: 'ready', value: null }), '');
});

test('the registered result can display the server streak extended by today’s score', async (t) => {
  const registration = { score: 9, delivered: 6, rank: 1 };
  const day = getDailySeed();
  let registered = false;
  let unavailable = false;
  t.mock.method(globalThis, 'fetch', async (url) => {
    switch (url.split('/').at(-1)) {
      case 'trm_submit_score':
        registered = true;
        return Response.json({ status: 'registered', rank: 1, entry: { nickname: '東京', day } });
      case 'trm_get_my_status':
        if (unavailable) return new Response(null, { status: 503 });
        return Response.json({
          registration: registered ? registration : null,
          total: Number(registered),
          streak: registered ? 3 : 2,
        });
      default:
        assert.fail(`Unexpected RPC: ${url}`);
    }
  });
  globalThis.localStorage = { getItem: () => 'test-device', setItem() {} };
  t.after(() => { delete globalThis.localStorage; });

  assert.equal(render(await getDailyStatus(day)), '<p>2日連続</p>');
  const result = await submitScore('東京', { score: 9, delivered: 6, elapsedSeconds: 120 });
  const renderResult = async () => renderToStaticMarkup(createElement(RegisteredResult, {
    day, result, status: await getDailyStatus(day),
  }));
  const html = await renderResult();
  assert.match(html, /3日連続/);
  assert.doesNotMatch(html, /2日連続/);
  unavailable = true;
  assert.doesNotMatch(await renderResult(), /日連続/);
});
