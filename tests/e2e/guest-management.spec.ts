import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import fs from 'node:fs';
import { demoWedding } from '../../src/lib/defaults';

type G = { id: string; code: string; name: string; side: string; phone?: string; note: string; openCount: number; openedAt: string | null; lastOpenedAt?: string | null };

let seq = 0;
async function createWedding(request: APIRequestContext, prefix: string, tweak?: (w: ReturnType<typeof demoWedding>) => void) {
  const slug = `${prefix}-${Date.now().toString(36)}-${seq++}`;
  const w = demoWedding();
  w.slug = slug;
  w.effects = { opener: 'none', fx: 'none' };
  w.music.enabled = false;
  tweak?.(w);
  const res = await request.post('/api/weddings', { data: w });
  expect(res.ok()).toBeTruthy();
  return slug;
}
const guestsOf = async (request: APIRequestContext, slug: string): Promise<G[]> => (await request.get(`/api/weddings/${slug}/guests`)).json();

async function openGuestTab(page: Page, slug: string) {
  await page.goto(`/quan-ly/${slug}`);
  await page.locator('nav.pills').getByRole('button', { name: /^Khách mời/ }).click();
}

test.beforeEach(({ page }) => {
  page.on('dialog', (d) => void d.accept());
});

test('paste_spreadsheet_table_creates_guests_with_side_and_phone', async ({ page, request }) => {
  const slug = await createWedding(request, 'paste');
  await openGuestTab(page, slug);
  // Bảng copy từ bảng tính: có dòng tiêu đề, cột cách nhau bằng tab, xuống dòng CRLF
  const table = ['Tên\tBên\tSố điện thoại\tGhi chú', 'Nguyễn Văn Ánh\tNhà trai\t0901234567\tBàn 1', 'Trần Thị Bích Ngọc\tnhà gái\t0912 345 678\t', 'Lê Đức Mạnh\t\t0387000111\tĐi cùng vợ'].join('\r\n');
  await page.getByPlaceholder(/Gia đình chú Tư/).fill(table);
  await page.getByRole('button', { name: 'Thêm vào danh sách' }).click();
  await expect(page.locator('.table tbody tr')).toHaveCount(3);
  const list = await guestsOf(request, slug);
  expect(list.map((g) => [g.name, g.side, g.phone, g.note])).toEqual([
    ['Nguyễn Văn Ánh', 'groom', '0901234567', 'Bàn 1'],
    ['Trần Thị Bích Ngọc', 'bride', '0912 345 678', ''],
    ['Lê Đức Mạnh', '', '0387000111', 'Đi cùng vợ'],
  ]);
  // Dòng tiêu đề không bị thêm thành khách
  expect(list.some((g) => g.name === 'Tên')).toBe(false);
});

test('import_csv_handles_bom_quotes_commas_and_leading_zero', async ({ page, request }) => {
  const slug = await createWedding(request, 'csvin');
  await openGuestTab(page, slug);
  const csv = '﻿' + ['Tên,Bên,Điện thoại,Ghi chú', '"Nguyễn Văn A, B",Nhà trai,0901234567,"Bàn 2, gần sân khấu"', 'Phạm Thị Hồng Nhung,Nhà gái,0098765432,"Nói ""cảm ơn"" giúp"', '"Đặng Quốc Việt",,,'].join('\r\n') + '\r\n';
  await page.locator('input[type=file][accept*=csv]').setInputFiles({ name: 'khach.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf8') });
  await expect(page.locator('.table tbody tr')).toHaveCount(3);
  const list = await guestsOf(request, slug);
  expect(list.map((g) => [g.name, g.side, g.phone, g.note])).toEqual([
    ['Nguyễn Văn A, B', 'groom', '0901234567', 'Bàn 2, gần sân khấu'],
    ['Phạm Thị Hồng Nhung', 'bride', '0098765432', 'Nói "cảm ơn" giúp'],
    ['Đặng Quốc Việt', '', '', ''],
  ]);
  // Không còn ký tự BOM dính vào tên/tiêu đề
  expect(list.every((g) => !g.name.includes('﻿'))).toBe(true);
});

