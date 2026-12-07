import { test, expect } from '@playwright/test';

test('persistent vintage envelope permits scrolling before opening and never schedules automatic scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/mau/invio/vintage-1?fullscreen=1');
  const shell = page.locator('.ref-shell');
  const gate = page.locator('[data-reference-gate]');
  await expect(gate).toBeVisible();
  await gate.click({ position: { x: 30, y: 100 }, force: true });
  await expect(gate).toHaveCount(1); // Nguồn chỉ mở khi bấm phong bì, không mở khi bấm nền.
  await page.keyboard.press('Shift');
  await page.mouse.move(720, 400); await page.mouse.wheel(0, 200);
  await expect.poll(() => shell.evaluate(el => el.scrollTop)).toBeGreaterThan(150);
  await shell.evaluate(el => el.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }));
  const envelope = gate.locator('button').first();
  await envelope.focus();
  expect(await envelope.evaluate(el => el.tabIndex)).toBe(0);
  await page.keyboard.press('Enter');
  await expect(gate).toHaveCount(0);
  const top = await shell.evaluate(el => el.scrollTop);
  await page.waitForTimeout(3000);
  expect(await shell.evaluate(el => el.scrollTop)).toBe(top);
  await expect(page.getByRole('status').filter({ hasText: 'Đang tự cuộn' })).toHaveCount(0);
});

test('reduced motion opens the moc-thu gate right after the click without waiting for the gate timeline', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/mau/invio/moc-thu?fullscreen=1');
  const gate = page.locator('[data-reference-gate]');
  await expect(page.locator('[data-gate-stage]')).toHaveAttribute('data-gate-stage', 'closed');
  await gate.locator('button,[role=button]').first().click({ force: true });
  // Timeline thật chạy hơn một giây; ở chế độ giảm chuyển động màn mở phải gỡ ngay.
  await expect(gate).toHaveCount(0, { timeout: 500 });
  await expect(page.locator('[data-gate-stage]')).toHaveAttribute('data-gate-stage', 'open');
  await expect(page.locator('.card-shell')).toHaveClass(/\bopened\b/);
  await expect(page.locator('.card-shell')).not.toHaveClass(/scroll-locked/);
});

test('moc-thu gate locks its open buttons while leaving, then opens', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/mau/invio/moc-thu?fullscreen=1');
  const stage = page.locator('[data-gate-stage]');
  const buttons = page.locator('[data-reference-gate] button.lx-art, [data-reference-gate] button.lx-open');
  await expect(buttons.first()).toBeEnabled();
  await buttons.first().click({ force: true });
  await expect(stage).toHaveAttribute('data-gate-stage', 'leaving');
  for (const b of await buttons.all()) await expect(b).toBeDisabled();
  await expect(stage).toHaveAttribute('data-gate-stage', 'open', { timeout: 10_000 });
});
