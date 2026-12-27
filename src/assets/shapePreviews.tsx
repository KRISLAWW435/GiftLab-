import { useId } from 'react';
import type { CompositionPresetId, StarShapeId } from '../types/project';

interface ShapePreviewProps {
  shape: StarShapeId;
  color: string;
  coreColor?: string;
  className?: string;
}

export function StarShapePreview({
  shape,
  color,
  coreColor = '#ffffff',
  className = 'w-8 h-8',
}: ShapePreviewProps) {
  const uid = useId().replace(/:/g, '');
  const gradBodyId = `gl-cry-body-${uid}`;
  const gradFacetId = `gl-cry-facet-${uid}`;
  const gradGlossId = `gl-cry-gloss-${uid}`;
  const gradCoreId = `gl-cry-core-${uid}`;

  return (
    <svg
      viewBox="0 0 48 48"
      className={`${className} gl-icon-3d`}
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradBodyId} x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a5f3fc" stopOpacity="0.92" />
          <stop offset="48%" stopColor={color} stopOpacity="0.84" />
          <stop offset="100%" stopColor="#d946ef" stopOpacity="0.78" />
        </linearGradient>
        <linearGradient id={gradFacetId} x1="24" y1="6" x2="38" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.58" />
          <stop offset="55%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor="#0f172a" stopOpacity="0.34" />
        </linearGradient>
        <linearGradient id={gradGlossId} x1="12" y1="6" x2="30" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.88" />
          <stop offset="60%" stopColor="#ffffff" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={gradCoreId} cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="48%" stopColor={coreColor} stopOpacity="0.92" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </radialGradient>
      </defs>

      {shape === 'star' && (
        <g>
          <polygon
            points="24,4.5 29.5,16.2 42.5,18 32.8,26.9 35.4,39.8 24,33.4 12.6,39.8 15.2,26.9 5.5,18 18.5,16.2"
            fill={`url(#${gradBodyId})`}
            stroke="rgba(255,255,255,0.82)"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Left-top lit crystal facet */}
          <polygon
            points="24,4.5 18.5,16.2 5.5,18 15.2,26.9 24,23.5"
            fill={`url(#${gradGlossId})`}
          />
          {/* Bottom-right shadow prism */}
          <polygon
            points="24,23.5 32.8,26.9 35.4,39.8 24,33.4"
            fill={`url(#${gradFacetId})`}
            opacity="0.7"
          />
          {/* Facet ridges */}
          <path
            d="M24 5.5V33M18.5 16.5L24 23.5L29.5 16.5M6.5 18.2L24 23.5L41.5 18.2M13.2 39L24 23.5L34.8 39"
            stroke="rgba(255,255,255,0.42)"
            strokeWidth="0.95"
            strokeLinecap="round"
          />
          <circle cx="24" cy="23.5" r="7" fill={`url(#${gradCoreId})`} />
          <circle cx="24" cy="23.5" r="2.6" fill="#ffffff" />
        </g>
      )}

      {shape === 'heart' && (
        <g>
          <path
            d="M24 40C24 40 8 30 8 18.6C8 13.2 12.2 9 17.4 9C20.5 9 22.8 10.6 24 12.8C25.2 10.6 27.5 9 30.6 9C35.8 9 40 13.2 40 18.6C40 30 24 40 24 40Z"
            fill={`url(#${gradBodyId})`}
            stroke="rgba(255,255,255,0.82)"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M24 12.8C22.8 10.6 20.5 9 17.4 9C12.2 9 8 13.2 8 18.6C8 24.4 13.4 30.2 18.6 34.8L24 22.4V12.8Z"
            fill={`url(#${gradGlossId})`}
          />
          <path
            d="M24 13L18.5 20L24 39.2M24 13L29.5 20L24 39.2M9 19L24 22.5L39 19"
            stroke="rgba(255,255,255,0.4)"
            strokeWidth="0.95"
            strokeLinecap="round"
          />
          <circle cx="24" cy="22" r="6.8" fill={`url(#${gradCoreId})`} />
          <circle cx="15.5" cy="14.5" r="1.9" fill="#ffffff" fillOpacity="0.85" />
        </g>
      )}

      {shape === 'flower' && (
        <g>
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 24 24)`}>
              <polygon
                points="24,4.5 29,12.5 24,20.5 19,12.5"
                fill={`url(#${gradBodyId})`}
                stroke="rgba(255,255,255,0.78)"
                strokeWidth="1.25"
                strokeLinejoin="round"
              />
              <polygon points="24,4.5 24,20.5 19,12.5" fill={`url(#${gradGlossId})`} />
            </g>
          ))}
          <circle cx="24" cy="24" r="7.5" fill={`url(#${gradCoreId})`} />
          <circle
            cx="24"
            cy="24"
            r="4.2"
            fill="#ffffff"
            fillOpacity="0.92"
            stroke={color}
            strokeWidth="1"
          />
        </g>
      )}

      {shape === 'moon' && (
        <g>
          <path
            d="M30 8.5C20.5 9.2 13 16.9 13 26C13 35.1 20.6 42.3 30 42.3C33.5 42.3 36.8 41.2 39.5 39.2C32.3 39.1 26.4 33.4 26.4 25.6C26.4 18.2 31.3 12.1 38.2 10.8C35.7 9.2 32.9 8.3 30 8.5Z"
            fill={`url(#${gradBodyId})`}
            stroke="rgba(255,255,255,0.82)"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M30 8.5C20.5 9.2 13 16.9 13 26C13 30.8 15.2 35.1 18.7 38.1L22.5 25.5L30 8.5Z"
            fill={`url(#${gradGlossId})`}
          />
          <path
            d="M27.5 10.5L20 26L28 40.5"
            stroke="rgba(255,255,255,0.45)"
            strokeWidth="0.95"
            strokeLinecap="round"
          />
          <polygon
            points="35,14.5 36.4,18.2 40,19.5 36.4,20.8 35,24.5 33.6,20.8 30,19.5 33.6,18.2"
            fill="#ffffff"
          />
        </g>
      )}

      {shape === 'comet' && (
        <g>
          <path
            d="M29 19L7.5 39.5M26.5 15L10.5 27.5M33 22L20.5 38"
            stroke={`url(#${gradBodyId})`}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M28.5 18.5L13 33.5"
            stroke="rgba(255,255,255,0.72)"
            strokeWidth="1.15"
            strokeLinecap="round"
          />
          <polygon
            points="32,7.5 40.5,16 32,24.5 23.5,16"
            fill={`url(#${gradBodyId})`}
            stroke="rgba(255,255,255,0.88)"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <polygon points="32,7.5 32,16 23.5,16" fill={`url(#${gradGlossId})`} />
          <circle cx="32" cy="16" r="5.5" fill={`url(#${gradCoreId})`} />
          <circle cx="32" cy="16" r="2.2" fill="#ffffff" />
        </g>
      )}

      {shape === 'planet' && (
        <g>
          <circle
            cx="24"
            cy="24"
            r="9.8"
            fill={`url(#${gradBodyId})`}
            stroke="rgba(255,255,255,0.82)"
            strokeWidth="1.4"
          />
          <path
            d="M24 14.2A9.8 9.8 0 0 0 15.2 28.4L28.5 15.4A9.6 9.6 0 0 0 24 14.2Z"
            fill={`url(#${gradGlossId})`}
          />
          <ellipse
            cx="24"
            cy="24"
            rx="19"
            ry="5.8"
            transform="rotate(-22 24 24)"
            stroke="rgba(255,255,255,0.9)"
            strokeWidth="2"
          />
          <ellipse
            cx="24"
            cy="24"
            rx="17"
            ry="4.8"
            transform="rotate(-22 24 24)"
            stroke={color}
            strokeWidth="0.9"
            strokeOpacity="0.7"
          />
          <circle cx="24" cy="24" r="5.2" fill={`url(#${gradCoreId})`} />
        </g>
      )}

      {shape === 'spark' && (
        <g>
          <polygon
            points="24,4 29,19 44,24 29,29 24,44 19,29 4,24 19,19"
            fill={`url(#${gradBodyId})`}
            stroke="rgba(255,255,255,0.85)"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <polygon points="24,4 24,24 4,24 19,19" fill={`url(#${gradGlossId})`} />
          <polygon points="24,24 44,24 29,29 24,44" fill={`url(#${gradFacetId})`} opacity="0.65" />
          <line
            x1="24"
            y1="6"
            x2="24"
            y2="42"
            stroke="rgba(255,255,255,0.62)"
            strokeWidth="1.05"
          />
          <line
            x1="6"
            y1="24"
            x2="42"
            y2="24"
            stroke="rgba(255,255,255,0.62)"
            strokeWidth="1.05"
          />
          <circle cx="24" cy="24" r="6.8" fill={`url(#${gradCoreId})`} />
          <circle cx="24" cy="24" r="2.5" fill="#ffffff" />
          <circle cx="36" cy="12" r="1.6" fill="#ffffff" fillOpacity="0.9" />
          <circle cx="12" cy="36" r="1.3" fill="#a5f3fc" fillOpacity="0.85" />
        </g>
      )}

      {shape === 'snowflake' && (
        <g>
          {[0, 60, 120].map((deg) => (
            <line
              key={deg}
              x1="24"
              y1="6"
              x2="24"
              y2="42"
              transform={`rotate(${deg} 24 24)`}
              stroke="rgba(255,255,255,0.9)"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          ))}
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <path
              key={`b-${deg}`}
              d="M20 12L24 16L28 12"
              transform={`rotate(${deg} 24 24)`}
              stroke="#a5f3fc"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          <circle cx="24" cy="24" r="5.5" fill={`url(#${gradBodyId})`} stroke="#fff" strokeWidth="1.2" />
          <circle cx="24" cy="24" r="2.2" fill="#ffffff" />
        </g>
      )}

      {shape === 'ornament' && (
        <g>
          <path d="M20 11a4 4 0 0 1 8 0" stroke="#fde68a" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="19" y="10.5" width="10" height="5" rx="1.5" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1" />
          <circle
            cx="24"
            cy="27"
            r="13.5"
            fill={`url(#${gradBodyId})`}
            stroke="rgba(255,255,255,0.88)"
            strokeWidth="1.5"
          />
          <path d="M13 24c4 3 18 3 22 0" stroke="rgba(255,255,255,0.65)" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M13.5 31c4.5 2.5 16.5 2.5 21 0" stroke="#fde68a" strokeWidth="1.3" strokeLinecap="round" opacity="0.85" />
          <ellipse cx="19" cy="21" rx="3.4" ry="4.5" transform="rotate(-24 19 21)" fill={`url(#${gradGlossId})`} />
        </g>
      )}

      {shape === 'gift' && (
        <g>
          <path d="M24 14C20 7.5 12 8.5 13.5 13C14.5 16 21 15.5 24 15Z" fill="#fde68a" stroke="#fff" strokeWidth="1" />
          <path d="M24 14C28 7.5 36 8.5 34.5 13C33.5 16 27 15.5 24 15Z" fill="#f59e0b" stroke="#fff" strokeWidth="1" />
          <rect x="10" y="15" width="28" height="7" rx="2" fill={`url(#${gradBodyId})`} stroke="rgba(255,255,255,0.88)" strokeWidth="1.4" />
          <rect x="12" y="22" width="24" height="18" rx="2.5" fill={`url(#${gradBodyId})`} stroke="rgba(255,255,255,0.85)" strokeWidth="1.4" />
          <rect x="21.5" y="15" width="5" height="25" fill="#fde68a" opacity="0.9" />
          <rect x="12" y="28" width="24" height="4.2" fill="#f59e0b" opacity="0.8" />
          <circle cx="24" cy="14.5" r="2.2" fill="#ffffff" />
        </g>
      )}

      {shape === 'bell' && (
        <g>
          <circle cx="24" cy="9" r="3" stroke="#fde68a" strokeWidth="1.6" />
          <path
            d="M24 11.5C17 11.5 14 17 14 23C14 27 11.5 31 9 33.5H39C36.5 31 34 27 34 23C34 17 31 11.5 24 11.5Z"
            fill={`url(#${gradBodyId})`}
            stroke="rgba(255,255,255,0.88)"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M10.5 33.5H37.5" stroke="#fde68a" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="24" cy="37.5" r="3.4" fill="#fde68a" stroke="#fff" strokeWidth="1" />
          <path d="M20 15.5C18 17.5 17 21 17 25" stroke="rgba(255,255,255,0.75)" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      )}

      {shape === 'lantern' && (
        <g>
          <path d="M19 12a5 5 0 0 1 10 0" stroke="#fde68a" strokeWidth="1.7" strokeLinecap="round" />
          <polygon points="14,17 24,10 34,17" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1.1" strokeLinejoin="round" />
          <polygon points="15,17 33,17 30,36 18,36" fill={`url(#${gradBodyId})`} stroke="rgba(255,255,255,0.88)" strokeWidth="1.4" strokeLinejoin="round" />
          <rect x="16" y="36" width="16" height="4" rx="1.5" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1" />
          <circle cx="24" cy="26.5" r="6.5" fill={`url(#${gradCoreId})`} />
          <circle cx="24" cy="26.5" r="2.6" fill="#fef3c7" />
        </g>
      )}

      {shape === 'candy' && (
        <g>
          <path
            d="M19 41V16C19 10.5 23 7 27.5 7C32 7 35 10.5 35 15.5V19"
            stroke={`url(#${gradBodyId})`}
            strokeWidth="7.5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M19 41V16C19 10.5 23 7 27.5 7C32 7 35 10.5 35 15.5V19"
            stroke="rgba(255,255,255,0.9)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeDasharray="4.5 5.5"
            fill="none"
          />
          <circle cx="27.5" cy="7.5" r="1.4" fill="#ffffff" />
        </g>
      )}
    </svg>
  );
}

