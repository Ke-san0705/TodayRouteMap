import { useEffect, useRef } from 'react';

import { MAP_WIDTH as width, MAP_HEIGHT as height, type Station } from './stations';

function drawStation(context: CanvasRenderingContext2D, { x, y, symbol }: Station) {
  const radius = 13;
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

function drawMap(canvas: HTMLCanvasElement, context: CanvasRenderingContext2D, stations: readonly Station[]) {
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

  context.fillStyle = color('primary');
  for (const station of stations) {
    drawStation(context, station);
  }
}

export function RouteMap({ stations, seed }: { stations: readonly Station[]; seed: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;

    const redraw = () => drawMap(canvas, context, stations);
    redraw();
    const observer = new ResizeObserver(redraw);
    observer.observe(canvas);

    window.addEventListener('resize', redraw);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', redraw);
    };
  }, [stations]);

  return <canvas ref={canvasRef} className="route-map" width={width} height={height} role="img" aria-label={`${seed} の路線図（駅 ${stations.length} 個）`} />;
}
