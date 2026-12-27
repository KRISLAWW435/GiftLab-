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
  resolveEffectiveFinalTextStyle,
  resolveEffectiveStarTextStyle,
  resolveEnvelopeSettings,
  resolveHolidayBackdrop,
  resolveMessageFont,
  resolveStarGlowHex,
} from '../scene/paletteConfig';
import type {
  BuiltinIllustrationId,
  ConstellationProject,
  ConstellationStar,
} from '../types/project';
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

function drawRoundedRectPath(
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
  const headline = env.headlineText || env.kickerText || 'Тебе подарок';

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Recipient headline above envelope
  ctx.shadowColor = 'rgba(4, 6, 18, 0.9)';
  ctx.shadowBlur = 18;
  ctx.font = '700 38px "Cormorant Garamond", "Manrope", Georgia, serif';
  ctx.fillStyle = '#FFFFFF';
  const headLines = wrapTextLines(ctx, headline, VIDEO_WIDTH - 96, 2);
  headLines.forEach((line, i) => {
    ctx.fillText(line, VIDEO_WIDTH / 2, 185 + i * 44);
  });

  // Project title gently below envelope
  const titleText = project.title.trim();
  if (titleText) {
    ctx.font = '600 22px "Manrope", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
    const titleLines = wrapTextLines(ctx, titleText, VIDEO_WIDTH - 120, 2);
    titleLines.forEach((line, i) => {
      ctx.fillText(line, VIDEO_WIDTH / 2, 1080 + i * 30);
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
  const rawTextColor =
    project.cardColors?.textColor ??
    (project.cardTheme || project.occasion === 'new_year'
      ? cardColors.textColor
      : starTextStyle.color);
  const textColor = resolveContrastSafeCardTextColor(rawTextColor, project, cardColors);

  const slideY = (1 - enterT) * 26;
  const cardX = 48;
  const cardW = VIDEO_WIDTH - cardX * 2; // 624px
  const cardY = 474 + slideY;
  const cardH = 744;

  ctx.save();
  ctx.globalAlpha = alpha;

  // Card drop shadow + surface gradient
  ctx.save();
  ctx.shadowColor = isLight ? 'rgba(4, 7, 20, 0.45)' : 'rgba(3, 2, 14, 0.7)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 16;
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 38);
  const bgGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  bgGrad.addColorStop(0, hexToRgba(cardColors.surfaceBg, isLight ? 0.96 : 0.85));
  bgGrad.addColorStop(1, hexToRgba(cardColors.surfaceBgAlt, isLight ? 0.94 : 0.9));
  ctx.fillStyle = bgGrad;
  ctx.fill();
  ctx.restore();

  // Crisp inner border
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 38);
  ctx.lineWidth = 2;
  ctx.strokeStyle = hexToRgba(cardColors.borderColor, isLight ? 0.55 : 0.48);
  ctx.stroke();

  // Clip interior
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 38);
  ctx.clip();

  // Top subtle accent bar if minimalist
  if (cardTheme.id === 'minimalist') {
    const barGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
    barGrad.addColorStop(0, cardColors.accentColor);
    barGrad.addColorStop(1, cardColors.badgeColor);
    ctx.fillStyle = barGrad;
    ctx.fillRect(cardX, cardY, cardW, 6);
  }

  let cursorY = cardY + 42;

  // Star illustration with soft halo
  if (bitmap) {
    const imgSize = 248;
    const imgY = cursorY;

    const haloGrad = ctx.createRadialGradient(
      VIDEO_WIDTH / 2,
      imgY + imgSize / 2,
      12,
      VIDEO_WIDTH / 2,
      imgY + imgSize / 2,
      imgSize * 0.72,
    );
    haloGrad.addColorStop(0, hexToRgba(starGlow.hex, 0.28));
    haloGrad.addColorStop(1, hexToRgba(starGlow.hex, 0));
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(VIDEO_WIDTH / 2, imgY + imgSize / 2, imgSize * 0.72, 0, Math.PI * 2);
    ctx.fill();

    // Aspect-preserving rounded frame
    const scale = Math.min(imgSize / bitmap.width, imgSize / bitmap.height);
    const dw = bitmap.width * scale;
    const dh = bitmap.height * scale;
    const dx = VIDEO_WIDTH / 2 - dw / 2;
    const dy = imgY + (imgSize - dh) / 2;

    ctx.save();
    drawRoundedRectPath(ctx, dx, dy, dw, dh, 26);
    ctx.clip();
    ctx.drawImage(bitmap, dx, dy, dw, dh);
    ctx.restore();

    cursorY = imgY + imgSize + 28;
  } else {
    cursorY += 32;
  }

  // Ordinal badge
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = '700 18px "Manrope", system-ui, sans-serif';
  ctx.fillStyle = isLight ? cardColors.badgeColor : starGlow.coreHex;
  ctx.fillText(
    `ЗВЕЗДА ${starIndex + 1} ИЗ ${project.stars.length}`,
    VIDEO_WIDTH / 2,
    cursorY,
  );
  cursorY += 34;

  const contentMaxW = cardW - 76;

  // Star title
  const titleFontSize = Math.min(38, Math.max(28, 34 + fontMeta.opticalSizeBoost));
  ctx.font = `700 ${titleFontSize}px ${fontMeta.cssFamily}`;
  ctx.fillStyle = textColor;
  const titleLines = wrapTextLines(
    ctx,
    star.title.trim() || `Звезда ${starIndex + 1}`,
    contentMaxW,
    2,
  );
  const titleLineH = Math.round(titleFontSize * 1.2);
  for (const line of titleLines) {
    ctx.fillText(line, VIDEO_WIDTH / 2, cursorY);
    cursorY += titleLineH;
  }
  cursorY += 18;

  // Decorative divider
  const lineGrad = ctx.createLinearGradient(
    VIDEO_WIDTH / 2 - 44,
    cursorY,
    VIDEO_WIDTH / 2 + 44,
    cursorY,
  );
  lineGrad.addColorStop(0, hexToRgba(cardColors.accentColor, 0.15));
  lineGrad.addColorStop(0.5, cardColors.accentColor);
  lineGrad.addColorStop(1, hexToRgba(cardColors.accentColor, 0.15));
  ctx.fillStyle = lineGrad;
  ctx.fillRect(VIDEO_WIDTH / 2 - 44, cursorY, 88, 2.5);
  cursorY += 22;

  // Wish message (fit cleanly inside remaining card height)
  const bottomMargin = 62;
  const availH = Math.max(90, cardY + cardH - bottomMargin - cursorY);
  let msgFontSize = Math.min(28, Math.max(21, Math.round((starTextStyle.fontSize + fontMeta.opticalSizeBoost) * 1.38)));
  let msgLines: string[] = [];
  let msgLineH = Math.round(msgFontSize * 1.42);

  while (msgFontSize >= 17) {
    ctx.font = `500 ${msgFontSize}px ${fontMeta.cssFamily}`;
    msgLineH = Math.round(msgFontSize * 1.42);
    const maxLinesFit = Math.max(2, Math.floor(availH / msgLineH));
    msgLines = wrapTextLines(ctx, star.message.trim(), contentMaxW, maxLinesFit);
    if (msgLines.length * msgLineH <= availH) break;
    msgFontSize -= 2;
  }

  ctx.fillStyle = textColor;
  for (const line of msgLines) {
    ctx.fillText(line, VIDEO_WIDTH / 2, cursorY);
    cursorY += msgLineH;
  }

  // Recipient signature footer
  const recipientPhrase = formatRecipientPhrase(project.recipientName);
  if (recipientPhrase) {
    ctx.font = 'italic 19px "Manrope", system-ui, sans-serif';
    ctx.fillStyle = hexToRgba(isLight ? cardColors.badgeColor : '#E2E8F0', 0.8);
    ctx.fillText(recipientPhrase, VIDEO_WIDTH / 2, cardY + cardH - 42);
  }

  ctx.restore();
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

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(4, 6, 18, 0.92)';
  ctx.shadowBlur = 16;
  ctx.font = '700 28px "Cormorant Garamond", "Manrope", Georgia, serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  const lines = wrapTextLines(ctx, title, VIDEO_WIDTH - 90, 2);
  lines.forEach((line, i) => {
    ctx.fillText(line, VIDEO_WIDTH / 2, 64 + i * 34);
  });
  ctx.restore();
}