test('export_csv_has_csv_extension_and_round_trips', async ({ page, request }) => {
  const slug = await createWedding(request, 'csvout');
  const put = await request.put(`/api/weddings/${slug}/guests`, {
    data: [
      { name: 'Nguyễn Văn A, B', side: 'groom', phone: '0901234567', note: 'Bàn "VIP"', code: 'anh-a' },
      { name: 'Trần Thị Ngọc Ánh', side: 'bride', phone: '0123', note: '', code: 'chi-anh' },
    ],
  });
  expect(put.ok()).toBeTruthy();
  await openGuestTab(page, slug);
  await expect(page.getByRole('button', { name: /excel|xlsx/i })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /excel|xlsx/i })).toHaveCount(0);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Xuất CSV/ }).click()]);
  expect(download.suggestedFilename()).toBe(`khach-moi-${slug}.csv`);
  const file = await download.path();
  const buf = fs.readFileSync(file!);
  // UTF-8 có BOM để bảng tính đọc đúng tiếng Việt
  expect([...buf.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  const text = buf.toString('utf8');
  expect(text).toContain('"Nguyễn Văn A, B"');
  expect(text).toContain('0901234567');
  expect(text).toContain('"Bàn ""VIP"""');
  expect(text).toContain(`/t/${slug}?g=anh-a`);

  // Nhập lại đúng file vừa xuất: không nhân đôi, không sai dữ liệu
  await page.locator('input[type=file][accept*=csv]').setInputFiles({ name: `khach-moi-${slug}.csv`, mimeType: 'text/csv', buffer: buf });
  await expect(page.getByText(/Đã nhập/)).toBeVisible();
  const list = await guestsOf(request, slug);
  expect(list.map((g) => [g.code, g.name, g.side, g.phone, g.note])).toEqual([
    ['anh-a', 'Nguyễn Văn A, B', 'groom', '0901234567', 'Bàn "VIP"'],
    ['chi-anh', 'Trần Thị Ngọc Ánh', 'bride', '0123', ''],
  ]);
  await expect(page.locator('.table tbody tr')).toHaveCount(2);

  // Nhập lại vào một thiệp khác (chưa có khách) cũng ra đúng 2 khách
  const other = await createWedding(request, 'csvout2');
  await openGuestTab(page, other);
  await page.locator('input[type=file][accept*=csv]').setInputFiles({ name: 'k.csv', mimeType: 'text/csv', buffer: buf });
  await expect(page.locator('.table tbody tr')).toHaveCount(2);
  expect((await guestsOf(request, other)).map((g) => [g.name, g.side, g.phone, g.note])).toEqual([
    ['Nguyễn Văn A, B', 'groom', '0901234567', 'Bàn "VIP"'],
    ['Trần Thị Ngọc Ánh', 'bride', '0123', ''],
  ]);
});

test('guest_links_and_side_links_are_correct', async ({ page, request, baseURL }) => {
  const slug = await createWedding(request, 'links');
  await request.put(`/api/weddings/${slug}/guests`, { data: [{ name: 'Cô Lan', side: 'bride', code: 'co-lan' }] });
  await openGuestTab(page, slug);
  const row = page.locator('.table tbody tr').filter({ has: page.locator('input[value="Cô Lan"]') });
  await expect(row.getByRole('link', { name: 'Xem' })).toHaveAttribute('href', `${baseURL}/t/${slug}?g=co-lan`);
  await page.locator('nav.pills').getByRole('button', { name: 'Gửi thiệp' }).click();
  const inputs = page.locator('.send .copy-row input');
  await expect(inputs.nth(0)).toHaveValue(`${baseURL}/t/${slug}`);
  await expect(inputs.nth(1)).toHaveValue(`${baseURL}/t/${slug}?ben=nha-trai`);
  await expect(inputs.nth(2)).toHaveValue(`${baseURL}/t/${slug}?ben=nha-gai`);

  // Link riêng mở thiệp hiện đúng tên và ghi nhận lượt mở
  const card = await page.context().newPage();
  await card.goto(`/t/${slug}?g=co-lan`);
  await expect(card.locator('.card-shell')).toBeVisible();
  await expect(card.getByText('Cô Lan').first()).toBeVisible();
  await expect.poll(async () => (await guestsOf(request, slug))[0].openCount).toBe(1);
  await card.close();
});

