/**
 * Pure Canvas 2D renderer for Axioma simulation points, trajectory trails, and condition projections.
 * Decoupled from Vue and core simulation logic.
 */

import type { VisualGuideItem } from '../core/analyzer/level';
import type { Dimension } from '../core/types';
import type { RenderPoint } from '../core/vm';

export interface CameraState {
  offsetX: number;
  offsetY: number;
  scale: bigint; // how many simulation units fit into 1 screen pixel (>= 1n)
}

interface TrailSample {
  x: bigint;
  y: bigint;
  r: number;
  g: number;
  b: number;
}

export class Canvas2DRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;

  private readonly trails = new Map<string, Array<TrailSample>>();
  private lastRecordedTick = -1;

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Failed to initialize 2D rendering context');
    }
    this.ctx = context;
  }

  public resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.ctx.canvas.width = width;
    this.ctx.canvas.height = height;
  }

  public clearTrails(): void {
    this.trails.clear();
    this.lastRecordedTick = -1;
  }

  private updateTrails(points: Array<RenderPoint>, tick: number, maxTrailLength: number): void {
    if (maxTrailLength <= 0 || tick === 0) {
      if (this.trails.size > 0) {
        this.trails.clear();
      }
      this.lastRecordedTick = tick;
      return;
    }

    for (const hist of this.trails.values()) {
      if (hist.length > maxTrailLength) {
        hist.splice(0, hist.length - maxTrailLength);
      }
    }

    if (tick === this.lastRecordedTick) return;
    this.lastRecordedTick = tick;

    const aliveIds = new Set<string>();

    for (let i = 0; i !== points.length; i++) {
      const pt = points[i];
      aliveIds.add(pt.id);

      if (pt.r === 0 && pt.g === 0 && pt.b === 0) continue;

      let hist = this.trails.get(pt.id);
      if (!hist) {
        hist = new Array<TrailSample>();
        this.trails.set(pt.id, hist);
      }

      hist.push({ x: pt.x, y: pt.y, r: pt.r, g: pt.g, b: pt.b });
      if (hist.length > maxTrailLength) {
        hist.shift();
      }
    }

    for (const id of this.trails.keys()) {
      if (!aliveIds.has(id)) {
        this.trails.delete(id);
      }
    }
  }

    private drawConditionGuides(
    guides: Array<VisualGuideItem>,
    centerX: number,
    centerY: number,
    scale: bigint,
    dimension: Dimension
  ): void {
    const { ctx, width, height } = this;

    for (let i = 0; i !== guides.length; i++) {
      const { visual, met } = guides[i];
      const strokeCol = met ? 'rgba(52, 211, 153, 0.65)' : 'rgba(56, 189, 248, 0.5)';
      const fillCol = met ? 'rgba(52, 211, 153, 0.10)' : 'rgba(56, 189, 248, 0.08)';

      ctx.save();
      ctx.strokeStyle = strokeCol;
      ctx.fillStyle = fillCol;
      ctx.lineWidth = 1.5;

      if (visual.shape === 'line_x') {
        const sx = centerX + Number(visual.value / scale);
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, height);
        ctx.stroke();
      } else if (visual.shape === 'line_y' && dimension !== '1D') {
        const sy = centerY - Number(visual.value / scale);
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(0, sy);
        ctx.lineTo(width, sy);
        ctx.stroke();
      } else if (visual.shape === 'band_x') {
        const x1 = centerX + Number(visual.min / scale);
        const x2 = centerX + Number(visual.max / scale);
        const left = Math.min(x1, x2);
        const bandW = Math.max(2, Math.abs(x2 - x1));
        ctx.fillRect(left, 0, bandW, height);
        ctx.beginPath();
        ctx.moveTo(x1, 0);
        ctx.lineTo(x1, height);
        ctx.moveTo(x2, 0);
        ctx.lineTo(x2, height);
        ctx.stroke();
      } else if (visual.shape === 'band_y' && dimension !== '1D') {
        const y1 = centerY - Number(visual.min / scale);
        const y2 = centerY - Number(visual.max / scale);
        const top = Math.min(y1, y2);
        const bandH = Math.max(2, Math.abs(y2 - y1));
        ctx.fillRect(0, top, width, bandH);
        ctx.beginPath();
        ctx.moveTo(0, y1);
        ctx.lineTo(width, y1);
        ctx.moveTo(0, y2);
        ctx.lineTo(width, y2);
        ctx.stroke();
      } else if (visual.shape === 'circle' && dimension !== '1D') {
        const cx = centerX + Number(visual.cx / scale);
        const cy = centerY - Number(visual.cy / scale);
        const rPx = Math.max(4, Number(visual.radius / scale));
        ctx.beginPath();
        ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (visual.shape === 'ring' && dimension !== '1D') {
        const cx = centerX + Number(visual.cx / scale);
        const cy = centerY - Number(visual.cy / scale);
        const rMinPx = Math.max(2, Number(visual.minRadius / scale));
        const rMaxPx = Math.max(rMinPx + 2, Number(visual.maxRadius / scale));
        ctx.beginPath();
        ctx.arc(cx, cy, rMaxPx, 0, Math.PI * 2, false);
        ctx.arc(cx, cy, rMinPx, 0, Math.PI * 2, true);
        ctx.fill('evenodd');
        ctx.beginPath();
        ctx.arc(cx, cy, rMaxPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, rMinPx, 0, Math.PI * 2);
        ctx.stroke();
      } else if (visual.shape === 'ellipse_ring' && dimension !== '1D') {
        const cx = centerX + Number(visual.cx / scale);
        const cy = centerY - Number(visual.cy / scale);
        const minRx = Math.max(2, Number(visual.minRx / scale));
        const minRy = Math.max(2, Number(visual.minRy / scale));
        const maxRx = Math.max(minRx + 2, Number(visual.maxRx / scale));
        const maxRy = Math.max(minRy + 2, Number(visual.maxRy / scale));

        ctx.beginPath();
        ctx.ellipse(cx, cy, maxRx, maxRy, 0, 0, Math.PI * 2, false);
        ctx.ellipse(cx, cy, minRx, minRy, 0, 0, Math.PI * 2, true);
        ctx.fill('evenodd');

        ctx.beginPath();
        ctx.ellipse(cx, cy, maxRx, maxRy, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(cx, cy, minRx, minRy, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  public render(
    points: Array<RenderPoint>,
    guides: Array<VisualGuideItem>,
    camera: CameraState,
    dimension: Dimension,
    tick = 0,
    trailLength = 0
  ): void {
    const { ctx, width, height } = this;
    const centerX = width / 2 + camera.offsetX;
    const centerY = height / 2 + camera.offsetY;
    const scale = camera.scale > 0n ? camera.scale : 1n;

    this.updateTrails(points, tick, trailLength);

    // Clear background
    ctx.fillStyle = '#090b10';
    ctx.fillRect(0, 0, width, height);

    // Draw subtle coordinate axes
    ctx.strokeStyle = '#181e2c';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, centerY);
    ctx.lineTo(width, centerY);
    if (dimension !== '1D') {
      ctx.moveTo(centerX, 0);
      ctx.lineTo(centerX, height);
    }
    ctx.stroke();

    // Draw requirement projections (lines, infinite bands, circles, rings)
    if (guides.length > 0) {
      this.drawConditionGuides(guides, centerX, centerY, scale, dimension);
    }

    // Draw trajectory trails underneath active particles
    if (trailLength > 0 && this.trails.size > 0) {
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';

      for (const hist of this.trails.values()) {
        const len = hist.length;
        if (len < 2) continue;

        const buckets = 4;
        for (let b = 0; b !== buckets; b++) {
          const startSeg = Math.floor((b * (len - 1)) / buckets);
          const endSeg = Math.floor(((b + 1) * (len - 1)) / buckets);
          if (startSeg >= endSeg) continue;

          const sample = hist[endSeg];
          const alpha = ((b + 1) / buckets) * 0.48;
          ctx.strokeStyle = `rgba(${sample.r}, ${sample.g}, ${sample.b}, ${alpha.toFixed(2)})`;
          ctx.beginPath();

          let moved = false;
          for (let i = startSeg; i <= endSeg; i++) {
            const s = hist[i];
            const sx = centerX + Number(s.x / scale);
            const sy = dimension === '1D' ? centerY : centerY - Number(s.y / scale);

            if (!moved) {
              ctx.moveTo(sx, sy);
              moved = true;
            } else {
              ctx.lineTo(sx, sy);
            }
          }
          ctx.stroke();
        }
      }
    }

    // Draw visible artifacts
    for (const pt of points) {
      if (pt.r === 0 && pt.g === 0 && pt.b === 0) continue;

      const sx = centerX + Number(pt.x / scale);
      const sy = dimension === '1D' ? centerY : centerY - Number(pt.y / scale);

      if (sx < -20 || sx > width + 20 || sy < -20 || sy > height + 20) continue;

      const color = `rgb(${pt.r}, ${pt.g}, ${pt.b})`;

      ctx.fillStyle = `rgba(${pt.r}, ${pt.g}, ${pt.b}, 0.22)`;
      ctx.beginPath();
      ctx.arc(sx, sy, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
