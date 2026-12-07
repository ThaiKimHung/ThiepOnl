import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { buildFingerprint } from '../../scripts/lib/parity-evidence.mjs';
import { installMotionClock, motionDriver, pixelRatio, LOCAL_GATE, LOCAL_OPENER, PHASES } from '../../scripts/lib/motion-clock.mjs';

/**
 * Hoạt ảnh mở thiệp (đầu / giữa / cuối) so với baseline chụp độc lập từ kho nguồn
 * (scripts/capture-template-motion-baselines.mjs). Hai phía dùng chung bộ điều khiển thời gian
 * scripts/lib/motion-clock.mjs. Threshold 0,2, sai khác ≤ 1% pixel, không che vùng nào.
 * Kết quả từng dòng ở test-results/template-motion-parity; check-release tổng hợp (results-manifest.json).
 */
type Row = { id: string; size: { width: number; height: number }; phase: string; tMs: number; baseline: string; baselineSha256: string;
  opening: string; shift: boolean; leaveMs: number | null; sourceDetachMs: number | null; clockTime: string };
const baselineDir = path.resolve('tests/visual/template-motion-baselines');
const source: { rows: Row[]; errors: unknown[] } = JSON.parse(fs.readFileSync(path.join(baselineDir, 'source-manifest.json'), 'utf8'));
const resultDir = path.resolve('test-results/template-motion-parity');
const MAX_RATIO = 0.01;
const sha = (value: Buffer) => crypto.createHash('sha256').update(value).digest('hex');
const groups = new Map<string, Row[]>();
for (const row of source.rows) { const key = `${row.id} ${row.size.width}x${row.size.height}`; groups.set(key, [...(groups.get(key) || []), row]); }

test('template motion baselines cover every source opening interaction', () => {
  // Mẫu có thao tác mở = mẫu có baseline nguồn "open" bằng cú bấm trong bộ ảnh tĩnh.
  const stills: { id: string; state: string; action?: string }[] = JSON.parse(fs.readFileSync('tests/visual/baselines/source-manifest.json', 'utf8'));
  const openable = new Set(stills.filter(r => r.state === 'open' && /click/.test(r.action || '')).map(r => r.id));
  expect(source.errors).toEqual([]);
  for (const id of openable) expect(source.rows.filter(r => r.id === id && r.size.width === 390).map(r => r.phase).sort(), id).toEqual([...PHASES].sort());
});

for (const [label, rows] of groups) {
  test(`template motion ${label}`, async ({ page }, info) => {
    test.setTimeout(150000);
    const [first] = rows;
    const resultFile = (row: Row) => path.join(resultDir, row.baseline.replace(/\.png$/, '.json'));
    for (const row of rows) fs.rmSync(resultFile(row), { force: true });
    const fingerprint = buildFingerprint(path.resolve('dist'));
    expect(fingerprint, 'cần bản build dist để ghi bằng chứng').toBeTruthy();
    for (const row of rows) expect(sha(fs.readFileSync(path.join(baselineDir, row.baseline))), row.baseline).toBe(row.baselineSha256);
    await page.setViewportSize(first.size);
    const external: string[] = [];
    await page.route('**/*', route => {
      const url = route.request().url();
      if (url.startsWith('data:') || url.startsWith('blob:') || new URL(url).hostname === '127.0.0.1') return route.continue();
      external.push(url); return route.abort();
    });
    await installMotionClock(page, Date.parse(first.clockTime));
    await page.goto(`/mau/invio/${first.id}?fullscreen=1`, { waitUntil: 'load' });
    await expect(page.locator(`[data-reference-template="${first.id}"]`)).toBeVisible();
    const driver = motionDriver(page);
    await driver.settle();
    await driver.click(LOCAL_GATE, LOCAL_OPENER);
    let localDetachMs: number | null = null;
    const watch = async (since: number) => { if (first.opening === 'gate' && localDetachMs === null && await page.locator(LOCAL_GATE).count() === 0) localDetachMs = since; };
    const failures: string[] = [];
    for (const row of [...rows].sort((a, b) => a.tMs - b.tMs)) {
      await driver.runTo(row.tMs, { shift: row.shift, onStep: watch });
      const png: Buffer = await driver.capture();
      const actual = path.join(resultDir, row.baseline);
      fs.mkdirSync(path.dirname(actual), { recursive: true });
      fs.writeFileSync(actual, png);
      const diffRatio = pixelRatio(png, fs.readFileSync(path.join(baselineDir, row.baseline)), row.size);
      let passed = true, message = '';
      try { expect(png).toMatchSnapshot(row.baseline.split('/'), { threshold: 0.2, maxDiffPixelRatio: MAX_RATIO }); }
      catch (error) { passed = false; message = String((error as Error).message || error).replace(/\u001b\[[0-9;]*m/g, '').split('\n').slice(0, 3).join(' '); }
      const buildFingerprintAfter = buildFingerprint(path.resolve('dist'));
      passed = passed && external.length === 0 && buildFingerprintAfter === fingerprint;
      fs.writeFileSync(resultFile(row), JSON.stringify({
        id: row.id, size: row.size, phase: row.phase, time: row.tMs, opening: row.opening, baseline: row.baseline, baselineSha256: row.baselineSha256,
        buildFingerprint: fingerprint, buildFingerprintAfter, localImage: path.relative(process.cwd(), actual), localSha256: sha(png),
        passed, diffRatio, maxRatio: MAX_RATIO, leaveMs: row.leaveMs, sourceDetachMs: row.sourceDetachMs, localDetachMs,
        external: [...external], error: message || undefined, checkedAt: new Date().toISOString(), artifacts: info.outputDir,
      }, null, 2));
      if (!passed) failures.push(`${row.phase}@${row.tMs}ms: ${(diffRatio * 100).toFixed(2)}%`);
    }
    expect(buildFingerprint(path.resolve('dist'))).toBe(fingerprint);
    expect(failures, `${label}: sai khác so với nguồn`).toEqual([]);
  });
}