test('rsvp_list_and_wish_moderation', async ({ page, request }) => {
  const slug = await createWedding(request, 'rsvpwish', (w) => {
    w.wishes = { ...w.wishes, moderate: true };
  });
  const r = await request.post(`/api/public/${slug}/rsvp`, { data: { name: 'Hoàng Thị Thu', side: 'bride', attending: 'yes', count: 3, phone: '0977000111', message: 'Hẹn gặp nhé' } });
  expect(r.ok()).toBeTruthy();
  for (const name of ['Bạn Minh', 'Bạn Tuấn']) expect((await request.post(`/api/public/${slug}/wishes`, { data: { name, message: `Chúc mừng từ ${name}` } })).ok()).toBeTruthy();

  await page.goto(`/quan-ly/${slug}`);
  await page.locator('nav.pills').getByRole('button', { name: /^Xác nhận \(1\)/ }).click();
  const rrow = page.locator('.table tbody tr').filter({ hasText: 'Hoàng Thị Thu' });
  await expect(rrow).toContainText('Nhà gái');
  await expect(rrow).toContainText('Sẽ đến');
  await expect(rrow).toContainText('3');
  await expect(rrow).toContainText('0977000111');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Xuất CSV/ }).click()]);
  expect(dl.suggestedFilename()).toBe(`xac-nhan-${slug}.csv`);

  await page.locator('nav.pills').getByRole('button', { name: /^Lời chúc \(2\)/ }).click();
  const publicWishes = async () => ((await (await request.get(`/api/public/${slug}/wishes`)).json()) as { name: string }[]).map((x) => x.name);
  expect(await publicWishes()).toEqual([]);
  const minh = page.locator('.wa').filter({ hasText: 'Bạn Minh' });
  await expect(minh).toContainText('Chờ duyệt');
  await minh.getByRole('button', { name: 'Duyệt' }).click();
  await expect(minh).not.toContainText('Chờ duyệt');
  await expect.poll(publicWishes).toEqual(['Bạn Minh']);
  const tuan = page.locator('.wa').filter({ hasText: 'Bạn Tuấn' });
  await tuan.getByRole('button', { name: 'Duyệt' }).click();
  await tuan.getByRole('button', { name: 'Ghim' }).click();
  await expect(tuan).toContainText('Đã ghim');
  await expect.poll(publicWishes).toEqual(['Bạn Tuấn', 'Bạn Minh']);
  await minh.getByRole('button', { name: 'Ẩn' }).click();
  await expect.poll(publicWishes).toEqual(['Bạn Tuấn']);
  await tuan.getByRole('button', { name: 'Xoá' }).click();
  await expect(page.locator('.wa')).toHaveCount(1);
  expect(((await (await request.get(`/api/public/${slug}/wishes?all=1`)).json()) as unknown[]).length).toBe(1);
});

test('guest_photo_moderation', async ({ page, request }) => {
  const slug = await createWedding(request, 'photo', (w) => {
    w.photoWall = { enabled: true, moderate: true, limit: 500 };
  });
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jGYoAAAAASUVORK5CYII=', 'base64');
  const up = await request.post(`/api/public/${slug}/photos?name=${encodeURIComponent('Chị Vân')}`, { headers: { 'content-type': 'image/png' }, data: png });
  expect(up.ok()).toBeTruthy();
  const wall = async () => ((await (await request.get(`/api/public/${slug}/photos`)).json()) as unknown[]).length;
  expect(await wall()).toBe(0);
  await page.goto(`/quan-ly/${slug}`);
  await page.locator('nav.pills').getByRole('button', { name: /^Ảnh khách gửi \(1\)/ }).click();
  await expect(page.getByText('1 ảnh đang chờ duyệt')).toBeVisible();
  const ph = page.locator('.photo-grid .ph').filter({ hasText: 'Chị Vân' });
  await ph.getByRole('button', { name: 'Duyệt' }).click();
  await expect.poll(wall).toBe(1);
  await ph.getByRole('button', { name: 'Ẩn' }).click();
  await expect.poll(wall).toBe(0);
  await ph.getByTitle('Xoá').click();
  await expect(page.locator('.photo-grid .ph')).toHaveCount(0);
  expect(((await (await request.get(`/api/public/${slug}/photos?all=1`)).json()) as unknown[]).length).toBe(0);
});

