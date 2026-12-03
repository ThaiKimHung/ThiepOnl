// Kiểu dữ liệu + mẫu (preset) cho module Trình chiếu ảnh cưới
import { LAYOUT_CATALOG } from './catalog.generated';
import type { WeddingData } from '../lib/types';
import { placeholder } from '../lib/placeholder';
import { MUSIC_LIBRARY } from '../lib/music';
import { uid } from '../lib/defaults';
import { dotDate, parts } from '../lib/date';

export type LayoutId =
  | 'intro'
  | 'single-frame'
  | 'full'
  | 'arch'
  | 'polaroid-3'
  | 'heart'
  | 'pair'
  | 'text'
  | 'filmstrip'
  | 'outro';

export type TransitionId =
  | 'cut'
  | 'fade'
  | 'fade-black'
  | 'slide-left'
  | 'slide-up'
  | 'zoom'
  | 'blur'
  | 'wipe-diagonal'
  | 'iris-circle'
  | 'heart-wipe'
  | 'curtain'
  | 'book-flip'
  | 'flash-white'
  | 'film-burn'
  | 'shutter'
  | 'dreamy'
  | 'spin-zoom';

export type MotionId = 'auto' | 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right' | 'still';
export type PresetId = 'album' | 'notebook' | 'vintage' | 'magazine' | 'polaroid' | 'sparkle' | 'garden';
export type OverlayId = 'grain' | 'sepia' | 'sparkles' | 'vignette';
export type BgStyle = 'plain' | 'linen' | 'paper' | 'film' | 'magazine' | 'dots' | 'glow';
export type Resolution = '720p' | '1080p' | '2k' | '4k';
export type Aspect = '16:9' | '9:16' | '1:1';

export interface SceneText {
  kicker?: string;
  title?: string;
  body?: string;
}

export interface Scene {
  id: string;
  layout: LayoutId;
  /** Ảnh theo slot. Chuỗi 'ph:<số>' = ảnh tạm sinh bằng placeholder() */
  photos: string[];
  text?: SceneText;
  /** giây */
  duration: number;
  transition: TransitionId;
  motion: MotionId;
}

export interface SlideshowConfig {
  preset: PresetId;
  scenes: Scene[];
  music: { src: string; title: string; volume?: number };
  resolution: Resolution;
  aspect: Aspect;
  bg: string;
  accent: string;
  overlays: OverlayId[];
  /** Ảnh tải lên riêng cho trình chiếu */
  uploads: string[];
}

/* ---------- Bố cục ---------- */
type Field = 'kicker' | 'title' | 'body';
export interface LayoutMeta {
  id: LayoutId;
  label: string;
  slots: number;
  /** slot ảnh không bắt buộc (vd ảnh nền mờ của thẻ mở đầu) */
  optional?: boolean;
  fields: Partial<Record<Field, string>>;
  duration: number;
}

export const LAYOUTS: LayoutMeta[] = [
  { id: 'intro', label: 'Thẻ mở đầu', slots: 1, optional: true, fields: { kicker: 'Dòng nhỏ', title: 'Tên hai bạn', body: 'Ngày cưới' }, duration: 5 },
  { id: 'full', label: 'Tràn màn hình', slots: 1, fields: { title: 'Chú thích', body: 'Dòng phụ' }, duration: 4.5 },
  { id: 'single-frame', label: 'Khung viền trắng', slots: 1, fields: { title: 'Chú thích' }, duration: 4.5 },
  { id: 'arch', label: 'Khung vòm', slots: 1, fields: { kicker: 'Dòng nhỏ', title: 'Tiêu đề', body: 'Nội dung' }, duration: 5 },
  { id: 'polaroid-3', label: '3 tấm polaroid', slots: 3, fields: { title: 'Chú thích' }, duration: 6 },
  { id: 'heart', label: 'Khung trái tim', slots: 1, fields: { title: 'Chú thích' }, duration: 4.5 },
  { id: 'pair', label: 'Hai ảnh', slots: 2, fields: { title: 'Chú thích' }, duration: 5 },
  { id: 'filmstrip', label: 'Dải phim', slots: 3, fields: { title: 'Chú thích' }, duration: 6 },
  { id: 'text', label: 'Cảnh chữ', slots: 1, optional: true, fields: { kicker: 'Dòng nhỏ', body: 'Câu trích dẫn / chuyện', title: 'Tác giả / tiêu đề' }, duration: 6 },
  { id: 'outro', label: 'Thẻ kết', slots: 1, optional: true, fields: { kicker: 'Tên hai bạn', title: 'Lời cảm ơn lớn', body: 'Lời nhắn' }, duration: 6 },
];
export const layoutMeta = (id: LayoutId): LayoutMeta => LAYOUTS.find((l) => l.id === id) || (() => { const m=LAYOUT_CATALOG.find(l=>l.id===id as string); return m ? {id, label:m.name, slots:m.photos, fields:{}, duration:5} : LAYOUTS[1]; })();