function drawFinalLetterOverlay(
  ctx: CanvasRenderingContext2D,
  project: ConstellationProject,
  phaseElapsed: number,
): void {
  const enterT = easeOutCubic(Math.min(1, phaseElapsed / 0.55));
  if (enterT <= 0.01) return;

  const cardColors = resolveCardColors(project);
  const finalStyle = resolveEffectiveFinalTextStyle(project, 'phone');
  const fontMeta = resolveMessageFont(finalStyle.fontId);
  const isLight = cardColors.isLightPaper;
  const rawColor =
    project.cardColors?.textColor ??
    (project.cardTheme || project.occasion === 'new_year'
      ? cardColors.textColor
      : finalStyle.color);
  const textColor = resolveContrastSafeCardTextColor(rawColor, project, cardColors);

  const slideY = (1 - enterT) * 32;
  const cardX = 48;
  const cardW = VIDEO_WIDTH - cardX * 2;
  const cardY = 740 + slideY;
  const cardH = 472;

  ctx.save();
  ctx.globalAlpha = enterT;

  ctx.save();
  ctx.shadowColor = isLight ? 'rgba(4, 7, 20, 0.45)' : 'rgba(3, 2, 14, 0.72)';
  ctx.shadowBlur = 38;
  ctx.shadowOffsetY = 14;
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 34);
  const grad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  grad.addColorStop(0, hexToRgba(cardColors.surfaceBg, isLight ? 0.95 : 0.84));
  grad.addColorStop(1, hexToRgba(cardColors.surfaceBgAlt, isLight ? 0.93 : 0.9));
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.lineWidth = 2;
  ctx.strokeStyle = hexToRgba(cardColors.borderColor, isLight ? 0.55 : 0.48);
  ctx.stroke();

  let cursorY = cardY + 34;
  const contentMaxW = cardW - 72;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  const recipientPhrase = formatRecipientPhrase(project.recipientName) || 'С тёплыми пожеланиями';
  ctx.font = '700 18px "Manrope", system-ui, sans-serif';
  ctx.fillStyle = isLight ? cardColors.badgeColor : cardColors.accentColor;
  ctx.fillText(recipientPhrase.toUpperCase(), VIDEO_WIDTH / 2, cursorY);
  cursorY += 34;

  const senderReserved = project.senderName?.trim() ? 58 : 30;
  const availH = Math.max(100, cardY + cardH - senderReserved - cursorY);
  let msgFontSize = Math.min(28, Math.max(20, Math.round((finalStyle.fontSize + fontMeta.opticalSizeBoost) * 1.32)));
  let msgLines: string[] = [];
  let lineH = Math.round(msgFontSize * 1.4);

  while (msgFontSize >= 16) {
    ctx.font = `500 ${msgFontSize}px ${fontMeta.cssFamily}`;
    lineH = Math.round(msgFontSize * 1.4);
    const maxLinesFit = Math.max(2, Math.floor(availH / lineH));
    msgLines = wrapTextLines(ctx, project.finalMessage.trim(), contentMaxW, maxLinesFit);
    if (msgLines.length * lineH <= availH) break;
    msgFontSize -= 2;
  }

  ctx.fillStyle = textColor;
  for (const line of msgLines) {
    ctx.fillText(line, VIDEO_WIDTH / 2, cursorY);
    cursorY += lineH;
  }

  if (project.senderName?.trim()) {
    ctx.font = `600 24px ${fontMeta.cssFamily}`;
    ctx.fillStyle = isLight ? cardColors.badgeColor : cardColors.accentColor;
    ctx.fillText(
      `— ${project.senderName.trim()}`,
      VIDEO_WIDTH / 2,
      cardY + cardH - 48,
    );
  }

  ctx.restore();
}

