import { test, expect } from '@playwright/test';

// Ở ≥640px thẻ thiệp có lề dưới: cuộn tới cuối trang, phần cuối (mừng cưới, chữ ký) phải hiện, không bị ẩn lại.
for (const [id, width, height] of [['vom-dat', 768, 1024], ['vom-dat', 1440, 900], ['ngoc-bich', 1440, 900], ['vintage-1', 768, 1024]] as const)
  test(`${id} keeps its last section visible at the end of the page at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(`/mau/invio/${id}?fullscreen=1`);
    await expect(page.locator(`[data-reference-template="${id}"]`)).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);
    await page.keyboard.press('Shift');
    await page.locator('.ref-shell').evaluate(async (shell) => {
      for (let y = 0; y < shell.scrollHeight; y += 500) { shell.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior }); await new Promise((r) => setTimeout(r, 40)); }
      shell.scrollTo({ top: shell.scrollHeight, behavior: 'instant' as ScrollBehavior });
    });
    await page.waitForTimeout(2500);
    const hidden = await page.locator('.ref-shell').evaluate(() => Array.from(document.querySelectorAll('[data-reference-template] [data-fx], [data-reference-template] .tpl-rv'))
      .filter((el) => { const r = el.getBoundingClientRect(); return r.height > 20 && r.top > 0 && r.top < innerHeight * 0.75 && Number(getComputedStyle(el).opacity) < 0.5; }).map((el) => el.className));
    expect(hidden).toEqual([]);
  });
