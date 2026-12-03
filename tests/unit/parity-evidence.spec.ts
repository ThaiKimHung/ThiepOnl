import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildFingerprint, assessEvidence } from '../../scripts/lib/parity-evidence.mjs';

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
