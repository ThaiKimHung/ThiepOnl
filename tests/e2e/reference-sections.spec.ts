import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { demoWedding } from '../../src/lib/defaults';

/*
 * Phần nội dung, trạng thái mở và hành vi cuộn của mẫu tham chiếu dựng từ DOM nguồn,
 * gắn dữ liệu thật của người dùng (server thật, thư mục dữ liệu tạm của test-server).
 */
// Hai ảnh PNG 1×1 hợp lệ, khác màu (để có hai URL tải lên khác nhau).
const PNGS = ['iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGM4oWEDAALoAS2IQFllAAAAAElFTkSuQmCC', 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPQqDgBAAI0AWkYRiUPAAAAAElFTkSuQmCC'];
async function upload(request: APIRequestContext, seed: number) {
  const res = await request.post('/api/upload?ext=png', { headers: { 'content-type': 'image/png' }, data: Buffer.from(PNGS[seed - 1], 'base64') });
  expect(res.ok()).toBeTruthy();
  return (await res.json()).url as string;
}
async function create(request: APIRequestContext, template: string, edit: (w: ReturnType<typeof demoWedding>) => void) {
  const w = demoWedding(`invio:${template}`);
  w.slug = `ref-${template}-${Date.now()}-${Math.floor(Math.random() * 1e4)}`;
  w.music.enabled = false;
  edit(w);
  expect((await request.post('/api/weddings', { data: w })).ok()).toBeTruthy();
  return w;
}
const shellTop = (page: Page) => page.evaluate(() => (document.querySelector('.ref-shell') as HTMLElement).scrollTop);

test('reference_sections_bind_personal_lists_and_album_slots', async ({ page, request }) => {
  const photos = [await upload(request, 1), await upload(request, 2)];
  const w = await create(request, 'anh-dao', w => {
    w.groom.name = 'Nguyễn Hoàng Phúc Khang'; w.bride.name = 'Trần Ngọc Bảo Châu';
    w.cover = photos[0]; w.gallery = photos;
    w.story = [1, 2, 3, 4].map(n => ({ id: `s${n}`, date: `20${18 + n}`, title: `Chương ${n} của chúng mình`, text: `Kỷ niệm thứ ${n}`, photo: '' }));
    w.events = [
      { id: 'e1', title: 'Lễ Vu Quy riêng', side: 'bride', date: '2027-03-21', time: '09:30', venue: 'Tư gia họ Trần', hall: '', address: 'Huế', mapQuery: 'Huế' },
      { id: 'e2', title: 'Tiệc Cưới riêng', side: 'both', date: '2027-03-22', time: '18:30', venue: 'Nhà hàng Sông Hương', hall: '', address: 'Huế', mapQuery: 'Huế' },
    ];
    w.mainDate = '2027-03-22';
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/t/${w.slug}`);
  const card = page.locator('[data-reference-template="anh-dao"]');
  await expect(card).toBeVisible();
  for (const n of [1, 2, 3, 4]) await expect(card.getByText(`Chương ${n} của chúng mình`).first()).toBeAttached();
  await expect(card.getByText('Lễ Vu Quy riêng').first()).toBeAttached();
  await expect(card.getByText('Tiệc Cưới riêng').first()).toBeAttached();
  // Không mang chữ mẫu của nguồn vào thiệp thật.
  await expect(card.getByText('Lần đầu gặp gỡ')).toHaveCount(0);
  // Ảnh vị trí album/bìa của nguồn lấy từ ảnh của người dùng, không dùng ảnh demo.
  const srcs = await card.locator('[data-edit-photo] img, img[data-edit-photo]').evaluateAll(els => els.map(e => e.getAttribute('src') || ''));
  expect(srcs.length).toBeGreaterThan(0);
  for (const src of srcs) expect(photos).toContain(src);
});

test('reference_calendar_and_countdown_follow_the_wedding_date', async ({ page, request }) => {
  // Lịch của nguồn gắn với sự kiện chính (ev:e3); đặt ngày cho các sự kiện như người dùng làm trong trình soạn.
  const w = await create(request, 'moc-thu', w => { w.mainDate = '2027-03-22'; w.mainTime = '17:00'; w.effects.opener = ''; w.events.forEach(e => { e.date = '2027-03-22'; }); });
  await page.goto(`/t/${w.slug}`);
  const gate = page.locator('[data-reference-gate]');
  await gate.click({ force: true });
  await expect(gate).toHaveCount(0, { timeout: 8000 });
  const cal = page.locator('.lx-cal').first();
  await expect(cal.locator('.lx-cal-head')).toContainText('03');
  await expect(cal.locator('.lx-cal-head')).toContainText('2027');
  await expect(cal.locator('.lx-cal-d.on')).toHaveText(/^22/);
  // 22/03/2027 là thứ Hai: ô đầu tiên của lưới (bắt đầu từ T2) là ngày 1 → 1/3/2027 là thứ Hai.
  await expect(cal.locator('.lx-cal-d').first()).toHaveText('1');
});

test('hero_opener_locks_scroll_until_opened_then_autoscrolls_and_stops_on_input', async ({ page, request }) => {
  const w = await create(request, 'vang-do', () => {});
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/t/${w.slug}`);
  await expect(page.locator('[data-reference-template="vang-do"] [data-opener]')).toBeVisible();
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(300);
  expect(await shellTop(page), 'bìa còn đóng: khoá cuộn như nguồn').toBe(0);
  await page.locator('[data-opener]').first().click({ force: true });
  // Bìa chuyển sang trạng thái đã mở của nguồn (phong bì mở).
  await expect(page.locator('section.style_inside__KWc_A.style_play__fSxJv')).toBeVisible();
  await expect(page.locator('[data-opener]')).toHaveCount(0);
  // 2 giây sau khi mở khoá: tự cuộn và hiện viên trạng thái.
  await expect(page.getByRole('status').filter({ hasText: 'Đang tự cuộn' })).toBeVisible({ timeout: 4000 });
  await expect.poll(() => shellTop(page), { timeout: 4000 }).toBeGreaterThan(40);
  await page.keyboard.press('Shift');
  await expect(page.getByRole('status').filter({ hasText: 'Đã dừng' })).toBeVisible();
  const stopped = await shellTop(page);
  await page.waitForTimeout(600);
  expect(await shellTop(page)).toBe(stopped);
});

test('scroll_reveal_keeps_sections_hidden_until_they_reach_the_trigger_line', async ({ page, request }) => {
  const w = await create(request, 'vom-dat', () => {});
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/t/${w.slug}`);
  const intro = page.locator('section.style_intro__chN6i').first();
  await expect(intro).toBeAttached();
  await page.waitForTimeout(1500);
  expect(Number(await intro.evaluate(e => getComputedStyle(e).opacity))).toBe(0);
  await page.evaluate(() => (document.querySelector('.ref-shell') as HTMLElement).scrollTo({ top: 500, behavior: 'instant' as ScrollBehavior }));
  await expect.poll(() => intro.evaluate(e => Number(getComputedStyle(e).opacity)), { timeout: 3000 }).toBe(1);
});

test('moc_thu_album_navigation_updates_source_carousel_and_opens_selected_photo', async ({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/mau/invio/moc-thu?fullscreen=1');
 await page.locator('[data-reference-gate]').click({force:true});
 await expect(page.locator('[data-reference-gate]')).toHaveCount(0);
 await page.keyboard.press('Shift');
 const gallery=page.locator('[data-ref-role="gallery"]');
 await gallery.scrollIntoViewIfNeeded();
 const counter=gallery.locator('[class*="style_count__"]');
 await expect(counter).toHaveText('1 / 8');
 await gallery.getByRole('button',{name:'Ảnh sau',exact:true}).click();
 await expect(counter).toHaveText('2 / 8');
 await gallery.getByRole('button',{name:'Mở ảnh 2',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Trình chiếu ảnh cưới'});
 await expect(dialog).toBeVisible();
 await expect(dialog.locator('.tx-ss-slide.on img')).toHaveAttribute('alt','Ảnh 2/8');
 await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
});

test('reference_dock_shows_progress_and_returns_to_top', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/mau/invio/moc-thu?fullscreen=1');
  await page.locator('[data-reference-gate]').click({ force: true });
  await expect(page.locator('[data-reference-gate]')).toHaveCount(0);
  await page.keyboard.press('Shift');
  const top = page.getByRole('button', { name: 'Lên đầu thiệp', includeHidden: true });
  await expect(top).not.toHaveClass(/\bshow\b/);
  await page.evaluate(() => {
    const shell = document.querySelector('.ref-shell') as HTMLElement;
    shell.scrollTo({ top: (shell.scrollHeight - shell.clientHeight) * .1, behavior: 'instant' as ScrollBehavior });
  });
  await expect(top).toHaveClass(/\bshow\b/);
  const ring = top.locator('.dk-ring circle').last();
  await expect.poll(async () => Number(await ring.getAttribute('stroke-dashoffset'))).toBeLessThan(2 * Math.PI * 26);
  await top.click();
  await expect.poll(() => shellTop(page)).toBe(0);
  await expect(top).not.toHaveClass(/\bshow\b/);
});
