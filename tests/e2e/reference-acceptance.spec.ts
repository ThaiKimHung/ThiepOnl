import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { demoWedding } from '../../src/lib/defaults';

type Row = { id: string; viewport: { width: number; height: number }; state: string; error?: string };
const rows: Row[] = JSON.parse(fs.readFileSync('tests/visual/baselines/source-manifest.json', 'utf8')).filter((r: Row) => !r.error);
const groups = new Map<string, Row[]>();
for (const row of rows) {
  const key = `${row.id} ${row.viewport.width}x${row.viewport.height}`;
  groups.set(key, [...(groups.get(key) || []), row]);
}
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGM4oWEDAALoAS2IQFllAAAAAElFTkSuQmCC';

async function open(page: Page) {
  const gate = page.locator('[data-reference-gate]').first();
  if (await gate.count()) {
    const button = gate.locator('button, [role=button]').first();
    await (await button.count() ? button : gate).click({ force: true });
    await expect(gate).toHaveCount(0, { timeout: 12000 });
  } else {
    const opener = page.locator('[data-opener]').first();
    if (await opener.count()) {
      await opener.click({ force: true });
      await expect(opener).toHaveCount(0, { timeout: 12000 });
    }
  }
  await page.keyboard.press('Shift');
}

for (const [label, group] of groups) {
  test(`reference acceptance ${label}`, async ({ page, context, request, baseURL }) => {
    test.setTimeout(45000);
    const { id, viewport } = group[0];
    await page.setViewportSize(viewport);
    const external: string[] = [], errors: string[] = [], failed: string[] = [];
    const origin = new URL(baseURL!).origin;
    await context.route('**/*', route => {
      const url = route.request().url();
      if (/^(data|blob):/.test(url) || new URL(url).origin === origin) return route.continue();
      external.push(url); return route.abort();
    });
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => { if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`); });
    await page.goto(`/mau/invio/${id}?fullscreen=1`);
    await expect(page.locator(`[data-reference-template="${id}"]`)).toBeVisible();
    await expect(page.locator('.ref-shell')).toBeVisible();
    if (group.some(r => r.state !== 'closed')) await open(page);
    for (const state of group.map(r => r.state).filter(s => s.startsWith('scroll-')).sort()) {
      const step = Number(state.slice(7));
      const expected = await page.locator('.ref-shell').evaluate((el, step) => {
        const target = Math.min(step * innerHeight, el.scrollHeight - el.clientHeight);
        el.scrollTo({ top: target, behavior: 'instant' as ScrollBehavior }); return target;
      }, step);
      await expect.poll(() => page.locator('.ref-shell').evaluate(el => el.scrollTop)).toBeCloseTo(expected, 0);
    }
    // Thiệp thật dùng dữ liệu/ảnh do người dùng lưu qua API, sau đó tải lại từ server.
    const uploaded = await request.post('/api/upload?ext=png', { headers: { 'content-type': 'image/png' }, data: Buffer.from(PNG, 'base64') });
    expect(uploaded.ok()).toBeTruthy();
    const photo = (await uploaded.json()).url as string;
    const wedding = demoWedding(`invio:${id}`);
    wedding.slug = `accept-${id}-${viewport.width}-${Date.now()}`;
    wedding.music.enabled = false; wedding.effects.opener = '';
    wedding.groom.name = 'Phúc Khang'; wedding.groom.fullName = 'Nguyễn Phúc Khang'; wedding.groom.photo = photo;
    wedding.bride.name = 'Bảo Châu'; wedding.bride.fullName = 'Trần Bảo Châu'; wedding.bride.photo = photo;
    wedding.cover = photo; wedding.gallery = Array(8).fill(photo);
    expect((await request.post('/api/weddings', { data: wedding })).ok()).toBeTruthy();
    await page.goto(`/t/${wedding.slug}`);
    const card = page.locator(`[data-reference-template="${id}"]`);
    await expect(card).toBeVisible();
    await open(page);
    await expect(card).toContainText('Phúc Khang'); await expect(card).toContainText('Bảo Châu');
    const photos = await card.locator('[data-edit-photo] img, img[data-edit-photo]').evaluateAll(els => els.map(e => e.getAttribute('src')));
    expect(photos.length).toBeGreaterThan(0);
    for (const src of photos) expect(src, `${id}: ảnh thiệp phải lấy từ ảnh đã tải lên`).toBe(photo);
    expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'thiệp không tràn ngang').toBe(true);
    expect(external).toEqual([]); expect(errors).toEqual([]); expect(failed).toEqual([]);
  });
}
