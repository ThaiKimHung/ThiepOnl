import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildFingerprint, assessEvidence, timerAcceptance, assessRotationEvidence, rotationTestNames, isLocalRotationRun } from '../../scripts/lib/parity-evidence.mjs';

test('build fingerprint changes when image or font bytes change', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parity-build-'));
  try {
    fs.mkdirSync(path.join(dir, 'assets'));
    fs.writeFileSync(path.join(dir, 'index.html'), 'index');
    fs.writeFileSync(path.join(dir, 'assets/a.js'), 'script');
    fs.writeFileSync(path.join(dir, 'assets/b.css'), 'style');
    const first = buildFingerprint(dir);
    fs.writeFileSync(path.join(dir, 'other.png'), 'image');
    expect(buildFingerprint(dir)).not.toBe(first);
    const imageBuild = buildFingerprint(dir);
    fs.writeFileSync(path.join(dir, 'other.png'), 'changed image');
    expect(buildFingerprint(dir)).not.toBe(imageBuild);
    fs.writeFileSync(path.join(dir, 'font.woff2'), 'font');
    const fontBuild = buildFingerprint(dir);
    fs.writeFileSync(path.join(dir, 'font.woff2'), 'changed font');
    expect(buildFingerprint(dir)).not.toBe(fontBuild);
    fs.rmSync(path.join(dir, 'other.png'));
    fs.rmSync(path.join(dir, 'font.woff2'));
    fs.writeFileSync(path.join(dir, 'assets/b.css'), 'changed');
    expect(buildFingerprint(dir)).not.toBe(first);
    fs.writeFileSync(path.join(dir, 'assets/b.css'), 'style');
    fs.renameSync(path.join(dir, 'assets/a.js'), path.join(dir, 'assets/c.js'));
    expect(buildFingerprint(dir)).not.toBe(first);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('only current visual evidence and its matching review are accepted', () => {
  const source = { baselineSha256: 'baseline-new' };
  const result = { baselineSha256: 'baseline-new', buildFingerprint: 'build-new', localSha256: 'local-new', passed: true };
  const previous = { visual: 'đạt', baselineSha256: 'baseline-new', buildFingerprint: 'build-new', review: 'đã duyệt', reviewer: 'Lan', localSha256: 'local-new' };
  expect(assessEvidence(source, result, previous, 'build-new')).toEqual({ visual: 'đạt', review: 'đã duyệt' });
  expect(assessEvidence(source, { ...result, baselineSha256: 'old' }, previous, 'build-new')).toEqual({ visual: 'chưa chạy', review: 'chờ duyệt' });
  expect(assessEvidence(source, { ...result, buildFingerprint: 'old' }, previous, 'build-new')).toEqual({ visual: 'chưa chạy', review: 'chờ duyệt' });
  expect(assessEvidence(source, result, { ...previous, reviewer: '' }, 'build-new')).toEqual({ visual: 'đạt', review: 'chờ duyệt' });
  expect(assessEvidence(source, result, { ...previous, localSha256: 'old' }, 'build-new')).toEqual({ visual: 'đạt', review: 'chờ duyệt' });
  expect(assessEvidence(source, result, { ...previous, visual: 'chưa chạy' }, 'build-new')).toEqual({ visual: 'đạt', review: 'chờ duyệt' });
  expect(assessEvidence(source, result, { ...previous, baselineSha256: 'old' }, 'build-new')).toEqual({ visual: 'đạt', review: 'chờ duyệt' });
  expect(assessEvidence(source, result, { ...previous, buildFingerprint: 'old' }, 'build-new')).toEqual({ visual: 'đạt', review: 'chờ duyệt' });
  expect(assessEvidence(source, result, previous, null)).toEqual({ visual: 'chưa chạy', review: 'chờ duyệt' });
  expect(assessEvidence(source, { ...result, passed: false }, previous, 'build-new')).toEqual({ visual: 'không đạt', review: 'chờ duyệt' });
});

test('timer rows never count as pixel passes and still require matching image review', () => {
  const source = { id: 'nhung-hy', viewport: { width: 1440, height: 900 }, state: 'scroll-1', baselineSha256: 'source' };
  const result = { baselineSha256: 'source', buildFingerprint: 'build', localSha256: 'image', passed: true, integrityPassed: true };
  expect(assessEvidence(source, result, null, 'build')).toEqual({ visual: 'nguồn bất định do bộ hẹn giờ', review: 'chờ duyệt' });
  expect(assessEvidence(source, { ...result, passed: false }, null, 'build').visual).toBe('nguồn bất định do bộ hẹn giờ');
  const review = { ...result, visual: 'nguồn bất định do bộ hẹn giờ', review: 'đã duyệt', reviewer: 'Lan' };
  expect(assessEvidence(source, result, review, 'build').review).toBe('đã duyệt');
  expect(assessEvidence(source, result, { ...review, localSha256: 'old' }, 'build').review).toBe('chờ duyệt');
  expect(assessEvidence(source, { ...result, integrityPassed: false }, review, 'build').visual).toBe('chưa chạy');
  expect(assessEvidence(source, result, review, 'other-build').visual).toBe('chưa chạy');
});

test('timer exceptions cover exactly nine archived rows without exempting other states', () => {
  const source = JSON.parse(fs.readFileSync('tests/visual/baselines/source-manifest.json', 'utf8'));
  expect(source.filter(timerAcceptance).map((r: any) => `${r.id}@${r.viewport.width}@${r.state}`).sort()).toEqual([
    'nhung-hy@1440@scroll-1', 'nhung-hy@1440@scroll-3', 'nhung-hy@390@scroll-1', 'nhung-hy@390@scroll-3',
    'nhung-hy@768@scroll-1', 'nhung-hy@768@scroll-3', 'o-liu@1440@scroll-3', 'o-liu@390@scroll-3', 'o-liu@768@scroll-3',
  ]);
  expect(timerAcceptance({ id: 'nhung-hy', state: 'scroll-1', viewport: { width: 360, height: 800 } })).toBeNull();
});

test('rotation evidence rejects incomplete, stale, failed, skipped or remote test runs', () => {
  const report = { buildFingerprint: 'build', specSha256: 'spec', localBuild: true, status: 'passed',
    tests: rotationTestNames.map((title: string) => ({ title, status: 'passed', project: 'chromium' })), checkedAt: '2026-12-03T00:00:00Z' };
  expect(assessRotationEvidence(report, 'build', 'spec')).toBe('đạt');
  for (const invalid of [null, { ...report, buildFingerprint: 'old' }, { ...report, specSha256: 'old' },
    { ...report, localBuild: false }, { ...report, status: 'failed' }, { ...report, tests: report.tests.slice(1) },
    { ...report, tests: report.tests.map((t: any, i: number) => i ? t : { ...t, status: 'skipped' }) },
    { ...report, tests: report.tests.map((t: any) => ({ ...t, project: 'webkit' })) },
    { ...report, tests: [...report.tests, { title: 'new_case', project: 'chromium', status: 'skipped' }] },
  ]) expect(assessRotationEvidence(invalid, 'build', 'spec')).toBe('chờ kiểm chứng');
  expect(assessRotationEvidence(report, null, 'spec')).toBe('chờ kiểm chứng');
});

test('rotation reporter rejects effective remote servers and reused or custom test servers', () => {
  const baseURL = `http://127.0.0.1:${process.env.TEST_PORT || '43981'}`;
  const config = { configFile: path.resolve('playwright.config.ts'),
    projects: [{ name: 'chromium', use: { baseURL } }],
    webServer: { command: 'node scripts/test-server.mjs', url: `${baseURL}/api/auth`, reuseExistingServer: false } };
  expect(isLocalRotationRun(config)).toBe(true);
  expect(isLocalRotationRun({ ...config, projects: [{ name: 'chromium', use: { baseURL: 'https://example.com' } }] })).toBe(false);
  expect(isLocalRotationRun({ ...config, webServer: null })).toBe(false);
  expect(isLocalRotationRun({ ...config, webServer: { ...config.webServer, reuseExistingServer: true } })).toBe(false);
  expect(isLocalRotationRun({ ...config, webServer: { ...config.webServer, command: 'node stale-server.mjs' } })).toBe(false);
  expect(isLocalRotationRun({ ...config, configFile: '/tmp/other.config.ts' })).toBe(false);
});
