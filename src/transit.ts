import { seededRandom, type Station, type StationSymbol } from './stations.ts';

export const MAX_ROUTES = 3;
const STOP_SECONDS = 0.75;
const SPEED = 85;
const TRAIN_CAPACITY = 6;
const WAITING_CAPACITY = 5;
const SPAWN_SECONDS = 2;

export interface Route {
  stops: Station[];
  train: {
    station: Station;
    next: Station | null;
    direction: 1 | -1;
    elapsed: number;
    passengers: StationSymbol[];
  };
}

export function createTransit(stations: readonly Station[], seed: string) {
  const simulation = {
    routes: [] as Route[],
    queues: new Map(stations.map(({ id }) => [id, [] as StationSymbol[]])),
    stations,
    symbols: [...new Set(stations.map(({ symbol }) => symbol))],
    randomInt: seededRandom(seed + '/passengers'),
    untilSpawn: SPAWN_SECONDS,
  };
  spawnPassenger(simulation);
  return simulation;
}

export type Transit = ReturnType<typeof createTransit>;

function spawnPassenger(simulation: Transit) {
  const { stations, queues, symbols, randomInt } = simulation;
  const available = stations.filter(({ id }) => queues.get(id)!.length < WAITING_CAPACITY);
  const station = available[randomInt(available.length)];
  if (!station) return;

  const destinations = symbols.filter((symbol) => symbol !== station.symbol);
  const destination = destinations[randomInt(destinations.length)];
  if (destination) queues.get(station.id)!.push(destination);
}

export function startRouteDrag(simulation: Transit, index: number, station: Station) {
  const route = simulation.routes[index];
  if (!route) return index === simulation.routes.length && index < MAX_ROUTES;
  return route.stops[0] === station || route.stops.at(-1) === station;
}

export function commitRoute(simulation: Transit, index: number, path: Station[]) {
  const start = path[0];
  if (path.length < 2 || !startRouteDrag(simulation, index, start)) return false;
  if (new Set(path).size !== path.length) return false;

  const route = simulation.routes[index];
  if (route) {
    const additions = path.slice(1);
    if (additions.some((stop) => route.stops.includes(stop))) return false;
    if (route.stops[0] === start) {
      route.stops.unshift(...additions.reverse());
    } else {
      route.stops.push(...additions);
    }
  } else {
    simulation.routes.push({
      stops: [...path],
      train: { station: start, next: null, direction: 1, elapsed: 0, passengers: [] },
    });
  }
  return true;
}

function boardPassengers(simulation: Transit, route: Route) {
  const { train, stops } = route;
  const queue = simulation.queues.get(train.station.id)!;
  for (let index = 0; index < queue.length && train.passengers.length < TRAIN_CAPACITY;) {
    const destination = queue[index];
    if (stops.some(({ symbol }) => symbol === destination)) {
      train.passengers.push(destination);
      queue.splice(index, 1);
    } else {
      index++;
    }
  }
}

function travelSeconds(from: Station, to: Station) {
  return Math.hypot(to.x - from.x, to.y - from.y) / SPEED;
}

function advanceTrain(simulation: Transit, route: Route, seconds: number) {
  const { stops, train } = route;
  train.elapsed += seconds;
  for (;;) {
    const { station, next } = train;
    const duration = next ? travelSeconds(station, next) : STOP_SECONDS;
    if (!next) boardPassengers(simulation, route);
    if (train.elapsed < duration) return;

    train.elapsed -= duration;
    if (next) {
      train.station = next;
      train.next = null;
      train.passengers = train.passengers.filter((symbol) => symbol !== next.symbol);
    } else {
      const index = stops.indexOf(station);
      if (index === 0) train.direction = 1;
      if (index === stops.length - 1) train.direction = -1;
      train.next = stops[index + train.direction];
    }
  }
}

export function advanceTransit(simulation: Transit, seconds: number) {
  // Split at each spawn so trains already en route cannot board future passengers.
  while (seconds >= simulation.untilSpawn) {
    const interval = simulation.untilSpawn;
    for (const route of simulation.routes) advanceTrain(simulation, route, interval);
    seconds -= interval;
    spawnPassenger(simulation);
    simulation.untilSpawn = SPAWN_SECONDS;
  }
  for (const route of simulation.routes) advanceTrain(simulation, route, seconds);
  simulation.untilSpawn -= seconds;
}

export function trainProgress({ train }: Route) {
  if (!train.next) return 0;
  return train.elapsed / travelSeconds(train.station, train.next);
}
