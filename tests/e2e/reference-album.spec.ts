import { test, expect, type Page } from '@playwright/test';
import { readReferenceTemplates } from '../../scripts/lib/reference-templates.mjs';
import { demoWedding } from '../../src/lib/defaults';
import fs from 'node:fs';

// Album trên thiệp thật phải theo đúng ảnh của người dùng (docs/reference/albums.md).
const IDS = Object.keys(readReferenceTemplates());
/** dong-co: nguồn không có album, ảnh chỉ trang trí trong các phần. */
const NO_ALBUM = ['dong-co'];
/** Số ô cố định như nguồn, các ảnh xoay vòng trong ô (ít ảnh hơn ô thì nguồn lặp ảnh — reference-rotation.spec.ts). */
const ROTATING: Record<string, number> = { 'nhung-hy': 4, 'o-liu': 5 };
/** ngoc-trai: nguồn hiện 7 ô rồi nút "Xem thêm N ảnh". */
const CAPPED: Record<string, number> = { 'ngoc-trai': 7 };

const COVER = svg(99, 'Bia');
function svg(i: number, label = String(i + 1)) {
  const body = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="hsl(${(i * 47) % 360},55%,55%)"/><text x="300" y="430" font-size="160" text-anchor="middle" fill="white">${label}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(body)}`;
}
const photos = (n: number) => Array.from({ length: n }, (_, i) => svg(i));

async function open(page: Page, id: string, gallery: string[], slug = `album-${id}-${gallery.length}`) {
  const w = demoWedding(`invio:${id}`);
  w.slug = slug; w.effects.opener = 'none'; w.gallery = gallery; w.cover = COVER;
  await page.route(`**/api/weddings/${slug}`, (r) => r.fulfill({ json: w }));
  await page.route(`**/api/public/${slug}/**`, (r) => r.fulfill({ json: r.request().url().endsWith('wishes') ? [] : { guest: null } }));
  await page.setViewportSize({ width: 390, height: 844 });
  // Giảm chuyển động: album không tự chạy nên kiểm tra được ổn định.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/t/${slug}`);
  await expect(page.locator(`[data-reference-template="${id}"]`)).toBeVisible();
}

/** Mỗi album: danh sách [chỉ số ảnh, src] theo thứ tự trong DOM. */
const albums = (page: Page) => page.locator('[data-ref-album]').evaluateAll((list) => list.map((album) =>
  Array.from(album.querySelectorAll('[data-ref-photo]')).map((tile) => ({ index: Number(tile.getAttribute('data-ref-photo')), src: tile.querySelector('img')?.getAttribute('src') || '' }))));

const noOverflow = async (page: Page) => expect(await page.evaluate(() => {
  const scroller = document.querySelector('.ref-shell') as HTMLElement | null;
  return Math.max(document.documentElement.scrollWidth - innerWidth, scroller ? scroller.scrollWidth - scroller.clientWidth : 0);
})).toBeLessThanOrEqual(0);

