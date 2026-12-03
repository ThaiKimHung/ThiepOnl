import type { WeddingData } from '../lib/types';
import { isReferenceScene } from './reference/registry';
import type { ReferenceLedId } from './reference/types';
import { dotDate } from '../lib/date';

/** Mã các cảnh nền (vẽ bằng canvas trong scenes.ts) */
export type SceneId = 'sao-roi' | 'ho-sao' | 'sao-bang' | 'tuyet' | 'anh-vang' | 'hoa-roi' | 'den-troi' | 'phao-hoa';
export const SCENE_IDS: SceneId[] = ['sao-roi', 'ho-sao', 'sao-bang', 'tuyet', 'anh-vang', 'hoa-roi', 'den-troi', 'phao-hoa'];

/** Tỉ lệ màn hình. 'stage3' = 1 màn chính 16:9 + 2 cột 9:16 hai bên */
export type LedRatio = '16:9' | '9:16' | '4:3' | 'stage3' | '21:9';
export const RATIOS: { id: LedRatio; label: string; hint: string }[] = [
  { id: '16:9', label: '16:9', hint: 'TV, máy chiếu, LED ngang' },
  { id: '9:16', label: '9:16', hint: 'Cột LED dọc' },
  { id: '4:3', label: '4:3', hint: 'Máy chiếu cũ' },
  { id: '21:9', label: '21:9', hint: 'LED siêu rộng' },
  { id: 'stage3', label: 'Sân khấu 3 màn', hint: '1 màn chính + 2 cột' },
];
export const isRatio = (v: unknown): v is LedRatio => RATIOS.some((r) => r.id === v);

export type LedFont = 'great-vibes' | 'pinyon-script' | 'dancing-script';
export const FONTS: { id: LedFont; label: string; family: string }[] = [
  { id: 'great-vibes', label: 'Great Vibes', family: "'Great Vibes', cursive" },
  { id: 'pinyon-script', label: 'Pinyon Script', family: "'Pinyon Script', cursive" },
  { id: 'dancing-script', label: 'Dancing Script', family: "'Dancing Script', cursive" },
];

export interface LedConfig {
  scene: SceneId | ReferenceLedId;
  ratio: LedRatio;
  /** Dòng nhỏ phía trên, vd "Lễ Thành Hôn" */
  title: string;
  /** Tên hiển thị (để trống = lấy từ thiệp) */
  name1: string;
  name2: string;
  /** Ngày hiển thị (để trống = ngày cưới trên thiệp) */
  dateText: string;
  showLunar: boolean;
  /** Lời nhắn cuối, vd "Welcome to our wedding" */
  message: string;
  /** Màu nhấn, '' = theo cảnh */
  accent: string;
  /** Hệ số cỡ chữ 0.7–1.4 */
  textScale: number;
  showMonogram: boolean;
  /** Chữ monogram, '' = tự lấy chữ cái đầu */
  monogram: string;
  font: LedFont;
  /** Tốc độ hiệu ứng 0.5–2 */
  speed: number;
  density: number;
  rain: number;
  wave: number;
  spot: number;
}

/** Tên theo thứ tự trên thiệp */
export function cardNames(w: WeddingData): [string, string] {
  const g = w.groom?.name || 'Chú rể';
  const b = w.bride?.name || 'Cô dâu';
  return w.brideFirst ? [b, g] : [g, b];
}

export function ledDefaults(w: WeddingData): LedConfig {
  const [name1, name2] = cardNames(w);
  return {
    scene: 'sao-roi',
    ratio: '16:9',
    title: 'Lễ Thành Hôn',
    name1,
    name2,
    dateText: w.mainDate ? dotDate(w.mainDate) : '',
    showLunar: w.showLunar ?? true,
    message: 'Welcome to our wedding',
    accent: '',
    textScale: 1,
    showMonogram: true,
    monogram: '',
    font: 'great-vibes',
    speed: 1, density: 1, rain: 1, wave: 1, spot: 1,
  };
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' && isFinite(v) ? v : undefined);
const bool = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined);

