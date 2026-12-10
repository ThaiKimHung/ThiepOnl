import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { buildFingerprint, timerAcceptance } from '../../scripts/lib/parity-evidence.mjs';

/**
 * So sánh 41 mẫu với baseline chụp độc lập từ kho nguồn (scripts/capture-reference-baselines.mjs):
 * bìa đóng, sau khi mở (màn mở hoặc nút mở trong bìa) và sau khi cuộn 1–3 màn hình. Thao tác
 * tái hiện đúng cột `action` của manifest. Lọc trạng thái: PARITY_STATES=closed,open,scroll-1. Ngưỡng theo đặc tả: threshold 0,2 và
 * sai khác ≤ 1% pixel. Không che vùng nào. Dòng có ảnh tự đổi vẫn được so sánh/lưu ảnh;
 * kết quả pixel chỉ tham khảo, cần E2E hành vi và duyệt mắt riêng trong check-release.
 * Kết quả từng dòng ghi vào test-results/template-parity để check-release tổng hợp.
 */
type Row = { id: string; viewport: { width: number; height: number }; state: string; baseline: string; baselineSha256: string; error?: string; action?: string };
const wanted = (process.env.PARITY_STATES || '').split(',').filter(Boolean);
const manifestPath = path.resolve('tests/visual/baselines/source-manifest.json');
const rows: Row[] = JSON.parse(fs.readFileSync(manifestPath, 'utf8')).filter((r: Row) => !r.error);
const selected = rows.filter(r => !wanted.length || wanted.includes(r.state || 'closed'));
const groups = new Map<string, Row[]>();
for (const row of selected) { const key = `${row.id} ${row.viewport.width}x${row.viewport.height}`; groups.set(key, [...(groups.get(key) || []), row]); }
const resultDir = path.resolve('test-results/template-parity');
const MAX_RATIO = 0.01;
// Once per worker: verify again after each capture so changed assets invalidate it.
const fingerprint = buildFingerprint(path.resolve('dist'));

