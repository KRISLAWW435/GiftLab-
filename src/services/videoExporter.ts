import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { renderBuiltinIllustrationToBlob } from '../assets/illustrations';
import { ConstellationEngine, type ConstellationSceneState } from '../scene/ConstellationEngine';
import {
  GLOW_COLORS,
  formatRecipientPhrase,
  resolveCardColors,
  resolveCardTheme,
  resolveConstellationAnimation,
  resolveContrastSafeCardTextColor,
  resolveEffectiveConstellationLayout,
  resolveEffectiveFinalDecor,
  resolveEffectiveFinalTextStyle,
  resolveEffectiveStarDecor,
  resolveEffectiveStarTextStyle,
  resolveEnvelopeSettings,
  resolveHolidayBackdrop,
  resolveMessageFont,
  resolveSafeCardDecorPresentation,
  resolveStarGlowHex,
} from '../scene/paletteConfig';
import type {
  BuiltinIllustrationId,
  ConstellationProject,
  ConstellationStar,
} from '../types/project';
import {
  drawCardDecorCanvas,
  drawCardThemeBackdropCanvas,
  drawRoundedRectPath,
} from './cardCanvasRenderer';
import { getImageBlob } from './database';
import { resolveProjectMusicForExport } from './musicEngine';

export interface VideoExportProgress {
  progress: number; // 0..1
  stageLabel: string;
}

export interface VideoExportResult {
  blob: Blob;
  filename: string;
  durationSec: number;
  width: number;
  height: number;
}

const VIDEO_WIDTH = 720;
const VIDEO_HEIGHT = 1280;
const VIDEO_FPS = 30;
const FRAME_DT = 1 / VIDEO_FPS;
const VIDEO_BITRATE = 3_400_000;
const AUDIO_SAMPLE_RATE = 44100;
const AUDIO_CHANNELS = 2;

function sanitizeFileSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-zа-яё0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'constellation-gift';
}

function easeOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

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

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      if (lines.length > 0 && lines.length < maxLines) {
        lines.push('');
      }
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) {
          lines.push(current);
          if (lines.length >= maxLines) break;
        }
        // Handle extremely long single words
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              if (lines.length >= maxLines) break;
              chunk = ch;
            }
          }
          current = lines.length >= maxLines ? '' : chunk;
        } else {
          current = word;
        }
      }
      if (lines.length >= maxLines) break;
    }
    if (current && lines.length < maxLines) {
      lines.push(current);
    }
    if (lines.length >= maxLines) break;
  }

  return lines.slice(0, maxLines);
}

async function preloadStarBitmaps(
  stars: ConstellationStar[],
): Promise<Map<string, ImageBitmap>> {
  const map = new Map<string, ImageBitmap>();
  const builtinCache = new Map<string, Blob>();

  for (const star of stars) {
    let blob: Blob | null = null;
    try {
      if (star.illustration.type === 'custom') {
        blob = await getImageBlob(star.illustration.id);
      }
      if (!blob) {
        const builtinId: BuiltinIllustrationId =
          star.illustration.type === 'builtin'
            ? (star.illustration.id as BuiltinIllustrationId)
            : 'heart';
        let cached = builtinCache.get(builtinId);
        if (!cached) {
          const rendered = await renderBuiltinIllustrationToBlob(builtinId, 640);
          cached = rendered.blob;
          builtinCache.set(builtinId, cached);
        }
        blob = cached;
      }
      if (blob) {
        const bmp = await createImageBitmap(blob);
        map.set(star.id, bmp);
      }
    } catch {
      // Skip broken bitmap gracefully; card renders cleanly without illustration
    }
  }

  return map;
}

function drawOpeningIntroOverlay(
  ctx: CanvasRenderingContext2D,
  project: ConstellationProject,
  phaseElapsed: number,
  phaseDuration: number,
): void {
  const fadeIn = easeOutCubic(Math.min(1, phaseElapsed / 0.85));
  const fadeOut =
    phaseElapsed > phaseDuration - 0.65
      ? Math.max(0, (phaseDuration - phaseElapsed) / 0.65)
      : 1;
  const alpha = fadeIn * fadeOut;
  if (alpha <= 0.01) return;

  const glow = GLOW_COLORS[project.globalGlowColor];
  const recipientPhrase = formatRecipientPhrase(project.recipientName);
  const titleText = project.title.trim();

  const eyebrow =
    project.occasion === 'new_year'
      ? '✦  НОВОГОДНИЙ ПОДАРОК  ✦'
      : project.occasion === 'birthday'
        ? '✦  С  ДНЁМ  РОЖДЕНИЯ  ✦'
        : project.occasion === 'mothers_day'
          ? '✦  С  ЛЮБОВЬЮ  И  ТЕПЛОМ  ✦'
          : '✦  ОСОБЫЙ  ПОДАРОК  ✦';

  const driftY = (1 - fadeIn) * 20;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Soft radiant ambient bloom behind opening title
  const halo = ctx.createRadialGradient(
    VIDEO_WIDTH / 2,
    VIDEO_HEIGHT * 0.48,
    20,
    VIDEO_WIDTH / 2,
    VIDEO_HEIGHT * 0.48,
    360,
  );
  halo.addColorStop(0, hexToRgba(glow.hex, 0.24));
  halo.addColorStop(0.55, hexToRgba(glow.hex, 0.08));
  halo.addColorStop(1, hexToRgba(glow.hex, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);

  const centerY = VIDEO_HEIGHT * 0.47 + driftY;

  ctx.shadowColor = 'rgba(4, 6, 18, 0.92)';
  ctx.shadowBlur = 18;

  // Eyebrow
  ctx.font = '600 18px "Manrope", system-ui, sans-serif';
  ctx.fillStyle = hexToRgba(glow.coreHex, 0.92);
  ctx.fillText(eyebrow, VIDEO_WIDTH / 2, centerY - 122);

  // Main poetic greeting
  ctx.font = '700 58px "Cormorant Garamond", "Manrope", Georgia, serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Моё поздравление', VIDEO_WIDTH / 2, centerY - 38);
  ctx.fillText('для тебя', VIDEO_WIDTH / 2, centerY + 30);

  // Animated expanding golden/starlight divider
  const lineW = 190 * easeOutCubic(Math.min(1, Math.max(0, (phaseElapsed - 0.3) / 0.8)));
  if (lineW > 2) {
    ctx.shadowBlur = 0;
    const g = ctx.createLinearGradient(
      VIDEO_WIDTH / 2 - lineW / 2,
      centerY + 86,
      VIDEO_WIDTH / 2 + lineW / 2,
      centerY + 86,
    );
    g.addColorStop(0, hexToRgba(glow.hex, 0));
    g.addColorStop(0.5, glow.coreHex);
    g.addColorStop(1, hexToRgba(glow.hex, 0));
    ctx.fillStyle = g;
    ctx.fillRect(VIDEO_WIDTH / 2 - lineW / 2, centerY + 86, lineW, 2);
  }

  // Recipient / project subtitle
  const subFade = easeOutCubic(Math.min(1, Math.max(0, (phaseElapsed - 0.45) / 0.7)));
  ctx.globalAlpha = alpha * subFade;
  ctx.shadowColor = 'rgba(4, 6, 18, 0.9)';
  ctx.shadowBlur = 14;
  const subText = recipientPhrase || titleText;
  if (subText) {
    ctx.font = '500 24px "Manrope", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
    ctx.fillText(subText, VIDEO_WIDTH / 2, centerY + 132);
  }
  if (recipientPhrase && titleText && titleText.toLowerCase() !== recipientPhrase.toLowerCase()) {
    ctx.font = 'italic 20px "Cormorant Garamond", "Manrope", Georgia, serif';
    ctx.fillStyle = hexToRgba(glow.coreHex, 0.82);
    ctx.fillText(titleText, VIDEO_WIDTH / 2, centerY + 168);
  }

  ctx.restore();
}

