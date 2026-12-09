import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { DailyRanking } from './DailyRanking';
import { getDailySeed } from './stations';
import { getNickname, normalizeNickname, submitScore } from './supabase';
import type { SubmitResult } from './supabase';
import type { PlayStats } from './transit';

export type PlayMode = 'official' | 'practice';

export function ResultRegistration({ mode, day, stats }: {
  mode: PlayMode;
  day: string;
  stats: PlayStats;
}) {
  if (mode === 'practice') return null;
  return <ScoreRegistration day={day} stats={stats} />;
}

function ScoreRegistration({ day, stats }: { day: string; stats: PlayStats }) {
  const [nickname, setNickname] = useState(getNickname);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [error, setError] = useState('');
  const submitting = useRef(false);

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || result) return;
    if (day !== getDailySeed()) {
      setError('今日のお題が変わりました。');
      return;
    }

    const normalized = normalizeNickname(nickname);
    if (normalized === null) {
      setError('名前は1〜12文字で入力してください。');
      return;
    }

    submitting.current = true;
    setPending(true);
    setError('');
    try {
      setResult(await submitScore(normalized, stats));
    } catch {
      setError('登録できませんでした。');
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  if (result) {
    return (
      <>
        <p role="status">
          {result.status === 'already_registered' && '登録済みです。'}
          今日 {result.rank} 位
        </p>
        <DailyRanking day={day} />
      </>
    );
  }

  return (
    <form className="score-registration" onSubmit={register}>
      <label htmlFor="nickname">ニックネーム</label>
      <input id="nickname" name="nickname" value={nickname} readOnly={pending}
        onChange={(event) => setNickname(event.target.value)} />
      <button type="submit" disabled={pending}>{pending ? '登録中…' : 'スコアを登録'}</button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