interface CompositionPreviewProps {
  preset: CompositionPresetId;
  color?: string;
  variant?: 'classic' | 'gold';
  className?: string;
}

export function CompositionPresetPreview({
  preset,
  color = '#c4b5fd',
  variant = 'classic',
  className = 'w-12 h-10',
}: CompositionPreviewProps) {
  const uid = useId().replace(/:/g, '');
  const nodeGradId = `gl-comp-node-${uid}`;

  const renderNodes = (coords: number[][], coreIndex = -1) =>
    coords.map(([x, y], i) => (
      <g key={i}>
        <circle
          cx={x}
          cy={y}
          r={i === coreIndex ? 3.2 : 2.5}
          fill={`url(#${nodeGradId})`}
          stroke="rgba(255,255,255,0.85)"
          strokeWidth="0.9"
        />
        <circle cx={x - 0.6} cy={y - 0.6} r="0.85" fill="#ffffff" />
      </g>
    ));

  if (preset === 'tree') {
    const isGoldTree = variant === 'gold';
    const sparkles: Array<[number, number, number]> = [
      [11, 34, 2.5],
      [28, 31, 2.4],
      [36, 29, 2.8],
      [16, 25, 2.6],
      [32, 21, 2.3],
      [28, 15, 2.8],
      [22, 11, 2.0],
    ];
    const snowflakes: Array<[number, number, number]> = [
      [19, 32, 2.6],
      [25, 23, 2.5],
      [19, 17, 2.2],
      [26, 9, 1.8],
    ];
    const charms: Array<[number, number, number, string]> = isGoldTree
      ? [
          [14, 33, 1.25, '#fde047'],
          [23, 33, 1.4, '#fef08a'],
          [32, 32, 1.25, '#fbbf24'],
          [21, 27, 1.2, '#fde68a'],
          [29, 25, 1.3, '#f59e0b'],
          [22, 20, 1.15, '#fef08a'],
          [30, 18, 1.2, '#fde047'],
          [25, 12, 1.05, '#fef3c7'],
        ]
      : [
          [14, 33, 1.2, '#f9a8d4'],
          [23, 33, 1.35, '#fde68a'],
          [32, 32, 1.2, '#67e8f9'],
          [21, 27, 1.15, '#d8b4fe'],
          [29, 25, 1.25, '#fde68a'],
          [22, 20, 1.1, '#f9a8d4'],
          [30, 18, 1.15, '#67e8f9'],
          [25, 12, 1.0, '#fde68a'],
        ];
    const renderFourPoint = (x: number, y: number, r: number, key: string) => {
      const inner = r * 0.28;
      const d = `M${x} ${y - r} L${x + inner} ${y - inner} L${x + r} ${y} L${x + inner} ${y + inner} L${x} ${y + r} L${x - inner} ${y + inner} L${x - r} ${y} L${x - inner} ${y - inner} Z`;
      return <path key={key} d={d} fill="#fff7cc" stroke="#f59e0b" strokeWidth="0.22" />;
    };
    const renderSnowflake = (x: number, y: number, r: number, key: string) => (
      <g key={key} stroke={isGoldTree ? '#fef08a' : '#e0f2fe'} strokeWidth="0.7" strokeLinecap="round">
        <line x1={x} y1={y - r} x2={x} y2={y + r} />
        <line x1={x - r * 0.86} y1={y - r * 0.5} x2={x + r * 0.86} y2={y + r * 0.5} />
        <line x1={x - r * 0.86} y1={y + r * 0.5} x2={x + r * 0.86} y2={y - r * 0.5} />
        <circle cx={x} cy={y} r="0.55" fill="#ffffff" stroke="none" />
      </g>
    );
    return (
      <svg viewBox="0 0 48 40" className={`${className} gl-icon-3d`} fill="none" aria-hidden="true">
        <defs>
          <radialGradient id={`${nodeGradId}-spiral-halo`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="38%" stopColor="#fde047" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* Festive glowing ornament/bokeh dots along the spiral */}
        {charms.map(([x, y, r, hex], i) => (
          <circle key={`d-${i}`} cx={x} cy={y} r={r} fill={hex} fillOpacity={0.82} />
        ))}
        {/* Icy winter or golden crystal snowflakes */}
        {snowflakes.map(([x, y, r], i) => renderSnowflake(x, y, r, `sn-${i}`))}
        {/* Golden 4-point sparkles */}
        {sparkles.map(([x, y, r], i) => renderFourPoint(x, y, r, `sp-${i}`))}
        {/* Upright centered radiant crown starburst peak */}
        <circle cx="24" cy="5.5" r="6" fill={`url(#${nodeGradId}-spiral-halo)`} />
        <path
          d="M24 0 L24.85 4.15 L28.2 2.2 L25.65 5.1 L30 5.5 L25.65 5.9 L28.2 8.8 L24.85 6.85 L24 11 L23.15 6.85 L19.8 8.8 L22.35 5.9 L18 5.5 L22.35 5.1 L19.8 2.2 L23.15 4.15 Z"
          fill="#fffbeb"
        />
        <circle cx="24" cy="5.5" r="1.4" fill="#ffffff" />
      </svg>
    );
  }

  if (preset === 'snowflake') {
    const cx = 24;
    const cy = 20;
    const renderFourPoint = (x: number, y: number, r: number, key: string, fill = '#f0f9ff') => {
      const inner = r * 0.28;
      const d = `M${x} ${y - r} L${x + inner} ${y - inner} L${x + r} ${y} L${x + inner} ${y + inner} L${x} ${y + r} L${x - inner} ${y + inner} L${x - r} ${y} L${x - inner} ${y - inner} Z`;
      return <path key={key} d={d} fill={fill} />;
    };
    const renderMicroFlake = (x: number, y: number, r: number, key: string) => (
      <g key={key} stroke="#e0f2fe" strokeWidth="0.65" strokeLinecap="round">
        <line x1={x} y1={y - r} x2={x} y2={y + r} />
        <line x1={x - r * 0.86} y1={y - r * 0.5} x2={x + r * 0.86} y2={y + r * 0.5} />
        <line x1={x - r * 0.86} y1={y + r * 0.5} x2={x + r * 0.86} y2={y - r * 0.5} />
      </g>
    );
    const arms = [0, 60, 120, 180, 240, 300];
    return (
      <svg viewBox="0 0 48 40" className={`${className} gl-icon-3d`} fill="none" aria-hidden="true">
        <defs>
          <radialGradient id={`${nodeGradId}-snow-halo`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="42%" stopColor="#7dd3fc" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </radialGradient>
        </defs>
        {arms.map((deg, idx) => {
          const a = (deg * Math.PI) / 180 - Math.PI / 2;
          const nextA = ((deg + 60) * Math.PI) / 180 - Math.PI / 2;
          const tipX = cx + Math.cos(a) * 15.2;
          const tipY = cy + Math.sin(a) * 15.2;
          const midX = cx + Math.cos(a) * 9.5;
          const midY = cy + Math.sin(a) * 9.5;
          const hexX = cx + Math.cos((a + nextA) * 0.5) * 5.6;
          const hexY = cy + Math.sin((a + nextA) * 0.5) * 5.6;
          const leftA = a - 0.34;
          const rightA = a + 0.34;
          const chevLX = cx + Math.cos(leftA) * 11.4;
          const chevLY = cy + Math.sin(leftA) * 11.4;
          const chevRX = cx + Math.cos(rightA) * 11.4;
          const chevRY = cy + Math.sin(rightA) * 11.4;
          return (
            <g key={`arm-${deg}`}>
              <circle cx={midX} cy={midY} r="1.45" fill={idx % 2 === 0 ? '#a5f3fc' : '#ddd6fe'} fillOpacity="0.7" />
              <circle cx={hexX} cy={hexY} r="0.95" fill="#bae6fd" fillOpacity="0.85" />
              <circle cx={chevLX} cy={chevLY} r="0.85" fill="#ffffff" fillOpacity="0.88" />
              <circle cx={chevRX} cy={chevRY} r="0.85" fill="#ffffff" fillOpacity="0.88" />
              {idx % 2 === 0
                ? renderMicroFlake(midX, midY, 2.1, `mf-${idx}`)
                : renderFourPoint(midX, midY, 2.2, `sp-mid-${idx}`, '#cffafe')}
              {renderFourPoint(tipX, tipY, 2.65, `sp-tip-${idx}`, '#ffffff')}
            </g>
          );
        })}
        <circle cx={cx} cy={cy} r="5.6" fill={`url(#${nodeGradId}-snow-halo)`} />
        <path
          d="M24 14.2 L24.9 18.6 L28.2 16.5 L25.6 19.6 L29.8 20 L25.6 20.4 L28.2 23.5 L24.9 21.4 L24 25.8 L23.1 21.4 L19.8 23.5 L22.4 20.4 L18.2 20 L22.4 19.6 L19.8 16.5 L23.1 18.6 Z"
          fill="#f0f9ff"
        />
        <circle cx={cx} cy={cy} r="1.45" fill="#ffffff" />
      </svg>
    );
  }

  if (preset === 'heart') {
    const pts = [
      [24, 15],
      [35, 9],
      [39, 20],
      [24, 34],
      [9, 20],
      [13, 9],
    ];
    return (
      <svg viewBox="0 0 48 40" className={`${className} gl-icon-3d`} fill="none" aria-hidden="true">
        <defs>
          <radialGradient id={nodeGradId} cx="35%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="55%" stopColor="#a5f3fc" />
            <stop offset="100%" stopColor={color} />
          </radialGradient>
        </defs>
        <polygon
          points={pts.map((p) => p.join(',')).join(' ')}
          stroke="rgba(255,255,255,0.72)"
          strokeWidth="1.6"
        />
        {renderNodes(pts)}
      </svg>
    );
  }

  if (preset === 'flower') {
    const petals = [0, 1, 2, 3, 4].map((i) => {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      return [24 + Math.cos(a) * 14, 20 + Math.sin(a) * 13];
    });
    return (
      <svg viewBox="0 0 48 40" className={`${className} gl-icon-3d`} fill="none" aria-hidden="true">
        <defs>
          <radialGradient id={nodeGradId} cx="35%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="55%" stopColor="#a5f3fc" />
            <stop offset="100%" stopColor={color} />
          </radialGradient>
        </defs>
        <polygon
          points={petals.map((p) => p.join(',')).join(' ')}
          stroke="rgba(255,255,255,0.62)"
          strokeWidth="1.4"
        />
        {petals.map(([x, y], i) => (
          <line
            key={`l-${i}`}
            x1="24"
            y1="20"
            x2={x}
            y2={y}
            stroke="rgba(255,255,255,0.72)"
            strokeWidth="1.4"
          />
        ))}
        {renderNodes([[24, 20], ...petals], 0)}
      </svg>
    );
  }

  const freePts = [
    [8, 15],
    [17, 9],
    [25, 22],
    [34, 11],
    [40, 29],
  ];
  return (
    <svg viewBox="0 0 48 40" className={`${className} gl-icon-3d`} fill="none" aria-hidden="true">
      <defs>
        <radialGradient id={nodeGradId} cx="35%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#a5f3fc" />
          <stop offset="100%" stopColor={color} />
        </radialGradient>
      </defs>
      <polyline
        points={freePts.map((p) => p.join(',')).join(' ')}
        stroke="rgba(255,255,255,0.72)"
        strokeWidth="1.6"
      />
      {renderNodes(freePts)}
    </svg>
  );
}
