import { readFileSync } from 'node:fs';
import { readReferenceTemplates } from '../../scripts/lib/reference-templates.mjs';
import { test, expect, type Page } from '@playwright/test';
import { demoWedding } from '../../src/lib/defaults';
import { lunarText } from '../../src/lib/lunar';
import type { EventItem, WeddingData } from '../../src/lib/types';

/*
 * Thiệp thật (/t/:slug) không được còn dữ liệu demo của trang nguồn. Ảnh đối chiếu không bắt được lỗi này
 * vì chúng dùng đúng dữ liệu demo. Dữ liệu thử ở đây khác demo ở mọi trường: tên, cha mẹ, địa chỉ, chuyện tình,
 * ba lễ ở ba tháng và ba thứ khác nhau (không có Thứ Bảy), khác năm.
 */
const IDS = Object.keys(readReferenceTemplates());

const ev = (id: string, title: string, date: string, time: string, venue: string, address: string): EventItem =>
  ({ id, title, side: 'both', date, time, venue, hall: '', address, mapQuery: address });
const A = ev('a', 'Lễ ăn hỏi', '2031-03-14', '07:15', 'Nhà hàng Sen Trắng', '5 Lê Lợi, Vinh'); // Thứ Sáu
const B = ev('b', 'Lễ rước dâu', '2031-05-19', '09:40', 'Biệt thự Đồi Mây', '9 Trần Phú, Nha Trang'); // Thứ Hai
const MAIN = ev('m', 'Tiệc mừng', '2031-07-23', '17:45', 'Sảnh Kim Quế', '27 Hùng Vương, Cần Thơ'); // Thứ Tư
const D = ev('d', 'Lễ lại mặt', '2031-09-02', '11:20', 'Vườn Trúc Xanh', '31 Quang Trung, Quy Nhơn'); // Thứ Ba
const E = ev('e', 'Tiệc bạn bè', '2031-10-30', '19:55', 'Quán Gió Chiều', '44 Bạch Đằng, Hội An'); // Thứ Năm

function wedding(id: string, events: EventItem[] = [A, B, MAIN]): WeddingData {
  const w = demoWedding(`invio:${id}`);
  const px = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs=';
  w.slug = `that-${id}`;
  Object.assign(w.groom, { name: 'Quốc Khánh', fullName: 'Đặng Quốc Khánh', role: 'Con trai út', father: 'Đặng Hữu Tài', mother: 'Tô Thị Quyên', address: 'Xã Tà Nung, Đà Lạt' });
  Object.assign(w.bride, { name: 'Bảo Ngọc', fullName: 'Phùng Bảo Ngọc', role: 'Con gái cả', father: 'Phùng Gia Khiêm', mother: 'Đỗ Thị Diễm', address: 'Phường Vĩ Dạ, Huế' });
  w.mainDate = MAIN.date; w.mainTime = MAIN.time;
  w.events = events.map((e) => ({ ...e }));
  w.story = [
    { id: 's1', date: '2014', title: 'Cùng lớp học vẽ', text: 'Hai đứa ngồi chung một giá vẽ.', photo: '' },
    { id: 's2', date: '2018', title: 'Chuyến xe đêm', text: 'Chuyến xe đêm đi Sa Pa nhớ mãi.', photo: '' },
    { id: 's3', date: '2029', title: 'Chiếc nhẫn gỗ', text: 'Chiếc nhẫn gỗ tự tay đẽo.', photo: '' },
  ];
  w.schedule = [
    { id: 'p1', time: '06:05', title: 'Mở cửa', desc: 'Bà con ghé chơi' },
    { id: 'p2', time: '13:25', title: 'Văn nghệ', desc: 'Hát cho nhau nghe' },
    { id: 'p3', time: '20:35', title: 'Chia tay', desc: 'Hẹn ngày gặp lại' },
  ];
  w.inviteText = 'Mời bạn tới chung mâm cơm với hai nhà chúng tôi.';
  w.thanks = 'Hai đứa cảm ơn bạn thật nhiều.';
  w.quote = 'Thương nhau mấy núi cũng trèo.';
  w.dressCode.text = 'Mặc gì thấy thoải mái là được';
  w.rsvp.deadline = '2031-02-27';
  w.gift.groom = { bankCode: 'NGÂN HÀNG THỬ', accountNumber: '999888777', accountName: 'DANG QUOC KHANH', qrImage: '' };
  w.sections.gift = true;
  w.cover = px;
  w.gallery = [px, px, px, px, px, px];
  return w;
}

