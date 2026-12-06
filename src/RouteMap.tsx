import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { NORMAL_RULES, type TransitRules } from './dailyEvent';
import { MAP_WIDTH as width, MAP_HEIGHT as height, type Station, type StationSymbol } from './stations';
import {
  advanceTransit, commitRoute, createTransit, getPlayStats, MAX_ROUTES,
  startRouteDrag, trainProgress, type PlayStats, type Transit,
} from './transit';

type Point = Pick<Station, 'x' | 'y'>;
type Drag = { pointerId: number; path: Station[]; cursor: Point; routeIndex: number };
type Color = (token: string) => string;
const routeDashes = [[], [12, 5], [3, 5]];
const routeLabels = ['実線', '破線', '点線'];

function drawSymbol(context: CanvasRenderingContext2D, { x, y }: Point, symbol: StationSymbol, radius: number) {
  context.beginPath();
  switch (symbol) {
    case 'circle':
      context.arc(x, y, radius, 0, 2 * Math.PI);
      break;
    case 'triangle':
      context.moveTo(x, y - radius);
      context.lineTo(x + radius, y + radius);
      context.lineTo(x - radius, y + radius);
      break;
    case 'square':
      context.rect(x - radius, y - radius, radius * 2, radius * 2);
      break;
    case 'diamond':
      context.moveTo(x, y - radius);
      context.lineTo(x + radius, y);
      context.lineTo(x, y + radius);
      context.lineTo(x - radius, y);
      break;
  }
  context.closePath();
  context.fill();
}

function drawLine(context: CanvasRenderingContext2D, points: readonly Point[], color: string, index: number, preview = false) {
  context.strokeStyle = color;
  context.lineWidth = preview ? 3 : 5;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.globalAlpha = preview ? 0.7 : 1;
  context.setLineDash(routeDashes[index]);
  context.beginPath();
  context.moveTo(points[0].x, points[0].y);
  for (const point of points.slice(1)) context.lineTo(point.x, point.y);
  context.stroke();
  context.setLineDash([]);
  context.globalAlpha = 1;
}

function drawPassenger(context: CanvasRenderingContext2D, x: number, y: number, symbol: StationSymbol, color: Color) {
  context.fillStyle = color('surface');
  context.fillRect(x - 5, y - 6, 10, 18);
  context.fillStyle = color('text');
  drawSymbol(context, { x, y: y - 2 }, symbol, 3.5);
  context.fillStyle = color('muted');
  drawSymbol(context, { x, y: y + 4 }, 'circle', 2);
  context.fillRect(x - 2.5, y + 7, 5, 4);
}

function segmentKey(a: Station, b: Station) {
  return a.id < b.id ? a.id + ':' + b.id : b.id + ':' + a.id;
}

function laneOffset(a: Station, b: Station, lane: number, laneCount: number) {
  const offset = (lane - (laneCount - 1) / 2) * (a.id < b.id ? 7 : -7);
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: -(b.y - a.y) * offset / length, y: (b.x - a.x) * offset / length };
}

