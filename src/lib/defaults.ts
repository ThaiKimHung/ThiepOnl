import type { Person, SectionKey, WeddingData } from './types';
import { MUSIC_LIBRARY } from './music';

export const uid = () => Math.random().toString(36).slice(2, 10);

export const SECTION_LABELS: Record<SectionKey, string> = {
  quote: 'Câu trích dẫn',
  couple: 'Cô dâu & chú rể',
  invite: 'Lời mời & gia đình',
  events: 'Thông tin lễ cưới',
  countdown: 'Đếm ngược',
  calendar: 'Lịch tháng cưới',
  story: 'Chuyện tình yêu',
  gallery: 'Album ảnh',
  schedule: 'Lịch trình ngày cưới',
  dresscode: 'Dress code',
  map: 'Bản đồ chỉ đường',
  rsvp: 'Xác nhận tham dự',
  wishes: 'Sổ lời chúc',
  thanks: 'Lời cảm ơn',
  gift: 'Mừng cưới',
};

export const DEFAULT_ORDER: SectionKey[] = [
  'quote',
  'invite',
  'couple',
  'events',
  'countdown',
  'calendar',
  'story',
  'gallery',
  'schedule',
  'dresscode',
  'map',
  'rsvp',
  'wishes',
  'gift',
  'thanks',
];

const person = (p: Partial<Person>): Person => ({
  name: '',
  fullName: '',
  role: '',
  father: '',
  mother: '',
  address: '',
  photo: '',
  bio: '',
  ...p,
});

/** Dữ liệu mẫu — dùng cho trang xem mẫu và là điểm bắt đầu khi tạo thiệp mới */
export function demoWedding(template = 'thu-tay'): WeddingData {
  return {
    schemaVersion: 2, revision: 0,
    gift: { groom: { bankCode: '', accountNumber: '', accountName: '', qrImage: '' }, bride: { bankCode: '', accountNumber: '', accountName: '', qrImage: '' } },
    slug: 'demo',
    template,
    groom: person({
      name: 'Minh Hoàng',
      fullName: 'Nguyễn Minh Hoàng',
      role: 'Trưởng nam',
      father: 'Ông Nguyễn Văn Hùng',
      mother: 'Bà Lê Thị Thu',
      address: 'Phường Hoàn Kiếm, Hà Nội',
      bio: 'Kỹ sư phần mềm, mê cà phê sáng và những chuyến đi xa. Người luôn nhớ ngày kỷ niệm.',
    }),
    bride: person({
      name: 'Ngọc Lan',
      fullName: 'Trần Ngọc Lan',
      role: 'Út nữ',
      father: 'Ông Trần Văn Phúc',
      mother: 'Bà Phạm Thị Mai',
      address: 'Phường Ba Đình, Hà Nội',
      bio: 'Giáo viên mầm non, thích cắm hoa và nấu ăn. Cười to nhất mỗi khi xem phim hài.',
    }),
    brideFirst: false,
    mainDate: '2026-12-12',
    mainTime: '11:00',
    showLunar: true,
    headline: 'Save the date',
    inviteTitle: 'Trân trọng báo tin lễ thành hôn của con chúng tôi',
    inviteText:
      'Sự hiện diện của quý khách là niềm vinh hạnh cho gia đình chúng tôi. Rất mong được đón tiếp và cùng chia vui trong ngày trọng đại này.',
    quote: 'Yêu nhau không phải là nhìn nhau, mà là cùng nhau nhìn về một hướng.',
    quoteAuthor: 'Antoine de Saint-Exupéry',
    guestGreeting: 'Trân trọng kính mời',
    thanks: 'Cảm ơn bạn đã dành thời gian đọc thiệp. Hẹn gặp bạn trong ngày vui của chúng mình!',
    cover: '',
    cover2: '',
    gallery: ['', '', '', '', '', ''],
    events: [
      {
        id: uid(),
        title: 'Lễ vu quy',
        side: 'bride',
        date: '2026-12-12',
        time: '08:00',
        venue: 'Tư gia nhà gái',
        hall: '',
        address: '12 Phan Đình Phùng, Ba Đình, Hà Nội',
        mapQuery: '12 Phan Đình Phùng, Ba Đình, Hà Nội',
      },
      {
        id: uid(),
        title: 'Tiệc cưới',
        side: 'both',
        date: '2026-12-12',
        time: '11:00',
        venue: 'Trung tâm tiệc cưới Hoa Sen',
        hall: 'Sảnh Ngọc Lan · Tầng 2',
        address: '88 Láng Hạ, Đống Đa, Hà Nội',
        mapQuery: '88 Láng Hạ, Đống Đa, Hà Nội',
      },
    ],
    story: [
      { id: uid(), date: 'Thu 2019', title: 'Lần đầu gặp gỡ', text: 'Một buổi chiều mưa ở quán cà phê nhỏ, hai người tranh nhau chiếc bàn cuối cùng cạnh cửa sổ.', photo: '' },
      { id: uid(), date: 'Xuân 2021', title: 'Chuyến đi đầu tiên', text: 'Đà Lạt sương mù, chiếc xe máy thuê và tấm bản đồ giấy đi lạc suốt cả ngày.', photo: '' },
      { id: uid(), date: 'Hè 2025', title: 'Lời cầu hôn', text: 'Bên bờ biển lúc hoàng hôn, một chiếc nhẫn và câu trả lời "Đồng ý".', photo: '' },
    ],
    schedule: [
      { id: uid(), time: '10:30', title: 'Đón khách', desc: 'Chụp ảnh lưu niệm cùng cô dâu chú rể' },
      { id: uid(), time: '11:00', title: 'Làm lễ', desc: 'Nghi thức thành hôn trên sân khấu' },
      { id: uid(), time: '11:30', title: 'Khai tiệc', desc: 'Cùng nâng ly chúc mừng' },
      { id: uid(), time: '13:00', title: 'Giao lưu', desc: 'Âm nhạc và trò chơi' },
    ],
    dressCode: { text: 'Rất vui nếu bạn mặc trang phục tông màu nhẹ nhàng', colors: ['#E8D5C4', '#C9A9A6', '#9C8C7A', '#F5EFE6'] },
    music: { src: MUSIC_LIBRARY[0].src, title: MUSIC_LIBRARY[0].title, enabled: true },
    rsvp: { enabled: true, deadline: '2026-12-01', askCount: true, askPhone: false },
    wishes: { enabled: true, moderate: false },
    sections: {
      quote: true,
      couple: true,
      invite: true,
      events: true,
      countdown: true,
      calendar: true,
      story: true,
      gallery: true,
      schedule: true,
      dresscode: true,
      map: true,
      rsvp: true,
      wishes: true,
      thanks: true,
      gift: false,
    },
    order: DEFAULT_ORDER,
    fonts: { display: '', script: '', body: '', customUrl: '', customName: '' },
    colors: { accent: '' },
    effects: { fx: '', opener: '' },
    share: { title: '', description: '', image: '' },
  };
}