/* ---------- Chuyển cảnh ---------- */
export const TRANSITIONS: { id: TransitionId; label: string; ms: number }[] = [
  { id: 'fade', label: 'Mờ dần', ms: 1000 },
  { id: 'fade-black', label: 'Qua nền đen', ms: 1200 },
  { id: 'slide-left', label: 'Trượt ngang', ms: 900 },
  { id: 'slide-up', label: 'Trượt lên', ms: 900 },
  { id: 'zoom', label: 'Phóng to', ms: 1000 },
  { id: 'blur', label: 'Nhoè mờ', ms: 1100 },
  { id: 'wipe-diagonal', label: 'Quét chéo', ms: 1000 },
  { id: 'iris-circle', label: 'Vòng tròn mở', ms: 1100 },
  { id: 'heart-wipe', label: 'Trái tim mở', ms: 1200 },
  { id: 'curtain', label: 'Kéo rèm', ms: 1200 },
  { id: 'book-flip', label: 'Lật trang', ms: 1200 },
  { id: 'flash-white', label: 'Loé sáng', ms: 800 },
  { id: 'film-burn', label: 'Cháy phim', ms: 1200 },
  { id: 'shutter', label: 'Lá chớp', ms: 1000 },
  { id: 'dreamy', label: 'Mơ màng', ms: 1200 },
  { id: 'spin-zoom', label: 'Xoáy', ms: 1000 },
  { id: 'cut', label: 'Cắt thẳng', ms: 0 },
];
export const transitionMs = (id: TransitionId) => TRANSITIONS.find((t) => t.id === id)?.ms ?? 1000;

export const MOTIONS: { id: MotionId; label: string }[] = [
  { id: 'auto', label: 'Tự động' },
  { id: 'zoom-in', label: 'Phóng vào' },
  { id: 'zoom-out', label: 'Thu ra' },
  { id: 'pan-left', label: 'Lia trái' },
  { id: 'pan-right', label: 'Lia phải' },
  { id: 'still', label: 'Đứng yên' },
];

export const OVERLAYS: { id: OverlayId; label: string }[] = [
  { id: 'vignette', label: 'Viền tối' },
  { id: 'grain', label: 'Hạt phim' },
  { id: 'sepia', label: 'Tông sepia' },
  { id: 'sparkles', label: 'Hạt lấp lánh' },
];

/* ---------- Mẫu ---------- */
export interface Preset {
  id: PresetId;
  label: string;
  desc: string;
  bg: string;
  accent: string;
  bgStyle: BgStyle;
  overlays: OverlayId[];
  seq: LayoutId[];
  storyLayout: LayoutId;
  transitions: TransitionId[];
  pace: number;
  music: number;
}