function drawEnvelopeOverlay(
  ctx: CanvasRenderingContext2D,
  project: ConstellationProject,
  phaseElapsed: number,
  phaseDuration: number,
): void {
  const fadeIn = easeOutCubic(Math.min(1, phaseElapsed / 0.6));
  const fadeOut =
    phaseElapsed > phaseDuration - 0.35
      ? Math.max(0, (phaseDuration - phaseElapsed) / 0.35)
      : 1;
  const alpha = fadeIn * fadeOut;
  if (alpha <= 0.01) return;

  const env = resolveEnvelopeSettings(project);
  const kicker = (env.kickerText ?? '').trim();
  const headline = (env.headlineText ?? '').trim() || project.title.trim() || 'Тебе подарок';
  const bottomHint =
    (project.title.trim() && project.title.trim().toLowerCase() !== headline.toLowerCase()
      ? project.title.trim()
      : '') || '';

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Subtle ambient indigo luminescence behind envelope (matches RecipientView)
  ctx.save();
  const envColor = env.envelopeColor ?? '#8B5CF6';
  const glowGrad = ctx.createRadialGradient(
    VIDEO_WIDTH / 2,
    VIDEO_HEIGHT * 0.54,
    20,
    VIDEO_WIDTH / 2,
    VIDEO_HEIGHT * 0.54,
    360,
  );
  glowGrad.addColorStop(0, hexToRgba(envColor, 0.28));
  glowGrad.addColorStop(1, hexToRgba(envColor, 0));
  ctx.fillStyle = glowGrad;
  ctx.fillRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
  ctx.restore();

  ctx.shadowColor = 'rgba(4, 6, 18, 0.9)';
  ctx.shadowBlur = 16;

  let headY = 176;
  if (kicker && kicker.toLowerCase() !== headline.toLowerCase()) {
    ctx.font = '600 20px "Manrope", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
    ctx.fillText(kicker, VIDEO_WIDTH / 2, 134);
    headY = 186;
  }

  // Recipient headline above envelope
  ctx.font = '700 40px "Cormorant Garamond", "Manrope", Georgia, serif';
  ctx.fillStyle = '#FFFFFF';
  const headLines = wrapTextLines(ctx, headline, VIDEO_WIDTH - 96, 2);
  headLines.forEach((line, i) => {
    ctx.fillText(line, VIDEO_WIDTH / 2, headY + i * 46);
  });

  // Project caption below envelope only if distinct from headline (never duplicate)
  if (bottomHint) {
    ctx.font = '500 21px "Manrope", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(241, 245, 249, 0.82)';
    const titleLines = wrapTextLines(ctx, bottomHint, VIDEO_WIDTH - 120, 2);
    titleLines.forEach((line, i) => {
      ctx.fillText(line, VIDEO_WIDTH / 2, 1086 + i * 28);
    });
  }

  ctx.restore();
}

function drawTopProgressBar(
  ctx: CanvasRenderingContext2D,
  project: ConstellationProject,
  activeIdx: number,
  alpha: number,
): void {
  const total = project.stars.length;
  if (total === 0 || alpha <= 0.01) return;

  ctx.save();
  ctx.globalAlpha = alpha;

  const dotSpacing = Math.min(28, Math.max(18, 360 / Math.max(1, total)));
  const totalW = (total - 1) * dotSpacing;
  const startX = VIDEO_WIDTH / 2 - totalW / 2;
  const y = 58;

  for (let i = 0; i < total; i++) {
    const star = project.stars[i];
    const glow = GLOW_COLORS[resolveStarGlowHex(star, project.globalGlowColor)];
    const x = startX + i * dotSpacing;
    const isLit = i <= activeIdx;
    const isCur = i === activeIdx;

    ctx.beginPath();
    ctx.arc(x, y, isCur ? 6.5 : isLit ? 4.5 : 3.5, 0, Math.PI * 2);
    if (isLit) {
      ctx.fillStyle = isCur ? '#ffffff' : glow.hex;
      ctx.shadowColor = glow.hex;
      ctx.shadowBlur = isCur ? 14 : 8;
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.shadowBlur = 0;
    }
    ctx.fill();
  }

  ctx.shadowColor = 'rgba(4, 6, 18, 0.9)';
  ctx.shadowBlur = 10;
  ctx.font = '600 18px "Manrope", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(241, 245, 249, 0.9)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${activeIdx + 1} / ${total}`, VIDEO_WIDTH / 2, y + 28);

  ctx.restore();
}