test('updating_guest_list_keeps_open_stats', async ({ page, request }) => {
  const slug = await createWedding(request, 'keepopen');
  await request.put(`/api/weddings/${slug}/guests`, { data: [{ name: 'Anh Hải', side: 'groom', code: 'anh-hai', phone: '0909' }] });
  // Trang quản lý tải danh sách trước khi khách mở link → state trên trình duyệt đã cũ
  await openGuestTab(page, slug);
  await expect(page.locator('.table tbody tr')).toHaveCount(1);
  expect((await request.post(`/api/public/${slug}/open`, { data: { g: 'anh-hai' } })).ok()).toBeTruthy();
  const opened = (await guestsOf(request, slug))[0];
  expect(opened.openCount).toBe(1);
  expect(opened.lastOpenedAt).toBeTruthy();

  // Thêm khách mới bằng dán bảng
  await page.getByPlaceholder(/Gia đình chú Tư/).fill('Chị Thảo\tnhà gái');
  await page.getByRole('button', { name: 'Thêm vào danh sách' }).click();
  await expect(page.locator('.table tbody tr')).toHaveCount(2);
  // Đổi bên của khách cũ
  const row = page.locator('.table tbody tr').filter({ has: page.locator('input[value="Anh Hải"]') });
  await row.locator('select').selectOption('bride');
  await expect.poll(async () => (await guestsOf(request, slug)).find((g) => g.code === 'anh-hai')?.side).toBe('bride');
  // Nhập CSV có mã khách cũ (không có id) cũng không làm mất thống kê
  await page.locator('input[type=file][accept*=csv]').setInputFiles({ name: 'k.csv', mimeType: 'text/csv', buffer: Buffer.from('Tên,Mã\nAnh Hải (sửa),anh-hai\n', 'utf8') });
  await expect(page.getByText(/Đã nhập/)).toBeVisible();
  const list = await guestsOf(request, slug);
  expect(list).toHaveLength(2);
  const hai = list.find((g) => g.code === 'anh-hai')!;
  expect(hai.name).toBe('Anh Hải (sửa)');
  expect(hai.phone).toBe('0909');
  expect(hai.openCount).toBe(1);
  expect(hai.lastOpenedAt).toBe(opened.lastOpenedAt);
  expect(hai.openedAt).toBe(opened.openedAt);
  // UI hiện đúng số lần mở mới nhất từ server
  await expect(page.locator('.table tbody tr').filter({ has: page.locator('input[value="Anh Hải (sửa)"]') })).toContainText('1 lần');

  // Gửi PUT với mã cũ nhưng không có id (vd. công cụ khác) vẫn giữ thống kê
  await request.put(`/api/weddings/${slug}/guests`, { data: [{ name: 'Anh Hải', code: 'anh-hai' }] });
  const after = (await guestsOf(request, slug))[0];
  expect(after.openCount).toBe(1);
  expect(after.lastOpenedAt).toBe(opened.lastOpenedAt);
});

test('two_quick_guest_edits_are_both_kept', async ({ page, request }) => {
  const slug = await createWedding(request, 'quick');
  await request.put(`/api/weddings/${slug}/guests`, { data: [{ name: 'Anh Hải', code: 'a' }, { name: 'Chị Thảo', code: 'b' }] });
  await openGuestTab(page, slug);
  await expect(page.locator('.table tbody tr')).toHaveCount(2);
  // Mạng chậm: lần sửa thứ hai bắt đầu khi lần đầu chưa lưu xong.
  await page.route('**/guests', async (route) => { if (route.request().method() === 'PUT') await new Promise((r) => setTimeout(r, 600)); await route.continue(); });
  const rows = page.locator('.table tbody tr');
  await rows.nth(0).locator('select').selectOption('groom');
  await rows.nth(1).locator('select').selectOption('bride');
  await expect.poll(async () => (await guestsOf(request, slug)).map((g) => g.side), { timeout: 8000 }).toEqual(['groom', 'bride']);
});