export const PRESETS: Preset[] = [
  {
    id: 'album',
    label: 'Album tình yêu',
    desc: 'Nền ngà ấm, khung vòm, trái tim, chuyển cảnh mềm mại.',
    bg: '#FBF3EE',
    accent: '#B4566A',
    bgStyle: 'linen',
    overlays: ['vignette'],
    seq: ['full', 'single-frame', 'arch', 'pair', 'heart', 'polaroid-3'],
    storyLayout: 'arch',
    transitions: ['fade', 'dreamy', 'iris-circle', 'heart-wipe', 'slide-left', 'zoom'],
    pace: 1,
    music: 0,
  },
  {
    id: 'notebook',
    label: 'Sổ tay kỷ niệm',
    desc: 'Giấy kẻ dòng, polaroid dán băng keo, lật trang như cuốn sổ.',
    bg: '#F3ECDF',
    accent: '#8A5A3C',
    bgStyle: 'paper',
    overlays: ['grain'],
    seq: ['polaroid-3', 'single-frame', 'pair', 'arch', 'single-frame'],
    storyLayout: 'arch',
    transitions: ['book-flip', 'slide-up', 'wipe-diagonal', 'book-flip', 'curtain', 'fade'],
    pace: 1.05,
    music: 2,
  },
  {
    id: 'vintage',
    label: 'Thước phim xưa',
    desc: 'Tông sepia, hạt phim, dải phim và vệt cháy phim cổ điển.',
    bg: '#221C18',
    accent: '#E3C79A',
    bgStyle: 'film',
    overlays: ['sepia', 'grain', 'vignette'],
    seq: ['filmstrip', 'full', 'single-frame', 'pair', 'full'],
    storyLayout: 'arch',
    transitions: ['film-burn', 'fade-black', 'shutter', 'flash-white', 'film-burn', 'fade'],
    pace: 1.1,
    music: 3,
  },
  {
    id: 'magazine',
    label: 'Tạp chí cưới',
    desc: 'Trắng – đen thanh lịch, ảnh lớn, chữ serif kiểu bìa tạp chí.',
    bg: '#FFFFFF',
    accent: '#1E1B1F',
    bgStyle: 'magazine',
    overlays: [],
    seq: ['full', 'pair', 'arch', 'single-frame', 'full', 'filmstrip'],
    storyLayout: 'arch',
    transitions: ['slide-left', 'wipe-diagonal', 'curtain', 'slide-up', 'zoom', 'shutter'],
    pace: 0.95,
    music: 4,
  },
  {
    id: 'polaroid',
    label: 'Kỷ niệm polaroid',
    desc: 'Những tấm polaroid xếp chồng trên nền chấm bi vui tươi.',
    bg: '#EDE6DC',
    accent: '#C0475A',
    bgStyle: 'dots',
    overlays: ['vignette'],
    seq: ['polaroid-3', 'single-frame', 'heart', 'polaroid-3', 'pair'],
    storyLayout: 'single-frame',
    transitions: ['spin-zoom', 'slide-left', 'flash-white', 'slide-up', 'zoom', 'heart-wipe'],
    pace: 1,
    music: 5,
  },
  {
    id: 'sparkle',
    label: 'Đêm lấp lánh',
    desc: 'Nền đêm sâu, ánh vàng và hạt sáng lung linh cho tiệc tối.',
    bg: '#14111D',
    accent: '#E6C687',
    bgStyle: 'glow',
    overlays: ['sparkles', 'vignette'],
    seq: ['full', 'heart', 'arch', 'single-frame', 'pair'],
    storyLayout: 'arch',
    transitions: ['dreamy', 'iris-circle', 'heart-wipe', 'blur', 'spin-zoom', 'fade-black'],
    pace: 1,
    music: 1,
  },
  {
    id: 'garden',
    label: 'Khu vườn xanh',
    desc: 'Xanh lá dịu, khung vòm và kéo rèm nhẹ nhàng như tiệc ngoài trời.',
    bg: '#EEF1E8',
    accent: '#5F7A5B',
    bgStyle: 'linen',
    overlays: ['vignette'],
    seq: ['arch', 'full', 'pair', 'single-frame', 'heart'],
    storyLayout: 'arch',
    transitions: ['curtain', 'blur', 'fade', 'wipe-diagonal', 'dreamy', 'iris-circle'],
    pace: 1,
    music: 2,
  },
];
export const presetOf = (id: string) => PRESETS.find((p) => p.id === id) || PRESETS[0];

/* ---------- Ảnh ---------- */
const phCache = new Map<string, string>();
/** 'ph:3' → data URL SVG (thêm width/height để canvas biết kích thước gốc) */
export function resolveSrc(src: string): string {
  if (!src.startsWith('ph:')) return src;
  let url = phCache.get(src);
  if (!url) {
    const seed = Number(src.slice(3)) || 0;
    const raw = placeholder(seed, 1200, 1500, 'Ảnh cưới');
    const svg = decodeURIComponent(raw.slice(raw.indexOf(',') + 1)).replace('<svg ', '<svg width="1200" height="1500" ');
    url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    phCache.set(src, url);
  }
  return url;
}

