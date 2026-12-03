const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function parseISO(iso: string, time = '00:00'): Date | null {
  const [y, m, d] = (iso || '').split('-').map(Number);
  if (!y || !m || !d) return null;
  const [hh, mm] = (time || '00:00').split(':').map(Number);
  return new Date(y, m - 1, d, hh || 0, mm || 0);
}

export function parts(iso: string) {
  const d = parseISO(iso);
  if (!d) return { d: '--', m: '--', y: '----', yy: '--', wd: '', wdEn: '', monthEn: '', day: 0, month: 0, year: 0 };
  return {
    d: String(d.getDate()).padStart(2, '0'),
    m: String(d.getMonth() + 1).padStart(2, '0'),
    y: String(d.getFullYear()),
    yy: String(d.getFullYear()).slice(2),
    wd: WEEKDAYS[d.getDay()],
    wdEn: WEEKDAYS_EN[d.getDay()],
    monthEn: MONTHS_EN[d.getMonth()],
    day: d.getDate(),
    month: d.getMonth() + 1,
    year: d.getFullYear(),
  };
}

/** 12 . 12 . 2026 */
export const dotDate = (iso: string, sep = ' . ') => {
  const p = parts(iso);
  return `${p.d}${sep}${p.m}${sep}${p.y}`;
};

/** "11:00" -> "11 giờ 00" */
export const viTime = (t: string) => {
  const [h, m] = (t || '').split(':');
  if (!h) return '';
  return `${Number(h)} giờ ${m || '00'}`;
};

/** Lưới lịch tháng (bắt đầu từ thứ hai) */
export function monthGrid(year: number, month: number): (number | null)[] {
  const first = new Date(year, month - 1, 1);
  const days = new Date(year, month, 0).getDate();
  const offset = (first.getDay() + 6) % 7;
  const cells: (number | null)[] = Array(offset).fill(null);
  for (let i = 1; i <= days; i++) cells.push(i);
  while (cells.length % 7) cells.push(null);
  return cells;
}

/** Tạo file .ics để khách thêm vào lịch điện thoại */
export function icsHref(title: string, iso: string, time: string, location: string, hours = 3) {
  const s = parseISO(iso, time);
  if (!s) return '#';
  const e = new Date(s.getTime() + hours * 3600_000);
  const f = (d: Date) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${String(
      d.getHours(),
    ).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}00`;
  const esc = (x: string) => x.replace(/[,;\\]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
  const body = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ThiepOnl//VI',
    'BEGIN:VEVENT',
    `UID:${f(s)}-${Math.random().toString(36).slice(2)}@thiep`,
    `DTSTART;TZID=Asia/Ho_Chi_Minh:${f(s)}`,
    `DTEND;TZID=Asia/Ho_Chi_Minh:${f(e)}`,
    `SUMMARY:${esc(title)}`,
    `LOCATION:${esc(location)}`,
    'BEGIN:VALARM',
    'TRIGGER:-P1D',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  return 'data:text/calendar;charset=utf-8,' + encodeURIComponent(body);
}

export function mapsLink(q: string) {
  if (!q) return '#';
  if (/^https?:\/\//.test(q)) return q;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function mapsEmbed(q: string) {
  if (!q || /^https?:\/\//.test(q)) {
    // Link rút gọn của Google Maps không nhúng được — dùng địa chỉ trong link nếu có
    const m = q?.match(/[?&]q=([^&]+)/) || q?.match(/\/place\/([^/]+)/) || q?.match(/@(-?\d+\.\d+,-?\d+\.\d+)/);
    if (!m) return '';
    q = decodeURIComponent(m[1].replace(/\+/g, ' '));
  }
  return `https://www.google.com/maps?q=${encodeURIComponent(q)}&output=embed&hl=vi`;
}
