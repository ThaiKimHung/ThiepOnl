import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { demoWedding } from '../../src/lib/defaults';
import type { WeddingData } from '../../src/lib/types';

/* Những việc chủ thiệp làm hằng ngày, với dữ liệu không phải dữ liệu mẫu. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGM4oWEDAALoAS2IQFllAAAAAElFTkSuQmCC', 'base64');
const png = (name: string) => ({ name, mimeType: 'image/png', buffer: PNG });
let seq = 0;
const unique = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${seq++}-${Math.floor(Math.random() * 1e4)}`;

async function create(request: APIRequestContext, template: string, tweak?: (w: WeddingData) => void) {
  const w = demoWedding(template);
  w.slug = unique('own');
  w.music.enabled = false;
  w.gallery = [];
  w.groom = { ...w.groom, name: 'Quốc Bảo', fullName: 'Phạm Quốc Bảo' };
  w.bride = { ...w.bride, name: 'Thu Hà', fullName: 'Vũ Thị Thu Hà' };
  tweak?.(w);
  expect((await request.post('/api/weddings', { data: w })).ok()).toBeTruthy();
  return w.slug;
}
const read = async (request: APIRequestContext, slug: string): Promise<WeddingData> => (await request.get(`/api/weddings/${slug}`)).json();
async function upload(request: APIRequestContext, count: number) {
  const out: string[] = [];
  for (let i = 0; i < count; i++) out.push((await (await request.post('/api/upload?ext=png', { headers: { 'content-type': 'image/png' }, data: PNG })).json()).url);
  return out;
}
const tab = (page: Page, name: string) => page.locator('.ed-tabs button', { hasText: name }).click();
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

test('create_dialog_accepts_hyphenated_link_and_leaves_out_demo_details', async ({ page, request }) => {
  const link = unique('dat-duyen');
  await page.goto('/');
  await page.getByRole('button', { name: /Tạo thiệp/ }).first().click();
  const dialog = page.locator('dialog[open]');
  await dialog.getByLabel('Tên chú rể').fill('Hữu Đạt');
  await dialog.getByLabel('Tên cô dâu').fill('Mỹ Duyên');
  const input = dialog.locator('.slug-input input');
  await input.fill('');
  await input.pressSequentially(link);
  await expect(input).toHaveValue(link);
  // Chưa chọn ngày thì không tạo (trước đây tự lấy ngày của thiệp mẫu).
  await dialog.getByRole('button', { name: /^Tạo với/ }).click();
  await expect(dialog.getByRole('alert')).toContainText('Chọn ngày cưới');
  await dialog.getByLabel('Ngày cưới').fill('2027-05-16');
  await dialog.getByRole('button', { name: /^Tạo với/ }).click();
  await expect(page).toHaveURL(new RegExp(`/soan/${link}$`));
  const w = await read(request, link);
  expect([w.mainDate, ...w.events.map((e) => e.date)].every((d) => d === '2027-05-16')).toBe(true);
  expect([w.groom.role, w.bride.role, w.story.length, w.schedule.length, w.events.map((e) => e.venue + e.address).join('')]).toEqual(['', '', 0, 0, '']);
});

test('deleting_a_ceremony_or_photo_can_be_undone', async ({ page, request }) => {
  const photos = await upload(request, 3);
  const slug = await create(request, 'invio:nang-ha', (w) => { w.gallery = photos; });
  await page.goto(`/soan/${slug}`);
  await tab(page, 'Lễ cưới');
  await expect(page.locator('.le-item')).toHaveCount(2);
  await page.locator('.le-item').first().getByRole('button', { name: 'Xoá mục' }).click();
  await expect(page.locator('.le-item')).toHaveCount(1);
  await page.getByRole('button', { name: 'Hoàn tác' }).click();
  await expect(page.locator('.le-item')).toHaveCount(2);
  await tab(page, 'Ảnh & nhạc');
  await page.getByRole('button', { name: 'Xoá ảnh 2' }).click();
  await expect.poll(async () => (await read(request, slug)).gallery).toEqual([photos[0], photos[2]]);
  await page.getByRole('button', { name: 'Hoàn tác' }).click();
  await expect.poll(async () => (await read(request, slug)).gallery).toEqual(photos);
});

test('typing_while_a_photo_uploads_is_not_overwritten', async ({ page, request }) => {
  const slug = await create(request, 'invio:nang-ha', (w) => { w.story = []; });
  await page.goto(`/soan/${slug}`);
  await tab(page, 'Nội dung');
  await page.getByRole('button', { name: '+ Thêm cột mốc' }).click();
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/api/upload*', async (route) => { await held; await route.continue(); });
  await page.locator('.le-body input[type=file]').setInputFiles(png('story.png'));
  await page.locator('.le-body').getByLabel('Tiêu đề').fill('Gõ trong lúc tải ảnh');
  release();
  await expect.poll(async () => { const s = (await read(request, slug)).story[0]; return [s?.title, !!s?.photo]; }).toEqual(['Gõ trong lúc tải ảnh', true]);
});

test('one_bad_file_does_not_drop_the_other_photos', async ({ page, request }) => {
  const slug = await create(request, 'invio:nang-ha');
  await page.goto(`/soan/${slug}`);
  await tab(page, 'Ảnh & nhạc');
  await page.locator('.field:has(.gal-field) input[type=file]').setInputFiles([png('a.png'), { name: 'hop-dong.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') }, png('b.png')]);
  await expect(page.locator('.gal-cell')).toHaveCount(2);
  await expect(page.getByText('1/3 file chưa tải được. hop-dong.pdf')).toBeVisible();
});

test('reference_editor_says_which_controls_the_template_does_not_show', async ({ page, request }) => {
  const slug = await create(request, 'invio:nang-ha');
  await page.goto(`/soan/${slug}`);
  await expect(page.locator('.tpl-swatch.on')).toHaveCount(1);
  await tab(page, 'Lễ cưới');
  await expect(page.locator('.field', { hasText: 'Dòng nhỏ trên bìa' })).toContainText('Mẫu đang chọn không hiện ô này.');
  await expect(page.locator('.field', { hasText: 'Lời mời' }).filter({ has: page.locator('textarea') })).not.toContainText('không hiện');
  await tab(page, 'Font & màu');
  await expect(page.getByText('không đổi thiệp')).toBeVisible();
  await tab(page, 'Các mục');
  await expect(page.locator('.sec-row', { hasText: 'Đếm ngược' })).toHaveCount(0);
  await expect(page.getByText(/không bật\/tắt được:.*Đếm ngược/)).toBeVisible();
  // Mẫu cũ hiện được mọi thứ: không có ghi chú, đủ 15 mục.
  const legacy = await create(request, 'thu-tay');
  await page.goto(`/soan/${legacy}`);
  await tab(page, 'Các mục');
  await expect(page.locator('.sec-row')).toHaveCount(15);
  await tab(page, 'Lễ cưới');
  await expect(page.getByText('Mẫu đang chọn không hiện')).toHaveCount(0);
});

test('bride_first_keeps_each_name_beside_that_persons_family', async ({ page, request }) => {
  const slug = await create(request, 'invio:nang-ha', (w) => { w.brideFirst = true; });
  await page.goto(`/t/${slug}`);
  const names = page.locator('.card-shell [data-edit="groom.shortName"], .card-shell [data-edit="bride.shortName"]');
  // Bìa: cô dâu đứng trước. Khối gia đình: tên nhà trai vẫn ở phía nhà trai.
  await expect(names).toHaveText(['Thu Hà', 'Quốc Bảo', 'Quốc Bảo', 'Thu Hà']);
});

test('event_hall_appears_on_reference_invitations', async ({ page, request }) => {
  const slug = await create(request, 'invio:nang-ha', (w) => { w.events[1].venue = 'Nhà hàng Biển Xanh'; w.events[1].hall = 'Sảnh San Hô'; });
  await page.goto(`/t/${slug}`);
  await expect(page.locator('.card-shell')).toContainText('Nhà hàng Biển Xanh – Sảnh San Hô');
});

test('keo_ngot_hobbies_show_only_when_filled', async ({ page, request }) => {
  const slug = await create(request, 'invio:keo-ngot');
  await page.goto(`/t/${slug}`);
  await expect(page.locator('.card-shell [data-edit="groom.fullName"]').first()).toBeAttached();
  await expect(page.locator('[class*="style_likes__"]')).toHaveCount(0);
  await page.goto(`/soan/${slug}`);
  await tab(page, 'Cô dâu chú rể');
  await page.getByLabel('Sở thích').first().fill('Leo núi, pha cà phê,, ');
  await expect.poll(async () => (await read(request, slug)).groom.likes).toBe('Leo núi, pha cà phê,, ');
  await page.goto(`/t/${slug}`);
  await expect(page.locator('[class*="style_likes__"]')).toHaveCount(1);
  await expect(page.locator('[class*="style_likes__"] span')).toHaveText(['Leo núi', 'pha cà phê']);
  // Mẫu khác không hỏi sở thích.
  const other = await create(request, 'invio:nang-ha');
  await page.goto(`/soan/${other}`);
  await tab(page, 'Cô dâu chú rể');
  await expect(page.getByLabel('Sở thích')).toHaveCount(0);
});

test('dong_co_every_photo_opens_slideshow_with_the_whole_album', async ({ page, request }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const photos = await upload(request, 15);
  const slug = await create(request, 'invio:dong-co', (w) => { w.gallery = photos; w.cover = photos[0]; });
  await page.goto(`/t/${slug}`);
  const slots = page.locator('.card-shell [data-ref-photo]');
  await expect(slots).toHaveCount(11);
  const dialog = page.getByRole('dialog', { name: 'Trình chiếu ảnh cưới' });
  for (const index of [0, 10]) {
    await slots.nth(index).focus();
    await page.keyboard.press('Enter');
    await expect(dialog.locator('.tx-ss-count')).toContainText(`${String(index + 1).padStart(2, '0')} / 15`);
    await expect(dialog.locator('.tx-ss-thumbs button')).toHaveCount(15);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }
  // Ảnh nền tờ lịch nằm dưới lớp chữ vẫn chạm được.
  const background = page.locator('[class*="style_dateBg__"]');
  await background.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior }));
  const box = (await background.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(dialog.locator('.tx-ss-count')).toContainText('06 / 15');
});

test('rsvp_counts_companions_on_templates_without_their_own_count_field', async ({ page, request }) => {
  const slug = await create(request, 'invio:dong-co');
  await page.goto(`/t/${slug}`);
  const form = page.locator('form[data-ref-form="rsvp"]').first();
  await form.locator('input[name=name]').fill('Chú Ba');
  await form.locator('input[name=count]').fill('4');
  await form.locator('button[type=submit]').first().click();
  await expect.poll(async () => ((await (await request.get(`/api/weddings/${slug}/rsvps`)).json()) as { count: number }[]).map((r) => r.count)).toEqual([4]);
});

test('long_guest_text_and_led_page_fit_a_phone', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const slug = await create(request, 'invio:nang-ha');
  await request.post(`/api/public/${slug}/wishes`, { data: { name: 'b'.repeat(80), message: 'a'.repeat(900) } });
  await page.goto(`/quan-ly/${slug}`);
  await page.locator('nav.pills').getByRole('button', { name: /^Lời chúc \(1\)/ }).click();
  await expect(page.locator('.wa')).toHaveCount(1);
  await noSideScroll(page);
  await page.goto(`/led/${slug}`);
  await expect(page.locator('.led-scene').first()).toBeVisible();
  await noSideScroll(page);
});