function drawStarStoryCardOverlay(
  ctx: CanvasRenderingContext2D,
  project: ConstellationProject,
  star: ConstellationStar,
  starIndex: number,
  bitmap: ImageBitmap | undefined,
  phaseElapsed: number,
  phaseDuration: number,
): void {
  const enterT = easeOutCubic(Math.min(1, phaseElapsed / 0.34));
  const exitT =
    phaseElapsed > phaseDuration - 0.26
      ? Math.max(0, (phaseDuration - phaseElapsed) / 0.26)
      : 1;
  const alpha = enterT * exitT;
  if (alpha <= 0.01) return;

  drawTopProgressBar(ctx, project, starIndex, alpha);

  const cardTheme = resolveCardTheme(project);
  const cardColors = resolveCardColors(project);
  const starGlow = GLOW_COLORS[resolveStarGlowHex(star, project.globalGlowColor)];
  const starTextStyle = resolveEffectiveStarTextStyle(star, 'phone');
  const fontMeta = resolveMessageFont(starTextStyle.fontId);
  const isLight = cardColors.isLightPaper;
  const isMinimalist = cardTheme.id === 'minimalist';
  const rawTextColor =
    project.cardColors?.textColor ??
    (project.cardTheme || project.occasion === 'new_year'
      ? cardColors.textColor
      : starTextStyle.color);
  const textColor = resolveContrastSafeCardTextColor(rawTextColor, project, cardColors);
  const effectiveAlign =
    starTextStyle.textAlign !== 'auto'
      ? starTextStyle.textAlign
      : isMinimalist
        ? 'left'
        : 'center';

  const cardX = 48;
  const cardW = VIDEO_WIDTH - cardX * 2; // 624px
  const contentMaxW = cardW - 88;
  const textX =
    effectiveAlign === 'left'
      ? cardX + 44
      : effectiveAlign === 'right'
        ? cardX + cardW - 44
        : VIDEO_WIDTH / 2;

  // Pre-measure content so the card height fits snugly without awkward blank space
  const imgSize = bitmap ? 236 : 0;
  const titleFontSize = Math.min(38, Math.max(28, 34 + fontMeta.opticalSizeBoost));
  const titleLineH = Math.round(titleFontSize * 1.18);
  ctx.font = `700 ${titleFontSize}px ${fontMeta.cssFamily}`;
  const titleLines = wrapTextLines(
    ctx,
    star.title.trim() || `Звезда ${starIndex + 1}`,
    contentMaxW,
    2,
  );

  const maxMsgAvailH = 210;
  let msgFontSize = Math.min(
    28,
    Math.max(21, Math.round((starTextStyle.fontSize + fontMeta.opticalSizeBoost) * 1.32)),
  );
  let msgLines: string[] = [];
  let msgLineH = Math.round(msgFontSize * 1.4);
  while (msgFontSize >= 17) {
    ctx.font = `${starTextStyle.fontWeight === 'semibold' ? '600' : '500'} ${msgFontSize}px ${fontMeta.cssFamily}`;
    msgLineH = Math.round(msgFontSize * 1.4);
    const maxLinesFit = Math.max(2, Math.floor(maxMsgAvailH / msgLineH));
    msgLines = wrapTextLines(ctx, star.message.trim(), contentMaxW, maxLinesFit);
    if (msgLines.length * msgLineH <= maxMsgAvailH) break;
    msgFontSize -= 2;
  }

  const recipientPhrase = formatRecipientPhrase(project.recipientName);
  const topPad = 42;
  const imgBlockH = bitmap ? imgSize + 28 : 14;
  const badgeH = 34;
  const titleBlockH = titleLines.length * titleLineH + 18;
  const dividerH = 24;
  const msgBlockH = msgLines.length * msgLineH;
  const footerH = recipientPhrase ? 54 : 34;
  const desiredH = Math.min(
    720,
    Math.max(540, topPad + imgBlockH + badgeH + titleBlockH + dividerH + msgBlockH + footerH + 22),
  );

  const slideY = (1 - enterT) * 26;
  // Leave generous upper stage (~492px+) so the enlarged 3D hero star dominates cleanly
  const cardBottomAnchor = 1218;
  const cardY = Math.max(502, cardBottomAnchor - desiredH) + slideY;
  const cardH = desiredH;
  const cardRadius = 40;

  ctx.save();
  ctx.globalAlpha = alpha;

  // Card drop shadow + themed surface gradient
  ctx.save();
  ctx.shadowColor = isLight ? 'rgba(4, 7, 20, 0.48)' : 'rgba(3, 2, 14, 0.72)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 18;
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
  const bgGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  bgGrad.addColorStop(0, hexToRgba(cardColors.surfaceBg, isLight ? 0.96 : 0.88));
  bgGrad.addColorStop(1, hexToRgba(cardColors.surfaceBgAlt, isLight ? 0.94 : 0.92));
  ctx.fillStyle = bgGrad;
  ctx.fill();
  ctx.restore();

  // Clip interior and render FULL theme pattern + user decorative motif (matches live preview!)
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.clip();

  drawCardThemeBackdropCanvas(ctx, {
    pattern: cardTheme.paperPattern,
    x: cardX,
    y: cardY,
    w: cardW,
    h: cardH,
    radius: cardRadius,
    accentColor: cardColors.accentColor,
    badgeColor: cardColors.badgeColor,
    borderColor: cardColors.borderColor,
    glowHex: starGlow.hex,
    isLightPaper: isLight,
  });

  const starDecor = resolveEffectiveStarDecor(star, 'phone');
  if (starDecor.motif !== 'none') {
    const safeDecor = resolveSafeCardDecorPresentation(starDecor, {
      editMode: false,
      textLength: (star.message || '').length,
      compactViewport: true,
    });
    drawCardDecorCanvas(ctx, {
      motif: starDecor.motif,
      cardX,
      cardY,
      cardW,
      cardH,
      xPct: safeDecor.xPct,
      yPct: safeDecor.yPct,
      scale: safeDecor.scale,
      opacity: safeDecor.opacity,
      glowHex: isLight ? cardColors.accentColor : starGlow.hex,
      coreHex: isLight ? cardColors.badgeColor : starGlow.coreHex,
    });
  }

  // Top subtle accent bar if minimalist
  if (isMinimalist) {
    const barGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
    barGrad.addColorStop(0, cardColors.accentColor);
    barGrad.addColorStop(1, cardColors.badgeColor);
    ctx.fillStyle = barGrad;
    ctx.fillRect(cardX, cardY, cardW, 6);
  }

  // Vertically balance interior content smoothly
  const actualContentH = imgBlockH + badgeH + titleBlockH + dividerH + msgBlockH;
  const freeSpace = Math.max(0, cardH - topPad - footerH - actualContentH);
  let cursorY = cardY + topPad + freeSpace * 0.35;

  // Star illustration with soft halo & respected fit mode
  if (bitmap) {
    const imgY = cursorY;

    const haloGrad = ctx.createRadialGradient(
      VIDEO_WIDTH / 2,
      imgY + imgSize / 2,
      14,
      VIDEO_WIDTH / 2,
      imgY + imgSize / 2,
      imgSize * 0.72,
    );
    haloGrad.addColorStop(0, hexToRgba(starGlow.hex, 0.32));
    haloGrad.addColorStop(1, hexToRgba(starGlow.hex, 0));
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(VIDEO_WIDTH / 2, imgY + imgSize / 2, imgSize * 0.72, 0, Math.PI * 2);
    ctx.fill();

    const isCover = star.imageSettings?.fit === 'cover';
    const boxX = VIDEO_WIDTH / 2 - imgSize / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 10;
    drawRoundedRectPath(ctx, boxX, imgY, imgSize, imgSize, 28);
    ctx.clip();

    if (isCover) {
      const coverScale = Math.max(imgSize / bitmap.width, imgSize / bitmap.height);
      const dw = bitmap.width * coverScale;
      const dh = bitmap.height * coverScale;
      const dx = VIDEO_WIDTH / 2 - dw / 2;
      const dy = imgY + (imgSize - dh) / 2;
      ctx.drawImage(bitmap, dx, dy, dw, dh);
    } else {
      const fitScale = Math.min(imgSize / bitmap.width, imgSize / bitmap.height);
      const dw = bitmap.width * fitScale;
      const dh = bitmap.height * fitScale;
      const dx = VIDEO_WIDTH / 2 - dw / 2;
      const dy = imgY + (imgSize - dh) / 2;
      ctx.drawImage(bitmap, dx, dy, dw, dh);
    }
    ctx.restore();

    cursorY = imgY + imgSize + 28;
  } else {
    cursorY += 14;
  }

  // Ordinal badge
  ctx.textAlign = effectiveAlign;
  ctx.textBaseline = 'top';
  ctx.font = '700 18px "Manrope", system-ui, sans-serif';
  ctx.fillStyle = isLight ? cardColors.badgeColor : starGlow.coreHex;
  ctx.fillText(
    isMinimalist
      ? `ЗВЕЗДА ${String(starIndex + 1).padStart(2, '0')} / ${String(project.stars.length).padStart(2, '0')}`
      : `ЗВЕЗДА ${starIndex + 1} ИЗ ${project.stars.length}`,
    textX,
    cursorY,
  );
  cursorY += badgeH;

  // Star title
  ctx.font = `700 ${titleFontSize}px ${fontMeta.cssFamily}`;
  ctx.fillStyle = textColor;
  for (const line of titleLines) {
    ctx.fillText(line, textX, cursorY);
    cursorY += titleLineH;
  }
  cursorY += 18;

  // Decorative divider matching alignment
  const divW = 92;
  const divX =
    effectiveAlign === 'left'
      ? cardX + 44
      : effectiveAlign === 'right'
        ? cardX + cardW - 44 - divW
        : VIDEO_WIDTH / 2 - divW / 2;
  const lineGrad = ctx.createLinearGradient(divX, cursorY, divX + divW, cursorY);
  lineGrad.addColorStop(0, hexToRgba(cardColors.accentColor, 0.15));
  lineGrad.addColorStop(0.5, cardColors.accentColor);
  lineGrad.addColorStop(1, hexToRgba(cardColors.accentColor, 0.15));
  ctx.fillStyle = lineGrad;
  ctx.fillRect(divX, cursorY, divW, 2.5);
  cursorY += dividerH;

  // Optional quote bar accent
  if (starTextStyle.accent === 'quote') {
    const qX = effectiveAlign === 'right' ? cardX + cardW - 36 : cardX + 34;
    ctx.fillStyle = isLight ? cardColors.accentColor : starGlow.hex;
    ctx.fillRect(qX, cursorY + 2, 3, Math.max(24, msgLines.length * msgLineH - 6));
  }

  // Wish message
  ctx.font = `${starTextStyle.fontWeight === 'semibold' ? '600' : '500'} ${msgFontSize}px ${fontMeta.cssFamily}`;
  ctx.fillStyle = textColor;
  for (const line of msgLines) {
    ctx.fillText(line, textX, cursorY);
    cursorY += msgLineH;
  }

  // Recipient signature footer
  if (recipientPhrase) {
    ctx.textAlign = 'center';
    ctx.font = 'italic 19px "Manrope", system-ui, sans-serif';
    ctx.fillStyle = hexToRgba(isLight ? cardColors.badgeColor : '#E2E8F0', 0.85);
    ctx.fillText(recipientPhrase, VIDEO_WIDTH / 2, cardY + cardH - 40);
  }

  ctx.restore();

  // Outer crisp themed border
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.lineWidth = 2;
  ctx.strokeStyle = hexToRgba(cardColors.borderColor, isLight ? 0.6 : 0.52);
  ctx.stroke();

  ctx.restore();
}

