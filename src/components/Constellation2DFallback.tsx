import { useEffect, useRef, useState } from 'react';
import { StarShapePreview } from '../assets/shapePreviews';
import {
  COSMIC_PALETTES,
  GLOW_COLORS,
  HOLIDAY_BACKDROPS,
  buildLegacySequentialConnections,
  findTreeCrownStarId,
  resolveHolidayBackdrop,
  resolveStarGlowHex,
  resolveStarShape,
  snapPointOntoTreeSpiral,
} from '../scene/paletteConfig';
import type {
  CompositionPresetId,
  ConstellationAnimationId,
  ConstellationStar,
  CosmicPaletteId,
  DeviceConstellationLayout,
  EditorInteractionMode,
  GlowColorId,
  HolidayBackdropId,
  OccasionId,
  RecipientPhase,
  StarConnection,
  StarPosition3D,
} from '../types/project';

interface Constellation2DFallbackProps {
  paletteId: CosmicPaletteId;
  holidayBackdrop?: HolidayBackdropId;
  occasion?: OccasionId;
  globalGlowColor: GlowColorId;
  stars: ConstellationStar[];
  connections?: StarConnection[];
  selectedStarId: string | null;
  selectedConnectionId?: string | null;
  pendingLinkStarId?: string | null;
  visitedStarIds?: string[];
  interactionMode: EditorInteractionMode | 'recipient';
  recipientPhase?: RecipientPhase;
  unlockedCount?: number;
  finaleActive?: boolean;
  reducedMotion?: boolean;
  constellationLayout?: DeviceConstellationLayout;
  constellationAnimation?: ConstellationAnimationId;
  composition?: CompositionPresetId;
  onSelectStar?: (starId: string) => void;
  onSelectConnection?: (connectionId: string | null) => void;
  onMoveStar?: (starId: string, position: StarPosition3D) => void;
}

function worldToPercent(
  x: number,
  y: number,
  extentX: number,
  extentY: number,
  layout?: DeviceConstellationLayout,
): { left: number; top: number } {
  const sc = layout ? Math.max(0.55, Math.min(1.45, layout.scale)) : 1;
  const ox = layout ? (Math.max(-100, Math.min(100, layout.offsetX)) / 100) * 2.8 : 0;
  const oy = layout ? (Math.max(-100, Math.min(100, layout.offsetY)) / 100) * 2.2 : 0;
  const sx = x * sc + ox;
  const sy = y * sc + oy;
  const left = 50 + (sx / extentX) * 40;
  const top = 50 - (sy / extentY) * 38;
  return {
    left: Math.max(8, Math.min(92, left)),
    top: Math.max(12, Math.min(88, top)),
  };
}

function percentToWorld(
  leftPct: number,
  topPct: number,
  extentX: number,
  extentY: number,
): { x: number; y: number } {
  const x = ((leftPct - 50) / 40) * extentX;
  const y = -((topPct - 50) / 38) * extentY;
  return {
    x: Number(Math.max(-8.5, Math.min(8.5, x)).toFixed(2)),
    y: Number(Math.max(-5.5, Math.min(5.5, y)).toFixed(2)),
  };
}

