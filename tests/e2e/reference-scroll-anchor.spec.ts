import { test, expect } from '@playwright/test';

test('moc thu reveals the carousel only after one fifth enters the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/mau/invio/moc-thu?fullscreen=1');
  const gate = page.locator('[data-reference-gate]');
  await gate.locator('button,[role=button]').first().click({ force: true });
  await expect(gate).toHaveCount(0);
  await page.keyboard.press('Shift');
  const carousel = page.locator('.style_carRv__TluVP');
  const position = async (fraction: number) => carousel.evaluate((element, value) => {
    const shell = element.closest('.ref-shell') as HTMLElement;
    const rect = element.getBoundingClientRect();
    shell.scrollTo({ top: shell.scrollTop + rect.top - (innerHeight - rect.height * value), behavior: 'instant' as ScrollBehavior });
  }, fraction);
  await position(.1);
  await page.waitForTimeout(300);
  await expect(carousel).not.toHaveClass(/style_on__MJVfY/);
  await position(.25);
  await expect(carousel).toHaveClass(/style_on__MJVfY/);
});
