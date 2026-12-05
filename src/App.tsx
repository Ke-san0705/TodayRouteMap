import { useEffect, useRef, useState } from 'react';
import { RouteMap } from './RouteMap';
import { generateStations, getDailySeed } from './stations';

export function App() {
  const [screen, setScreen] = useState<'title' | 'play'>('title');
  const [{ seed, stations }, setMap] = useState(() => {
    const seed = getDailySeed();
    return { seed, stations: generateStations(seed) };
  });
  const heading = useRef<HTMLHeadingElement>(null);
  const hasPlayed = useRef(false);
  const playButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (screen === 'play') {
      heading.current?.focus();
    } else if (hasPlayed.current) {
      playButton.current?.focus();
    }
  }, [screen]);

  return (
    <main className="layout">
      {screen === 'title' ? (
        <section className="screen" aria-labelledby="screen-title">
          <div className="copy">
            <h1 id="screen-title">今日の路線図</h1>
            <p>駅をつなぎ、乗客を目的地へ。みんなで同じお題に挑む日替わり路線パズル。</p>
            <button
              className="start"
              type="button"
              ref={playButton}
              onClick={() => {
                hasPlayed.current = true;
                const today = getDailySeed();
                if (today !== seed) {
                  setMap({ seed: today, stations: generateStations(today) });
                }
                setScreen('play');
              }}
            >
              プレイ
            </button>
          </div>
          <RouteMap key={seed + "/title"} stations={stations} seed={seed} />
        </section>
      ) : (
        <section className="screen" aria-labelledby="screen-title">
          <div className="copy">
            <h1 id="screen-title" ref={heading} tabIndex={-1}>プレイ画面</h1>
            <p>駅から駅へドラッグして路線を引きます（最大3本）。路線を選び、端の駅からドラッグすると延長できます。</p>
            <button type="button" onClick={() => setScreen('title')}>タイトルへ戻る</button>
          </div>
          <RouteMap key={seed + "/play"} stations={stations} seed={seed} playable />
        </section>
      )}
    </main>
  );
}