/** Chữ mẫu của nguồn: không được xuất hiện trên thiệp thật. */
const L = '(?<![\\p{L}])', R = '(?![\\p{L}])';
const DEMO: [string, RegExp][] = [
  ['tên demo', new RegExp(`Văn Hoàng|Thị Lan|HOÀNG & LAN|Hoàng & Lan|${L}(Hoàng|Lan|HOÀNG|LAN)${R}`, 'u')],
  ['cha mẹ demo', /Nguyễn Văn Bình|Lê Thị Hoa|Trần Văn Phúc|Phạm Thị Mai|Trưởng nam|Thứ nữ/i],
  ['khách demo', /Anh Minh/i],
  // Không bắt các nút chúc nhanh có sẵn ("Trăm năm hạnh phúc! 💕"): đó là chữ gợi ý, không phải lời của khách.
  ['lời chúc bịa', /Hoàng Nam|Lan Vũ|Mai Anh|Chúc hai bạn trăm năm hạnh phúc|Mừng cho hai bạn quá|thật đẹp đôi|Đẹp đôi quá|hạnh phúc viên mãn|mãi nắm tay|nắm tay nhau qua mọi|Minh Anh|Thu Hà|Phương Linh|Tú & Nhi/],
  ['địa điểm demo', /Tư gia nhà (gái|trai)(?!\p{L})|Trung tâm tiệc cưới|Cầu Giấy|Ba Đình|Hà Nội/iu],
  ['ngày demo', /(?<!\d)12\s*[.·/—-]\s*(12|2031)(?!\d)|12 tháng 12|tháng\s*12(?!\d)|2026|(?<!\d)01\s*[./]\s*12(?!\d)/i],
  ['thứ demo', /thứ\s*bảy|(?<![A-Za-z])(SAT|Saturday)(?![A-Za-z])/i],
  // 16:30 / 17:00 / 17:30: giờ "Đón khách" demo (nguồn tính từ giờ tiệc).
  ['giờ demo', /(?<!\d)(18[:h]00|08[:h]00|10[:h]00|16:30|17:00|17:30)(?!\d)/],
  ['chuyện demo', /quán cà phê nhỏ|Bên hồ Tây|Lần đầu gặp gỡ|Ngày anh ngỏ lời|Như sen nở|(?<!\d)(2019|2023)(?!\d)/],
  ['sở thích demo', /Cà phê sáng|đá bóng|chơi game|Trà sữa|nuôi mèo/],
  ['âm lịch demo', /Bính Ngọ|Âm lịch 4\s*\/\s*11|(?<!\d)4 tháng (11|Mười Một)/i],
  ['giá trị hỏng', /undefined|(?<![A-Za-z])NaN(?![A-Za-z])|\[object /],
  // Ngày chính 23/07: lặp "23 23" hoặc "07 07" nghĩa là ô ngày/tháng bị gắn nhầm.
  ['ngày/tháng lặp', /(?<!\d)(23\s*[.·/—-]?\s*23|07\s*[.·/—-]?\s*07)(?!\d|\s*\.)/],
];

interface Snapshot { calendars: string[]; weeks: string[]; text: string; attrs: string; cards: { n: number; text: string; fields: string[] }[]; slots: { key: string; text: string }[] }
/** Chữ hiển thị (gồm chữ SVG và chữ đã tách fx-word/fx-char), thuộc tính đọc được, và từng "thẻ sự kiện". */
const snapshot = (page: Page): Promise<Snapshot> => page.evaluate(() => {
  const collect = (root: Node) => {
    const out: string[] = [];
    const walk = (n: Node) => {
      if (n.nodeType === 3) { const t = n.textContent!.trim(); if (t) out.push(t); return; }
      if (!(n instanceof Element) || /^(script|style)$/i.test(n.tagName)) return;
      // Hàng tiêu đề thứ của lịch (MON…SAT…SUN) không phải dữ liệu.
      if (/calWd|cal-wd|calH__/.test(n.getAttribute('class') || '')) return;
      if (Array.from(n.children).some((c) => /^fx-(word|mask)$/i.test(c.tagName))) { out.push(n.textContent!.trim()); return; }
      n.childNodes.forEach(walk);
    };
    walk(root);
    return out.join(' ').replace(/\s+/g, ' ').normalize('NFC');
  };
  const shell = document.querySelector('.guest-view')!;
  const attrs = Array.from(shell.querySelectorAll('[aria-label],[alt],[title],a[href]')).flatMap((el) => {
    const href = el.getAttribute('href') || '';
    let link = '';
    if (/^https:\/\/(calendar|www)\.google/.test(href)) { const q = new URL(href).searchParams; link = [q.get('text'), q.get('location'), q.get('query')].filter(Boolean).join(' '); }
    return [el.getAttribute('aria-label'), el.getAttribute('alt'), el.getAttribute('title'), link].filter(Boolean);
  }).join(' | ').normalize('NFC');
  const keyed = Array.from(shell.querySelectorAll<HTMLElement>('[data-edit^="ev:e"]'));
  // Bìa giữ khoá nguồn và ghi sự kiện thật ở data-ref-ev khi khác chỉ số.
  const indexOf = (el: Element) => Number(el.getAttribute('data-ref-ev') || el.getAttribute('data-edit')!.match(/^ev:e(\d+)\./)![1]);
  const cards = new Map<Element, { n: number; fields: Set<string> }>();
  for (const el of keyed) {
    const n = indexOf(el);
    let card: Element = el;
    // Thẻ sự kiện: tổ tiên cao nhất chỉ chứa khoá của đúng sự kiện này.
    while (card.parentElement && !card.parentElement.matches('[data-reference-template]') && Array.from(card.parentElement.querySelectorAll('[data-edit^="ev:e"]')).every((x) => indexOf(x) === n)) card = card.parentElement;
    if (!cards.has(card)) cards.set(card, { n, fields: new Set() });
    cards.get(card)!.fields.add(el.getAttribute('data-edit')!.split('.')[1]);
  }
  // Lưới lịch: 7 ô tiêu đề thứ rồi các ô ngày. Ghi lại ô bắt đầu của ngày 1, mọi số ngày trong tháng và ô được tô.
  const calendars = Array.from(shell.querySelectorAll('*')).flatMap((el) => {
    const kids = Array.from(el.children);
    if (kids.length < 35 || !kids.slice(0, 7).every((k) => /^(T[2-7]|CN|MON|TUE|WED|THU|FRI|SAT|SUN)$/.test(k.textContent!.trim()))) return [];
    const number = (k: Element) => k.textContent!.match(/\d+/)?.[0] || '';
    const days = kids.slice(7).map((k, i) => ({ i, n: number(k), cls: k.getAttribute('class') || '' })).filter((d) => d.n && !/calOut/.test(d.cls));
    const marked = days.filter((d) => /(^|\s)on(\s|$)|On__/.test(d.cls)).map((d) => d.n);
    return [`ô ${days[0]?.i}: ${days.map((d) => d.n).join(' ')}; tô ${marked.join(' ')}`];
  });
  // Dải 7 ngày quanh ngày cưới (o-liu): mỗi ô gồm thứ và ngày.
  const weeks = Array.from(shell.querySelectorAll('*')).flatMap((el) => {
    const cells = Array.from(el.children).map((k) => Array.from(k.children).map((x) => x.textContent!.trim()));
    if (cells.length !== 7 || !cells.every((c) => c.length === 2 && /^(T[2-7]|CN)$/.test(c[0]) && /^\d{1,2}$/.test(c[1]))) return [];
    return [cells.map((c) => c.join(' ')).join(', ')];
  });
  return {
    weeks,
    calendars,
    text: collect(shell),
    attrs,
    cards: Array.from(cards, ([el, v]) => ({ n: v.n, fields: [...v.fields], text: collect(el) })),
    slots: keyed.map((el) => ({ key: el.getAttribute('data-edit')!.replace(/\d+/, String(indexOf(el))), text: collect(el) })),
  };
});

const WEEKDAY = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const weekday = (iso: string) => WEEKDAY[new Date(`${iso}T12:00:00`).getDay()];
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Các cách viết giờ của mẫu nguồn: "17:45", "17h45", "17 giờ 45", "05:45 PM". */
const timeRe = (t: string) => { const [h, m] = t.split(':'); return new RegExp(`(?<!\\d)(${h}(:|h| giờ )${m}|${String(+h % 12 || 12).padStart(2, '0')}:${m} ${+h < 12 ? 'AM' : 'PM'})(?!\\d)`); };
/** Mọi dấu hiệu riêng của một sự kiện — không được lẫn sang thẻ của sự kiện khác. */
function marks(e: EventItem): [string, RegExp][] {
  const [, m, d] = e.date.split('-');
  const lunar = lunarText(e.date).replace(/^Ngày 0?(\d+).*/, '$1');
  const month = lunarText(e.date).match(/tháng (\S+)/)![1];
  return [
    ['tên lễ', new RegExp(esc(e.title), 'i')],
    ['địa điểm', new RegExp(esc(e.venue), 'i')],
    ...(e.address ? [['địa chỉ', new RegExp(esc(e.address), 'i')] as [string, RegExp]] : []),
    ['giờ', timeRe(e.time)],
    ['thứ', new RegExp(weekday(e.date).replace(' ', '\\s*'), 'i')],
    ['ngày', new RegExp(`(?<!\\d)${d}\\s*[./·—-]\\s*${m}(?!\\d)|(?<!\\d)${+d} tháng 0?${+m}(?!\\d)|Tháng\\s*${m}(?!\\d)`, 'i')],
    ['âm lịch', new RegExp(`Tức ngày 0?${lunar} tháng 0?${month}(?!\\d)`, 'i')],
  ];
}

function problems(snap: Snapshot, w: WeddingData, label: string): string[] {
  const out: string[] = [];
  const around = (s: string, re: RegExp) => { const m = re.exec(s)!; return s.slice(Math.max(0, m.index - 30), m.index + m[0].length + 30); };
  for (const [name, re] of DEMO) {
    if (re.test(snap.text)) out.push(`[${label}] ${name}: …${around(snap.text, re)}…`);
    if (name !== 'ngày/tháng lặp' && re.test(snap.attrs)) out.push(`[${label}] ${name} (thuộc tính): …${around(snap.attrs, re)}…`);
  }
  const main = w.events.find((e) => e.date === w.mainDate && e.time === w.mainTime) || w.events[w.events.length - 1];
  // Thiệp không có sự kiện nào: không có thẻ để đối chiếu, chỉ cần không lộ dữ liệu demo.
  for (const card of w.events.length ? snap.cards : []) {
    const own = w.events[card.n - 1];
    if (!own) { out.push(`[${label}] thẻ ev:e${card.n} không có sự kiện tương ứng`); continue; }
    for (const other of w.events) {
      if (other === own) continue;
      for (const [name, re] of marks(other)) if (re.test(card.text)) out.push(`[${label}] thẻ "${own.title}" lẫn ${name} của "${other.title}": …${around(card.text, re)}…`);
    }
  }
  // Mỗi sự kiện được mẫu hiển thị phải có đúng dữ liệu của nó.
  for (const [i, e] of w.events.entries()) {
    const cards = snap.cards.filter((c) => c.n === i + 1);
    if (!cards.length) continue;
    const has = (field: string) => cards.some((c) => c.fields.includes(field));
    const all = cards.map((c) => c.text).join(' ');
    const [, m, d] = e.date.split('-');
    if (has('venue') && !all.toLowerCase().includes(e.venue.toLowerCase())) out.push(`[${label}] "${e.title}" thiếu địa điểm ${e.venue}: ${all.slice(0, 160)}`);
    if (has('time') && has('date') && !timeRe(e.time).test(all)) out.push(`[${label}] "${e.title}" thiếu giờ ${e.time}: ${all.slice(0, 160)}`);
    if (has('date') && !new RegExp(`(?<!\\d)(${d}|${+d})(?!\\d)`).test(all)) out.push(`[${label}] "${e.title}" thiếu ngày ${d}/${m}: ${all.slice(0, 160)}`);
  }
  for (const slot of snap.slots) {
    const e = w.events[Number(slot.key.match(/\d+/)![0]) - 1];
    // "địa điểm" có thể được tách thành phần tử con (địa chỉ lồng trong địa điểm) nên chỉ kiểm tra chữ không rỗng.
    if (e && slot.key.endsWith('.venue') && slot.text && !slot.text.toLowerCase().includes(e.venue.toLowerCase())) out.push(`[${label}] ô ${slot.key} không hiện "${e.venue}": ${slot.text}`);
  }
  if (!w.showLunar && /(Tức|Nhằm) ngày|âm lịch\)|năm Tân Hợi|Âm lịch \d/i.test(snap.text)) out.push(`[${label}] vẫn hiện âm lịch dù đã tắt`);
  if (!w.rsvp.deadline && /(phản hồi|hồi âm)[^.!?]{0,20}trước\s*([.·—-]|$)/i.test(snap.text)) out.push(`[${label}] còn chữ "trước" cụt khi không đặt hạn phản hồi`);
  if (main && !snap.text.toLowerCase().includes(main.venue.toLowerCase())) out.push(`[${label}] thiếu địa điểm tiệc chính "${main.venue}"`);
  // Lịch tháng phải đúng tháng cưới: 07/2031 có ngày 1 ở cột Thứ Ba (ô 1), đủ 1..31, tô ngày 23.
  const july = `ô 1: ${Array.from({ length: 31 }, (_, i) => i + 1).join(' ')}; tô 23`;
  for (const grid of snap.calendars) if (grid !== july) out.push(`[${label}] lịch tháng sai: ${grid}`);
  for (const week of snap.weeks) if (week !== 'CN 20, T2 21, T3 22, T4 23, T5 24, T6 25, T7 26') out.push(`[${label}] dải tuần không theo ngày cưới: ${week}`);
  const [y, m, d] = w.mainDate.split('-');
  if (!snap.text.includes(y)) out.push(`[${label}] thiếu năm cưới ${y}`);
  if (!new RegExp(`(?<!\\d)(${d}|${+d})(?!\\d)`).test(snap.text) || !new RegExp(`(?<!\\d)(${m}|${+m})(?!\\d)`).test(snap.text)) out.push(`[${label}] thiếu ngày cưới ${d}/${m}`);
  for (const name of [w.groom.name, w.bride.name]) if (!snap.text.toLowerCase().includes(name.split(' ').pop()!.toLowerCase())) out.push(`[${label}] thiếu tên "${name}"`);
  return out;
}

