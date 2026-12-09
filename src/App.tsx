import { useCallback, useEffect, useRef, useState } from 'react';
import { DailyRanking } from './DailyRanking';
import { Streak, useDailyStatus } from './DailyStatus';
import { getDailyEvent } from './dailyEvent';
import { consumeOfficialPlay, isOfficialAvailable } from './officialPlay';
import { ResultRegistration } from './ScoreRegistration';
import type { PlayMode } from './ScoreRegistration';
import { RouteMap } from './RouteMap';
import { buildShareIntent } from './share';
import { generateStations, getDailySeed } from './stations';
import type { PlayStats } from './transit';

type Screen =
  | { kind: 'title' }
  | { kind: 'play'; mode: PlayMode }
  | { kind: 'result'; mode: PlayMode; result: PlayStats };

export function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'title' });
  const [{ seed, stations }, setMap] = useState(() => {
    const seed = getDailySeed();
    return { seed, stations: generateStations(seed) };
  });
  const event = getDailyEvent(seed);
  const [officialAvailable, setOfficialAvailable] = useState(() => isOfficialAvailable(seed));
  const heading = useRef<HTMLHeadingElement>(null);
  const hasPlayed = useRef(false);
  const playButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (screen.kind !== 'title') {
      heading.current?.focus();
    } else if (hasPlayed.current) {
      playButton.current?.focus();
    }
  }, [screen]);

  useEffect(() => {
    if (screen.kind !== 'title') return;
    // Keep the title current at JST midnight while leaving an active run on its original seed.
    const nextMidnight = Date.parse(seed + 'T00:00:00+09:00') + 86_400_000;
    const refresh = () => {
      const today = getDailySeed();
      setOfficialAvailable(isOfficialAvailable(today));
      if (today !== seed) setMap({ seed: today, stations: generateStations(today) });
    };
    const timeout = window.setTimeout(refresh, getDailySeed() === seed ? nextMidnight - Date.now() : 0);
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [screen, seed]);

  const finishPlay = useCallback((result: PlayStats) => {
    setScreen((current) => current.kind === 'play' ? { kind: 'result', mode: current.mode, result } : current);
  }, []);

  function startPlay(mode: PlayMode) {
    const today = getDailySeed();
    if (mode === 'official') {
      const started = consumeOfficialPlay(today);
      setOfficialAvailable(false);
      if (!started) return;
    }
    hasPlayed.current = true;
    if (today !== seed) {
      setMap({ seed: today, stations: generateStations(today) });
    }
    setScreen({ kind: 'play', mode });
  }

  function returnToTitle() {
    setScreen({ kind: 'title' });
  }

  return (
    <main className="layout">
      {screen.kind === 'title' ? (
        <TitleScreen key={seed} seed={seed} stations={stations} event={event}
          officialAvailable={officialAvailable} playButton={playButton} startPlay={startPlay} />
      ) : screen.kind === 'play' ? (
        <section className="screen" aria-labelledby="screen-title">
          <div className="copy">
            <h1 id="screen-title" ref={heading} tabIndex={-1}>プレイ画面</h1>
            <p className="play-mode">{screen.mode === 'official' ? '本番' : '練習'}</p>
            <p>駅から駅へドラッグして路線を引きます（最大3本）。路線を選び、端の駅からドラッグすると延長できます。</p>
            <button type="button" onClick={returnToTitle}>タイトルへ戻る</button>
          </div>
          <RouteMap key={seed + '/play'} stations={stations} seed={seed}
            rules={event.rules} eventName={event.name} onGameOver={finishPlay} />
        </section>
      ) : (
        <section className="copy result" aria-labelledby="screen-title">
          <h1 id="screen-title" ref={heading} tabIndex={-1}>プレイ結果</h1>
          <p><span className="play-mode">{screen.mode === 'official' ? '本番' : '練習'}</span> · {event.name}</p>
          <p>駅の混雑が続いたため、ゲームオーバーです。</p>
          <dl className="result-stats">
            <div><dt>スコア</dt><dd className="score">{screen.result.score}</dd></div>
            <div><dt>届けた人数</dt><dd>{screen.result.delivered} 人</dd></div>
            <div>
              <dt>経過時間</dt>
              <dd>{Math.floor(screen.result.elapsedSeconds / 60)} 分 {screen.result.elapsedSeconds % 60} 秒</dd>
            </div>
          </dl>
          <ResultRegistration mode={screen.mode} day={seed} stats={screen.result} />
          <div className="result-actions">
            <button className="start" type="button" onClick={() => startPlay('practice')}>もう一度</button>
            <a className="share" href={buildShareIntent(seed, event.name, screen.result)}
              target="_blank" rel="noopener noreferrer">Xで共有</a>
            <button type="button" onClick={returnToTitle}>タイトルへ戻る</button>
          </div>
        </section>
      )}
    </main>
  );
}

function TitleScreen({ seed, stations, event, officialAvailable, playButton, startPlay }: {
  seed: string;
  stations: ReturnType<typeof generateStations>;
  event: ReturnType<typeof getDailyEvent>;
  officialAvailable: boolean;
  playButton: React.Ref<HTMLButtonElement>;
  startPlay: (mode: PlayMode) => void;
}) {
  const status = useDailyStatus(seed);

  return (
    <section className="screen" aria-labelledby="screen-title">
      <div className="copy">
        <h1 id="screen-title">今日の路線図</h1>
        <p>駅をつなぎ、乗客を目的地へ。みんなで同じお題に挑む日替わり路線パズル。</p>
        <div>
          <p><strong>今日のイベント：{event.name}</strong></p>
          <p>{event.description}</p>
        </div>
        <div className="result-actions">
          <button className="official-start" type="button" disabled={!officialAvailable}
            onClick={() => startPlay('official')}>
            {officialAvailable ? '本番プレイ' : '本番は今日は終わり'}
          </button>
          <button className="start" type="button" ref={playButton} onClick={() => startPlay('practice')}>
            練習プレイ
          </button>
        </div>
        <Streak status={status} />
      </div>
      <RouteMap key={seed + '/title'} stations={stations} seed={seed} />
      <DailyRanking day={seed} myStatus={status} />
    </section>
  );
}