const uniq = (a: string[]) => [...new Set(a.filter(Boolean))];

/** Toàn bộ ảnh thật của thiệp (bìa, album, chuyện tình, cô dâu chú rể) */
export function weddingPhotos(w: WeddingData): string[] {
  return uniq([w.cover, w.cover2, ...(w.gallery || []), ...(w.story || []).map((s) => s.photo), w.groom?.photo, w.bride?.photo]);
}

export const namesLine = (w: WeddingData) => {
  const a = w.groom?.name || 'Chú rể';
  const b = w.bride?.name || 'Cô dâu';
  return w.brideFirst ? `${b} & ${a}` : `${a} & ${b}`;
};

export const dateLine = (w: WeddingData) => {
  if (!w.mainDate) return '';
  const p = parts(w.mainDate);
  return `${p.wd} · ${dotDate(w.mainDate)}`;
};

/* ---------- Dựng chuỗi cảnh ---------- */
export function buildScenes(w: WeddingData, presetId: PresetId, extra: string[] = []): Scene[] {
  const P = presetOf(presetId);
  const real = uniq([...weddingPhotos(w), ...extra]);
  const usePh = real.length === 0;
  const storyItems = (w.story || []).filter((s) => s.title || s.text || s.photo).slice(0, 4);
  const storyPhotos = new Set(storyItems.map((s) => s.photo).filter(Boolean));
  let main = usePh ? Array.from({ length: 9 }, (_, i) => `ph:${i}`) : real.filter((p) => !storyPhotos.has(p));
  if (!main.length) main = real.slice();
  const pool = usePh ? main : real;
  const pick = (i: number) => pool[((i % pool.length) + pool.length) % pool.length];

  const dur = (l: LayoutId) => Math.round(layoutMeta(l).duration * P.pace * 2) / 2;
  const mk = (layout: LayoutId, photos: string[], text?: SceneText): Scene => ({
    id: uid(),
    layout,
    photos,
    text,
    duration: dur(layout),
    transition: 'fade',
    motion: 'auto',
  });

  // ảnh chính → cảnh theo nhịp bố cục của mẫu
  const body: Scene[] = [];
  let idx = 0;
  let k = 0;
  while (idx < main.length) {
    let layout = P.seq[k % P.seq.length];
    const left = main.length - idx;
    let n = layoutMeta(layout).slots;
    if (n > left) {
      layout = left === 2 ? 'pair' : P.seq.find((l) => layoutMeta(l).slots === 1) || 'full';
      n = layoutMeta(layout).slots;
    }
    const photos = main.slice(idx, idx + n);
    while (photos.length < n) photos.push(pick(idx + photos.length));
    body.push(mk(layout, photos));
    idx += n;
    k++;
  }

  const scenes: Scene[] = [];
  scenes.push(mk('intro', [w.cover || pick(0)], { kicker: w.headline || 'Save the date', title: namesLine(w), body: dateLine(w) }));
  scenes.push(...body.slice(0, 2));
  if (w.quote) scenes.push(mk('text', [], { kicker: 'Lời yêu thương', body: w.quote, title: w.quoteAuthor }));
  // chuyện tình xen kẽ với ảnh còn lại để tránh lặp bố cục
  const rest = body.slice(2);
  storyItems.forEach((s, i) => {
    scenes.push(mk(P.storyLayout, [s.photo || (usePh ? `ph:${i + 3}` : pick(i + 1))], { kicker: s.date, title: s.title, body: s.text }));
    const r = rest.shift();
    if (r) scenes.push(r);
  });
  scenes.push(...rest);
  scenes.push(
    mk('outro', [w.cover2 || pick(pool.length - 1)], {
      kicker: namesLine(w),
      title: 'Thank you',
      body: w.thanks || 'Cảm ơn bạn đã đến chung vui cùng chúng mình!',
    }),
  );
  scenes.forEach((s, i) => (s.transition = P.transitions[i % P.transitions.length]));
  scenes[0].transition = 'fade';
  return scenes;
}

