import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { demoWedding } from '../../src/lib/defaults';

/*
 * hong-phan: nút đĩa than ([data-music-toggle], chunk 9972 component A) bật/tắt nhạc.
 * Khi phát: aria-pressed=true, nhãn "Tắt nhạc", đĩa quay (spin), cần gạt hạ (armOn), có khối nốt nhạc, chữ "Chạm đĩa để tắt nhạc".
 */
const vinyl = (page: Page) => page.locator('[data-reference-template="hong-phan"] button[data-music-toggle]:not([data-opener])');

async function expectState(page: Page, on: boolean) {
  const btn = vinyl(page);
  await expect(btn).toHaveAttribute('aria-pressed', String(on));
  await expect(btn).toHaveAttribute('aria-label', on ? 'Tắt nhạc' : 'Bật nhạc');
  await expect(btn.locator('[class*="style_vinylHint__"]')).toHaveText(on ? 'Chạm đĩa để tắt nhạc' : 'Chạm đĩa để bật nhạc');
  await expect(btn.locator('svg[class*="style_arm__"]')).toHaveClass(on ? /style_armOn__/ : /^(?!.*style_armOn__)/);
  await expect(btn.locator('[class*="style_vinyl__"]').first()).toHaveClass(on ? /style_spin__/ : /^(?!.*style_spin__)/);
  await expect(btn.locator('[class*="style_notes__"]')).toHaveCount(on ? 1 : 0);
}

async function create(request: APIRequestContext, music: boolean) {
  const w = demoWedding('invio:hong-phan');
  w.slug = `hp-music-${Date.now()}-${Math.floor(Math.random() * 1e4)}`;
  w.music.enabled = music;
  w.effects = { opener: 'none', fx: 'none' } as typeof w.effects; // không màn mở: đĩa bấm được ngay, chưa có lần chạm nào trước đó
  expect((await request.post('/api/weddings', { data: w })).ok()).toBeTruthy();
  return w;
}
/** Trình duyệt chặn tự phát: play() bị từ chối (NotAllowedError) cho đến lần chạm thật đầu tiên. Playwright tự đánh dấu trang đã kích hoạt nên không thể dựa vào chính sách mặc định. */
async function blockAutoplayUntilGesture(page: Page) {
  await page.addInitScript(() => {
    let gestured = false;
    for (const ev of ['pointerdown', 'touchend', 'keydown', 'click']) window.addEventListener(ev, (e) => { if (e.isTrusted) gestured = true; }, true);
    Object.defineProperty(navigator, 'userActivation', { value: { get hasBeenActive() { return gestured; }, get isActive() { return gestured; } } });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { return gestured ? play.call(this) : Promise.reject(new DOMException('blocked', 'NotAllowedError')); };
  });
}
const paused = (page: Page) => page.locator('audio').evaluate((a: HTMLAudioElement) => a.paused);

test('hong-phan vinyl toggles music exactly once per click when music is blocked until the first tap', async ({ page, request }) => {
  const w = await create(request, true);
  await blockAutoplayUntilGesture(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/t/${w.slug}`);
  await expect(vinyl(page)).toBeAttached();
  await vinyl(page).scrollIntoViewIfNeeded();
  await page.waitForTimeout(800); // quá 400ms chờ của nguồn: nhạc được coi là bị chặn
  await expectState(page, false);
  expect(await paused(page)).toBe(true);
  // Lần chạm đầu tiên chính là nút đĩa: phải bật đúng một lần (không bị pointerdown "chạm đầu" bật rồi click tắt lại).
  await vinyl(page).click({ delay: 600 }); // nhấn giữ lâu hơn nhịp dò 250ms: bộ dò không được bật nhạc trước cú click
  await expectState(page, true);
  expect(await paused(page)).toBe(false);
  await vinyl(page).click();
  await expectState(page, false);
  expect(await paused(page)).toBe(true);
  await vinyl(page).click();
  await expectState(page, true);
  expect(await paused(page)).toBe(false);
  // <button> thật: Enter/Space sinh click, không xử lý thêm ở onKeyDown (không bật/tắt hai lần).
  await vinyl(page).focus();
  await page.keyboard.press('Enter');
  await expectState(page, false);
  await page.keyboard.press('Space');
  await expectState(page, true);
});

test('hong-phan vinyl in the preview with its opening gate: click → pause → click → play', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/mau/invio/hong-phan?fullscreen=1');
  const gate = page.locator('[data-reference-gate]');
  await gate.locator('button, [role=button]').first().click({ force: true });
  await expect(gate).toHaveCount(0, { timeout: 12000 });
  // Mở xong trang tự cuộn nên nút đĩa trôi đi; dừng tự cuộn như khách chạm màn hình (chờ qua lúc tự cuộn được hẹn).
  await page.keyboard.press('Shift');
  await vinyl(page).scrollIntoViewIfNeeded();
  await expectState(page, true); // bấm màn mở là lần chạm bật nhạc
  await vinyl(page).click();
  await expectState(page, false);
  expect(await paused(page)).toBe(true);
  await vinyl(page).click();
  await expectState(page, true);
  expect(await paused(page)).toBe(false);
});

test('hong-phan vinyl without music only flips its own state like the source', async ({ page, request }) => {
  const w = await create(request, false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/t/${w.slug}`);
  await expect(vinyl(page)).toBeAttached();
  await expect(page.locator('audio')).toHaveCount(0);
  await vinyl(page).scrollIntoViewIfNeeded();
  await expectState(page, false);
  await vinyl(page).click();
  await expectState(page, true);
  await vinyl(page).click();
  await expectState(page, false);
});
