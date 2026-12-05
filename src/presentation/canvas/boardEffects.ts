import type { VarietyId } from '../../domain/potato/variety';
import type { StrokeResult, ToolId } from '../../domain/tools/peelTool';
import { traceRoundedRect } from './boardViewport';

export interface PeelParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  vRot: number;
  kind: 'dirt' | 'skin' | 'flesh';
  color: string;
  size: number;
  ageMs: number;
  maxLifeMs: number;
}

export interface ToolCursorState {
  readonly visible: boolean;
  readonly x: number;
  readonly y: number;
  readonly angleRad: number;
  readonly pressing: boolean;
}

const MAX_PARTICLES = 90;

const SKIN_RIBBON_COLORS: Readonly<Record<VarietyId, string>> = {
  young_yellow: '#d4ae66',
  russet: '#a67948',
  red_import: '#9c4038',
  sprouted: '#987348',
  green_contraband: '#a47c4a',
};

/**
 * Spawns curling skin ribbons, dirt crumbs, and flesh gouge chips from a blade stroke.
 */
export function spawnStrokeParticles(
  particles: PeelParticle[],
  localX: number,
  localY: number,
  dirX: number,
  dirY: number,
  result: StrokeResult,
  variety: VarietyId,
): void {
  const spawn = (kind: PeelParticle['kind'], color: string, size: number, lifeMs: number): void => {
    if (particles.length >= MAX_PARTICLES) {
      particles.shift();
    }
    const jitter = ((particles.length * 37) % 100) / 100 - 0.5;
    const speed = kind === 'skin' ? 95 : 130;
    const angle = Math.atan2(dirY, dirX) + jitter * 1.4;
    particles.push({
      x: localX + jitter * 8,
      y: localY + jitter * 8,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 45,
      rotation: angle,
      vRot: jitter * 9,
      kind,
      color,
      size,
      ageMs: 0,
      maxLifeMs: lifeMs,
    });
  };

  if (result.dirtRemoved > 20) {
    spawn('dirt', '#4e3824', 3.4, 340);
  }
  if (result.skinRemoved > 20) {
    spawn('skin', SKIN_RIBBON_COLORS[variety], 10, 480);
  }
  if (result.fleshRemoved > 24) {
    spawn('flesh', '#efe0a0', 5.2, 420);
  }
}

/**
 * Advances active peel particles in place and returns whether any remain alive.
 */
export function stepParticles(particles: PeelParticle[], dtMs: number): boolean {
  const dtSec = dtMs / 1000;
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    if (p === undefined) {
      continue;
    }
    p.ageMs += dtMs;
    if (p.ageMs >= p.maxLifeMs) {
      particles.splice(i, 1);
      continue;
    }
    p.vy += 380 * dtSec;
    p.x += p.vx * dtSec;
    p.y += p.vy * dtSec;
    p.rotation += p.vRot * dtSec;
  }
  return particles.length > 0;
}

/**
 * Draws active peeling ribbons and chips onto the cutting board.
 */
export function drawParticles(ctx: CanvasRenderingContext2D, particles: readonly PeelParticle[]): void {
  for (const p of particles) {
    const alpha = Math.max(0, 1 - p.ageMs / p.maxLifeMs);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);

    if (p.kind === 'skin') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-p.size * 0.6, 0);
      ctx.quadraticCurveTo(0, -p.size * 0.65, p.size * 0.6, 0.2 * p.size);
      ctx.stroke();
    } else if (p.kind === 'flesh') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(-p.size, 0);
      ctx.lineTo(0, -p.size * 0.65);
      ctx.lineTo(p.size * 0.9, p.size * 0.35);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * Renders a procedural code-drawn Paring Knife or Bourgeois Y-Peeler cursor.
 */
export function drawToolCursor(
  ctx: CanvasRenderingContext2D,
  cursor: ToolCursorState,
  tool: ToolId,
): void {
  if (!cursor.visible) {
    return;
  }

  ctx.save();
  ctx.translate(cursor.x, cursor.y);
  ctx.rotate(cursor.angleRad + (cursor.pressing ? -0.18 : -0.32));
  ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 5;

  if (tool === 'paring_knife') {
    ctx.fillStyle = '#d8dee6';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(24, -4);
    ctx.lineTo(24, 3);
    ctx.quadraticCurveTo(10, 4, 0, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#5c341d';
    traceRoundedRect(ctx, 23, -5, 28, 10, 4);
    ctx.fill();

    ctx.fillStyle = '#d4b47c';
    ctx.beginPath();
    ctx.arc(30, 0, 1.6, 0, Math.PI * 2);
    ctx.arc(41, 0, 1.6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#c9d2dc';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, 10);
    ctx.stroke();

    ctx.strokeStyle = '#708090';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(14, -4);
    ctx.lineTo(14, 4);
    ctx.lineTo(0, 11);
    ctx.stroke();

    ctx.fillStyle = '#2f6b56';
    traceRoundedRect(ctx, 13, -5, 26, 10, 5);
    ctx.fill();
  }

  ctx.restore();
}
