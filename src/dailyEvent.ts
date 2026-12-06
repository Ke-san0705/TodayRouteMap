import { seededRandom } from './stations.ts';

export interface TransitRules {
  readonly spawnIntervalMultiplier: number;
  readonly trainSpeedMultiplier: number;
  readonly waitingCapacity: number;
  readonly congestionSeconds: number;
  readonly scoreMultiplier: number;
}

export const NORMAL_RULES: TransitRules = {
  spawnIntervalMultiplier: 1,
  trainSpeedMultiplier: 1,
  waitingCapacity: 5,
  congestionSeconds: 10,
  scoreMultiplier: 1,
};

interface DailyEvent {
  readonly name: string;
  readonly description: string;
  readonly rules: TransitRules;
}

const events: readonly DailyEvent[] = [
  {
    name: '増発デー',
    description: '乗客が出現する間隔は0.7倍、スコアは1.5倍。',
    rules: { ...NORMAL_RULES, spawnIntervalMultiplier: 0.7, scoreMultiplier: 1.5 },
  },
  {
    name: '遅延デー',
    description: '電車の速度は0.75倍。待機7人超が15秒続くと終了。',
    rules: { ...NORMAL_RULES, trainSpeedMultiplier: 0.75, waitingCapacity: 7, congestionSeconds: 15 },
  },
];

export function getDailyEvent(seed: string): DailyEvent {
  return events[seededRandom(seed + '/event')(events.length)];
}
