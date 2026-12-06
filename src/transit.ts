import { NORMAL_RULES, type TransitRules } from './dailyEvent.ts';
import { seededRandom, type Station, type StationSymbol } from './stations.ts';

export const MAX_ROUTES = 3;
const STOP_SECONDS = 0.75;
const SPEED = 85;
const TRAIN_CAPACITY = 6;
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

export function createTransit(stations: readonly Station[], seed: string, rules: TransitRules = NORMAL_RULES) {
  const spawnInterval = SPAWN_SECONDS * rules.spawnIntervalMultiplier;
  const simulation = {
    routes: [] as Route[],
    queues: new Map(stations.map(({ id }) => [id, [] as StationSymbol[]])),
    stations,
    symbols: [...new Set(stations.map(({ symbol }) => symbol))],
    randomInt: seededRandom(seed + '/passengers'),
    rules,
    spawnInterval,
    untilSpawn: spawnInterval,
    delivered: 0,
    score: 0,
    elapsed: 0,
    overcrowdedSince: new Map<number, number>(),
    gameOver: false,
  };
  spawnPassenger(simulation);
  return simulation;
}

export type Transit = ReturnType<typeof createTransit>;

function spawnPassenger(simulation: Transit) {
  const { stations, queues, symbols, randomInt } = simulation;
  const station = stations[randomInt(stations.length)];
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

function travelSeconds(from: Station, to: Station, speedMultiplier: number) {
  return Math.hypot(to.x - from.x, to.y - from.y) / (SPEED * speedMultiplier);
}

function timeToTrainEvent({ train }: Route, speedMultiplier: number) {
  const duration = train.next ? travelSeconds(train.station, train.next, speedMultiplier) : STOP_SECONDS;
  return duration - train.elapsed;
}

function finishTrainEvent(simulation: Transit, { stops, train }: Route) {
  train.elapsed = 0;
  if (train.next) {
    const arrival = train.next;
    train.station = arrival;
    train.next = null;
    const aboard = train.passengers.length;
    train.passengers = train.passengers.filter((symbol) => symbol !== arrival.symbol);
    const delivered = aboard - train.passengers.length;
    simulation.delivered += delivered;
    simulation.score += delivered * simulation.rules.scoreMultiplier;
  } else {
    const index = stops.indexOf(train.station);
    if (index === 0) train.direction = 1;
    if (index === stops.length - 1) train.direction = -1;
    train.next = stops[index + train.direction];
  }
}

export function advanceTransit(simulation: Transit, seconds: number) {
  if (simulation.gameOver) return;
  const { waitingCapacity, congestionSeconds, trainSpeedMultiplier } = simulation.rules;

  // Step between queue-changing events so congestion is measured even across long updates.
  for (;;) {
    for (const route of simulation.routes) {
      if (!route.train.next) boardPassengers(simulation, route);
    }
    let untilGameOver = Infinity;
    for (const [id, queue] of simulation.queues) {
      if (queue.length <= waitingCapacity) {
        simulation.overcrowdedSince.delete(id);
      } else {
        const since = simulation.overcrowdedSince.get(id) ?? simulation.elapsed;
        simulation.overcrowdedSince.set(id, since);
        untilGameOver = Math.min(untilGameOver, since + congestionSeconds - simulation.elapsed);
      }
    }

    if (seconds <= 0) return;
    const trainEvents = simulation.routes.map((route) => timeToTrainEvent(route, trainSpeedMultiplier));
    const interval = Math.min(seconds, simulation.untilSpawn, untilGameOver, ...trainEvents);
    simulation.elapsed += interval;
    if (interval === untilGameOver) {
      simulation.gameOver = true;
      return;
    }

    simulation.routes.forEach((route, index) => {
      route.train.elapsed += interval;
      if (interval === trainEvents[index]) finishTrainEvent(simulation, route);
    });
    simulation.untilSpawn -= interval;
    if (simulation.untilSpawn === 0) {
      spawnPassenger(simulation);
      simulation.untilSpawn = simulation.spawnInterval;
    }
    seconds -= interval;
  }
}

export interface PlayStats {
  score: number;
  delivered: number;
  elapsedSeconds: number;
}

export function getPlayStats({ score, delivered, elapsed }: Transit): PlayStats {
  return { score: Math.floor(score), delivered, elapsedSeconds: Math.floor(elapsed) };
}

export function trainProgress({ train }: Route, speedMultiplier = NORMAL_RULES.trainSpeedMultiplier) {
  if (!train.next) return 0;
  return train.elapsed / travelSeconds(train.station, train.next, speedMultiplier);
}
