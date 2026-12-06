import { useCallback, useEffect, useRef, useState } from 'react';
import { getDailyEvent } from './dailyEvent';
import { RouteMap } from './RouteMap';
import { buildShareIntent } from './share';
import { generateStations, getDailySeed } from './stations';
import type { PlayStats } from './transit';

type Screen = 'title' | 'play' | { result: PlayStats };

export function App() {
  const [screen, setScreen] = useState<Screen>('title');
  const [{ seed, stations }, setMap] = useState(() => {
    const seed = getDailySeed();
    return { seed, stations: generateStations(seed) };
  });
  const event = getDailyEvent(seed);
  const heading = useRef<HTMLHeadingElement>(null);
  const hasPlayed = useRef(false);
  const playButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (screen !== 'title') {
      heading.current?.focus();
    } else if (hasPlayed.current) {
      playButton.current?.focus();
    }
  }, [screen]);

  useEffect(() => {
    if (screen !== 'title') return;
    // Keep the title current at JST midnight while leaving an active run on its original seed.
    const nextMidnight = Date.parse(seed + 'T00:00:00+09:00') + 86_400_000;
    const refresh = () => {
      const today = getDailySeed();
      if (today !== seed) setMap({ seed: today, stations: generateStations(today) });
    };
    const timeout = window.setTimeout(refresh, getDailySeed() === seed ? nextMidnight - Date.now() : 0);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener('focus', refresh);
    };
  }, [screen, seed]);

  const finishPlay = useCallback((result: PlayStats) => setScreen({ result }), []);

  function startPractice() {
    hasPlayed.current = true;
    const today = getDailySeed();
    if (today !== seed) {
      setMap({ seed: today, stations: generateStations(today) });
    }
    setScreen('play');
  }

  function returnToTitle() {
    setScreen('title');
  }

  return (
    <main className="layout">
      {screen === 'title' ? (
        <section className="screen" aria-labelledby="screen-title">
          <div className="copy">
            <h1 id="screen-title">今日の路線図</h1>
            <p>駅をつなぎ、乗客を目的地へ。みんなで同じお題に挑む日替わり路線パズル。</p>
            <div>
              <p><strong>今日のイベント：{event.name}</strong></p>
              <p>{event.description}</p>
            </div>
            <button className="start" type="button" ref={playButton} onClick={startPractice}>
              練習プレイ
            </button>
          </div>
          <RouteMap key={seed + '/title'} stations={stations} seed={seed} />
        </section>
      ) : screen === 'play' ? (
        <section className="screen" aria-labelledby="screen-title">
          <div className="copy">
            <h1 id="screen-title" ref={heading} tabIndex={-1}>プレイ画面</h1>
            <p>駅から駅へドラッグして路線を引きます（最大3本）。路線を選び、端の駅からドラッグすると延長できます。</p>
            <button type="button" onClick={returnToTitle}>タイトルへ戻る</button>
          </div>
          <RouteMap key={seed + '/play'} stations={stations} seed={seed}
            rules={event.rules} eventName={event.name} onGameOver={finishPlay} />
        </section>
      ) : (
        <section className="copy result" aria-labelledby="screen-title">
          <h1 id="screen-title" ref={heading} tabIndex={-1}>プレイ結果</h1>
          <p>イベント：{event.name}</p>
          <p>駅の混雑が続いたため、ゲームオーバーです。</p>
          <dl className="result-stats">
            <div><dt>スコア</dt><dd className="score">{screen.result.score}</dd></div>
            <div><dt>届けた人数</dt><dd>{screen.result.delivered} 人</dd></div>
            <div>
              <dt>経過時間</dt>
              <dd>{Math.floor(screen.result.elapsedSeconds / 60)} 分 {screen.result.elapsedSeconds % 60} 秒</dd>
            </div>
          </dl>
          <div className="result-actions">
            <button className="start" type="button" onClick={startPractice}>もう一度</button>
            <a className="share" href={buildShareIntent(seed, event.name, screen.result)}
              target="_blank" rel="noopener noreferrer">Xで共有</a>
            <button type="button" onClick={returnToTitle}>タイトルへ戻る</button>
          </div>
        </section>
      )}
    </main>
  );
}