function drawMap(
  context: CanvasRenderingContext2D, stations: readonly Station[], color: Color,
  simulation: Transit | null, drag: Drag | null,
) {
  context.fillStyle = color('surface');
  context.fillRect(0, 0, width, height);
  context.beginPath();
  for (let x = 0; x < width; x += 24) {
    context.moveTo(x, 0);
    context.lineTo(x, height);
  }
  for (let y = 0; y < height; y += 24) {
    context.moveTo(0, y);
    context.lineTo(width, y);
  }
  context.strokeStyle = color('border');
  context.lineWidth = 1;
  context.stroke();

  const routes = simulation?.routes ?? [];
  const rules = simulation?.rules ?? NORMAL_RULES;
  const segments = new Map<string, { from: Station; to: Station; index: number }[]>();
  for (const [index, { stops }] of routes.entries()) {
    for (let i = 1; i < stops.length; i++) {
      const from = stops[i - 1];
      const to = stops[i];
      const key = segmentKey(from, to);
      if (!segments.has(key)) segments.set(key, []);
      segments.get(key)!.push({ from, to, index });
    }
  }
  for (const segment of segments.values()) {
    for (const [lane, { from, to, index }] of segment.entries()) {
      const offset = laneOffset(from, to, lane, segment.length);
      drawLine(context, [{ x: from.x + offset.x, y: from.y + offset.y },
        { x: to.x + offset.x, y: to.y + offset.y }],
        color('route-' + (index + 1)), index);
    }
  }
  if (drag) {
    drawLine(context, [...drag.path, drag.cursor], color('route-' + (drag.routeIndex + 1)), drag.routeIndex, true);
  }

  for (const station of stations) {
    context.fillStyle = color(simulation ? 'text' : 'primary');
    drawSymbol(context, station, station.symbol, 13);
    const queue = simulation?.queues.get(station.id);
    if (queue && simulation?.overcrowdedSince.has(station.id)) {
      context.strokeStyle = color('warning');
      context.lineWidth = 3;
      context.beginPath();
      context.arc(station.x, station.y, 21, 0, 2 * Math.PI);
      context.stroke();
      context.fillStyle = color('warning');
      context.fillRect(station.x + 8, station.y - 25, 22, 16);
      context.fillStyle = color('bg');
      context.font = 'bold 11px sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText('!' + queue.length, station.x + 19, station.y - 17);
    }
    queue?.slice(0, rules.waitingCapacity).forEach((symbol, index, queue) => {
      drawPassenger(context, station.x + (index - (queue.length - 1) / 2) * 10, station.y + 20, symbol, color);
    });
  }

  for (const [index, route] of routes.entries()) {
    const { station, next, passengers } = route.train;
    const progress = trainProgress(route, rules.trainSpeedMultiplier);
    let x = station.x;
    let y = station.y - 16;
    if (next) {
      const segment = segments.get(segmentKey(station, next))!;
      const lane = segment.findIndex((entry) => entry.index === index);
      const offset = laneOffset(station, next, lane, segment.length);
      // Pull up beside the station symbol during the first and last few pixels.
      const distance = Math.hypot(next.x - station.x, next.y - station.y);
      const approach = Math.min(1, distance * Math.min(progress, 1 - progress) / 18);
      x += (next.x - station.x) * progress + offset.x * approach;
      y += (next.y - station.y) * progress + (offset.y + 16) * approach;
    }
    context.fillStyle = color('bg');
    context.fillRect(x - 10, y - 6, 20, 12);
    context.fillStyle = color('route-' + (index + 1));
    context.fillRect(x - 9, y - 5, 18, 10);
    context.fillStyle = color('bg');
    context.font = 'bold 9px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(index + 1), x, y);
    passengers.forEach((symbol, seat) => {
      const markerX = x + (seat - (passengers.length - 1) / 2) * 8;
      context.fillStyle = color('surface');
      context.fillRect(markerX - 4, y - 15, 8, 9);
      context.fillStyle = color('text');
      drawSymbol(context, { x: markerX, y: y - 10 }, symbol, 3);
    });
  }
}

