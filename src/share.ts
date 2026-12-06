import type { PlayStats } from './transit';

const GAME_URL = 'https://ke-san0705.github.io/TodayRouteMap/';

export function buildShareIntent(seed: string, eventName: string, { score, delivered }: PlayStats): string {
  const [, month, day] = seed.split('-');
  const date = `${Number(month)}/${Number(day)}`;
  const text = `今日の路線図（${date}）${eventName}でスコア${score}点・届けた乗客${delivered}人！ #今日の路線図 ${GAME_URL}`;
  return `https://twitter.com/intent/tweet?${new URLSearchParams({ text })}`;
}