const rank = (state: string) => state === 'closed' ? 0 : state === 'open' ? 1 : 1 + Number(state.match(/^scroll-(\d+)$/)?.[1] || 0);
for (const [label, group] of groups) {
  test(`template parity ${label}`, async ({ page }) => {
    test.setTimeout(120000);
    const row = group[0];
    const files = new Map(group.map(r => [r.state, path.join(resultDir, `${r.id}-${r.viewport.width}x${r.viewport.height}-${r.state}.json`)]));
    for (const file of files.values()) fs.rmSync(file, { force: true });
    expect(fingerprint, 'cần bản build dist để ghi bằng chứng visual').toBeTruthy();
    await page.setViewportSize(row.viewport);
    const external: string[] = [];
    await page.route('**/*', route => {
      const url = route.request().url();
      if (url.startsWith('data:') || url.startsWith('blob:') || new URL(url).hostname === '127.0.0.1') return route.continue();
      external.push(url); return route.abort();
    });
    await page.addInitScript(() => { let seed = 1234567; Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }; });
    // Đồng hồ hệ thống của trang = lúc chụp baseline nguồn (ngày viết thư, đếm ngược); thời gian vẫn chạy bình thường.
    if ((row as Row & { capturedAt?: string }).capturedAt) await page.clock.setSystemTime(new Date((row as Row & { capturedAt?: string }).capturedAt!));
    await page.goto(`/mau/invio/${row.id}?fullscreen=1`, { waitUntil: 'load' });
    await expect(page.locator(`[data-reference-template="${row.id}"]`)).toBeVisible();
    // Chromium scroll anchoring: sau scrollTo, khi hoạt ảnh hiện dần (data-fx, WAAPI translateY) của phần tử neo vừa bắt đầu và có một lần
    // layout, scrollTop bị lệch vài px (đo trên hy-su-vintage 390x844: 844→841 ở ~5% lần chạy, 768x1024: 1024→1021 ở ~4%; tắt overflow-anchor: 0/150).
    // Chỉ loại phần tử data-fx khỏi vai trò mốc neo. Không tắt neo cho cả trang: baseline nguồn có neo cuộn thật (moc-thu 768x1024 scroll-1: 1024→1010).
    await page.addStyleTag({ content: '.ref-shell [data-fx] { overflow-anchor: none !important }' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    await page.evaluate(async()=>{const visible=Array.from(document.images).filter(img=>{const r=img.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth;});await Promise.all(visible.map(img=>img.decode()));});
    await page.waitForTimeout(3500);
    const errors: string[] = [];
    const capture = async (state: string) => {
      // Capture preceding states too: disabling animations can affect the following state.
      // Ngay trước khi chụp: ảnh trong khung nhìn đã giải mã và đã qua hai khung vẽ (dưới tải song song ảnh lớn có thể vẽ trễ).
      await page.evaluate(async () => {
        const vis = Array.from(document.images).filter(i => { const r = i.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight; });
        await Promise.all(vis.map(i => i.decode().catch(() => {})));
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      });
      // Khi nhiều trang Chromium chạy song song, lớp ảnh có filter nằm trong hoạt ảnh lồng nhau (vd hy-su-vintage) có thể
      // giữ bản raster cũ (ảnh trống) suốt phiên; trang chạy một mình luôn vẽ đúng. Buộc raster lại rồi trả style như cũ.
      await page.evaluate(async () => {
        const imgs = Array.from(document.images).filter(i => { const r = i.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; });
        const prev = imgs.map(i => i.style.transform);
        imgs.forEach(i => { i.style.transform = 'translateZ(0)'; });
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        imgs.forEach((i, k) => { i.style.transform = prev[k]; });
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      });
      const png = await page.screenshot({ animations: 'disabled' });
      const current = group.find(r => r.state === state);
      if (!current) return;
      const filename = `${current.id}-${current.viewport.width}x${current.viewport.height}-${state}.png`;
      const imagePath = path.join(resultDir, 'images', filename);
      fs.mkdirSync(path.dirname(imagePath), { recursive: true });
      fs.writeFileSync(imagePath, png);
      const localSha256 = crypto.createHash('sha256').update(png).digest('hex');
      let passed = true, message = '', ratio: number | null = null;
      try { expect(png).toMatchSnapshot(current.baseline.split('/'), { threshold: 0.2, maxDiffPixelRatio: MAX_RATIO }); }
      catch (error) {
        passed = false; message = String((error as Error).message || error).replace(/\u001b\[[0-9;]*m/g, '');
        const match = message.match(/ratio ([0-9.]+) of all image pixels/); ratio = match ? Number(match[1]) : null;
      }
      const buildUnchanged = fingerprint === buildFingerprint(path.resolve('dist'));
      const integrityPassed = external.length === 0 && buildUnchanged;
      const valid = passed && integrityPassed;
      const timer = timerAcceptance(current);
      fs.mkdirSync(resultDir, { recursive: true });
      fs.writeFileSync(files.get(state)!, JSON.stringify({
        id: current.id, viewport: current.viewport, state, baseline: current.baseline, baselineSha256: current.baselineSha256,
        buildFingerprint: buildUnchanged ? fingerprint : null, localImage: path.relative(process.cwd(), imagePath), localSha256,
        passed: valid, integrityPassed, acceptanceMode: timer?.mode || 'pixel', acceptanceNote: timer?.reason,
        diffRatio: ratio, maxRatio: MAX_RATIO, external: [...external], e2e: 'chờ kiểm chứng',
        error: message ? message.split('\n').slice(0, 3).join(' ') : undefined, checkedAt: new Date().toISOString(),
      }, null, 2));
      if (timer) test.info().annotations.push({ type: 'timer-review', description: `${state}: ${timer.reason} — nghiệm thu bằng E2E hành vi và duyệt bằng mắt` });
      if (!integrityPassed || (!timer && !passed)) errors.push(`${state}: ${message || (!buildUnchanged ? 'build thay đổi' : 'tài nguyên ngoài')}`);
    };
    const max = Math.max(...group.map(r => rank(r.state)));
    await capture('closed');
    if (max >= 1) {
      const action = rows.find(r => r.id === row.id && r.viewport.width === row.viewport.width && r.viewport.height === row.viewport.height && r.state !== 'closed' && /open|click/.test(r.action || ''))?.action || '';
      if (/open|click/.test(action)) {
        const gate = page.locator('[data-reference-gate]').first();
        if (await gate.count()) {
          const target = gate.locator('button, [role=button]').first();
          if (await target.count()) await target.click({ force: true }); else await gate.click({ force: true });
          await gate.waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
          await page.waitForTimeout(300); await page.keyboard.press('Shift'); await page.waitForTimeout(1500);
        } else {
          await page.locator('[data-opener]').first().click({ force: true });
          await page.waitForTimeout(300); await page.keyboard.press('Shift'); await page.waitForTimeout(4200);
        }
        await page.evaluate(() => document.fonts.ready);
      }
      if (rows.some(r => r.id === row.id && r.viewport.width === row.viewport.width && r.viewport.height === row.viewport.height && r.state === 'open')) await capture('open');
      // Như capture-reference-baselines.mjs: luôn bấm Shift trước khi cuộn (huỷ tự cuộn; tương tác đầu → nhạc phát).
      await page.keyboard.press('Shift');
      for (let step = 1; step <= max - 1; step++) {
        // Ảnh cuộn được chụp ở phiên khác ảnh đóng: đồng hồ theo đúng lúc chụp trạng thái này (đếm ngược).
        const at = rows.find(r => r.id === row.id && r.viewport.width === row.viewport.width && r.viewport.height === row.viewport.height && r.state === `scroll-${step}`) as (Row & { capturedAt?: string }) | undefined;
        if (at?.capturedAt) await page.clock.setSystemTime(new Date(Date.parse(at.capturedAt) - 1800));
        await page.evaluate(n => { const el = document.querySelector('.ref-shell') as HTMLElement; el.scrollTo({ top: n * window.innerHeight, behavior: 'instant' as ScrollBehavior }); }, step);
        await page.waitForTimeout(1800);
        await capture(`scroll-${step}`);
      }
    }
    expect(errors, `${label}: kết quả từng trạng thái`).toEqual([]);
  });
}
