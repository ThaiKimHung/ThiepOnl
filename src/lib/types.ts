export type Side = 'groom' | 'bride' | '';

export interface Person {
  name: string; // tên gọi ngắn hiển thị lớn: "Minh Hoàng"
  fullName: string; // họ tên đầy đủ
  role: string; // "Trưởng nam", "Út nữ"...
  father: string;
  mother: string;
  address: string;
  photo: string;
  bio: string;
  /** Sở thích, cách nhau bằng dấu phẩy (hiện ở mẫu Kẹo Ngọt). */
  likes?: string;
}

export interface EventItem {
  id: string;
  title: string; // Lễ vu quy, Lễ thành hôn, Tiệc cưới...
  side: Side | 'both';
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  venue: string;
  hall: string;
  address: string;
  mapQuery: string; // địa chỉ / toạ độ / link google maps
}

export interface StoryItem {
  id: string;
  date: string; // tự do: "Mùa thu 2019"
  title: string;
  text: string;
  photo: string;
}

export interface ScheduleItem {
  id: string;
  time: string;
  title: string;
  desc: string;
}

export type SectionKey =
  | 'quote'
  | 'couple'
  | 'invite'
  | 'events'
  | 'countdown'
  | 'calendar'
  | 'story'
  | 'gallery'
  | 'schedule'
  | 'dresscode'
  | 'map'
  | 'rsvp'
  | 'wishes'
  | 'gift'
  | 'thanks';

export interface GiftAccount { bankCode: string; accountNumber: string; accountName: string; qrImage: string }

export interface WeddingData {
  schemaVersion: 2;
  revision: number;
  gift: { groom: GiftAccount; bride: GiftAccount };
  slug: string;
  template: string;
  createdAt?: string;
  updatedAt?: string;
  views?: number;

  groom: Person;
  bride: Person;
  /** Thứ tự hiển thị tên: nhà trai trước hay nhà gái trước */
  brideFirst: boolean;

  mainDate: string; // YYYY-MM-DD
  mainTime: string; // HH:mm
  showLunar: boolean;
  headline: string; // dòng nhỏ trên bìa
  inviteTitle: string; // "Trân trọng báo tin lễ thành hôn"
  inviteText: string;
  quote: string;
  quoteAuthor: string;
  guestGreeting: string; // "Trân trọng kính mời"
  thanks: string;

  cover: string;
  cover2: string; // ảnh phụ (khung thứ hai, bìa sau)
  gallery: string[];

  events: EventItem[];
  story: StoryItem[];
  schedule: ScheduleItem[];
  dressCode: { text: string; colors: string[] };

  music: { src: string; title: string; enabled: boolean };
  rsvp: { enabled: boolean; deadline: string; askCount: boolean; askPhone: boolean };
  wishes: { enabled: boolean; moderate: boolean };

  sections: Record<SectionKey, boolean>;
  order?: SectionKey[];

  fonts: { display: string; script: string; body: string; customUrl: string; customName: string };
  colors: { accent: string };
  effects: { fx: string; opener: string };

  share: { title: string; description: string; image: string };

  /** Cấu hình màn hình LED (src/led) */
  led?: Record<string, unknown>;
  /** Cấu hình trình chiếu (src/slideshow) */
  slideshow?: Record<string, unknown>;
  /** Tường ảnh khách gửi */
  photoWall?: { enabled: boolean; moderate: boolean; limit: number };
}

export interface Guest {
  id: string;
  code: string;
  name: string;
  side: Side;
  note: string;
  openCount: number;
  openedAt: string | null;
  lastOpenedAt?: string;
}

export interface Rsvp {
  id: string;
  wedding: string;
  guestCode: string;
  name: string;
  phone: string;
  side: Side;
  attending: 'yes' | 'no' | 'maybe';
  count: number;
  event: string;
  message: string;
  createdAt: string;
}

export interface Wish {
  id: string;
  wedding: string;
  name: string;
  message: string;
  side: Side;
  createdAt: string;
  approved: boolean;
  hidden: boolean;
  pinned?: boolean;
}

export interface WeddingSummary {
  slug: string;
  template: string;
  groom: string;
  bride: string;
  mainDate: string;
  cover: string;
  updatedAt: string;
  views: number;
  rsvps: number;
  wishes: number;
}

export interface GuestPhoto {
  id: string;
  wedding: string;
  url: string;
  /** Ảnh nhỏ máy chủ tạo sau khi nhận; thiếu thì dùng url. */
  thumb?: string;
  name: string;
  caption: string;
  createdAt: string;
  approved: boolean;
  hidden: boolean;
}

export type WeddingPatch = Partial<Omit<WeddingData, 'slug' | 'revision' | 'createdAt' | 'schemaVersion' | 'views'>>;
export interface PatchRequest { baseRevision: number; changes: WeddingPatch }
