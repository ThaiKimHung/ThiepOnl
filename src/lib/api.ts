import type { Guest, GuestPhoto, Rsvp, WeddingData, WeddingSummary, Wish, PatchRequest } from './types';

const KEY = 'thiep-admin-key';
export const adminKey = {
  get: () => localStorage.getItem(KEY) || '',
  set: (k: string) => localStorage.setItem(KEY, k),
};

async function req<T>(method: string, url: string, body?: unknown, raw?: { type: string }): Promise<T> {
  const headers: Record<string, string> = { 'x-admin-key': adminKey.get() };
  if (body !== undefined && !raw) headers['content-type'] = 'application/json';
  if (raw) headers['content-type'] = raw.type || 'application/octet-stream';
  const res = await fetch(url, {
    method,
    headers,
    body: raw ? (body as BodyInit) : body !== undefined ? JSON.stringify(body) : undefined,
  }).catch(() => {
    // Lỗi của trình duyệt là tiếng Anh ("Failed to fetch"): đổi thành câu người dùng hiểu.
    throw new Error('Không kết nối được máy chủ, kiểm tra mạng rồi thử lại');
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Lỗi ${res.status}`), { status: res.status, revision: data.revision, current: data.current });
  return data as T;
}

export const patchWedding = (slug: string, request: PatchRequest) => req<WeddingData>('PATCH', `/api/weddings/${slug}`, request);

export interface MediaItem {url:string;name:string;type:'image'|'audio'|'video'|'font';bytes:number;modifiedAt:string}

export const api = {
  media: () => req<MediaItem[]>('GET','/api/media'),
  patch: patchWedding,
  clone: (slug: string, to: string) => req<WeddingData>('POST', `/api/weddings/${slug}/clone`, { to }),
  auth: () => req<{ required: boolean; ok: boolean }>('GET', '/api/auth'),
  list: () => req<WeddingSummary[]>('GET', '/api/weddings'),
  create: (w: WeddingData) => req<WeddingData>('POST', '/api/weddings', w),
  get: (slug: string) => req<WeddingData>('GET', `/api/weddings/${slug}`),
  save: (w: WeddingData) => patchWedding(w.slug, { baseRevision: w.revision, changes: Object.fromEntries(Object.entries(w).filter(([k]) => !['slug','revision','schemaVersion','createdAt','updatedAt','views'].includes(k))) }),
  rename: (slug: string, to: string) => req<WeddingData>('POST', `/api/weddings/${slug}/rename`, { to }),
  remove: (slug: string) => req('DELETE', `/api/weddings/${slug}`),

  guests: (slug: string) => req<Guest[]>('GET', `/api/weddings/${slug}/guests`),
  saveGuests: (slug: string, list: Partial<Guest>[]) => req<Guest[]>('PUT', `/api/weddings/${slug}/guests`, list),

  open: (slug: string, g: string) => req<{ guest: { name: string; side: string; code: string } | null }>('POST', `/api/public/${slug}/open`, { g }),
  rsvp: (slug: string, body: Partial<Rsvp> & { guestCode?: string }) => req('POST', `/api/public/${slug}/rsvp`, body),
  rsvps: (slug: string) => req<Rsvp[]>('GET', `/api/weddings/${slug}/rsvps`),
  deleteRsvp: (id: string) => req('DELETE', `/api/rsvps/${id}`),

  wishes: (slug: string, all = false) => req<Wish[]>('GET', `/api/public/${slug}/wishes${all ? '?all=1' : ''}`),
  wish: (slug: string, body: { name: string; message: string; side?: string }) => req<Wish>('POST', `/api/public/${slug}/wishes`, body),
  patchWish: (id: string, body: Partial<Wish>) => req<Wish>('PATCH', `/api/wishes/${id}`, body),
  deleteWish: (id: string) => req('DELETE', `/api/wishes/${id}`),

  photos: (slug: string, all = false) => req<GuestPhoto[]>('GET', `/api/public/${slug}/photos${all ? '?all=1' : ''}`),
  sendPhoto: (slug: string, file: Blob, name: string) =>
    req<GuestPhoto>('POST', `/api/public/${slug}/photos?name=${encodeURIComponent(name)}`, file, { type: file.type || 'image/jpeg' }),
  patchPhoto: (id: string, body: Partial<GuestPhoto>) => req<GuestPhoto>('PATCH', `/api/photos/${id}`, body),
  deletePhoto: (id: string) => req('DELETE', `/api/photos/${id}`),
  /** tải gói lưu niệm (cần mã quản lý nên dùng fetch rồi tạo link tải) */
  souvenir: async (slug: string) => {
    const res = await fetch(`/api/weddings/${slug}/souvenir.zip`, { headers: { 'x-admin-key': adminKey.get() } });
    if (!res.ok) throw new Error('Không tạo được gói lưu niệm');
    return res.blob();
  },

  upload: (file: Blob, type: string, ext = '') =>
    req<{ url: string }>('POST', `/api/upload${ext ? `?ext=${ext}` : ''}`, file, { type }),
};
