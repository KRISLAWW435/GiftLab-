import type { CardThemeConfig } from '../scene/paletteConfig';
import type { CardDecorMotif } from '../types/project';

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return `rgba(255,255,255,${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

export function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  fill: string | CanvasGradient,
  alpha = 1,
): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function drawStarburstFlare(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  coreColor: string,
  rayColor: string,
  alpha = 0.9,
): void {
  ctx.save();
  ctx.globalAlpha *= alpha;

  // Soft outer halo
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 0.95);
  halo.addColorStop(0, hexToRgba(coreColor, 0.72));
  halo.addColorStop(0.22, hexToRgba(rayColor, 0.34));
  halo.addColorStop(0.55, hexToRgba(rayColor, 0.1));
  halo.addColorStop(1, hexToRgba(rayColor, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.95, 0, Math.PI * 2);
  ctx.fill();

  // Horizontal & vertical elongated lens rays
  const drawRay = (angle: number, len: number, width: number, a: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    const g = ctx.createLinearGradient(-len, 0, len, 0);
    g.addColorStop(0, hexToRgba(rayColor, 0));
    g.addColorStop(0.45, hexToRgba(rayColor, a * 0.7));
    g.addColorStop(0.5, hexToRgba(coreColor, a));
    g.addColorStop(0.55, hexToRgba(rayColor, a * 0.7));
    g.addColorStop(1, hexToRgba(rayColor, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-len, 0);
    ctx.quadraticCurveTo(0, -width, len, 0);
    ctx.quadraticCurveTo(0, width, -len, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  drawRay(0, radius * 0.95, radius * 0.055, 0.85);
  drawRay(Math.PI / 2, radius * 0.95, radius * 0.055, 0.85);
  drawRay(Math.PI / 4, radius * 0.48, radius * 0.032, 0.45);
  drawRay(-Math.PI / 4, radius * 0.48, radius * 0.032, 0.45);

  // Crisp bright core dot
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(2.5, radius * 0.07), 0, Math.PI * 2);
  ctx.fillStyle = coreColor;
  ctx.fill();

  ctx.restore();
}

function drawSnowflakeGlyph(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  lineWidth: number,
  alpha: number,
  branches = 2,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -radius);
    ctx.stroke();

    // Outer chevron
    const y1 = -radius * 0.72;
    const arm1 = radius * 0.22;
    ctx.beginPath();
    ctx.moveTo(-arm1, y1 + arm1 * 0.9);
    ctx.lineTo(0, y1 - arm1 * 0.15);
    ctx.lineTo(arm1, y1 + arm1 * 0.9);
    ctx.stroke();

    if (branches >= 2) {
      const y2 = -radius * 0.44;
      const arm2 = radius * 0.16;
      ctx.beginPath();
      ctx.moveTo(-arm2, y2 + arm2 * 0.9);
      ctx.lineTo(0, y2 - arm2 * 0.15);
      ctx.lineTo(arm2, y2 + arm2 * 0.9);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Tiny crystal hub
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2, radius * 0.09), 0, Math.PI * 2);
  ctx.fillStyle = hexToRgba(color, 0.7);
  ctx.fill();
  ctx.restore();
}

function drawTopSpecularRim(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  colorA: string,
  colorB: string,
  alpha = 0.85,
): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  const g = ctx.createLinearGradient(x + 24, y, x + w - 24, y);
  g.addColorStop(0, hexToRgba(colorA, 0));
  g.addColorStop(0.32, colorA);
  g.addColorStop(0.68, colorB);
  g.addColorStop(1, hexToRgba(colorB, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x + 24, y + 1, w - 48, 2);
  ctx.restore();
}

function drawRadialWash(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  innerColor: string,
  outerColor: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / Math.max(1, rx));
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, innerColor);
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawInnerBorder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  inset: number,
  radius: number,
  color: string,
  lineWidth = 1.5,
  dashed = false,
): void {
  ctx.save();
  if (dashed) ctx.setLineDash([7, 6]);
  drawRoundedRectPath(ctx, x + inset, y + inset, w - inset * 2, h - inset * 2, radius);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
  ctx.restore();
}

export interface CardBackdropDrawParams {
  pattern: CardThemeConfig['paperPattern'];
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
  accentColor: string;
  badgeColor: string;
  borderColor: string;
  glowHex: string;
  isLightPaper: boolean;
}

/**
 * Mirrors CardThemeBackdrop.tsx onto a 2D canvas (called inside a clipped rounded-rect region).
 */
export function drawCardThemeBackdropCanvas(
  ctx: CanvasRenderingContext2D,
  p: CardBackdropDrawParams,
): void {
  const { pattern, x, y, w, h, accentColor, badgeColor, borderColor, glowHex, isLightPaper } = p;
  const inset = 16;
  const innerR = Math.max(10, p.radius - inset * 0.55);

  if (pattern === 'paper') {
    ctx.save();
    ctx.strokeStyle = 'rgba(140, 108, 80, 0.06)';
    ctx.lineWidth = 1;
    for (let ly = y + 28; ly < y + h; ly += 28) {
      ctx.beginPath();
      ctx.moveTo(x, ly);
      ctx.lineTo(x + w, ly);
      ctx.stroke();
    }
    ctx.restore();
    drawInnerBorder(ctx, x, y, w, h, inset, innerR, hexToRgba(accentColor, 0.28), 1.5);
    return;
  }

  if (pattern === 'stars') {
    drawRadialWash(ctx, x + w * 0.86, y + h * 0.18, w * 0.65, h * 0.52, hexToRgba(accentColor, 0.22), hexToRgba(accentColor, 0));
    drawRadialWash(ctx, x + w * 0.15, y + h * 0.88, w * 0.62, h * 0.5, hexToRgba(glowHex, 0.2), hexToRgba(glowHex, 0));
    const sheen = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
    sheen.addColorStop(0, 'rgba(255,255,255,0.12)');
    sheen.addColorStop(0.4, 'rgba(255,255,255,0.02)');
    sheen.addColorStop(1, 'rgba(12,10,30,0.28)');
    ctx.fillStyle = sheen;
    ctx.fillRect(x, y, w, h);

    // Crisp dot grid
    ctx.save();
    ctx.fillStyle = hexToRgba(accentColor, 0.26);
    const step = 36;
    for (let gx = x + 22; gx < x + w - 16; gx += step) {
      for (let gy = y + 22; gy < y + h - 16; gy += step) {
        ctx.beginPath();
        ctx.arc(gx, gy, 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    drawTopSpecularRim(ctx, x, y, w, 'rgba(255,255,255,0.85)', badgeColor, 0.78);
    drawInnerBorder(ctx, x, y, w, h, inset, innerR, hexToRgba(borderColor, 0.28), 1.5);
    drawStarburstFlare(ctx, x + w - 66, y + 66, 78, '#FFFBEB', accentColor, 0.9);
    return;
  }

  if (pattern === 'botanical') {
    drawRadialWash(ctx, x + w * 0.1, y + h * 0.1, w * 0.42, w * 0.42, hexToRgba(accentColor, 0.22), hexToRgba(accentColor, 0));
    drawRadialWash(ctx, x + w * 0.9, y + h * 0.9, w * 0.42, w * 0.42, hexToRgba(accentColor, 0.2), hexToRgba(accentColor, 0));
    drawInnerBorder(ctx, x, y, w, h, inset, innerR, hexToRgba(accentColor, 0.35), 1.6, true);
    ctx.save();
    ctx.strokeStyle = hexToRgba(accentColor, 0.42);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 26, y + 112);
    ctx.bezierCurveTo(x + 42, y + 62, x + 76, y + 38, x + 128, y + 26);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w - 26, y + h - 112);
    ctx.bezierCurveTo(x + w - 42, y + h - 62, x + w - 76, y + h - 38, x + w - 128, y + h - 26);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (pattern === 'aurora') {
    drawRadialWash(ctx, x + w * 0.14, y + h * 0.12, w * 0.62, h * 0.48, 'rgba(255,255,255,0.2)', hexToRgba(accentColor, 0));
    drawRadialWash(ctx, x + w * 0.18, y + h * 0.16, w * 0.56, h * 0.42, hexToRgba(accentColor, 0.26), hexToRgba(accentColor, 0));
    drawRadialWash(ctx, x + w * 0.86, y + h * 0.88, w * 0.56, h * 0.44, hexToRgba(badgeColor, 0.24), hexToRgba(badgeColor, 0));
    drawRadialWash(ctx, x + w * 0.88, y + h * 0.14, w * 0.45, h * 0.38, hexToRgba(glowHex, 0.24), hexToRgba(glowHex, 0));
    drawRadialWash(ctx, x + w * 0.5, y + h * 0.52, w * 0.52, h * 0.4, hexToRgba(accentColor, 0.16), hexToRgba(accentColor, 0));

    // Concentric tilted orbital ellipses
    ctx.save();
    ctx.translate(x + w * 0.5, y + h * 0.5);
    const orbitR = Math.min(w, h) * 0.44;
    ctx.save();
    ctx.rotate((-18 * Math.PI) / 180);
    ctx.setLineDash([4, 8]);
    ctx.strokeStyle = hexToRgba(accentColor, 0.42);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, orbitR, orbitR * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = badgeColor;
    ctx.beginPath();
    ctx.arc(orbitR * 0.92, -orbitR * 0.28, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(-orbitR * 0.92, orbitR * 0.28, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.rotate((24 * Math.PI) / 180);
    ctx.strokeStyle = hexToRgba(badgeColor, 0.32);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, orbitR * 0.84, orbitR * 0.58, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    drawTopSpecularRim(ctx, x, y, w, 'rgba(255,255,255,0.9)', 'rgba(216,180,254,0.85)', 0.85);
    drawInnerBorder(ctx, x, y, w, h, inset, innerR, hexToRgba(borderColor, 0.36), 1.6);
    drawStarburstFlare(ctx, x + w - 62, y + 60, 74, '#FFFFFF', badgeColor, 0.88);
    drawFourPointStar(ctx, x + 52, y + 68, 12, 3.2, '#FFFFFF', 0.82);
    drawFourPointStar(ctx, x + w - 54, y + h - 66, 11, 3, badgeColor, 0.84);
    drawFourPointStar(ctx, x + w * 0.5, y + 32, 9, 2.5, badgeColor, 0.7);
    drawFourPointStar(ctx, x + w * 0.5, y + h - 32, 9, 2.5, accentColor, 0.65);
    return;
  }

  if (pattern === 'ny_frost') {
    drawRadialWash(ctx, x + w * 0.16, y + h * 0.14, w * 0.62, h * 0.45, 'rgba(224,242,254,0.32)', 'rgba(224,242,254,0)');
    drawRadialWash(ctx, x + w * 0.86, y + h * 0.88, w * 0.58, h * 0.45, hexToRgba(accentColor, 0.3), hexToRgba(accentColor, 0));
    drawTopSpecularRim(ctx, x, y, w, 'rgba(255,255,255,0.85)', badgeColor, 0.82);
    drawInnerBorder(ctx, x, y, w, h, inset, innerR, hexToRgba(borderColor, 0.48), 1.8);

    // Hero corner snowflake + smaller icy accent flake
    drawSnowflakeGlyph(ctx, x + w - 76, y + 76, 54, badgeColor, 3.0, 0.58, 2);
    drawSnowflakeGlyph(ctx, x + 64, y + h - 68, 34, '#E0F2FE', 2.2, 0.36, 1);

    // Frost dust speckles
    const dots: Array<[number, number, number, number]> = [
      [0.12, 0.76, 2.8, 0.75],
      [0.24, 0.22, 2.4, 0.7],
      [0.78, 0.8, 2.8, 0.65],
      [0.86, 0.48, 2.2, 0.58],
      [0.16, 0.44, 1.9, 0.52],
      [0.64, 0.12, 2.1, 0.6],
      [0.38, 0.9, 2.2, 0.5],
      [0.7, 0.58, 1.8, 0.45],
    ];
    ctx.save();
    for (const [fx, fy, r, a] of dots) {
      ctx.fillStyle = hexToRgba('#E0F2FE', a);
      ctx.beginPath();
      ctx.arc(x + w * fx, y + h * fy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (pattern === 'ny_gold') {
    drawRadialWash(ctx, x + w * 0.82, y + h * 0.16, w * 0.62, h * 0.48, 'rgba(251,191,36,0.3)', 'rgba(251,191,36,0)');
    drawRadialWash(ctx, x + w * 0.16, y + h * 0.86, w * 0.58, h * 0.48, 'rgba(244,63,94,0.2)', 'rgba(244,63,94,0)');
    drawTopSpecularRim(ctx, x, y, w, badgeColor, badgeColor, 0.92);
    // Double gilded frame
    drawInnerBorder(ctx, x, y, w, h, inset, innerR, hexToRgba(borderColor, 0.55), 1.8);
    drawInnerBorder(ctx, x, y, w, h, inset + 9, Math.max(8, innerR - 6), hexToRgba(accentColor, 0.28), 1.2);
    drawStarburstFlare(ctx, x + w - 64, y + 60, 72, '#FFFBEB', accentColor, 0.92);
    // Corner diamond sparkles
    drawFourPointStar(ctx, x + 46, y + 48, 10, 2.8, badgeColor, 0.72);
    drawFourPointStar(ctx, x + w - 48, y + h - 48, 11, 3, accentColor, 0.72);
    drawFourPointStar(ctx, x + 52, y + h - 54, 8, 2.2, '#FEF3C7', 0.55);
    return;
  }

  if (pattern === 'ny_pine') {
    drawRadialWash(ctx, x + w * 0.18, y + h * 0.18, w * 0.6, h * 0.46, 'rgba(16,185,129,0.26)', 'rgba(16,185,129,0)');
    drawRadialWash(ctx, x + w * 0.84, y + h * 0.84, w * 0.58, h * 0.44, 'rgba(251,191,36,0.24)', 'rgba(251,191,36,0)');
    drawInnerBorder(ctx, x, y, w, h, inset, innerR, hexToRgba(borderColor, 0.48), 1.8);
    // Warm glowing fairy-light bokeh dots around perimeter
    const lights: Array<[number, number, number, string]> = [
      [0.12, 0.16, 12, '#FDE047'],
      [0.88, 0.2, 14, '#FBBF24'],
      [0.14, 0.84, 12, '#FEF08A'],
      [0.86, 0.8, 15, '#FBBF24'],
      [0.5, 0.08, 10, '#FFFBEB'],
      [0.28, 0.09, 8, '#FDE68A'],
      [0.72, 0.91, 9, '#FDE047'],
      [0.09, 0.5, 8, '#FCD34D'],
      [0.91, 0.54, 9, '#FEF08A'],
    ];
    for (const [fx, fy, r, col] of lights) {
      drawRadialWash(ctx, x + w * fx, y + h * fy, r, r, hexToRgba(col, 0.78), hexToRgba(col, 0));
      ctx.save();
      ctx.fillStyle = '#FFFBEB';
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.arc(x + w * fx, y + h * fy, Math.max(1.8, r * 0.18), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    return;
  }

  if (pattern === 'ny_snow') {
    drawRadialWash(ctx, x + w * 0.9, y + h * 0.12, w * 0.48, h * 0.42, 'rgba(147,197,253,0.34)', 'rgba(147,197,253,0)');
    drawRadialWash(ctx, x + w * 0.1, y + h * 0.88, w * 0.48, h * 0.42, 'rgba(186,230,253,0.32)', 'rgba(186,230,253,0)');
    drawInnerBorder(ctx, x, y, w, h, inset, innerR, hexToRgba(borderColor, 0.72), 1.8, true);
    drawSnowflakeGlyph(ctx, x + w - 70, y + h - 70, 50, accentColor, 2.8, 0.36, 2);
    drawSnowflakeGlyph(ctx, x + 56, y + 60, 28, accentColor, 2.0, 0.24, 1);
    return;
  }

  if (pattern === 'ny_aurora') {
    // Rich diffused polar light washes matching CardThemeBackdrop.tsx
    drawRadialWash(ctx, x + w * 0.16, y + h * 0.18, w * 0.78, h * 0.48, 'rgba(16,185,129,0.42)', 'rgba(16,185,129,0)');
    drawRadialWash(ctx, x + w * 0.86, y + h * 0.3, w * 0.72, h * 0.46, 'rgba(34,211,238,0.36)', 'rgba(34,211,238,0)');
    drawRadialWash(ctx, x + w * 0.52, y + h * 0.62, w * 0.72, h * 0.48, 'rgba(139,92,246,0.34)', 'rgba(139,92,246,0)');
    drawRadialWash(ctx, x + w * 0.24, y + h * 0.88, w * 0.72, h * 0.42, 'rgba(45,212,191,0.28)', 'rgba(45,212,191,0)');

    // Softly blurred layered northern-lights ribbons (no harsh flat edges)
    ctx.save();
    if ('filter' in ctx) {
      ctx.filter = 'blur(8px)';
    }
    ctx.globalAlpha = 0.56;
    const bandA = ctx.createLinearGradient(x, y + h * 0.52, x + w, y + h * 0.08);
    bandA.addColorStop(0, 'rgba(16,185,129,0.52)');
    bandA.addColorStop(0.45, 'rgba(34,211,238,0.38)');
    bandA.addColorStop(1, 'rgba(168,85,247,0.48)');
    ctx.fillStyle = bandA;
    ctx.beginPath();
    ctx.moveTo(x - 36, y + h * 0.16);
    ctx.bezierCurveTo(x + w * 0.18, y + h * 0.01, x + w * 0.38, y + h * 0.36, x + w * 0.62, y + h * 0.13);
    ctx.bezierCurveTo(x + w * 0.82, y - h * 0.03, x + w * 0.92, y + h * 0.24, x + w + 36, y + h * 0.08);
    ctx.lineTo(x + w + 36, y + h * 0.46);
    ctx.bezierCurveTo(x + w * 0.88, y + h * 0.56, x + w * 0.72, y + h * 0.3, x + w * 0.52, y + h * 0.49);
    ctx.bezierCurveTo(x + w * 0.3, y + h * 0.68, x + w * 0.14, y + h * 0.36, x - 36, y + h * 0.54);
    ctx.closePath();
    ctx.fill();

    const bandB = ctx.createLinearGradient(x + w, y + h * 0.92, x, y + h * 0.42);
    bandB.addColorStop(0, 'rgba(45,212,191,0.42)');
    bandB.addColorStop(0.5, 'rgba(56,189,248,0.3)');
    bandB.addColorStop(1, 'rgba(192,132,252,0.42)');
    ctx.fillStyle = bandB;
    ctx.beginPath();
    ctx.moveTo(x - 36, y + h * 0.56);
    ctx.bezierCurveTo(x + w * 0.2, y + h * 0.38, x + w * 0.44, y + h * 0.68, x + w * 0.68, y + h * 0.44);
    ctx.bezierCurveTo(x + w * 0.84, y + h * 0.3, x + w * 0.95, y + h * 0.54, x + w + 36, y + h * 0.4);
    ctx.lineTo(x + w + 36, y + h * 0.78);
    ctx.bezierCurveTo(x + w * 0.86, y + h * 0.89, x + w * 0.68, y + h * 0.64, x + w * 0.48, y + h * 0.82);
    ctx.bezierCurveTo(x + w * 0.26, y + h * 1.0, x + w * 0.12, y + h * 0.74, x - 36, y + h * 0.88);
    ctx.closePath();
    ctx.fill();

    // Soft glowing highlight ridge
    ctx.strokeStyle = 'rgba(94,234,212,0.38)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 24, y + h * 0.44);
    ctx.bezierCurveTo(x + w * 0.2, y + h * 0.26, x + w * 0.42, y + h * 0.54, x + w * 0.66, y + h * 0.33);
    ctx.bezierCurveTo(x + w * 0.83, y + h * 0.19, x + w * 0.94, y + h * 0.39, x + w + 24, y + h * 0.28);
    ctx.stroke();
    ctx.restore();

    // Velvet center readability veil so white typography stays ultra-crisp like frosted glass
    drawRadialWash(ctx, x + w * 0.5, y + h * 0.54, w * 0.58, h * 0.44, 'rgba(6,16,32,0.28)', 'rgba(6,16,32,0)');

    drawTopSpecularRim(ctx, x, y, w, accentColor, badgeColor, 0.88);
    drawInnerBorder(ctx, x, y, w, h, inset, innerR, hexToRgba(borderColor, 0.42), 1.6);

    // Crisp aurora stars
    const stars: Array<[number, number, number, string]> = [
      [0.14, 0.22, 2.6, '#F0FDFA'],
      [0.38, 0.14, 2.1, '#67E8F9'],
      [0.82, 0.76, 2.8, '#C4B5FD'],
      [0.22, 0.84, 2.2, '#2DD4BF'],
      [0.68, 0.38, 1.9, '#F0FDFA'],
    ];
    ctx.save();
    for (const [fx, fy, r, col] of stars) {
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.82;
      ctx.beginPath();
      ctx.arc(x + w * fx, y + h * fy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    drawStarburstFlare(ctx, x + w - 62, y + 58, 70, '#F0FDFA', accentColor, 0.86);
    return;
  }

  // 'minimal' — architectural editorial stationery
  const inkLine = isLightPaper ? borderColor : accentColor;
  const sideGrad = ctx.createLinearGradient(x + w * 0.66, y, x + w * 0.66, y + h);
  sideGrad.addColorStop(0, hexToRgba(accentColor, 0.14));
  sideGrad.addColorStop(0.65, hexToRgba(accentColor, 0));
  sideGrad.addColorStop(1, hexToRgba(accentColor, 0.1));
  ctx.fillStyle = sideGrad;
  ctx.fillRect(x + w * 0.66, y, w * 0.34, h);
  drawInnerBorder(ctx, x, y, w, h, 20, Math.max(8, p.radius - 10), hexToRgba(inkLine, 0.45), 1.6);
  ctx.save();
  ctx.fillStyle = hexToRgba(accentColor, 0.45);
  ctx.fillRect(x + 42, y + 20, 1.5, h - 40);
  ctx.fillStyle = hexToRgba(accentColor, 0.78);
  ctx.beginPath();
  ctx.arc(x + w - 38, y + 38, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hexToRgba(badgeColor, 0.65);
  ctx.fillRect(x + w - 64, y + h - 38, 28, 2);
  ctx.restore();
}

export interface CardDecorDrawParams {
  motif: CardDecorMotif;
  cardX: number;
  cardY: number;
  cardW: number;
  cardH: number;
  xPct: number;
  yPct: number;
  scale: number;
  opacity: number;
  glowHex: string;
  coreHex: string;
}

/**
 * Mirrors CardDecorView.tsx onto a 2D canvas inside the clipped card interior.
 */
export function drawCardDecorCanvas(
  ctx: CanvasRenderingContext2D,
  p: CardDecorDrawParams,
): void {
  if (p.motif === 'none' || p.opacity <= 0.01) return;

  const size = 112 * p.scale;
  const cx = p.cardX + (p.xPct / 100) * p.cardW;
  const cy = p.cardY + (p.yPct / 100) * p.cardH;
  const s = size / 120;

  ctx.save();
  ctx.globalAlpha *= p.opacity;
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(s, s);
  ctx.shadowColor = hexToRgba(p.glowHex, 0.42);
  ctx.shadowBlur = 10;

  if (p.motif === 'sparkles') {
    drawFourPointStar(ctx, 54, 39, 25, 6.2, p.coreHex, 0.92);
    drawFourPointStar(ctx, 88, 72, 14, 3.8, p.glowHex, 0.88);
    drawFourPointStar(ctx, 32, 85, 9, 2.5, p.coreHex, 0.78);
    ctx.fillStyle = p.coreHex;
    ctx.beginPath();
    ctx.arc(88, 27, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.glowHex;
    ctx.beginPath();
    ctx.arc(24, 48, 2.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.motif === 'orbital') {
    ctx.save();
    ctx.translate(60, 60);
    ctx.rotate((-24 * Math.PI) / 180);
    ctx.setLineDash([3.5, 4.5]);
    ctx.strokeStyle = p.coreHex;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 44, 17, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(60, 60);
    ctx.rotate((28 * Math.PI) / 180);
    ctx.strokeStyle = hexToRgba(p.coreHex, 0.58);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 31, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = p.coreHex;
    ctx.beginPath();
    ctx.arc(96, 43, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(p.glowHex, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(96, 43, 7, 0, Math.PI * 2);
    ctx.stroke();
  } else if (p.motif === 'hearts') {
    const drawHeart = (hx: number, hy: number, sc: number, stroke: string, fillA: number) => {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.scale(sc, sc);
      ctx.beginPath();
      ctx.moveTo(0, 18);
      ctx.bezierCurveTo(0, 18, -24, 3, -24, -14);
      ctx.bezierCurveTo(-24, -22, -18, -28, -10.5, -28);
      ctx.bezierCurveTo(-5.8, -28, -1.8, -25.4, 0, -21.7);
      ctx.bezierCurveTo(1.8, -25.4, 5.8, -28, 10.5, -28);
      ctx.bezierCurveTo(18, -28, 24, -22, 24, -14);
      ctx.bezierCurveTo(24, 3, 0, 18, 0, 18);
      ctx.closePath();
      ctx.fillStyle = hexToRgba(stroke, fillA);
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.0;
      ctx.stroke();
      ctx.restore();
    };
    drawHeart(52, 54, 1, p.glowHex, 0.28);
    drawHeart(86, 76, 0.56, p.coreHex, 0.24);
  } else if (p.motif === 'soft_flowers' || p.motif === 'floral_corners' || p.motif === 'petals') {
    const drawBloom = (bx: number, by: number, r: number, petals: number) => {
      ctx.save();
      ctx.translate(bx, by);
      for (let i = 0; i < petals; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI * 2) / petals);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-r * 0.34, -r * 0.34, -r * 0.48, -r * 0.85, 0, -r);
        ctx.bezierCurveTo(r * 0.48, -r * 0.85, r * 0.34, -r * 0.34, 0, 0);
        ctx.closePath();
        ctx.fillStyle = hexToRgba(p.coreHex, 0.42);
        ctx.fill();
        ctx.strokeStyle = hexToRgba(p.glowHex, 0.72);
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    ctx.strokeStyle = hexToRgba(p.glowHex, 0.65);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(22, 102);
    ctx.quadraticCurveTo(44, 68, 76, 38);
    ctx.stroke();
    drawBloom(76, 38, 21, 6);
    drawBloom(36, 86, 13, 5);
  } else if (p.motif === 'magic_rays') {
    ctx.strokeStyle = hexToRgba(p.glowHex, 0.56);
    ctx.lineWidth = 1.1;
    ctx.setLineDash([2.5, 5]);
    ctx.beginPath();
    ctx.arc(60, 60, 31, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = hexToRgba(p.coreHex, 0.58);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(60, 10);
    ctx.lineTo(60, 110);
    ctx.moveTo(10, 60);
    ctx.lineTo(110, 60);
    ctx.stroke();
    drawFourPointStar(ctx, 60, 60, 28, 6.5, p.coreHex, 0.92);
  } else {
    // 'corners'
    ctx.strokeStyle = p.glowHex;
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(16, 44);
    ctx.lineTo(16, 22);
    ctx.quadraticCurveTo(16, 16, 22, 16);
    ctx.lineTo(44, 16);
    ctx.moveTo(104, 76);
    ctx.lineTo(104, 98);
    ctx.quadraticCurveTo(104, 104, 98, 104);
    ctx.lineTo(76, 104);
    ctx.stroke();
    drawFourPointStar(ctx, 84, 32, 10, 2.8, p.coreHex, 0.9);
    drawFourPointStar(ctx, 36, 88, 10, 2.8, p.coreHex, 0.82);
  }

  ctx.restore();
}