function drawFinaleHeader(
  ctx: CanvasRenderingContext2D,
  project: ConstellationProject,
  alpha: number,
): void {
  if (alpha <= 0.01) return;
  const title = project.title.trim();
  if (!title) return;
  const glow = GLOW_COLORS[project.globalGlowColor];

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(4, 6, 18, 0.92)';
  ctx.shadowBlur = 16;

  // Matches RecipientView constellation-finale-title
  ctx.font = '600 15px "Manrope", system-ui, sans-serif';
  ctx.fillStyle = hexToRgba(glow.coreHex, 0.86);
  ctx.fillText('✦  СОЗВЕЗДИЕ  ✦', VIDEO_WIDTH / 2, 46);

  ctx.font = '700 32px "Cormorant Garamond", "Manrope", Georgia, serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  const lines = wrapTextLines(ctx, title, VIDEO_WIDTH - 90, 2);
  lines.forEach((line, i) => {
    ctx.fillText(line, VIDEO_WIDTH / 2, 82 + i * 36);
  });

  // Glowing hairline divider below header
  const divY = 82 + (lines.length - 1) * 36 + 26;
  ctx.shadowBlur = 0;
  const g = ctx.createLinearGradient(VIDEO_WIDTH / 2 - 90, divY, VIDEO_WIDTH / 2 + 90, divY);
  g.addColorStop(0, hexToRgba(glow.hex, 0));
  g.addColorStop(0.5, glow.hex);
  g.addColorStop(1, hexToRgba(glow.hex, 0));
  ctx.fillStyle = g;
  ctx.fillRect(VIDEO_WIDTH / 2 - 90, divY, 180, 1.8);

  ctx.restore();
}