export function ssDefaults(w: WeddingData, presetId: PresetId = 'album'): SlideshowConfig {
  const P = presetOf(presetId);
  const m = MUSIC_LIBRARY[P.music] || MUSIC_LIBRARY[0];
  const music = w.music?.src ? { src: w.music.src, title: w.music.title || 'Nhạc của thiệp' } : { src: m.src, title: m.title };
  return {
    preset: P.id,
    scenes: buildScenes(w, P.id),
    music,
    resolution: '1080p',
    aspect: '16:9',
    bg: P.bg,
    accent: P.accent,
    overlays: [...P.overlays],
    uploads: [],
  };
}

/* ---------- Đọc dữ liệu đã lưu (kiểm tra kiểu) ---------- */
const isStr = (v: unknown): v is string => typeof v === 'string';
const oneOf = <T extends string>(v: unknown, list: readonly T[], def: T): T => (list.includes(v as T) ? (v as T) : def);
const LAYOUT_IDS = LAYOUTS.map((l) => l.id);
const TRANS_IDS = TRANSITIONS.map((t) => t.id);
const MOTION_IDS = MOTIONS.map((m) => m.id);
const OVERLAY_IDS = OVERLAYS.map((o) => o.id);
const PRESET_IDS = PRESETS.map((p) => p.id);

export function readSS(w: WeddingData): SlideshowConfig {
  const raw = w.slideshow as Partial<Record<keyof SlideshowConfig, unknown>> | undefined;
  if (!raw || !Array.isArray(raw.scenes) || !raw.scenes.length) return ssDefaults(w);
  const def = presetOf(isStr(raw.preset) ? raw.preset : 'album');
  const scenes: Scene[] = (raw.scenes as Record<string, unknown>[])
    .filter((s) => s && typeof s === 'object')
    .map((s) => {
      const t = (s.text && typeof s.text === 'object' ? s.text : {}) as Record<string, unknown>;
      return {
        id: isStr(s.id) ? s.id : uid(),
        layout: oneOf(s.layout, LAYOUT_IDS, 'full'),
        photos: Array.isArray(s.photos) ? s.photos.filter(isStr) : [],
        text: { kicker: isStr(t.kicker) ? t.kicker : '', title: isStr(t.title) ? t.title : '', body: isStr(t.body) ? t.body : '' },
        duration: typeof s.duration === 'number' && s.duration > 0 ? Math.min(30, Math.max(1, s.duration)) : 5,
        transition: oneOf(s.transition, TRANS_IDS, 'fade'),
        motion: oneOf(s.motion, MOTION_IDS, 'auto'),
      };
    });
  const music = (raw.music && typeof raw.music === 'object' ? raw.music : {}) as Record<string, unknown>;
  return {
    preset: oneOf(raw.preset, PRESET_IDS, 'album'),
    scenes,
    music: { src: isStr(music.src) ? music.src : '', title: isStr(music.title) ? music.title : '', volume: typeof music.volume === 'number' ? Math.max(0,Math.min(1,music.volume)) : 1 },
    resolution: oneOf(raw.resolution, ['720p', '1080p', '2k', '4k'] as const, '1080p'),
    aspect: oneOf(raw.aspect, ['16:9', '9:16', '1:1'] as const, '16:9'),
    bg: isStr(raw.bg) ? raw.bg : def.bg,
    accent: isStr(raw.accent) ? raw.accent : def.accent,
    overlays: Array.isArray(raw.overlays) ? (raw.overlays.filter((o) => OVERLAY_IDS.includes(o as OverlayId)) as OverlayId[]) : [...def.overlays],
    uploads: Array.isArray(raw.uploads) ? raw.uploads.filter(isStr) : [],
  };
}

/** Kích thước video xuất */
export function outputSize(res: Resolution, aspect: Aspect): { w: number; h: number } {
  const short = { '720p': 720, '1080p': 1080, '2k': 1440, '4k': 2160 }[res];
  const long = Math.round((short * 16) / 9 / 2) * 2;
  if (aspect === '16:9') return { w: long, h: short };
  if (aspect === '9:16') return { w: short, h: long };
  return { w: short, h: short };
}

export const aspectRatio = (a: Aspect) => (a === '16:9' ? 16 / 9 : a === '9:16' ? 9 / 16 : 1);
