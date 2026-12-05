import { useEffect, useRef } from 'react';

const width = 480;
const height = 360;
type Point = readonly [number, number];
const mainRoute: readonly Point[] = [[46, 268], [125, 268], [256, 137], [354, 137], [432, 59]];
const branchRoute: readonly Point[] = [[65, 82], [145, 82], [200, 137], [256, 137], [352, 233], [431, 233]];

function drawMap(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D) {
  const bounds = canvas.getBoundingClientRect();
  const density = window.devicePixelRatio;
  canvas.width = Math.max(1, Math.round(bounds.width * density));
  canvas.height = Math.max(1, Math.round(bounds.height * density));
  context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);

  const styles = getComputedStyle(canvas);
  const color = (token: string) => styles.getPropertyValue(`--color-${token}`).trim();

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

  context.lineCap = 'round';
  context.lineJoin = 'round';

  function drawRoute(points: readonly Point[], token: string, dash: number[], stationRadius: number) {
    context.beginPath();
    context.moveTo(...points[0]);
    for (const point of points.slice(1)) {
      context.lineTo(...point);
    }
    context.strokeStyle = color(token);
    context.lineWidth = 9;
    context.setLineDash(dash);
    context.stroke();
    context.setLineDash([]);

    context.lineWidth = 4;
    for (const [x, y] of points) {
      context.beginPath();
      context.arc(x, y, stationRadius, 0, 2 * Math.PI);
      context.fill();
      context.stroke();
    }
  }

  drawRoute(branchRoute, 'muted', [7, 12], 7);
  drawRoute(mainRoute, 'primary', [], 10);

  context.beginPath();
  context.arc(256, 137, 4, 0, 2 * Math.PI);
  context.fillStyle = color('text');
  context.fill();
}

export function RouteMap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    const observer = new ResizeObserver(() => drawMap(canvas, context));
    observer.observe(canvas);

    const redraw = () => drawMap(canvas, context);
    window.addEventListener('resize', redraw);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', redraw);
    };
  }, []);

  return <canvas ref={canvasRef} className="route-map" width={width} height={height} aria-hidden="true" />;
}