function drawFinalLetterOverlay(
  ctx: CanvasRenderingContext2D,
  project: ConstellationProject,
  phaseElapsed: number,
): void {
  const enterT = easeOutCubic(Math.min(1, phaseElapsed / 0.65));
  if (enterT <= 0.01) return;

  const cardTheme = resolveCardTheme(project);
  const cardColors = resolveCardColors(project);
  const globalGlow = GLOW_COLORS[project.globalGlowColor];
  const finalStyle = resolveEffectiveFinalTextStyle(project, 'phone');
  const fontMeta = resolveMessageFont(finalStyle.fontId);
  const isLight = cardColors.isLightPaper;
  const isMinimalist = cardTheme.id === 'minimalist';
  const rawColor =
    project.cardColors?.textColor ??
    (project.cardTheme || project.occasion === 'new_year'
      ? cardColors.textColor
      : finalStyle.color);
  const textColor = resolveContrastSafeCardTextColor(rawColor, project, cardColors);
  const effectiveAlign =
    finalStyle.textAlign !== 'auto'
      ? finalStyle.textAlign
      : isMinimalist
        ? 'left'
        : 'center';

  const cardX = 52;
  const cardW = VIDEO_WIDTH - cardX * 2; // 616px
  const contentMaxW = cardW - 92;
  const textX =
    effectiveAlign === 'left'
      ? cardX + 46
      : effectiveAlign === 'right'
        ? cardX + cardW - 46
        : VIDEO_WIDTH / 2;

  const recipientPhrase = formatRecipientPhrase(project.recipientName);
  const titlePhrase = project.title.trim();
  const headerLine = [recipientPhrase, titlePhrase].filter(Boolean).join(' · ') || 'С тёплыми пожеланиями';
  const sender = project.senderName?.trim() || '';

  // Measure wish text generously to match the live preview card proportions
  const maxAvailH = 340;
  let msgFontSize = Math.min(
    36,
    Math.max(25, Math.round((finalStyle.fontSize + fontMeta.opticalSizeBoost) * 1.48)),
  );
  let msgLines: string[] = [];
  let lineH = Math.round(msgFontSize * 1.44);
  while (msgFontSize >= 19) {
    ctx.font = `${finalStyle.fontWeight === 'semibold' ? '600' : '500'} ${msgFontSize}px ${fontMeta.cssFamily}`;
    lineH = Math.round(msgFontSize * 1.44);
    const maxLinesFit = Math.max(2, Math.floor(maxAvailH / lineH));
    msgLines = wrapTextLines(ctx, project.finalMessage.trim(), contentMaxW, maxLinesFit);
    if (msgLines.length * lineH <= maxAvailH) break;
    msgFontSize -= 2;
  }

  const headerBarH = 56;
  const dividerH = 30;
  const msgBlockH = msgLines.length * lineH;
  const senderH = sender ? 64 : 26;
  const bottomPad = 36;
  const cardH = Math.min(
    640,
    Math.max(330, headerBarH + 28 + dividerH + msgBlockH + senderH + bottomPad),
  );

  // Vertically CENTER the final letter card on screen (matching Screenshot 2 live preview!)
  const scale = 0.94 + enterT * 0.06;
  const slideY = (1 - enterT) * 24;
  const cardY = (VIDEO_HEIGHT - cardH) / 2 + slideY;
  const cardRadius = 38;

  ctx.save();
  ctx.globalAlpha = enterT;
  ctx.translate(VIDEO_WIDTH / 2, cardY + cardH / 2);
  ctx.scale(scale, scale);
  ctx.translate(-VIDEO_WIDTH / 2, -(cardY + cardH / 2));

  // Soft outer glow + shadow matching live preview
  ctx.save();
  ctx.shadowColor = isLight ? 'rgba(4, 7, 20, 0.48)' : 'rgba(3, 2, 14, 0.72)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 18;
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
  const grad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  grad.addColorStop(0, hexToRgba(cardColors.surfaceBg, isLight ? 0.96 : 0.88));
  grad.addColorStop(1, hexToRgba(cardColors.surfaceBgAlt, isLight ? 0.94 : 0.92));
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // Clip interior and draw FULL theme pattern + decorative motif!
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.clip();

  drawCardThemeBackdropCanvas(ctx, {
    pattern: cardTheme.paperPattern,
    x: cardX,
    y: cardY,
    w: cardW,
    h: cardH,
    radius: cardRadius,
    accentColor: cardColors.accentColor,
    badgeColor: cardColors.badgeColor,
    borderColor: cardColors.borderColor,
    glowHex: globalGlow.hex,
    isLightPaper: isLight,
  });

  const finalDecor = resolveEffectiveFinalDecor(project, 'phone');
  if (finalDecor.motif !== 'none') {
    const safeDecor = resolveSafeCardDecorPresentation(finalDecor, {
      editMode: false,
      textLength: (project.finalMessage || '').length,
      compactViewport: true,
    });
    drawCardDecorCanvas(ctx, {
      motif: finalDecor.motif,
      cardX,
      cardY,
      cardW,
      cardH,
      xPct: safeDecor.xPct,
      yPct: safeDecor.yPct,
      scale: safeDecor.scale,
      opacity: safeDecor.opacity,
      glowHex: isLight ? cardColors.accentColor : globalGlow.hex,
      coreHex: isLight ? cardColors.badgeColor : globalGlow.coreHex,
    });
  }

  // Top header row matching Screenshot 2: small glowing sparkle badge + "Для мамы · Новогоднее созвездие"
  const badgeCx = cardX + 44;
  const badgeCy = cardY + 38;
  ctx.save();
  ctx.fillStyle = hexToRgba(cardColors.accentColor, 0.2);
  ctx.beginPath();
  ctx.arc(badgeCx, badgeCy, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = hexToRgba(cardColors.accentColor, 0.45);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = isLight ? cardColors.badgeColor : cardColors.accentColor;
  ctx.font = '700 17px "Manrope", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('✦', badgeCx, badgeCy + 1);
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '600 19px "Manrope", system-ui, sans-serif';
  ctx.fillStyle = isLight
    ? hexToRgba(cardColors.badgeColor, 0.92)
    : 'rgba(241, 245, 249, 0.9)';
  const headLines = wrapTextLines(ctx, headerLine, cardW - 116, 1);
  ctx.fillText(headLines[0] ?? headerLine, badgeCx + 30, badgeCy + 1);
  ctx.restore();

  // Subtle header separator line
  ctx.save();
  ctx.strokeStyle = hexToRgba(cardColors.borderColor, 0.22);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cardX + 26, cardY + headerBarH + 10);
  ctx.lineTo(cardX + cardW - 26, cardY + headerBarH + 10);
  ctx.stroke();
  ctx.restore();

  // Center main message & divider cleanly in the remaining card area
  const bodyTop = cardY + headerBarH + 22;
  const bodyH = cardH - headerBarH - 22 - bottomPad;
  const contentH = dividerH + msgBlockH + senderH;
  let cursorY = bodyTop + Math.max(0, (bodyH - contentH) * 0.46);

  // Decorative accent divider matching alignment
  const divW = 86;
  const divX =
    effectiveAlign === 'left'
      ? cardX + 46
      : effectiveAlign === 'right'
        ? cardX + cardW - 46 - divW
        : VIDEO_WIDTH / 2 - divW / 2;
  const lineGrad = ctx.createLinearGradient(divX, cursorY, divX + divW, cursorY);
  lineGrad.addColorStop(0, hexToRgba(cardColors.accentColor, 0.25));
  lineGrad.addColorStop(0.5, cardColors.accentColor);
  lineGrad.addColorStop(1, hexToRgba(cardColors.accentColor, 0.25));
  ctx.fillStyle = lineGrad;
  ctx.fillRect(divX, cursorY, divW, 2.5);
  cursorY += dividerH;

  ctx.textAlign = effectiveAlign;
  ctx.textBaseline = 'top';
  ctx.font = `${finalStyle.fontWeight === 'semibold' ? '600' : '500'} ${msgFontSize}px ${fontMeta.cssFamily}`;
  ctx.fillStyle = textColor;
  for (const line of msgLines) {
    ctx.fillText(line, textX, cursorY);
    cursorY += lineH;
  }

  if (sender) {
    cursorY += 20;
    ctx.textAlign = effectiveAlign;
    ctx.font = `italic 600 26px ${fontMeta.cssFamily}`;
    ctx.fillStyle = isLight ? cardColors.badgeColor : cardColors.accentColor;
    ctx.fillText(`— ${sender}`, textX, cursorY);
  }

  ctx.restore();

  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, cardRadius);
  ctx.lineWidth = 2;
  ctx.strokeStyle = hexToRgba(cardColors.borderColor, isLight ? 0.62 : 0.54);
  ctx.stroke();

  ctx.restore();
}

