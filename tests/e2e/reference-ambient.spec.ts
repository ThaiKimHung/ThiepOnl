import { test, expect, type Page } from '@playwright/test';

/*
 * Chuyển động của mẫu nguồn (chunk 8978): data-fx-float / sway / spin / pulse lặp mãi, data-fx-sign vẽ chữ ký khi cuộn tới;
 * cánh hoa rơi trên bìa vintage-1 (chunk 8247).
 */
const open = async (page: Page, id: string) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/mau/invio/${id}?fullscreen=1`);
  await expect(page.locator(`[data-reference-template="${id}"]`)).toBeVisible();
};
const style = (page: Page, kind: string, prop: string) =>
  page.locator(`[data-fx-${kind}]`).first().evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), prop);

for (const [id, kind, prop] of [['anh-dao', 'sway', 'rotate'], ['sen-hong', 'float', 'translate'], ['ngoc-bich', 'spin', 'rotate'], ['dem-sao', 'pulse', 'scale']]) {
  test(`${id} ${kind} keeps moving like the source`, async ({ page }) => {
    await open(page, id);
    await expect.poll(() => style(page, kind, prop)).not.toBe('none');
    const before = await style(page, kind, prop);
    await expect.poll(() => style(page, kind, prop)).not.toBe(before);
  });
}

test('ambient motion stays off with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'sen-hong');
  await page.waitForTimeout(800);
  expect(await style(page, 'float', 'translate')).toBe('none');
});

test('signature is hidden until scrolled to, then draws itself', async ({ page }) => {
  await open(page, 'anh-dao');
  const sign = page.locator('[data-fx-sign]');
  await expect(sign).toHaveCSS('fill-opacity', '0');
  await sign.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior }));
  await expect(sign).toHaveCSS('fill-opacity', '1', { timeout: 10000 });
  await expect(sign).toHaveCSS('stroke-dashoffset', '0px');
});

test('vintage-1 cover draws falling petals', async ({ page }) => {
  await open(page, 'vintage-1');
  const canvas = page.locator('section[class*="style_gate__"] > div:first-child canvas');
  await expect(canvas).toHaveCount(1);
  const frame = () => canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const before = await frame();
  await expect.poll(frame).not.toBe(before);
});