for (const id of IDS) {
  test.describe(id, () => {
    for (const n of [1, 3, 15]) {
      test(`${n} ảnh: album hiện đúng ảnh, bấm mở trình chiếu`, async ({ page }) => {
        const gallery = photos(n);
        await open(page, id, gallery);
        await noOverflow(page);
        await expect(page.locator('img[src=""]')).toHaveCount(0);
        if (NO_ALBUM.includes(id)) {
          // Ảnh trang trí: dùng các ảnh khác nhau trước khi lặp lại.
          const used = await page.locator(`[data-reference-template="${id}"] img[src^="data:image/svg"]`).evaluateAll((l) => l.map((i) => i.getAttribute('src')));
          expect(gallery.filter((src) => used.includes(src))).toHaveLength(Math.min(n, 11));
          return;
        }
        const found = await albums(page);
        expect(found.length).toBeGreaterThan(0);
        for (const tiles of found) {
          expect(tiles.length).toBeGreaterThan(0);
          if (!ROTATING[id]) expect(new Set(tiles.map((t) => t.src)).size, 'không lặp ảnh trong một album').toBe(tiles.length);
          for (const t of tiles) expect(t.src).toBe(gallery[t.index]);
        }
        const shown = new Set(found.flat().map((t) => t.src));
        const slots = ROTATING[id] ?? CAPPED[id];
        expect(shown.size).toBe(slots ? Math.min(n, slots) : n);
        if (slots) expect(Math.max(...found.map((t) => t.length))).toBeLessThanOrEqual(slots);
        else expect(Math.max(...found.map((t) => t.length))).toBe(n);
        if (CAPPED[id]) await expect(page.getByRole('button', { name: `Xem thêm ${n - CAPPED[id]} ảnh` })).toHaveCount(n > CAPPED[id] ? 1 : 0);

        // Mở trình chiếu từ một ô (ảnh thứ hai nếu có; băng chuyền chỉ ảnh giữa mới mở).
        const center = page.locator('[data-ref-album] [aria-label^="Mở ảnh"], [data-ref-album] [aria-label^="Xem lớn ảnh"]').first();
        const opener = (await center.count()) ? center : page.locator('[data-ref-open]').nth(Math.min(1, (await page.locator('[data-ref-open]').count()) - 1));
        const index = Number(await opener.getAttribute('data-ref-open'));
        await opener.focus();
        await page.keyboard.press('Enter');
        const dialog = page.getByRole('dialog', { name: 'Trình chiếu ảnh cưới' });
        await expect(dialog).toBeVisible();
        await expect(dialog).toHaveAttribute('aria-modal', 'true');
        const pad = (v: number) => String(v).padStart(2, '0');
        const at = async (i: number) => {
          await expect(dialog.locator('.tx-ss-count')).toHaveText(`${pad(i + 1)} / ${pad(n)}`);
          await expect(dialog.locator('.tx-ss-slide.on img')).toHaveAttribute('src', gallery[i]);
        };
        await at(index);
        await expect(dialog.getByRole('button', { name: 'Đóng trình chiếu' })).toBeFocused();
        expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden');
        await expect(dialog.locator('.tx-ss-thumbs button')).toHaveCount(n > 1 ? n : 0);
        if (n > 1) {
          await page.keyboard.press('ArrowRight');
          await at((index + 1) % n);
          await page.keyboard.press('ArrowLeft');
          await at(index);
          await dialog.getByRole('button', { name: 'Ảnh sau' }).click();
          await at((index + 1) % n);
          await dialog.getByRole('button', { name: 'Ảnh trước' }).click();
          await at(index);
          // Tab không ra khỏi hộp thoại.
          for (let i = 0; i < 8; i++) await page.keyboard.press('Tab');
          expect(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'))).toBe(true);
        }
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
        await expect(opener).toBeFocused();
        expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');
      });
    }

    test('không có ảnh: ẩn album, không ảnh hỏng', async ({ page }) => {
      await open(page, id, []);
      await expect(page.locator('[data-ref-album]')).toHaveCount(0);
      await expect(page.locator('[data-ref-open]')).toHaveCount(0);
      await expect(page.locator('[aria-label^="Trình chiếu từ ảnh"], [aria-label^="Xem toàn bộ album"]')).toHaveCount(0);
      await expect(page.locator('img[src=""]')).toHaveCount(0);
      await noOverflow(page);
    });
  });
}

const click = async (page: Page, name: string) => { const b = page.locator(`[data-reference-template] button[aria-label="${name}"]`).first(); await b.focus(); await page.keyboard.press('Enter'); };

test('kem-sua: nút trước/sau cuộn dải ảnh và đổi số', async ({ page }) => {
  await open(page, 'kem-sua', photos(3));
  const nav = page.locator('.lx-al-nav');
  await expect(nav.locator('span')).toHaveText('01 / 03');
  await expect(nav.getByRole('button', { name: 'Ảnh trước' })).toBeDisabled();
  await click(page, 'Ảnh sau');
  await expect(nav.locator('span')).toHaveText('02 / 03');
  await click(page, 'Ảnh sau');
  await expect(nav.locator('span')).toHaveText('03 / 03');
  await expect(nav.getByRole('button', { name: 'Ảnh sau' })).toBeDisabled();
  // Cuộn tay cũng đổi số.
  await page.locator('.lx-al-track').evaluate((el) => el.scrollTo({ left: 0 }));
  await expect(nav.locator('span')).toHaveText('01 / 03');
  await open(page, 'kem-sua', photos(1));
  await expect(page.locator('.lx-al-nav')).toHaveCount(0);
});

for (const id of ['huong-cang', 'moc-thu']) test(`${id}: băng chuyền đổi ảnh giữa và số đếm`, async ({ page }) => {
  await open(page, id, photos(5));
  const count = page.locator('p[class*="style_count__"]');
  await expect(count).toHaveText('1 / 5');
  await click(page, 'Ảnh sau');
  await expect(count).toHaveText('2 / 5');
  await expect(page.locator('[data-ref-album] [aria-label="Mở ảnh 2"]')).toHaveCount(1);
  await click(page, 'Ảnh trước');
  await click(page, 'Ảnh trước');
  await expect(count).toHaveText('5 / 5');
  await click(page, 'Chuyển tới ảnh 1');
  await expect(count).toHaveText('1 / 5');
  await open(page, id, photos(1));
  await expect(page.locator('[data-reference-template] button[aria-label="Ảnh sau"]')).toHaveCount(0);
});

test('nhung-do: quạt ảnh có nút, chấm và số đúng tổng', async ({ page }) => {
  await open(page, 'nhung-do', photos(15));
  const nav = page.locator('[class*="style_fanNav__"]');
  await expect(nav.locator('i')).toHaveCount(15);
  await expect(nav.locator('[class*="style_num__"]')).toHaveText('03 / 15');
  await click(page, 'Ảnh sau');
  await expect(nav.locator('[class*="style_num__"]')).toHaveText('04 / 15');
  await expect(nav.locator('i').nth(3)).toHaveClass(/style_on__/);
  await click(page, 'Chuyển tới ảnh 5');
  await expect(nav.locator('[class*="style_num__"]')).toHaveText('05 / 15');
  await open(page, 'nhung-do', photos(1));
  await expect(page.locator('[class*="style_fanNav__"] [class*="style_num__"]')).toHaveText('01 / 01');
  await expect(page.locator('[class*="style_fanNav__"] button:disabled')).toHaveCount(2);
});

test('hy-su-vintage: ảnh nhỏ đổi ảnh lớn và số đếm', async ({ page }) => {
  const gallery = photos(15);
  await open(page, 'hy-su-vintage', gallery);
  const main = page.locator('[class*="style_albumMain__"]');
  await expect(main.locator('small')).toHaveText(/^01\s*\/\s*15$/);
  await click(page, 'Xem ảnh 12');
  await expect(main.locator('small')).toHaveText(/^12\s*\/\s*15$/);
  await expect(main.locator('img')).toHaveAttribute('src', gallery[11]);
  await expect(page.locator('[aria-label="Xem ảnh 12"]')).toHaveAttribute('aria-current', 'true');
  await expect(main).toHaveAttribute('aria-label', 'Mở ảnh 12 trong album');
});

test('vintage-1: nút trước/sau và số đếm', async ({ page }) => {
  await open(page, 'vintage-1', photos(3));
  const count = page.locator('.v1-album-controls span');
  await expect(count).toHaveText(/^01\s*\/\s*03$/);
  await click(page, 'Ảnh tiếp theo');
  await expect(count).toHaveText(/^02\s*\/\s*03$/);
  await click(page, 'Ảnh trước');
  await click(page, 'Ảnh trước');
  await expect(count).toHaveText(/^03\s*\/\s*03$/);
});

for (const id of ['thien-ha', 'tap-chi']) test(`${id}: khung lật tự chạy và chú thích đúng tổng`, async ({ page }) => {
  await open(page, id, photos(3));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  const stage = page.locator('[data-ref-album]');
  await stage.scrollIntoViewIfNeeded();
  await expect(stage.locator('[data-ref-photo="0"]')).toHaveAttribute('data-ref-current', 'true');
  if (id === 'thien-ha') await expect(stage.locator('figcaption').first()).toHaveText(/01 \/ 03/);
  await expect(stage.locator('[data-ref-photo="1"]')).toHaveAttribute('data-ref-current', 'true', { timeout: 8000 });
});

test('trình chiếu tự chạy sau 4,5 giây, dừng được, giảm chuyển động thì đứng yên', async ({ page }) => {
  await open(page, 'do-son', photos(3));
  await page.locator('[data-ref-open="0"]').focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Trình chiếu ảnh cưới' });
  await expect(dialog).not.toHaveClass(/is-playing/);
  await expect(dialog.getByRole('button', { name: 'Chạy trình chiếu' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('[data-ref-open="0"]').focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveClass(/is-playing/);
  await expect(dialog.locator('.tx-ss-bars i')).toHaveCSS('animation-duration', '4.5s');
  await expect(dialog.locator('.tx-ss-count')).toHaveText('02 / 03', { timeout: 8000 });
  await page.keyboard.press(' ');
  await expect(dialog).not.toHaveClass(/is-playing/);
  await dialog.getByRole('button', { name: 'Đóng trình chiếu' }).click();
  await expect(dialog).toHaveCount(0);
});

test('vuốt trong trình chiếu đổi ảnh; bấm ảnh thật bằng chuột cũng mở', async ({ page }) => {
  await open(page, 'sen-hong', photos(4));
  await page.locator('[data-ref-open="2"]').click();
  const dialog = page.getByRole('dialog', { name: 'Trình chiếu ảnh cưới' });
  await expect(dialog.locator('.tx-ss-count')).toHaveText('03 / 04');
  await page.mouse.move(320, 420); await page.mouse.down(); await page.mouse.move(80, 420, { steps: 4 }); await page.mouse.up();
  await expect(dialog.locator('.tx-ss-count')).toHaveText('04 / 04');
});

test('ảnh riêng của mốc chuyện tình hiện ở đúng ô', async ({ page }) => {
  for (const id of ['bien-hen', 'hy-su-vintage', 'hoai-niem', 'hong-phan']) {
    const w = demoWedding(`invio:${id}`);
    w.slug = `story-${id}`; w.effects.opener = 'none'; w.gallery = photos(5); w.cover = COVER;
    w.story = w.story.slice(0, 2).map((s, i) => ({ ...s, photo: i === 1 ? svg(50, 'Chuyen') : '' }));
    await page.route(`**/api/weddings/${w.slug}`, (r) => r.fulfill({ json: w }));
    await page.route(`**/api/public/${w.slug}/**`, (r) => r.fulfill({ json: r.request().url().endsWith('wishes') ? [] : { guest: null } }));
    await page.goto(`/t/${w.slug}`);
    await expect(page.locator(`img[src="${w.story[1].photo}"]`), id).toHaveCount(1);
  }
});

test('trình chiếu nằm gọn trong khung xem thử thiết bị', async ({ page }) => {
  const w = demoWedding('invio:do-son');
  w.slug = 'framed'; w.gallery = photos(3); w.cover = COVER; w.effects.opener = 'none';
  await page.route('**/api/weddings/framed', (r) => r.fulfill({ json: w }));
  await page.route('**/api/public/framed/**', (r) => r.fulfill({ json: r.request().url().endsWith('wishes') ? [] : { guest: null } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/soan/framed');
  const screen = page.locator('.device-screen').first();
  await expect(screen.locator('[data-ref-open="1"]')).toHaveCount(1);
  const before = await screen.boundingBox();
  await screen.locator('[data-ref-open="1"]').evaluate((el: HTMLElement) => el.click());
  const dialog = screen.getByRole('dialog', { name: 'Trình chiếu ảnh cưới' });
  await expect(dialog).toBeVisible();
  await expect.poll(async () => {
    const d = (await dialog.boundingBox())!, s = (await screen.boundingBox())!;
    return Math.abs(d.x - s.x) < 2 && Math.abs(d.y - s.y) < 2 && Math.abs(d.width - s.width) < 2 && Math.abs(d.height - s.height) < 2;
  }).toBe(true);
  expect(await screen.boundingBox()).toEqual(before);
  await dialog.getByRole('button', { name: 'Đóng trình chiếu' }).click();
  await expect(dialog).toHaveCount(0);
});

test('moc-thu clothesline photos are not covered by the flash when motion is reduced', async ({ page }) => {
  await open(page, 'moc-thu', photos(5));
  const display = await page.locator('[class*="style_lineItem__"]').first().evaluate((el) => {
    const flash = el.matches('[class*="style_flashIn__"]') ? el : el.querySelector('[class*="style_flashIn__"]');
    return flash ? getComputedStyle(flash, '::after').display : 'none';
  });
  expect(display).toBe('none');
});
