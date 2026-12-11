import type { WeddingData } from '../../lib/types';
import type { RefNode } from './ReferenceHero';

/* Nhận diện album trong cây DOM nguồn (bảng từng mẫu: docs/reference/albums.md). Thuần dữ liệu. */

/** Ảnh album người dùng đã chọn (bỏ ô trống). */
export const userPhotos = (w: WeddingData) => w.gallery.filter(Boolean);
/** Bản xem mẫu: dựng nguyên cây nguồn với ảnh demo. */
export const isDemo = (w: WeddingData) => !!(w as WeddingData & { demoImages?: unknown }).demoImages;
/** Có phần album hay không (nguồn: features.album && photos.length > 0). */
export const albumVisible = (w: WeddingData) => w.sections.gallery !== false && (isDemo(w) || userPhotos(w).length > 0);

/** Lớp của khối chứa ảnh album: lớp chung của nguồn và lớp riêng từng mẫu. */
const CONTAINERS = new Set([
  'lx-al', 'lx-af', 'tx-gal',
  'style_car__gYfqu', // huong-cang
  'style_car__AXcJe', // moc-thu
  'style_roll__zJVHZ', 'style_grid__ITEy7', // hoai-niem
  'style_albumFrame__txs5Q', // hy-su-vintage
  'style_catalog__luKwh', // vintage-1
  'style_fan__YhKZf', // nhung-do
  'style_diary__0lXXP', // ngoc-trai
  'style_cons__8ZXq0', // sao-bang
  'style_mag__g0zRg', // hong-phan
  'style_albumHead__RBWZG', // sen-hac
  'style_album__Hv8qJ', // vang-do
  'style_rail__c_2MU', 'style_album___oIAQ', // ky-vat
  'style_album__Guguj', // nhung-hy
  'style_album__Cc7K6', 'style_album3__AGsDN', // o-liu
]);
/** Album nằm chung phần với nội dung khác (nhung-hy: dưới tờ lịch) nên không ẩn cả phần. */
const SHARED_SECTION = new Set(['style_album__Guguj']);

const classList = (n: RefNode) => (n.a.class || '').split(/\s+/);
export const isAlbumContainer = (n: RefNode) => classList(n).some((c) => CONTAINERS.has(c));
const holdsAlbum = (n: RefNode): boolean => n.c.some((c) => typeof c !== 'string' && ((isAlbumContainer(c) && !classList(c).some((x) => SHARED_SECTION.has(x))) || holdsAlbum(c)));
/** Phần (section) dành riêng cho album: ẩn cả tiêu đề khi không có ảnh. */
export const isAlbumSection = (n: RefNode) => n.t === 'section' && (isAlbumContainer(n) || holdsAlbum(n));

/** Ô ảnh của một mốc chuyện tình (bien-hen, hy-su-vintage, hoai-niem, hong-phan). */
const STORY_SLOT = /(^|\s)(lx-story-ph|style_storyPhoto__[\w-]+|style_handWin__[\w-]+|style_storyPh__[\w-]+)(\s|$)/;
export const isStorySlot = (n: RefNode) => STORY_SLOT.test(n.a.class || '');
/** Đổi data-edit-photo trong cả nhánh. */
export function mapPhotoSlots(n: RefNode, fn: (slot: string) => string): RefNode {
  const slot = n.a['data-edit-photo'];
  return { ...n, a: slot ? { ...n.a, 'data-edit-photo': fn(slot) } : n.a, c: n.c.map((c) => (typeof c === 'string' ? c : mapPhotoSlots(c, fn))) };
}