/** Gộp w.led (đã lưu) với mặc định; tên/ngày để trống thì lấy từ thiệp */
export function readLed(w: WeddingData): LedConfig {
  const d = ledDefaults(w);
  const raw = (w.led || {}) as Record<string, unknown>;
  const t = raw.text && typeof raw.text === 'object' ? raw.text as Record<string, unknown> : {};
  const f = raw.fonts && typeof raw.fonts === 'object' ? raw.fonts as Record<string, unknown> : {};
  const fx = raw.fx && typeof raw.fx === 'object' ? raw.fx as Record<string, unknown> : {};
  const m = raw.monogram && typeof raw.monogram === 'object' ? raw.monogram as Record<string, unknown> : {};
  const r = raw.schemaVersion === 2 ? {...raw, name1:t.a, name2:t.b, title:t.title, dateText:t.date, message:t.message, font:f.names, accent:raw.tone, textScale:raw.scale, speed:fx.speed, density:fx.density, rain:fx.rain, wave:fx.wave, spot:fx.spot, showMonogram:m.enabled, monogram:m.mode === 'custom' ? m.text : ''} : raw;
  const scene = str(r.scene);
  const font = str(r.font);
  return {
    scene: scene && ((SCENE_IDS as string[]).includes(scene) || isReferenceScene(scene)) ? (scene as SceneId | ReferenceLedId) : d.scene,
    ratio: isRatio(r.ratio) ? r.ratio : d.ratio,
    title: str(r.title) ?? d.title,
    name1: str(r.name1)?.trim() || d.name1,
    name2: str(r.name2)?.trim() || d.name2,
    dateText: str(r.dateText)?.trim() || d.dateText,
    showLunar: bool(r.showLunar) ?? d.showLunar,
    message: str(r.message) ?? d.message,
    accent: /^#[0-9a-f]{6}$/i.test(str(r.accent) || '') ? (r.accent as string) : '',
    textScale: clamp(num(r.textScale) ?? 1, 0.6, 1.5),
    showMonogram: bool(r.showMonogram) ?? d.showMonogram,
    monogram: (str(r.monogram) || '').trim().slice(0, 5),
    font: FONTS.some((f) => f.id === font) ? (font as LedFont) : d.font,
    speed: clamp(num(r.speed) ?? 1, 0, 3),
    density: clamp(num(r.density) ?? 1, .2, 3), rain: clamp(num(r.rain) ?? 1, 0, 3), wave: clamp(num(r.wave) ?? 1, 0, 2.5), spot: clamp(num(r.spot) ?? 1, 0, 2),
  };
}

/** Chữ cái đầu của tiếng cuối trong tên: "Minh Hoàng" → "H" */
export function initial(name: string): string {
  const last = name.trim().split(/\s+/).pop() || '';
  return last.charAt(0).toUpperCase();
}

export function monogramText(c: LedConfig): [string, string] {
  if (c.monogram) {
    const m = c.monogram.replace(/\s|&/g, '');
    return [m.charAt(0).toUpperCase(), m.charAt(1).toUpperCase()];
  }
  return [initial(c.name1), initial(c.name2)];
}

/** Kênh BroadcastChannel: trang soạn báo trang chiếu (cùng trình duyệt) tải lại ngay */
export const ledChannel = (slug: string) => `led-${slug}`;

/** Tỉ lệ rộng/cao của khung tổng */
export const STAGE3_GAP = 0.025; // khe hở giữa các màn (theo chiều cao)
export function ratioValue(r: LedRatio): number {
  switch (r) {
    case '9:16':
      return 9 / 16;
    case '4:3':
      return 4 / 3;
    case '21:9':
      return 21 / 9;
    case 'stage3':
      return 16 / 9 + 2 * (9 / 16) + 2 * STAGE3_GAP;
    default:
      return 16 / 9;
  }
}