/** Gộp dữ liệu cũ với mặc định (khi thêm trường mới về sau không bị lỗi) */
export function normalize(w: Partial<WeddingData>): WeddingData {
  const d = demoWedding(w.template);
  return {
    ...d,
    ...w,
    schemaVersion: 2,
    revision: Number.isSafeInteger(w.revision) ? w.revision! : 0,
    gift: { groom: { ...d.gift.groom, ...w.gift?.groom }, bride: { ...d.gift.bride, ...w.gift?.bride } },
    groom: { ...d.groom, ...w.groom },
    bride: { ...d.bride, ...w.bride },
    dressCode: { ...d.dressCode, ...w.dressCode },
    music: { ...d.music, ...w.music },
    rsvp: { ...d.rsvp, ...w.rsvp },
    wishes: { ...d.wishes, ...w.wishes },
    sections: { ...d.sections, ...w.sections, gift: w.sections?.gift ?? false },
    order: [...new Set([...(w.order || []), ...DEFAULT_ORDER])].filter((k) => k in d.sections) as SectionKey[],
    fonts: { ...d.fonts, ...w.fonts },
    colors: { ...d.colors, ...w.colors },
    effects: { ...d.effects, ...w.effects },
    share: { ...d.share, ...w.share },
  } as WeddingData;
}

/** Slug đang gõ dở: giữ gạch ngang ở cuối để gõ tiếp được ("bao-" → "bao-anh"). */
export function slugDraft(s: string) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 60);
}
/** Bỏ dấu tiếng Việt → slug */
export const slugify = (s: string) => slugDraft(s).replace(/-+$/, '');

export const initials = (w: WeddingData) => {
  const a = (w.groom.name || 'A').trim().split(/\s+/).pop()![0];
  const b = (w.bride.name || 'B').trim().split(/\s+/).pop()![0];
  return w.brideFirst ? [b, a] : [a, b];
};