async function selectSupportedVideoConfig(): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined') return null;

  const candidates = [
    'avc1.4d002a', // Main Profile Level 4.2
    'avc1.640029', // High Profile Level 4.1
    'avc1.4d001f', // Main Profile Level 3.1
    'avc1.42E01F', // Baseline Profile Level 3.1
  ];

  for (const codec of candidates) {
    const config: VideoEncoderConfig = {
      codec,
      width: VIDEO_WIDTH,
      height: VIDEO_HEIGHT,
      bitrate: VIDEO_BITRATE,
      framerate: VIDEO_FPS,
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

  for (let offset = 0; offset < pcm.length; offset += chunkFrames) {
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

    if (encoder.encodeQueueSize > 16) {
      await new Promise((r) => setTimeout(r, 2));
    }
  }

  await encoder.flush();
  encoder.close();
  if (encodeError) throw encodeError;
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

  // Compute storyboard durations (~25-38s crisp phone story)
  const stars = project.stars;
  const sealedDuration = 2.0;
  const birthDuration = 3.9;
  const perStarDuration =
    stars.length <= 7
      ? 3.1
      : Math.max(1.9, Math.min(3.0, Number((22 / stars.length).toFixed(2))));
  const isTree = project.composition === 'tree';
  const finalRevealDuration = isTree ? 8.2 : 4.35;
  const finaleHoldDuration = 4.6;

  const totalDurationSec =
    sealedDuration +
    birthDuration +
    stars.length * perStarDuration +
    finalRevealDuration +
    finaleHoldDuration;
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
    { startSealed: true, manualRender: true },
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
    const tBirthStart = sealedDuration;
    const tStarsStart = tBirthStart + birthDuration;
    const tFinalRevealStart = tStarsStart + stars.length * perStarDuration;
    const tFinaleHoldStart = tFinalRevealStart + finalRevealDuration;

    let currentAct: 'sealed' | 'birthing' | 'star' | 'finalReveal' | 'constellation' =
      'sealed';
    let currentStarIdx = -1;

    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      checkAbort();
      if (encodeError) throw encodeError;

      const t = frameIdx * FRAME_DT;

      // Trigger scene phase transitions deterministically
      if (t < tBirthStart) {
        currentAct = 'sealed';
      } else if (t < tStarsStart) {
        if (currentAct !== 'birthing') {
          currentAct = 'birthing';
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
      } else if (t < tFinaleHoldStart) {
        if (currentAct !== 'finalReveal') {
          currentAct = 'finalReveal';
          engine.updateState(
            buildSceneState('finalReveal', null, stars.length, true),
          );
          engine.playFinalReveal();
        }
      } else {
        if (currentAct !== 'constellation') {
          currentAct = 'constellation';
          engine.skipFinalReveal();
          engine.updateState(
            buildSceneState('constellation', null, stars.length, true),
          );
        }
      }

      // Render 3D scene frame
      const glCanvas = engine.renderManualFrame(FRAME_DT);
      ctx.clearRect(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
      if (glCanvas) {
        ctx.drawImage(glCanvas, 0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
      }

      // Composite 2D typography & postcard overlays
      let stageLabel = 'Рендер 3D-сцены...';
      if (currentAct === 'sealed') {
        stageLabel = 'Рендер конверта...';
        drawEnvelopeOverlay(ctx, project, t, sealedDuration);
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
        stageLabel = 'Финальное созвездие...';
        const revLocalT = t - tFinalRevealStart;
        drawFinaleHeader(ctx, project, easeOutCubic(Math.min(1, revLocalT / 0.6)));
      } else {
        stageLabel = 'Финальное поздравление...';
        const holdLocalT = t - tFinaleHoldStart;
        drawFinaleHeader(ctx, project, 1);
        drawFinalLetterOverlay(ctx, project, holdLocalT);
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

      // Backpressure + UI yield so browser stays responsive
      if (videoEncoder.encodeQueueSize > 8 || frameIdx % 6 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    onProgress?.({ progress: 0.92, stageLabel: 'Завершаем видеопоток...' });
    await videoEncoder.flush();
    videoEncoder.close();
    videoEncoder = null;
    if (encodeError) throw encodeError;

    if (audioEnabled && audioPcm) {
      checkAbort();
      onProgress?.({ progress: 0.95, stageLabel: 'Добавляем музыку в MP4...' });
      await encodeAudioTrack(muxer, audioPcm);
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