export function Constellation2DFallback({
  paletteId,
  holidayBackdrop,
  occasion,
  globalGlowColor,
  stars,
  connections,
  selectedStarId,
  selectedConnectionId = null,
  pendingLinkStarId = null,
  visitedStarIds = [],
  interactionMode,
  recipientPhase,
  unlockedCount,
  finaleActive = false,
  reducedMotion = false,
  constellationLayout,
  constellationAnimation = 'rotation',
  composition,
  onSelectStar,
  onSelectConnection,
  onMoveStar,
}: Constellation2DFallbackProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragOffsetPctRef = useRef<{ left: number; top: number }>({ left: 0, top: 0 });
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const palette = COSMIC_PALETTES[paletteId];
  const activeHolidayId = resolveHolidayBackdrop({ occasion, holidayBackdrop });
  const activeHolidayBg =
    activeHolidayId !== 'none'
      ? HOLIDAY_BACKDROPS.find((b) => b.id === activeHolidayId)?.cssGradient
      : undefined;
  const visitedSet = new Set(visitedStarIds);
  const starMap = new Map(stars.map((s) => [s.id, s]));
  const activeConnections =
    connections ?? buildLegacySequentialConnections(stars);
  const appliedLayout =
    interactionMode === 'recipient' &&
    recipientPhase !== 'sealed' &&
    recipientPhase !== 'birthing'
      ? constellationLayout
      : undefined;

  const extentX = Math.max(
    5.2,
    ...stars.map((s) => Math.abs(s.position.x) * 1.12),
  );
  const extentY = Math.max(
    3.4,
    ...stars.map((s) => Math.abs(s.position.y) * 1.15),
  );

  const isRecipientStory =
    interactionMode === 'recipient' && recipientPhase === 'starStory';
  const showLines =
    interactionMode !== 'recipient' ||
    recipientPhase === 'finalReveal' ||
    recipientPhase === 'constellation';
  const maxUnlocked =
    interactionMode === 'recipient' && unlockedCount !== undefined
      ? unlockedCount
      : stars.length;

  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== 'undefined'
      ? window.innerHeight > window.innerWidth || window.innerWidth < 540
      : false,
  );

  useEffect(() => {
    const syncOrientation = () => {
      setIsPortrait(
        window.innerHeight > window.innerWidth || window.innerWidth < 540,
      );
    };
    window.addEventListener('resize', syncOrientation);
    window.addEventListener('orientationchange', syncOrientation);
    return () => {
      window.removeEventListener('resize', syncOrientation);
      window.removeEventListener('orientationchange', syncOrientation);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    if (draggingId && interactionMode === 'arrange') {
      const targetStar = stars.find((s) => s.id === draggingId);
      if (!targetStar) return;
      const leftPct =
        ((e.clientX - rect.left) / rect.width) * 100 + dragOffsetPctRef.current.left;
      const topPct =
        ((e.clientY - rect.top) / rect.height) * 100 + dragOffsetPctRef.current.top;
      const { x, y } = percentToWorld(leftPct, topPct, extentX, extentY);
      if (composition === 'tree') {
        const isCrown = draggingId === findTreeCrownStarId(stars);
        const snapped = snapPointOntoTreeSpiral(
          { x, y, z: targetStar.position.z },
          isCrown,
        );
        onMoveStar?.(draggingId, snapped);
      } else {
        onMoveStar?.(draggingId, { x, y, z: targetStar.position.z });
      }
      return;
    }

    if (!reducedMotion && constellationAnimation !== 'none') {
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      setParallax({ x: nx * 12, y: ny * 8 });
    }
  };

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerUp={() => setDraggingId(null)}
      onPointerLeave={() => setDraggingId(null)}
      onClick={() => {
        if (interactionMode === 'connect') {
          onSelectConnection?.(null);
        }
      }}
      className="relative w-full h-full overflow-hidden select-none"
      style={{ background: activeHolidayBg ?? palette.cssGradient }}
      aria-label="Космическое созвездие (облегчённый режим)"
    >
      {/* Constellation connection lines */}
      {showLines && (
        <svg
          className={`absolute inset-0 w-full h-full ${
            interactionMode === 'connect' ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
          style={{
            transform: reducedMotion
              ? undefined
              : `translate3d(${parallax.x * -0.4}px, ${parallax.y * -0.4}px, 0)`,
            transition: 'transform 160ms ease-out',
          }}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          {composition === 'tree' && stars.length > 0 && (() => {
            const pts = stars.map((s) =>
              worldToPercent(s.position.x, s.position.y, extentX, extentY, appliedLayout),
            );
            // Anchor the spiral strictly on the crown (topmost) star so it never appears shifted or crooked
            const crownPt = pts.reduce((top, p) => (p.top < top.top ? p : top), pts[0]);
            const cx = crownPt.left;
            const topY = Math.max(6, crownPt.top);
            const maxY = Math.max(...pts.map((p) => p.top));
            const maxAbsDx = Math.max(16, ...pts.map((p) => Math.abs(p.left - cx)));
            const halfW = maxAbsDx * 1.1;
            const botY = Math.min(92, maxY + 2);
            const turns = 4.2;
            const sparkCount = 72;
            const charmColors = ['#fde68a', '#bae6fd', '#fbcfe8', '#d8b4fe'];
            const sparks = [];
            for (let i = 0; i < sparkCount; i++) {
              const t = i / (sparkCount - 1);
              const r = (1 - t) * halfW;
              const ang = Math.PI * 1.1 + t * turns * Math.PI * 2;
              const x = cx + Math.cos(ang) * r;
              const y = botY - t * (botY - topY);
              const sz = 0.65 + (i % 4 === 0 ? 1.05 : i % 2 === 0 ? 0.6 : 0.28);
              const kind = i % 5 === 0 ? 'snow' : i % 3 === 0 ? 'star' : 'orb';
              sparks.push({ x, y, sz, kind, color: charmColors[i % charmColors.length], key: `sp-${i}` });
            }
            return (
              <g pointerEvents="none">
                <defs>
                  <radialGradient id="gl-tree-spiral-bokeh" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#fff8dc" stopOpacity="0.9" />
                    <stop offset="45%" stopColor="#fde047" stopOpacity="0.38" />
                    <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                  </radialGradient>
                </defs>
                {sparks.map((s) => {
                  if (s.kind === 'snow') {
                    const sr = s.sz * 1.25;
                    return (
                      <g key={s.key} stroke="#e0f2fe" strokeWidth="0.28" strokeOpacity="0.9" strokeLinecap="round">
                        <line x1={s.x} y1={s.y - sr} x2={s.x} y2={s.y + sr} />
                        <line x1={s.x - sr * 0.86} y1={s.y - sr * 0.5} x2={s.x + sr * 0.86} y2={s.y + sr * 0.5} />
                        <line x1={s.x - sr * 0.86} y1={s.y + sr * 0.5} x2={s.x + sr * 0.86} y2={s.y - sr * 0.5} />
                      </g>
                    );
                  }
                  if (s.kind === 'star') {
                    return (
                      <path
                        key={s.key}
                        d={`M${s.x} ${s.y - s.sz * 1.4} L${s.x + s.sz * 0.32} ${s.y - s.sz * 0.32} L${s.x + s.sz * 1.4} ${s.y} L${s.x + s.sz * 0.32} ${s.y + s.sz * 0.32} L${s.x} ${s.y + s.sz * 1.4} L${s.x - s.sz * 0.32} ${s.y + s.sz * 0.32} L${s.x - s.sz * 1.4} ${s.y} L${s.x - s.sz * 0.32} ${s.y - s.sz * 0.32} Z`}
                        fill="#fff7cc"
                        fillOpacity="0.92"
                      />
                    );
                  }
                  return (
                    <circle
                      key={s.key}
                      cx={s.x}
                      cy={s.y}
                      r={s.sz * 1.15}
                      fill={s.color}
                      fillOpacity="0.52"
                    />
                  );
                })}
                {/* Radiant golden crown starburst halo dead-center behind crown star */}
                <circle cx={cx} cy={topY} r={halfW * 0.44} fill="url(#gl-tree-spiral-bokeh)" />
              </g>
            );
          })()}
          {composition === 'snowflake' && stars.length > 0 && (() => {
            const pts = stars.map((s) =>
              worldToPercent(s.position.x, s.position.y, extentX, extentY, appliedLayout),
            );
            const hubPt = pts.reduce(
              (best, p) =>
                Math.hypot(p.left - 50, p.top - 50) <
                Math.hypot(best.left - 50, best.top - 50)
                  ? p
                  : best,
              pts[0],
            );
            const cx = hubPt.left;
            const cy = hubPt.top;
            const maxR = Math.max(
              22,
              ...pts.map((p) => Math.hypot(p.left - cx, p.top - cy)),
            ) * 1.24;
            const flakeColors = ['#e0f2fe', '#a5f3fc', '#bae6fd', '#ddd6fe'];
            const nodes: Array<{ x: number; y: number; sz: number; kind: 'snow' | 'star' | 'orb'; color: string; key: string }> = [];
            for (let arm = 0; arm < 6; arm++) {
              const a = (arm / 6) * Math.PI * 2 - Math.PI / 2;
              const nextA = ((arm + 1) / 6) * Math.PI * 2 - Math.PI / 2;
              const cosA = Math.cos(a);
              const sinA = Math.sin(a);
              for (let s = 1; s <= 5; s++) {
                const r = (s / 5) * maxR;
                nodes.push({
                  x: cx + cosA * r,
                  y: cy + sinA * r,
                  sz: s === 5 ? 1.5 : s === 3 ? 1.25 : 0.85,
                  kind: s % 2 === 0 ? 'snow' : 'star',
                  color: flakeColors[(arm + s) % flakeColors.length],
                  key: `sf-m-${arm}-${s}`,
                });
              }
              // Hex ring dots
              for (let h = 1; h <= 2; h++) {
                const t = h / 3;
                const rr = maxR * 0.34;
                nodes.push({
                  x: cx + (Math.cos(a) * (1 - t) + Math.cos(nextA) * t) * rr,
                  y: cy + (Math.sin(a) * (1 - t) + Math.sin(nextA) * t) * rr,
                  sz: 0.72,
                  kind: 'orb',
                  color: '#bae6fd',
                  key: `sf-h-${arm}-${h}`,
                });
              }
              // Chevron twigs
              for (const side of [-1, 1]) {
                for (const [baseR, twigLen, angDeg] of [
                  [0.46, 0.25, 52],
                  [0.72, 0.2, 52],
                ]) {
                  const brA = (angDeg * Math.PI) / 180;
                  for (const frac of [0.55, 1]) {
                    const u = twigLen * frac * maxR;
                    const lx = side * Math.sin(brA) * u;
                    const ly = baseR * maxR + Math.cos(brA) * u;
                    nodes.push({
                      x: cx + (lx * sinA + ly * cosA),
                      y: cy + (-lx * cosA + ly * sinA),
                      sz: frac === 1 ? 0.95 : 0.68,
                      kind: frac === 1 ? 'star' : 'orb',
                      color: flakeColors[(arm + (side > 0 ? 1 : 2)) % flakeColors.length],
                      key: `sf-t-${arm}-${side}-${baseR}-${frac}`,
                    });
                  }
                }
              }
            }
            return (
              <g pointerEvents="none">
                <defs>
                  <radialGradient id="gl-snowflake-center-halo" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
                    <stop offset="45%" stopColor="#7dd3fc" stopOpacity="0.34" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                  </radialGradient>
                </defs>
                {nodes.map((s) => {
                  if (s.kind === 'snow') {
                    const sr = s.sz * 1.25;
                    return (
                      <g key={s.key} stroke="#e0f2fe" strokeWidth="0.28" strokeOpacity="0.92" strokeLinecap="round">
                        <line x1={s.x} y1={s.y - sr} x2={s.x} y2={s.y + sr} />
                        <line x1={s.x - sr * 0.86} y1={s.y - sr * 0.5} x2={s.x + sr * 0.86} y2={s.y + sr * 0.5} />
                        <line x1={s.x - sr * 0.86} y1={s.y + sr * 0.5} x2={s.x + sr * 0.86} y2={s.y - sr * 0.5} />
                      </g>
                    );
                  }
                  if (s.kind === 'star') {
                    return (
                      <path
                        key={s.key}
                        d={`M${s.x} ${s.y - s.sz * 1.35} L${s.x + s.sz * 0.3} ${s.y - s.sz * 0.3} L${s.x + s.sz * 1.35} ${s.y} L${s.x + s.sz * 0.3} ${s.y + s.sz * 0.3} L${s.x} ${s.y + s.sz * 1.35} L${s.x - s.sz * 0.3} ${s.y + s.sz * 0.3} L${s.x - s.sz * 1.35} ${s.y} L${s.x - s.sz * 0.3} ${s.y - s.sz * 0.3} Z`}
                        fill="#f0f9ff"
                        fillOpacity="0.92"
                      />
                    );
                  }
                  return (
                    <circle key={s.key} cx={s.x} cy={s.y} r={s.sz * 1.1} fill={s.color} fillOpacity="0.56" />
                  );
                })}
                <circle cx={cx} cy={cy} r={maxR * 0.36} fill="url(#gl-snowflake-center-halo)" />
              </g>
            );
          })()}
          {activeConnections.map((conn) => {
            const fromStar = starMap.get(conn.from);
            const toStar = starMap.get(conn.to);
            if (!fromStar || !toStar) return null;

            const p1 = worldToPercent(fromStar.position.x, fromStar.position.y, extentX, extentY, appliedLayout);
            const p2 = worldToPercent(toStar.position.x, toStar.position.y, extentX, extentY, appliedLayout);
            const isSelectedLine = conn.id === selectedConnectionId;

            return (
              <g key={conn.id}>
                <line
                  x1={p1.left}
                  y1={p1.top}
                  x2={p2.left}
                  y2={p2.top}
                  stroke={isSelectedLine ? '#fde68a' : palette.lineTint}
                  strokeWidth={isSelectedLine ? 0.75 : finaleActive ? 0.55 : 0.34}
                  strokeOpacity={isSelectedLine ? 0.98 : finaleActive ? 0.9 : 0.65}
                  strokeLinecap="round"
                />
                {interactionMode === 'connect' && (
                  <line
                    x1={p1.left}
                    y1={p1.top}
                    x2={p2.left}
                    y2={p2.top}
                    stroke="transparent"
                    strokeWidth="3.5"
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectConnection?.(conn.id);
                    }}
                  />
                )}
              </g>
            );
          })}
        </svg>
      )}

      {/* Interactive star nodes */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          transform: reducedMotion
            ? undefined
            : `translate3d(${parallax.x * 0.5}px, ${parallax.y * 0.5}px, 0)`,
          transition: 'transform 160ms ease-out',
        }}
      >
        {stars.map((star, idx) => {
          if (interactionMode === 'recipient' && idx >= maxUnlocked) {
            return null;
          }

          const isHero = isRecipientStory && selectedStarId === star.id;
          const isBgStory = isRecipientStory && !isHero;
          const pos = isHero
            ? isPortrait
              ? { left: 50, top: 20 }
              : { left: 22, top: 50 }
            : worldToPercent(star.position.x, star.position.y, extentX, extentY, appliedLayout);

          const glowCfg = GLOW_COLORS[resolveStarGlowHex(star, globalGlowColor)];
          const shape = resolveStarShape(star);
          const isSelected = selectedStarId === star.id;
          const isPending = pendingLinkStarId === star.id;
          const isVisited = visitedSet.has(star.id);

          const crownStarId =
            composition === 'tree' ? findTreeCrownStarId(stars) : null;
          const isCrown = Boolean(crownStarId && star.id === crownStarId);
          const isTreeOrn = composition === 'tree' && !isCrown && !isHero;

          const sizePx = isHero
            ? 96
            : isCrown
              ? 60
              : isTreeOrn
                ? isSelected || isPending
                  ? 38
                  : 30
                : isSelected || finaleActive || isPending
                  ? 46
                  : 38;

          return (
            <button
              key={star.id}
              type="button"
              onPointerDown={(e) => {
                if (interactionMode === 'arrange') {
                  e.stopPropagation();
                  const rect = containerRef.current?.getBoundingClientRect();
                  if (rect) {
                    const ptrLeft = ((e.clientX - rect.left) / rect.width) * 100;
                    const ptrTop = ((e.clientY - rect.top) / rect.height) * 100;
                    dragOffsetPctRef.current = {
                      left: pos.left - ptrLeft,
                      top: pos.top - ptrTop,
                    };
                  } else {
                    dragOffsetPctRef.current = { left: 0, top: 0 };
                  }
                  setDraggingId(star.id);
                }
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectStar?.(star.id);
              }}
              className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 rounded-2xl p-2 flex flex-col items-center ${
                draggingId === star.id
                  ? 'cursor-grabbing'
                  : interactionMode === 'arrange'
                    ? 'cursor-grab transition-all duration-300'
                    : 'cursor-pointer transition-all duration-500'
              }`}
              style={{
                left: `${pos.left}%`,
                top: `${pos.top}%`,
                opacity: isBgStory ? 0.55 : 1,
                zIndex: isHero ? 5 : 1,
              }}
              aria-label={star.title || `Звезда ${idx + 1}`}
            >
              <span
                className={`rounded-full flex items-center justify-center transition-transform duration-300 group-hover:scale-110 ${
                  isPending
                    ? 'ring-2 ring-amber-300 scale-115'
                    : isSelected && !isHero
                      ? 'ring-2 ring-white/80'
                      : ''
                }`}
                style={{
                  width: `${sizePx}px`,
                  height: `${sizePx}px`,
                  background: `radial-gradient(circle, ${glowCfg.hex}${
                    isHero ? '66' : '44'
                  } 0%, transparent 72%)`,
                  boxShadow:
                    isHero || isVisited || isSelected
                      ? `0 0 ${isHero ? 38 : 18}px ${glowCfg.hex}99`
                      : undefined,
                }}
              >
                <StarShapePreview
                  shape={shape}
                  color={glowCfg.hex}
                  coreColor={glowCfg.coreHex}
                  className={
                    isHero ? 'w-20 h-20' : isCrown ? 'w-12 h-12' : isTreeOrn ? 'w-6 h-6' : 'w-8 h-8'
                  }
                />
              </span>
              {!isHero && (
                <span className="mt-0.5 block text-[11px] font-medium text-white/90 whitespace-nowrap drop-shadow">
                  {star.title || `Звезда ${idx + 1}`}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
