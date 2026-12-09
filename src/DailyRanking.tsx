import { useEffect, useId, useState } from 'react';
import type { DailyStatus } from './DailyStatus';
import { getDailySeed } from './stations';
import { getRanking } from './supabase';
import type { MyStatus } from './supabase';

type Ranking = Awaited<ReturnType<typeof getRanking>>;
type Registration = MyStatus['registration'];

type RankingState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; entries: Ranking; registration: Registration };

type RankingProps = { day: string; myStatus: DailyStatus };

export function DailyRanking({ day, myStatus }: RankingProps) {
  // Reset the panel and invalidate the old request when the daily seed changes.
  return <RankingRequest key={day} day={day} myStatus={myStatus} />;
}

function RankingRequest({ day, myStatus }: RankingProps) {
  const [ranking, setRanking] = useState<
    { status: 'loading' | 'error' } | { status: 'ready'; entries: Ranking }
  >({ status: 'loading' });

  useEffect(() => {
    let active = true;
    getRanking(day).then(
      (entries) => {
        if (active) setRanking({ status: 'ready', entries });
      },
      () => {
        if (active) setRanking({ status: 'error' });
      },
    );
    return () => { active = false; };
  }, [day]);

  if (ranking.status === 'error' || myStatus.kind === 'error') {
    return <RankingPanel state={{ status: 'error' }} />;
  }
  if (ranking.status !== 'ready' || myStatus.kind !== 'ready') {
    return <RankingPanel state={{ status: 'loading' }} />;
  }
  const registration = day === getDailySeed() ? myStatus.value?.registration ?? null : null;
  return <RankingPanel state={{ status: 'ready', entries: ranking.entries, registration }} />;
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
