import { useEffect, useId, useState } from 'react';
import { getDailySeed } from './stations';
import { getMyStatus, getRanking } from './supabase';

type Ranking = Awaited<ReturnType<typeof getRanking>>;
type Registration = Awaited<ReturnType<typeof getMyStatus>>['registration'];

type RankingState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; entries: Ranking; registration: Registration };

export function DailyRanking({ day }: { day: string }) {
  // Reset the panel and invalidate the old request when the daily seed changes.
  return <RankingRequest key={day} day={day} />;
}

function RankingRequest({ day }: { day: string }) {
  const [state, setState] = useState<RankingState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    const isToday = day === getDailySeed();
    Promise.all([getRanking(day), isToday ? getMyStatus() : null]).then(
      ([entries, myStatus]) => {
        if (active) {
          // This RPC always returns today's status, even if midnight passed during the request.
          const registration = day === getDailySeed() ? myStatus?.registration ?? null : null;
          setState({ status: 'ready', entries, registration });
        }
      },
      () => {
        if (active) setState({ status: 'error' });
      },
    );
    return () => { active = false; };
  }, [day]);

  return <RankingPanel state={state} />;
}

const RANKING_LIMIT = 10;

export function RankingPanel({ state }: { state: RankingState }) {
  const heading = useId();

  return (
    <section className="ranking" aria-labelledby={heading}>
      <h2 id={heading}>今日のランキング</h2>
      {state.status === 'loading' && <p role="status">読み込み中</p>}
      {state.status === 'error' && <p role="status">取得できませんでした</p>}
      {state.status === 'ready' && (
        state.entries.length === 0 ? <p>まだ登録がありません</p> : (
          <table aria-labelledby={heading}>
            <thead>
              <tr>
                <th scope="col">順位</th>
                <th scope="col">ニックネーム</th>
                <th scope="col">スコア</th>
                <th scope="col">届けた人数</th>
              </tr>
            </thead>
            <tbody>
              {/* Both RPCs use the same order. Use rank because nicknames can be shared. */}
              {state.entries.slice(0, RANKING_LIMIT).map((entry, index) => {
                const rank = index + 1;
                const mine = rank === state.registration?.rank &&
                  entry.score === state.registration.score &&
                  entry.delivered === state.registration.delivered;
                return (
                  <tr key={rank} className={mine ? 'ranking-mine' : undefined}>
                    <td>{rank} 位</td>
                    <td>{entry.nickname}{mine && <small>（自分）</small>}</td>
                    <td>{entry.score}</td>
                    <td>{entry.delivered} 人</td>
                  </tr>
                );
              })}
            </tbody>
            {state.registration && state.registration.rank > RANKING_LIMIT && (
              <tfoot>
                <tr className="ranking-mine">
                  <td>{state.registration.rank} 位</td>
                  <td>自分</td>
                  <td>{state.registration.score}</td>
                  <td>{state.registration.delivered} 人</td>
                </tr>
              </tfoot>
            )}
          </table>
        )
      )}
    </section>
  );
}