export function RouteMap({ stations, seed, rules = NORMAL_RULES, eventName, onGameOver }: {
  stations: readonly Station[];
  seed: string;
  rules?: TransitRules;
  eventName?: string;
  onGameOver?: (result: PlayStats) => void;
}) {
  const playable = !!onGameOver;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const simulationRef = useRef<Transit | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const [routeCount, setRouteCount] = useState(0);
  const [selected, setSelected] = useState(0);
  const [score, setScore] = useState(0);
  const [hasWarning, setHasWarning] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    const simulation = playable ? createTransit(stations, seed, rules) : null;
    simulationRef.current = simulation;
    const styles = getComputedStyle(canvas);
    const palette = new Map<string, string>();
    const color = (token: string) => {
      if (!palette.has(token)) palette.set(token, styles.getPropertyValue('--color-' + token).trim());
      return palette.get(token)!;
    };
    const redraw = () => drawMap(context, stations, color, simulation, dragRef.current);
    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(bounds.width * window.devicePixelRatio));
      canvas.height = Math.max(1, Math.round(bounds.height * window.devicePixelRatio));
      context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      redraw();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    window.addEventListener('resize', resize);

    let frame = 0;
    let previous: number | undefined;
    let lastScore = 0;
    let lastWarning = false;
    const tick = (now: number) => {
      if (!simulation) return;
      advanceTransit(simulation, Math.min((now - (previous ?? now)) / 1000, 0.1));
      previous = now;
      const stats = getPlayStats(simulation);
      if (simulation.gameOver) {
        onGameOver?.(stats);
        return;
      }
      if (stats.score !== lastScore) {
        lastScore = stats.score;
        setScore(lastScore);
      }
      const warning = simulation.overcrowdedSince.size > 0;
      if (warning !== lastWarning) {
        lastWarning = warning;
        setHasWarning(warning);
      }
      redraw();
      frame = requestAnimationFrame(tick);
    };
    if (simulation) frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', resize);
      simulationRef.current = null;
      dragRef.current = null;
    };
  }, [onGameOver, playable, rules, seed, stations]);

  function pointerPosition(event: PointerEvent<HTMLCanvasElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) * width / bounds.width,
      y: (event.clientY - bounds.top) * height / bounds.height,
    };
  }

  function hitStation({ x, y }: Point) {
    return stations.find((station) => Math.hypot(station.x - x, station.y - y) <= 24);
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    const simulation = simulationRef.current;
    if (!simulation || dragRef.current || event.button !== 0) return;
    const cursor = pointerPosition(event);
    const station = hitStation(cursor);
    if (!station || !startRouteDrag(simulation, selected, station)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, path: [station], cursor, routeIndex: selected };
  }

  function updateDrag(event: PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return null;

    const cursor = pointerPosition(event);
    const station = hitStation(cursor);
    drag.cursor = station ?? cursor;
    if (station && station === drag.path.at(-2)) {
      drag.path.pop();
    } else if (station && !drag.path.includes(station) &&
      !simulationRef.current?.routes[drag.routeIndex]?.stops.includes(station)) {
      drag.path.push(station);
    }
    return drag;
  }

  function finishDrag(event: PointerEvent<HTMLCanvasElement>) {
    const drag = updateDrag(event);
    const simulation = simulationRef.current;
    if (!drag || !simulation) return;
    if (commitRoute(simulation, drag.routeIndex, drag.path)) {
      setRouteCount(simulation.routes.length);
    }
    dragRef.current = null;
  }

  function cancelDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
  }

  return (
    <div className="map-panel">
      {playable && (
        <>
          <p>スコア <strong className="score">{score}</strong>　{eventName}</p>
          <p className="congestion" role="status">
            {hasWarning ? '！ 混雑している駅があります' : `待機が${rules.waitingCapacity}人を超えた状態が${rules.congestionSeconds}秒続くと終了`}
          </p>
          <div className="route-picker" role="group" aria-label="編集する路線">
            {routeLabels.slice(0, Math.min(routeCount + 1, MAX_ROUTES)).map((label, index) => (
              <button key={label} type="button" aria-pressed={selected === index}
                data-route={index + 1} onClick={() => { dragRef.current = null; setSelected(index); }}>
                {index === routeCount ? '新規 ' : ''}{index + 1}号線（{label}）
              </button>
            ))}
          </div>
        </>
      )}
      <canvas ref={canvasRef} className={playable ? 'route-map route-map-playable' : 'route-map'}
        width={width} height={height} role="img"
        aria-label={`${seed} の路線図（駅 ${stations.length} 個${playable ? '、路線 ' + routeCount + ' 本' : ''}）`}
        onPointerDown={handlePointerDown} onPointerMove={updateDrag} onPointerUp={finishDrag}
        onPointerCancel={cancelDrag} onLostPointerCapture={cancelDrag} />
    </div>
  );
}