async function waitForEncoderQueue(
  encoder: VideoEncoder | AudioEncoder,
  maxQueue: number,
  targetQueue: number,
  getError: () => Error | null,
  signal?: AbortSignal,
  timeoutMs = 10_000,
): Promise<void> {
  if (encoder.encodeQueueSize <= maxQueue) return;

  const deadline = performance.now() + timeoutMs;
  while (encoder.encodeQueueSize > targetQueue) {
    if (signal?.aborted) {
      throw new DOMException('Рендер видео отменён', 'AbortError');
    }
    const err = getError();
    if (err) throw err;
    if (encoder.state === 'closed') return;
    if (performance.now() > deadline) {
      // Avoid hanging forever if a browser encoder stops firing dequeue events
      return;
    }

    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        encoder.removeEventListener('dequeue', done);
        resolve();
      };
      const timer = window.setTimeout(done, 80);
      encoder.addEventListener('dequeue', done, { once: true });
    });
  }
}

async function flushEncoderSafely(
  encoder: VideoEncoder | AudioEncoder,
  getError: () => Error | null,
  signal?: AbortSignal,
  timeoutMs = 30_000,
  onTick?: (remaining: number) => void,
): Promise<void> {
  let abortHandler: (() => void) | undefined;
  let timer: number | undefined;
  let ticker: number | undefined;

  const flushPromise = encoder.flush();
  const guardPromise = new Promise<never>((_resolve, reject) => {
    timer = window.setTimeout(() => {
      reject(
        new Error(
          'Кодировщик видео браузера не ответил при финализации (92%). Попробуйте перезагрузить страницу или использовать Chrome / Edge.',
        ),
      );
    }, timeoutMs);

    if (onTick) {
      ticker = window.setInterval(() => {
        const err = getError();
        if (err) {
          reject(err);
          return;
        }
        onTick(encoder.encodeQueueSize);
      }, 300);
    }

    if (signal) {
      if (signal.aborted) {
        reject(new DOMException('Рендер видео отменён', 'AbortError'));
        return;
      }
      abortHandler = () => {
        reject(new DOMException('Рендер видео отменён', 'AbortError'));
      };
      signal.addEventListener('abort', abortHandler, { once: true });
    }
  });

  try {
    await Promise.race([flushPromise, guardPromise]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (ticker !== undefined) clearInterval(ticker);
    if (signal && abortHandler) {
      signal.removeEventListener('abort', abortHandler);
    }
    // Prevent unhandled rejection if flushPromise rejects after guardPromise won
    flushPromise.catch(() => {});
  }
}

async function selectSupportedVideoConfig(): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined') return null;

  const candidates = [
    'avc1.4d002a', // Main Profile Level 4.2
    'avc1.640029', // High Profile Level 4.1
    'avc1.4d001f', // Main Profile Level 3.1
    'avc1.42E01F', // Baseline Profile Level 3.1
  ];

  // Prefer realtime latency mode first so encoders don't stall on B-frame reordering at flush()
  const preferencePasses: Array<Partial<VideoEncoderConfig>> = [
    { latencyMode: 'realtime', hardwareAcceleration: 'no-preference' },
    { latencyMode: 'realtime', hardwareAcceleration: 'prefer-software' },
    { hardwareAcceleration: 'prefer-software' },
    {},
  ];

  for (const extra of preferencePasses) {
    for (const codec of candidates) {
      const config: VideoEncoderConfig = {
        codec,
        width: VIDEO_WIDTH,
        height: VIDEO_HEIGHT,
        bitrate: VIDEO_BITRATE,
        framerate: VIDEO_FPS,
        ...extra,
      };
      try {
        const support = await VideoEncoder.isConfigSupported(config);
        if (support.supported) {
          return support.config ?? config;
        }
      } catch {
        // Try next profile
      }
    }
  }
  return null;
}

async function prepareStereoAudioPcm(
  project: ConstellationProject,
  durationSec: number,
): Promise<AudioBuffer | null> {
  if (project.musicTrackId === 'none') return null;
  const resolved = await resolveProjectMusicForExport(project);
  if (!resolved) return null;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  const tempCtx = new AudioCtx();
  try {
    const arrayBuf = await resolved.blob.arrayBuffer();
    const decoded = await tempCtx.decodeAudioData(arrayBuf.slice(0));
    const totalSamples = Math.max(1, Math.ceil(durationSec * AUDIO_SAMPLE_RATE));
    const offline = new OfflineAudioContext(
      AUDIO_CHANNELS,
      totalSamples,
      AUDIO_SAMPLE_RATE,
    );

    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.loop = true;

    const gain = offline.createGain();
    const fadeStart = Math.max(0, durationSec - 1.4);
    gain.gain.setValueAtTime(0.85, 0);
    gain.gain.setValueAtTime(0.85, fadeStart);
    gain.gain.linearRampToValueAtTime(0, durationSec);

    src.connect(gain);
    gain.connect(offline.destination);
    src.start(0);
    return await offline.startRendering();
  } catch {
    return null;
  } finally {
    void tempCtx.close().catch(() => {});
  }
}

async function encodeAudioTrack(
  muxer: Muxer<ArrayBufferTarget>,
  pcm: AudioBuffer,
  signal?: AbortSignal,
): Promise<void> {
  let encodeError: Error | null = null;
  const encoder = new AudioEncoder({
    output: (chunk, meta) => {
      muxer.addAudioChunk(chunk, meta);
    },
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure({
    codec: 'mp4a.40.2',
    numberOfChannels: AUDIO_CHANNELS,
    sampleRate: AUDIO_SAMPLE_RATE,
    bitrate: 128_000,
  });

  const left = pcm.getChannelData(0);
  const right = pcm.numberOfChannels > 1 ? pcm.getChannelData(1) : left;
  const chunkFrames = 1024;

  try {
    for (let offset = 0; offset < pcm.length; offset += chunkFrames) {
      if (signal?.aborted) {
        throw new DOMException('Рендер видео отменён', 'AbortError');
      }
      if (encodeError) throw encodeError;
      const count = Math.min(chunkFrames, pcm.length - offset);
      const planar = new Float32Array(count * 2);
      planar.set(left.subarray(offset, offset + count), 0);
      planar.set(right.subarray(offset, offset + count), count);

      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate: AUDIO_SAMPLE_RATE,
        numberOfFrames: count,
        numberOfChannels: AUDIO_CHANNELS,
        timestamp: Math.round((offset / AUDIO_SAMPLE_RATE) * 1_000_000),
        data: planar,
      });
      encoder.encode(audioData);
      audioData.close();

      if (encoder.encodeQueueSize > 12) {
        await waitForEncoderQueue(encoder, 12, 4, () => encodeError, signal);
      }
    }

    await flushEncoderSafely(encoder, () => encodeError, signal, 20_000);
    if (encodeError) throw encodeError;
  } finally {
    if (encoder.state !== 'closed') {
      try {
        encoder.close();
      } catch {
        // Ignore close errors during cleanup
      }
    }
  }
}

