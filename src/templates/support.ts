import { DEFAULT_ORDER } from '../lib/defaults';
import type { SectionKey } from '../lib/types';
import { templates, type RefNode } from './shared/ReferenceHero';
import { isAlbumContainer, isStorySlot } from './shared/album';

/*
 * Mẫu tham chiếu giữ nguyên bố cục nguồn nên không phải ô nào trong trình soạn cũng có chỗ hiện.
 * Ở đây đọc cây của từng mẫu để trình soạn báo trước ô nào không có tác dụng.
 */
export type CardField =
  | 'headline' | 'inviteTitle' | 'inviteText' | 'guestGreeting' | 'quote' | 'quoteAuthor' | 'thanks' | 'lunar'
  | 'role' | 'address' | 'fullName' | 'parents' | 'bio' | 'personPhoto' | 'likes' | 'cover2'
  | 'story' | 'storyPhoto' | 'schedule' | 'dressText' | 'dressColors';

export interface CardSupport {
  /** Mẫu tham chiếu (mẫu cũ hiện được mọi ô). */
  reference: boolean;
  has: (field: CardField) => boolean;
  /** Mục bật/tắt được. */
  toggles: (section: SectionKey) => boolean;
  /** Mục đổi thứ tự được. */
  moves: (section: SectionKey) => boolean;
  /** Thứ tự các mục đổi chỗ được theo bố cục gốc của mẫu. */
  nativeOrder: SectionKey[];
}
const ALL: CardSupport = { reference: false, has: (f) => f !== 'likes', toggles: () => true, moves: () => true, nativeOrder: [] };

/** Các vai trò mà bộ dựng ẩn được khi tắt mục (roleHidden trong ReferenceSection). */
const HIDEABLE: SectionKey[] = ['story', 'schedule', 'map', 'events', 'couple', 'thanks'];

function read(id: string) {
  const t = templates[id] as (typeof templates)[string] & { gateOpen?: RefNode | null; heroOpen?: RefNode | null };
  const keys = new Set<string>();
  const photos = new Set<string>();
  const roles = new Set<string>();
  const primary = new Set<string>();
  let text = '', album = false, storyPhoto = false;
  const walk = (n: RefNode | string) => {
    if (typeof n === 'string') { text += `${n}\u0001`; return; }
    const key = n.a['data-edit'];
    if (key) keys.add(key.replace(/^(ev:e|story:s|program:p)\d+/, '$1'));
    if (n.a['data-edit-photo']) photos.add(n.a['data-edit-photo']);
    if (/shared\/chong\.webp/.test(n.a.src || '')) photos.add('groom');
    if (n.a['data-ref-role']) roles.add(n.a['data-ref-role']);
    if (isAlbumContainer(n)) album = true;
    if (isStorySlot(n)) storyPhoto = true;
    n.c.forEach(walk);
  };
  const firstRole = (n: RefNode): string => n.a['data-ref-role'] || n.c.reduce<string>((found, c) => found || (typeof c === 'string' ? '' : firstRole(c)), '');
  for (const l of t.layout || []) if (l.k === 'section' && l.node) primary.add(firstRole(l.node));
  [t.gate, t.hero, t.heroOpen, t.gateOpen, ...(t.layout || []).map((l) => l.node)].forEach((n) => n && walk(n));
  return { keys, photos, roles, primary, text, album, storyPhoto };
}

const cache = new Map<string, CardSupport>();
export function cardSupport(template: string): CardSupport {
  const id = template.startsWith('invio:') ? template.slice(6) : '';
  if (!id || !templates[id]) return ALL;
  let out = cache.get(id);
  if (out) return out;
  const t = read(id);
  const prefix = (p: string) => [...t.keys].some((k) => k.startsWith(p));
  const fields: Record<CardField, boolean> = {
    headline: false, inviteTitle: false, quoteAuthor: false, bio: false, cover2: false, dressColors: false,
    // Chỉ hiện trên màn mở chọn thêm ở mục Hiệu ứng.
    guestGreeting: false,
    inviteText: t.keys.has('invitationText'),
    quote: t.keys.has('quote') || /như sen nở giữa đầm/i.test(t.text),
    thanks: t.keys.has('footerText'),
    lunar: t.keys.has('lunarDate') || /(Tức|Nhằm) ngày|âm lịch/i.test(t.text),
    role: t.keys.has('groom.role'),
    address: t.keys.has('groom.address'),
    fullName: t.keys.has('groom.fullName'),
    parents: t.keys.has('groom.father'),
    personPhoto: t.photos.has('groom'),
    likes: t.keys.has('groom.likes'),
    story: prefix('story:s'),
    storyPhoto: t.storyPhoto,
    schedule: prefix('program:p'),
    dressText: t.keys.has('dressCode.note'),
  };
  const toggles = (k: SectionKey) => k === 'rsvp' || k === 'wishes' || k === 'gift' || (k === 'gallery' ? t.album || t.roles.has('gallery') : HIDEABLE.includes(k) && t.roles.has(k));
  const moves = (k: SectionKey) => t.primary.has(k);
  const nativeOrder = [...t.primary].filter((k): k is SectionKey => (DEFAULT_ORDER as string[]).includes(k));
  out = { reference: true, has: (f) => fields[f], toggles, moves, nativeOrder };
  cache.set(id, out);
  return out;
}