/** Mở thiệp thật với API giả; trả các lỗi tìm thấy (cả sau khi bấm mở bìa nếu mẫu có nút mở trong bìa). */
async function audit(page: Page, w: WeddingData, label: string, wishes: unknown[] = []): Promise<string[]> {
  w.slug = `${w.slug.replace(/--.*/, '')}--${label.replace(/\W+/g, '')}`;
  await page.route(`**/api/weddings/${w.slug}`, (r) => r.fulfill({ json: w }));
  await page.route(`**/api/public/${w.slug}/**`, (r) => r.fulfill({ json: /\/wishes/.test(r.request().url()) ? wishes : { guest: null } }));
  const loaded = page.waitForResponse((r) => r.url().includes(`/api/public/${w.slug}/wishes`));
  await page.goto(`/t/${w.slug}`);
  await expect(page.locator('[data-reference-template] [data-ref-part]').first()).toBeAttached();
  await loaded;
  const out = problems(await snapshot(page), w, label);
  const opener = page.locator('[data-opener]');
  if (w.effects.opener === '' && !(await page.locator('[data-reference-gate]').count()) && await opener.count()) {
    await opener.first().click({ force: true });
    await expect(opener).toHaveCount(0);
    out.push(...problems(await snapshot(page), w, `${label}, đã mở bìa`));
  }
  // Màn mở ở lại trang sau khi mở (vintage-1): cây "đã mở" của nó là chữ khác, cũng phải kiểm tra.
  if (w.effects.opener === '' && await page.locator('[data-reference-persistent-gate]').count()) {
    await page.locator('[data-reference-gate] button').first().click({ force: true });
    await expect(page.locator('[data-gate-stage="open"]')).toBeAttached({ timeout: 10_000 });
    out.push(...problems(await snapshot(page), w, `${label}, đã mở phong bì`));
  }
  return out;
}

const watchErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
};

test.describe('real invitations never show the source demo data', () => {
  // Cố định "hôm nay" khác mọi ngày trong dữ liệu (một số mẫu in ngày viết thư là hôm nay).
  test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(new Date('2030-04-05T09:00:00')); });

  for (const id of IDS) {
    test(`${id}: three events, own names, dates and venues`, async ({ page }) => {
      const errors = watchErrors(page);
      const plain = wedding(id); plain.effects.opener = 'none';
      const found = await audit(page, plain, 'không màn mở');
      const gated = wedding(id); gated.effects.opener = '';
      found.push(...await audit(page, gated, 'màn mở gốc'));
      expect(found).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  for (const id of IDS) {
    test(`${id}: 0, 1, 2, 5 events, missing address, bride first with one-word names`, async ({ page }) => {
      const errors = watchErrors(page);
      const variants: [string, WeddingData][] = [
        ['1 lễ', wedding(id, [MAIN])],
        ['2 lễ', wedding(id, [A, MAIN])],
        ['5 lễ', wedding(id, [A, B, D, E, MAIN])],
        ['thiếu địa chỉ', wedding(id, [{ ...A, address: '', mapQuery: '' }, B, { ...MAIN, address: '', mapQuery: '' }])],
        ['nhà gái trước, tên một chữ', wedding(id)],
      ];
      const last = variants[variants.length - 1][1];
      last.brideFirst = true; last.groom.name = 'Khánh'; last.bride.name = 'Ngọc';
      const bare = wedding(id, []);
      bare.rsvp.deadline = ''; bare.showLunar = false; bare.story = [];
      variants.push(['không có lễ, không hạn phản hồi, tắt âm lịch', bare]);
      const found: string[] = [];
      for (const [label, w] of variants) { w.effects.opener = 'none'; found.push(...await audit(page, w, label)); }
      expect(found).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  test('welcome time and week strip follow the wedding', async ({ page }) => {
    // Nguồn: đón khách trước giờ tiệc 90' (huong-cang), 60' (nhung-do), 30' (moc-thu).
    for (const [id, welcome] of [['huong-cang', '16:15'], ['nhung-do', '16:45'], ['moc-thu', '17:15']]) {
      const w = wedding(id); w.effects.opener = 'none';
      await audit(page, w, `đón khách ${id}`);
      await expect(page.locator('.guest-view'), id).toContainText(new RegExp(`Đón khách\\s*${welcome}`));
    }
    const w = wedding('o-liu'); w.effects.opener = 'none';
    await audit(page, w, 'tuần');
    expect((await snapshot(page)).weeks).toEqual(['CN 20, T2 21, T3 22, T4 23, T5 24, T6 25, T7 26']);
  });

  test('real wishes replace the sample ones', async ({ page }) => {
    const wish = { id: 'w1', wedding: 'x', name: 'Cô Tư Hậu', message: 'Chúc hai cháu thuận hoà.', side: '', createdAt: '2030-04-01T00:00:00Z', approved: true, hidden: false };
    for (const id of ['sen-hong', 'vuon-xuan', 'dem-sao', 'anh-dao', 'ngoc-bich', 'vom-dat']) {
      const w = wedding(id); w.effects.opener = 'none';
      const found = await audit(page, w, `lời chúc thật ${id}`, [wish]);
      expect(found.filter((x) => /lời chúc bịa/.test(x)), id).toEqual([]);
      await expect(page.getByText(wish.message).first(), id).toBeAttached();
      await expect(page.getByText(wish.name).first(), id).toBeAttached();
    }
  });
});