export async function exportProjectToMp4(
  project: ConstellationProject,
  onProgress?: (info: VideoExportProgress) => void,
  signal?: AbortSignal,
): Promise<VideoExportResult> {
  const checkAbort = () => {
    if (signal?.aborted) {
      throw new DOMException('Рендер видео отменён', 'AbortError');
    }
  };

  onProgress?.({ progress: 0.02, stageLabel: 'Подготовка 3D-сцены и шрифтов...' });

  try {
    await document.fonts.ready;
  } catch {
    // Continue with loaded fallback fonts
  }
  checkAbort();

  const videoConfig = await selectSupportedVideoConfig();
  if (!videoConfig || typeof VideoFrame === 'undefined') {
    throw new Error(
      'Ваш браузер не поддерживает аппаратный экспорт MP4 (WebCodecs). Попробуйте открыть сайт в Chrome, Edge, Safari или Opera.',
    );
  }

  const starBitmaps = await preloadStarBitmaps(project.stars);
  checkAbort();

  // Compute cinematic storyboard durations (~48-65s with poetic intro + 10s rotating finale + centered letter)
  const stars = project.stars;
  const introDuration = 3.4;
  const sealedDuration = 2.6;
  const birthDuration = 3.9;
  const perStarDuration =
    stars.length <= 7
      ? 3.8
      : Math.max(2.6, Math.min(3.8, Number((27 / stars.length).toFixed(2))));
  const isTree = project.composition === 'tree';
  const finalRevealDuration = isTree ? 8.2 : 4.6;
  const finaleShowcaseDuration = 10.0;
  const finaleLetterDuration = 6.2;

  const totalDurationSec =
    introDuration +
    sealedDuration +
    birthDuration +
    stars.length * perStarDuration +
    finalRevealDuration +
    finaleShowcaseDuration +
    finaleLetterDuration;
  const totalFrames = Math.ceil(totalDurationSec * VIDEO_FPS);

  // Check AAC audio support and decode background music if present
  let audioPcm: AudioBuffer | null = null;
  let audioEnabled = false;
  if (project.musicTrackId !== 'none' && typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
    try {
      const audioCheck = await AudioEncoder.isConfigSupported({
        codec: 'mp4a.40.2',
        numberOfChannels: AUDIO_CHANNELS,
        sampleRate: AUDIO_SAMPLE_RATE,
        bitrate: 128_000,
      });
      if (audioCheck.supported) {
        onProgress?.({ progress: 0.05, stageLabel: 'Подготовка музыки...' });
        audioPcm = await prepareStereoAudioPcm(project, totalDurationSec);
        audioEnabled = Boolean(audioPcm);
      }
    } catch {
      audioEnabled = false;
    }
  }
  checkAbort();

  // Create offscreen 720x1280 container for the real 3D ConstellationEngine
  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-99999px';
  container.style.top = '0';
  container.style.width = `${VIDEO_WIDTH}px`;
  container.style.height = `${VIDEO_HEIGHT}px`;
  container.style.pointerEvents = 'none';
  container.style.opacity = '0';
  container.setAttribute('aria-hidden', 'true');
  document.body.appendChild(container);

  // Composite 720x1280 canvas
  const compositeCanvas = document.createElement('canvas');
  compositeCanvas.width = VIDEO_WIDTH;
  compositeCanvas.height = VIDEO_HEIGHT;
  const ctx = compositeCanvas.getContext('2d');
  if (!ctx) {
    container.remove();
    throw new Error('Не удалось создать 2D-контекст для рендера видео.');
  }

  let webglFailed = false;
  const buildSceneState = (
    phase: ConstellationSceneState['recipientPhase'],
    selectedStarId: string | null,
    unlockedCount: number,
    finaleActive: boolean,
  ): ConstellationSceneState => ({
    paletteId: project.paletteId,
    holidayBackdrop: resolveHolidayBackdrop(project),
    occasion: project.occasion,
    globalGlowColor: project.globalGlowColor,
    stars: project.stars,
    connections: project.connections,
    selectedStarId,
    selectedConnectionId: null,
    pendingLinkStarId: null,
    visitedStarIds: [],
    interactionMode: 'recipient',
    recipientPhase: phase,
    unlockedCount,
    finaleActive,
    lowPerformance: false,
    reducedMotion: false,
    deviceMode: 'phone',
    constellationLayout: resolveEffectiveConstellationLayout(project, 'phone'),
    envelopeSettings: project.envelopeSettings,
    constellationAnimation: resolveConstellationAnimation(project),
    composition: project.composition,
  });

  const engine = new ConstellationEngine(
    container,
    buildSceneState('sealed', null, 0, false),
    {
      onWebGLUnavailable: () => {
        webglFailed = true;
      },
    },
    { startSealed: true, manualRender: true, hideEnvelopeInFinale: true },
  );

  let videoEncoder: VideoEncoder | null = null;
  let encodeError: Error | null = null;

  try {
    if (webglFailed) {
      throw new Error('WebGL2 недоступен для 3D-рендера сцены.');
    }

    const muxer = new Muxer({
      target: new ArrayBufferTarget(),
      video: {
        codec: 'avc',
        width: VIDEO_WIDTH,
        height: VIDEO_HEIGHT,
        frameRate: VIDEO_FPS,
      },
      ...(audioEnabled
        ? {
            audio: {
              codec: 'aac',
              numberOfChannels: AUDIO_CHANNELS,
              sampleRate: AUDIO_SAMPLE_RATE,
            },
          }
        : {}),
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset',
    });

    videoEncoder = new VideoEncoder({
      output: (chunk, meta) => {
        muxer.addVideoChunk(chunk, meta);
      },
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });
    videoEncoder.configure(videoConfig);

    // Phase boundary timestamps
    const tSealedStart = introDuration;
    const tBirthStart = tSealedStart + sealedDuration;
    const tStarsStart = tBirthStart + birthDuration;
    const tFinalRevealStart = tStarsStart + stars.length * perStarDuration;
    const tFinaleShowcaseStart = tFinalRevealStart + finalRevealDuration;
    const tFinaleLetterStart = tFinaleShowcaseStart + finaleShowcaseDuration;

    // Hide envelope during the opening title screen so the starry sky shines cleanly
    engine.setEnvelopeVisible(false);

    let currentAct:
      | 'intro'
      | 'sealed'
      | 'birthing'
      | 'star'
      | 'finalReveal'
      | 'finaleShowcase'
      | 'finaleLetter' = 'intro';
    let currentStarIdx = -1;

    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      checkAbort();
      if (encodeError) throw encodeError;

      const t = frameIdx * FRAME_DT;

      // Trigger scene phase transitions deterministically
      if (t < tSealedStart) {
        currentAct = 'intro';
      } else if (t < tBirthStart) {
        if (currentAct !== 'sealed') {
          currentAct = 'sealed';
          engine.setEnvelopeVisible(true);
        }
      } else if (t < tStarsStart) {
        if (currentAct !== 'birthing') {
          currentAct = 'birthing';
          engine.setEnvelopeVisible(true);
          engine.updateState(buildSceneState('birthing', stars[0]?.id ?? null, 1, false));
          engine.playBirthSequence();
        }
      } else if (t < tFinalRevealStart) {
        const starIdx = Math.min(
          stars.length - 1,
          Math.floor((t - tStarsStart) / perStarDuration),
        );
        if (currentAct !== 'star' || currentStarIdx !== starIdx) {
          currentAct = 'star';
          currentStarIdx = starIdx;
          const star = stars[starIdx];
          if (star) {
            engine.updateState(
              buildSceneState('starStory', star.id, starIdx + 1, false),
            );
            if (starIdx > 0) {
              engine.triggerStarBirth(star.id);
            }
          }
        }
      } else if (t < tFinaleShowcaseStart) {
        if (currentAct !== 'finalReveal') {
          currentAct = 'finalReveal';
          engine.updateState(
            buildSceneState('finalReveal', null, stars.length, true),
          );
          engine.playFinalReveal();
        }
      } else if (t < tFinaleLetterStart) {
        if (currentAct !== 'finaleShowcase') {
          currentAct = 'finaleShowcase';
          engine.skipFinalReveal();
          engine.updateState(
            buildSceneState('constellation', null, stars.length, true),
          );
        }
        const showcaseT = t - tFinaleShowcaseStart;
        const p = Math.min(1, showcaseT / finaleShowcaseDuration);
        engine.setManualFinaleShowcasePose(p, p * Math.PI * 1.45, p * Math.PI);
      } else {
        if (currentAct !== 'finaleLetter') {
          currentAct = 'finaleLetter';
        }
        const letterT = t - tFinaleLetterStart;
        const letterP = Math.min(1, letterT / finaleLetterDuration);
        // Ease camera gently back slightly while keeping the constellation majestically spinning
        const easeBack = 1 - Math.pow(1 - Math.min(1, letterT / 1.8), 3);
        const zoomP = 1 - easeBack * 0.65;
        engine.setManualFinaleShowcasePose(
          zoomP,
          Math.PI * 1.45 + letterP * Math.PI * 0.55,
          Math.PI + letterP * Math.PI * 0.35,
        );
      }

      // Render 3D scene frame
      const glCanvas = engine.renderManualFrame(FRAME_DT);
      ctx.clearRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
      if (glCanvas) {
        ctx.drawImage(glCanvas, 0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
      }

      // Composite 2D typography & postcard overlays
      let stageLabel = 'Рендер 3D-сцены...';
      if (currentAct === 'intro') {
        stageLabel = 'Вступление...';
        drawOpeningIntroOverlay(ctx, project, t, introDuration);
      } else if (currentAct === 'sealed') {
        stageLabel = 'Рендер конверта...';
        drawEnvelopeOverlay(ctx, project, t - tSealedStart, sealedDuration);
      } else if (currentAct === 'birthing') {
        stageLabel = 'Открытие конверта...';
        drawFinaleHeader(ctx, project, Math.min(1, (t - tBirthStart) / 0.5) * 0.85);
      } else if (currentAct === 'star') {
        const star = stars[currentStarIdx];
        stageLabel = `Звезда ${currentStarIdx + 1} из ${stars.length}...`;
        if (star) {
          const starLocalT = t - (tStarsStart + currentStarIdx * perStarDuration);
          drawStarStoryCardOverlay(
            ctx,
            project,
            star,
            currentStarIdx,
            starBitmaps.get(star.id),
            starLocalT,
            perStarDuration,
          );
        }
      } else if (currentAct === 'finalReveal') {
        stageLabel = 'Сборка созвездия...';
        const revLocalT = t - tFinalRevealStart;
        drawFinaleHeader(ctx, project, easeOutCubic(Math.min(1, revLocalT / 0.6)));
      } else if (currentAct === 'finaleShowcase') {
        stageLabel = 'Вращение созвездия...';
        drawFinaleHeader(ctx, project, 1);
      } else {
        stageLabel = 'Финальное поздравление...';
        const letterLocalT = t - tFinaleLetterStart;
        drawFinaleHeader(ctx, project, 1);
        drawFinalLetterOverlay(ctx, project, letterLocalT);
      }

      // Encode frame
      const timestampUs = Math.round(t * 1_000_000);
      const videoFrame = new VideoFrame(compositeCanvas, {
        timestamp: timestampUs,
        duration: Math.round(FRAME_DT * 1_000_000),
      });
      videoEncoder.encode(videoFrame, {
        keyFrame: frameIdx % VIDEO_FPS === 0,
      });
      videoFrame.close();

      if (frameIdx % 4 === 0) {
        const pct = 0.08 + (frameIdx / totalFrames) * (audioEnabled ? 0.82 : 0.88);
        onProgress?.({ progress: pct, stageLabel });
      }

      // Enforce genuine WebCodecs backpressure so flush() at 92% never stalls on a giant backlog
      if (videoEncoder.encodeQueueSize > 5) {
        await waitForEncoderQueue(
          videoEncoder,
          5,
          2,
          () => encodeError,
          signal,
        );
      } else if (frameIdx % 4 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    onProgress?.({ progress: 0.92, stageLabel: 'Завершаем видеопоток...' });
    await flushEncoderSafely(
      videoEncoder,
      () => encodeError,
      signal,
      30_000,
      (remaining) => {
        if (remaining > 0) {
          onProgress?.({
            progress: 0.92,
            stageLabel: `Завершаем видеопоток (в очереди: ${remaining})...`,
          });
        }
      },
    );
    videoEncoder.close();
    videoEncoder = null;
    if (encodeError) throw encodeError;

    if (audioEnabled && audioPcm) {
      checkAbort();
      onProgress?.({ progress: 0.95, stageLabel: 'Добавляем музыку в MP4...' });
      await encodeAudioTrack(muxer, audioPcm, signal);
    }

    onProgress?.({ progress: 0.99, stageLabel: 'Сохраняем MP4...' });
    muxer.finalize();

    const blob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
    const filename = `${sanitizeFileSlug(project.title || project.recipientName || 'gift')}-phone-720p.mp4`;

    onProgress?.({ progress: 1, stageLabel: 'Готово!' });
    return {
      blob,
      filename,
      durationSec: totalDurationSec,
      width: VIDEO_WIDTH,
      height: VIDEO_HEIGHT,
    };
  } finally {
    if (videoEncoder && videoEncoder.state !== 'closed') {
      try {
        videoEncoder.close();
      } catch {
        // Ignore close error on cleanup
      }
    }
    engine.dispose();
    container.remove();
    for (const bmp of starBitmaps.values()) {
      bmp.close();
    }
  }
}
