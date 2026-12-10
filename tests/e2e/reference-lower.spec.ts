import { test, expect } from '@playwright/test';
import { demoWedding } from '../../src/lib/defaults';

// Các lỗi ở nửa dưới thiệp (ngoài phạm vi ảnh scroll-1..3).
test('reference cards end with their own closing section, without an extra footer', async ({ page }) => {
  for (const id of ['thuoc-phim', 'o-liu']) {
    await page.goto(`/mau/invio/${id}?fullscreen=1`);
    await expect(page.locator(`[data-reference-template="${id}"]`)).toBeVisible();
    await expect(page.locator('.card-foot')).toHaveCount(0);
  }
});

test('hong-phan map and calendar links look like buttons', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/mau/invio/hong-phan?fullscreen=1');
  const link = page.locator('[class*="style_evActions__"] a').first();
  await expect(link).toHaveCSS('border-top-width', '1px');
  await expect(link).toHaveCSS('padding-left', '13px');
});

test('thuoc-phim seat buttons choose the number of guests and are sent with the RSVP', async ({ page }) => {
  const w = demoWedding('invio:thuoc-phim'); w.slug = 'seats'; w.effects.opener = 'none'; w.rsvp.askCount = true;
  let submitted: { count?: number; attending?: string } | undefined;
  await page.route('**/api/weddings/seats', r => r.fulfill({ json: w }));
  await page.route('**/api/public/seats/rsvp', r => { submitted = r.request().postDataJSON(); return r.fulfill({ json: { ok: true } }); });
  await page.route('**/api/public/seats/open', r => r.fulfill({ json: { guest: null } }));
  await page.route('**/api/public/seats/wishes', r => r.fulfill({ json: [] }));
  await page.goto('/t/seats');
  const seats = page.locator('.lx-seats'), form = page.locator('form:has(.lx-seats), form:has(.lx-choice)').first();
  await expect(seats.locator('[aria-checked="true"]')).toHaveText(['1']);
  await seats.getByRole('radio', { name: '3' }).click();
  await expect(seats.locator('[aria-checked="true"]')).toHaveText(['3']);
  await form.locator('input[name=name]').fill('Khách Ánh');
  await form.getByRole('radio', { name: 'Tiếc quá, bận rồi' }).click();
  await expect(seats).toHaveCount(0);
  await form.getByRole('radio', { name: 'Tôi sẽ đến' }).click();
  await expect(seats.locator('[aria-checked="true"]')).toHaveText(['3']);
  await form.locator('button[type=submit]').click();
  await expect.poll(() => submitted?.count).toBe(3);
  expect(submitted?.attending).toBe('yes');
});

test('thuoc-phim hides seat buttons when the guest count is not asked', async ({ page }) => {
  const w = demoWedding('invio:thuoc-phim'); w.slug = 'noseats'; w.effects.opener = 'none'; w.rsvp.askCount = false;
  await page.route('**/api/weddings/noseats', r => r.fulfill({ json: w }));
  await page.route('**/api/public/noseats/**', r => r.fulfill({ json: r.request().url().endsWith('wishes') ? [] : { guest: null } }));
  await page.goto('/t/noseats');
  await expect(page.locator('.lx-choice').first()).toBeAttached();
  await expect(page.locator('.lx-seats')).toHaveCount(0);
});

const twoWordNames = async (page: import('@playwright/test').Page, id: string) => {
  const w = demoWedding(`invio:${id}`); w.slug = `names-${id}`; w.effects.opener = 'none'; w.groom.name = 'Quốc Khánh'; w.bride.name = 'Bảo Ngọc';
  await page.route(`**/api/weddings/${w.slug}`, r => r.fulfill({ json: w }));
  await page.route(`**/api/public/${w.slug}/**`, r => r.fulfill({ json: r.request().url().endsWith('wishes') ? [] : { guest: null } }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/t/${w.slug}`);
  await expect(page.locator(`[data-reference-template="${id}"]`)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
};

for (const id of ['vom-dat', 'o-liu']) test(`${id} cover keeps two-word names on one line, clear of the artwork`, async ({ page }) => {
  await twoWordNames(page, id);
  const bride = page.locator('h1 [data-edit="bride.shortName"]').first();
  await expect.poll(() => bride.evaluate((el) => {
    const h1 = el.closest('h1')!, box = el.getBoundingClientRect();
    const art = (document.querySelector('[class*="style_photo__DRlwn"], [class*="style_envBtn__"]') as HTMLElement).getBoundingClientRect();
    return { inside: h1.getBoundingClientRect().right <= innerWidth, clear: box.top + box.height * 0.75 <= art.top, oneLine: box.height < parseFloat(getComputedStyle(h1).fontSize) * 1.8 };
  })).toEqual({ inside: true, clear: true, oneLine: true });
});

test('long signatures fit inside their frame', async ({ page }) => {
  for (const id of ['hy-do', 'vom-dat', 'giay-xua']) {
    await twoWordNames(page, id);
    const text = page.locator('.tx-sign-text');
    await expect.poll(() => text.evaluate((t: SVGTextElement) => t.getComputedTextLength() <= t.ownerSVGElement!.viewBox.baseVal.width)).toBe(true);
  }
});

test('hong-phan cover is shown when the opening screen is turned off', async ({ page }) => {
  await twoWordNames(page, 'hong-phan');
  await expect(page.locator('section[class*="style_cover__3grUT"]')).toHaveClass(/style_play__/);
});

test('a link without a guest name still reads naturally', async ({ page }) => {
  await twoWordNames(page, 'hy-do');
  await expect(page.locator('.guest-view')).toContainText('Kính mời: Quý khách');
});

test('parents typed with their title are not doubled', async ({ page }) => {
  for (const id of ['hoang-gia', 'vintage-1', 'hy-do']) {
    const w = demoWedding(`invio:${id}`); w.slug = `parents-${id}`; w.effects.opener = 'none';
    w.groom.father = 'Ông Đặng Hữu Tài'; w.groom.mother = 'Bà Tô Thị Quyên';
    await page.route(`**/api/weddings/${w.slug}`, r => r.fulfill({ json: w }));
    await page.route(`**/api/public/${w.slug}/**`, r => r.fulfill({ json: r.request().url().endsWith('wishes') ? [] : { guest: null } }));
    await page.goto(`/t/${w.slug}`);
    const card = page.locator('.guest-view');
    await expect(card).toContainText(/ông\s*:?\s*Đặng Hữu Tài/i);
    await expect(card).not.toContainText(/(ông\s*:?\s*ông|bà\s*:?\s*bà)\s/i);
  }
});

test('thien-ha cover photo fills the cover when the opening screen is turned off', async ({ page }) => {
  await twoWordNames(page, 'thien-ha');
  await expect.poll(() => page.locator('[class*="style_heroPhoto__"]').evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThan(300);
});
