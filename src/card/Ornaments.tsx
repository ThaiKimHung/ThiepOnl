import type { CSSProperties } from 'react';

export type OrnamentKind = 'floral' | 'leaf' | 'hy' | 'star' | 'wave' | 'deco' | 'line' | 'cloud' | 'heart' | 'film' | 'lotus';

/** Ngôi sao 4 cánh lấp lánh */
export const sparkle = (x: number, y: number, r: number) =>
  `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

function Sprig({ flip = false }: { flip?: boolean }) {
  return (
    <g transform={flip ? 'scale(-1 1)' : undefined}>
      <path {...S} d="M-14 0 C-40 -2 -62 2 -92 0" />
      <path {...S} d="M-30 -1c-4-8-12-11-18-10 3 7 10 10 18 10z" fill="currentColor" fillOpacity=".18" />
      <path {...S} d="M-46 0c-3 8-10 12-17 11 2-7 9-11 17-11z" fill="currentColor" fillOpacity=".18" />
      <path {...S} d="M-62 -1c-4-7-11-10-17-9 3 6 9 9 17 9z" fill="currentColor" fillOpacity=".18" />
      <circle cx="-94" cy="0" r="2.2" fill="currentColor" stroke="none" />
    </g>
  );
}

function Flower({ x = 0, y = 0, r = 7 }: { x?: number; y?: number; r?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="0" cy={-r * 0.9} rx={r * 0.55} ry={r * 0.9} transform={`rotate(${a})`} fill="currentColor" fillOpacity=".22" stroke="currentColor" strokeWidth="1.1" />
      ))}
      <circle r={r * 0.32} fill="currentColor" />
    </g>
  );
}

export function Ornament({ kind = 'line', className = '', style }: { kind?: OrnamentKind; className?: string; style?: CSSProperties }) {
  const common = { className: `orn orn-${kind} ${className}`, style, 'aria-hidden': true } as const;
  switch (kind) {
    case 'floral':
      return (
        <svg viewBox="-110 -20 220 40" {...common}>
          <Sprig />
          <Sprig flip />
          <Flower r={8} />
        </svg>
      );
    case 'leaf':
      return (
        <svg viewBox="-110 -20 220 40" {...common}>
          <Sprig />
          <Sprig flip />
          <path {...S} d="M0-9c5 4 5 13 0 18-5-5-5-14 0-18z" fill="currentColor" fillOpacity=".25" />
        </svg>
      );
    case 'hy':
      return (
        <svg viewBox="-110 -22 220 44" {...common}>
          <path {...S} d="M-100 0h66M34 0h66" />
          <path {...S} d="M-34 0l6-6 6 6-6 6zM34 0l-6-6-6 6 6 6z" fill="currentColor" fillOpacity=".3" />
          <rect x="-17" y="-17" width="34" height="34" rx="3" transform="rotate(45)" {...S} />
          <text x="0" y="7.5" textAnchor="middle" fontSize="21" fill="currentColor" stroke="none" style={{ fontFamily: 'serif' }}>
            囍
          </text>
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="-110 -16 220 32" {...common}>
          <path {...S} d="M-100 0h70M30 0h70" strokeDasharray="1 5" strokeWidth="2" />
          {[
            [-20, 6],
            [0, 12],
            [20, 6],
          ].map(([x, r]) => (
            <path key={x} d={sparkle(x, 0, r)} fill="currentColor" />
          ))}
        </svg>
      );
    case 'wave':
      return (
        <svg viewBox="-110 -14 220 28" {...common}>
          <path {...S} d="M-104 0c8-8 16-8 24 0s16 8 24 0 16-8 24 0 16 8 24 0 16-8 24 0 16 8 24 0 16-8 24 0 16 8 24 0 16-8 24 0" />
          <path {...S} opacity=".45" d="M-92 8c8-6 16-6 24 0s16 6 24 0 16-6 24 0 16 6 24 0 16-6 24 0 16 6 24 0 16-6 24 0 16 6 24 0" />
        </svg>
      );
    case 'deco':
      return (
        <svg viewBox="-110 -22 220 44" {...common}>
          <path {...S} d="M-104 0h70M34 0h70M-96 -5h54M42 -5h54M-96 5h54M42 5h54" />
          <path {...S} d="M0-18L18 0 0 18-18 0z" />
          <path {...S} d="M0-11L11 0 0 11-11 0z" fill="currentColor" fillOpacity=".35" />
          <path {...S} d="M-26 0l4-4 4 4-4 4zM26 0l-4-4-4 4 4 4z" fill="currentColor" />
        </svg>
      );
    case 'cloud':
      return (
        <svg viewBox="-110 -20 220 40" {...common}>
          <g {...S}>
            <path d="M-100 6h40c-6 0-10-5-10-10s4-9 9-9 8 3 9 7c1-6 6-10 12-10 7 0 12 5 12 12 0 6-5 10-10 10h-8" />
            <path d="M100 6H60c6 0 10-5 10-10s-4-9-9-9-8 3-9 7c-1-6-6-10-12-10-7 0-12 5-12 12 0 6 5 10 10 10h8" />
            <circle r="6" fill="currentColor" fillOpacity=".3" />
            <circle r="11" />
          </g>
        </svg>
      );
    case 'heart':
      return (
        <svg viewBox="-110 -16 220 32" {...common}>
          <path {...S} d="M-100 0h76M24 0h76" />
          <path d="M0 10c-.6 0-11-6.4-11-13 0-3.4 2.6-6 5.8-6 2.2 0 4 1.2 5.2 3 1.2-1.8 3-3 5.2-3 3.2 0 5.8 2.6 5.8 6 0 6.6-10.4 13-11 13z" fill="currentColor" />
          <path d="M-16 3c-.3 0-5-3-5-6 0-1.5 1.2-2.7 2.6-2.7 1 0 1.9.6 2.4 1.4.5-.8 1.4-1.4 2.4-1.4 1.4 0 2.6 1.2 2.6 2.7 0 3-4.7 6-5 6z" fill="currentColor" opacity=".5" transform="translate(-6 0)" />
          <path d="M16 3c-.3 0-5-3-5-6 0-1.5 1.2-2.7 2.6-2.7 1 0 1.9.6 2.4 1.4.5-.8 1.4-1.4 2.4-1.4 1.4 0 2.6 1.2 2.6 2.7 0 3-4.7 6-5 6z" fill="currentColor" opacity=".5" transform="translate(6 0)" />
        </svg>
      );
    case 'film':
      return (
        <svg viewBox="-110 -14 220 28" {...common}>
          <rect x="-108" y="-12" width="216" height="24" rx="2" fill="currentColor" opacity=".9" />
          {Array.from({ length: 18 }, (_, i) => (
            <g key={i}>
              <rect x={-104 + i * 12} y="-9" width="6" height="4" rx="1" fill="var(--bg)" />
              <rect x={-104 + i * 12} y="5" width="6" height="4" rx="1" fill="var(--bg)" />
            </g>
          ))}
        </svg>
      );
    case 'lotus':
      return (
        <svg viewBox="-110 -22 220 44" {...common}>
          <path {...S} d="M-104 8h76M28 8h76" />
          <g {...S}>
            <path d="M0 8c-6-6-6-16 0-24 6 8 6 18 0 24z" fill="currentColor" fillOpacity=".25" />
            <path d="M0 8c-10-2-16-10-16-18 8 1 14 8 16 18z" fill="currentColor" fillOpacity=".15" />
            <path d="M0 8c10-2 16-10 16-18-8 1-14 8-16 18z" fill="currentColor" fillOpacity=".15" />
            <path d="M0 8c-12 2-22-2-26-8 9-2 18 1 26 8zM0 8c12 2 22-2 26-8-9-2-18 1-26 8z" />
          </g>
        </svg>
      );
    default:
      return (
        <svg viewBox="-110 -10 220 20" {...common}>
          <path {...S} d="M-100 0h88M12 0h88" />
          <path d="M0-5l5 5-5 5-5-5z" fill="currentColor" />
        </svg>
      );
  }
}

/** Góc trang trí cho khung ảnh/thiệp */
export function Corner({ kind, className = '' }: { kind: OrnamentKind; className?: string }) {
  if (kind === 'deco')
    return (
      <svg viewBox="0 0 60 60" className={`corner ${className}`} aria-hidden>
        <path d="M2 58V2h56M8 58V8h50M14 30V14h16" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <path d="M14 14l8 8" stroke="currentColor" strokeWidth="1.3" />
      </svg>
    );
  if (kind === 'floral' || kind === 'leaf' || kind === 'lotus')
    return (
      <svg viewBox="0 0 80 80" className={`corner ${className}`} aria-hidden>
        <g fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round">
          <path d="M4 76C8 40 30 12 76 4" />
          <path d="M20 44c-10-2-14-10-12-18 8 2 13 9 12 18zM34 26c-2-10 3-17 11-19 1 8-4 15-11 19zM12 62c-8 1-11-5-10-11 6 0 10 5 10 11z" fill="currentColor" fillOpacity=".18" />
          <circle cx="52" cy="10" r="4" fill="currentColor" fillOpacity=".3" />
          <circle cx="6" cy="34" r="3" fill="currentColor" fillOpacity=".3" />
        </g>
      </svg>
    );
  return (
    <svg viewBox="0 0 60 60" className={`corner ${className}`} aria-hidden>
      <path d="M2 40V8a6 6 0 0 1 6-6h32" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M10 26V14a4 4 0 0 1 4-4h12" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="10" cy="10" r="2" fill="currentColor" />
    </svg>
  );
}

/** Chữ 囍 vẽ bằng font hệ thống (máy nào cũng có) */
export function Hy({ className = '' }: { className?: string }) {
  return (
    <span className={`hy ${className}`} aria-hidden>
      囍
    </span>
  );
}
