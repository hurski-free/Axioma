/**
 * Pure Canvas 2D renderer for Axioma simulation points and target zones.
 * Decoupled from Vue and core simulation logic.
 */

import type { TargetZone } from '../core/analyzer/level';
import type { Dimension } from '../core/types';
import type { RenderPoint } from '../core/vm/js-vm';

export interface CameraState {
  offsetX: number;
  offsetY: number;
  scale: bigint; // how many simulation units fit into 1 screen pixel (>= 1n)
}

function bigintSqrt(value: bigint): bigint {
  if (value <= 0n) return 0n;
  if (value < 4n) return 1n;
  let x0 = value;
  let x1 = (x0 + value / x0) >> 1n;
  while (x1 < x0) {
    x0 = x1;
    x1 = (x0 + value / x0) >> 1n;
  }
  return x0;
}

export class Canvas2DRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;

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

  public render(
    points: RenderPoint[],
    zones: TargetZone[],
    camera: CameraState,
    dimension: Dimension
  ): void {
    const { ctx, width, height } = this;
    const centerX = width / 2 + camera.offsetX;
    const centerY = height / 2 + camera.offsetY;
    const scale = camera.scale > 0n ? camera.scale : 1n;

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

    // Draw level target zones
    for (const zone of zones) {
      const zx = centerX + Number(zone.x / scale);
      const zy = dimension === '1D' ? centerY : centerY - Number(zone.y / scale);
      const zoneRadiusUnits = bigintSqrt(zone.radiusSq);
      const radiusPx = Math.max(6, Number(zoneRadiusUnits / scale));

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(zx, zy, radiusPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Draw visible artifacts (skip pure black [0, 0, 0] "dark matter" artifacts)
    for (const pt of points) {
      if (pt.r === 0 && pt.g === 0 && pt.b === 0) continue;

      const sx = centerX + Number(pt.x / scale);
      const sy = dimension === '1D' ? centerY : centerY - Number(pt.y / scale);

      if (sx < -20 || sx > width + 20 || sy < -20 || sy > height + 20) continue;

      const color = `rgb(${pt.r}, ${pt.g}, ${pt.b})`;

      // Soft glow
      ctx.fillStyle = `rgba(${pt.r}, ${pt.g}, ${pt.b}, 0.22)`;
      ctx.beginPath();
      ctx.arc(sx, sy, 8, 0, Math.PI * 2);
      ctx.fill();

      // Core point
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
