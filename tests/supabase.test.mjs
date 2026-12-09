import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMyStatus, getNickname, getRanking, normalizeNickname, submitScore } from '../src/supabase.ts';

const stats = { score: 9, delivered: 6, elapsedSeconds: 120 };
const day = '2026-12-09';

test('nickname trimming and validation count Unicode code points', () => {
  assert.equal(normalizeNickname('　 東京 駅　\t'), '東京 駅');
  assert.equal(normalizeNickname('🚃'.repeat(12)), '🚃'.repeat(12));
  assert.equal(normalizeNickname('🚃'.repeat(13)), null);
  assert.equal(normalizeNickname('　 '), null);
  assert.equal(normalizeNickname('東\n京'), null);
  assert.equal(normalizeNickname('東\u0085京'), null);
});

test('PostgREST RPC requests and registered, duplicate and failed responses', async (t) => {
  const data = new Map();
  globalThis.localStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
  t.after(() => { delete globalThis.localStorage; });

  const entry = { id: 1, day, nickname: '東京', score: 9, delivered: 6, elapsed_seconds: 120,
    created_at: '2026-12-09T00:00:00Z' };
  const registered = { status: 'registered', rank: 3, entry };
  const duplicate = { status: 'already_registered', rank: 4, entry };
  const ranking = [{ nickname: '東京', score: 9, delivered: 6, created_at: entry.created_at }];
  const status = { registration: { score: 9, delivered: 6, rank: 4 }, total: 5, streak: 2 };

  const replies = [
    Response.json(registered), Response.json(duplicate), Response.json(ranking),
    Response.json(status), new Response(null, { status: 503 }), new Error('offline'),
  ];
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push({ url, ...options });
    const response = replies.shift();
    if (response instanceof Error) throw response;
    return response;
  });

  assert.deepEqual(await submitScore('　東京 ', stats), registered);
  assert.equal(getNickname(), '東京');
  assert.deepEqual(await submitScore('別の名前', stats), duplicate);
  assert.equal(getNickname(), '東京');
  assert.deepEqual(await getRanking(day), ranking);
  assert.deepEqual(await getMyStatus(), status);
  await assert.rejects(submitScore('東京', stats), /503/);
  await assert.rejects(submitScore('東京', stats), /offline/);
  await assert.rejects(submitScore('　', stats), /Invalid nickname/);
  assert.equal(requests.length, 6);

  const device = data.get('trm_device_id');
  assert.match(device, /^[0-9a-f-]{36}$/);
  const [submission, retry, dailyRanking, myStatus] = requests;
  for (const request of requests) {
    assert.equal(request.method, 'POST');
    assert.equal(request.headers['Content-Type'], 'application/json');
    const key = request.headers.apikey;
    assert.equal(request.headers.Authorization, `Bearer ${key}`);
    assert.equal(JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role, 'anon');
  }

  const endpoint = 'https://yyeaeewfqamdtiprshdd.supabase.co/rest/v1/rpc/';
  assert.equal(submission.url, endpoint + 'trm_submit_score');
  assert.deepEqual(JSON.parse(submission.body), {
    p_nickname: '東京', p_score: 9, p_delivered: 6, p_elapsed_seconds: 120, p_device_id: device,
  });
  assert.equal(JSON.parse(retry.body).p_device_id, device);
  assert.equal(dailyRanking.url, endpoint + 'trm_get_ranking');
  assert.deepEqual(JSON.parse(dailyRanking.body), { p_day: day });
  assert.equal(myStatus.url, endpoint + 'trm_get_my_status');
  assert.deepEqual(JSON.parse(myStatus.body), { p_device_id: device });
});
