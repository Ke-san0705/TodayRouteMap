export const MAP_WIDTH = 480;
export const MAP_HEIGHT = 360;

const COLUMNS = 5;
const ROWS = 4;
const CELL_WIDTH = MAP_WIDTH / COLUMNS;
const CELL_HEIGHT = MAP_HEIGHT / ROWS;
const JITTER = 18;

// Even at the extremes of the jitter, adjacent cells keep this much separation.
export const MIN_STATION_DISTANCE = Math.min(CELL_WIDTH, CELL_HEIGHT) - 2 * JITTER;

const symbols = ['circle', 'triangle', 'square', 'diamond'] as const;
export type StationSymbol = typeof symbols[number];

export interface Station {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly symbol: StationSymbol;
}

const dailyDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Tokyo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getDailySeed(date: Date = new Date()): string {
  const { year, month, day } = Object.fromEntries(
    dailyDate.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return `${year.padStart(4, '0')}-${month}-${day}`;
}

export function seededRandom(seed: string) {
  // FNV-1a hashes the date string into a 32-bit state. Mulberry32 advances it.
  let state = 2166136261;
  for (const character of seed) {
    state = Math.imul(state ^ character.charCodeAt(0), 16777619);
  }

  return (limit: number) => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return Math.floor(((value ^ (value >>> 14)) >>> 0) / 2 ** 32 * limit);
  };
}

/** Generates stations for a YYYY-MM-DD seed in logical map coordinates. */
export function generateStations(seed: string): readonly Station[] {
  const randomInt = seededRandom(seed);
  const count = 8 + randomInt(5);
  const symbolCount = 3 + randomInt(2);
  const cells = Array.from({ length: COLUMNS * ROWS }, (_, index) => index);
  const shuffledSymbols: StationSymbol[] = [...symbols];

  for (let index = shuffledSymbols.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [shuffledSymbols[index], shuffledSymbols[other]] = [shuffledSymbols[other], shuffledSymbols[index]];
  }

  return Array.from({ length: count }, (_, index) => {
    const other = index + randomInt(cells.length - index);
    [cells[index], cells[other]] = [cells[other], cells[index]];
    const cell = cells[index];

    return {
      id: index + 1,
      x: (cell % COLUMNS + 0.5) * CELL_WIDTH + randomInt(2 * JITTER + 1) - JITTER,
      y: (Math.floor(cell / COLUMNS) + 0.5) * CELL_HEIGHT + randomInt(2 * JITTER + 1) - JITTER,
      symbol: shuffledSymbols[index < symbolCount ? index : randomInt(symbolCount)],
    };
  });
}
