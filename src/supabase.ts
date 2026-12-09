import type { PlayStats } from './transit';

const PROJECT_URL = 'https://yyeaeewfqamdtiprshdd.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl5ZWFlZXdmcWFtZHRpcHJzaGRkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTUzMzIzOTUsImV4cCI6MjExMDkwODM5NX0.26DwoU9Qcy8_lrKvIYiI0moclxSzVX6Fm7AMR5jRPik';
const DEVICE_KEY = 'trm_device_id';
const NICKNAME_KEY = 'trm_nickname';

type RankingEntry = {
  nickname: string;
  score: number;
  delivered: number;
  created_at: string;
};

export type SubmitResult = {
  status: 'registered' | 'already_registered';
  rank: number;
  entry: RankingEntry & { id: number; day: string; elapsed_seconds: number };
};

export type MyStatus = {
  registration: { score: number; delivered: number; rank: number } | null;
  total: number;
  streak: number;
};

function getDeviceId() {
  const saved = localStorage.getItem(DEVICE_KEY);
  if (saved) return saved;
  const id = crypto.randomUUID();
  localStorage.setItem(DEVICE_KEY, id);
  return id;
}

export function getNickname() {
  return localStorage.getItem(NICKNAME_KEY) ?? '';
}

export function normalizeNickname(value: string): string | null {
  const nickname = value.trim();
  if (!nickname || [...nickname].length > 12 ||
      [...nickname].some((character) => {
        const code = character.charCodeAt(0);
        return code < 0x20 || (code >= 0x7f && code <= 0x9f);
      })) return null;
  return nickname;
}

async function rpc<T>(name: string, params: Record<string, string | number>): Promise<T> {
  const response = await fetch(`${PROJECT_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });
  if (!response.ok) throw new Error(`Score API returned ${response.status}`);
  return response.json();
}

export async function submitScore(value: string, stats: PlayStats): Promise<SubmitResult> {
  const nickname = normalizeNickname(value);
  if (nickname === null) throw new Error('Invalid nickname');
  const result = await rpc<SubmitResult>('trm_submit_score', {
    p_nickname: nickname,
    p_score: stats.score,
    p_delivered: stats.delivered,
    p_elapsed_seconds: stats.elapsedSeconds,
    p_device_id: getDeviceId(),
  });
  localStorage.setItem(NICKNAME_KEY, result.entry.nickname);
  return result;
}

export function getRanking(day: string) {
  return rpc<RankingEntry[]>('trm_get_ranking', { p_day: day });
}

export async function getMyStatus() {
  return rpc<MyStatus>('trm_get_my_status', { p_device_id: getDeviceId() });
}
