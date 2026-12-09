import { useEffect, useState } from 'react';
import { getDailySeed } from './stations';
import { getMyStatus } from './supabase';
import type { MyStatus } from './supabase';

export type DailyStatus =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ready'; value: MyStatus | null };

export async function getDailyStatus(day: string): Promise<DailyStatus> {
  if (day !== getDailySeed()) return { kind: 'ready', value: null };

  try {
    const value = await getMyStatus();
    return { kind: 'ready', value: day === getDailySeed() ? value : null };
  } catch {
    return { kind: 'error' };
  }
}

export function useDailyStatus(day: string | null): DailyStatus {
  const [response, setResponse] = useState<{ day: string; status: DailyStatus } | null>(null);

  useEffect(() => {
    if (day === null) return;

    let active = true;
    getDailyStatus(day).then((status) => {
      if (active) setResponse({ day, status });
    });

    return () => { active = false; };
  }, [day]);

  return response?.day === day ? response.status : { kind: 'loading' };
}

export function Streak({ status }: { status: DailyStatus }) {
  const days = status.kind === 'ready' ? status.value?.streak : undefined;
  return typeof days === 'number' && Number.isInteger(days) && days >= 1
    ? <p>{days}日連続</p>
    : null;
}
