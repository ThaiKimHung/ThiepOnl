import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assessBehaviorEvidence, behaviorRequirements, behaviorSpecFingerprint } from '../../scripts/lib/behavior-evidence.mjs';

test('a passing neighboring template or viewport never approves an untested row', () => {
  const required = [{ file: 'tests/e2e/reference-acceptance.spec.ts', title: 'reference acceptance moc-thu 390x844' }];
  const report = { buildFingerprint: 'build', specFingerprint: 'spec', localBuild: true, status: 'passed', checkedAt: '2026-12-03',
    tests: [{ ...required[0], project: 'chromium', status: 'passed' }] };
  expect(behaviorRequirements('template', { id: 'moc-thu', viewport: '390x844' })).toEqual(required);
  expect(assessBehaviorEvidence(report, required, 'build', 'spec')).toBe('đạt');
  for (const row of [{ id: 'o-liu', viewport: '390x844' }, { id: 'moc-thu', viewport: '768x1024' }]) {
    expect(assessBehaviorEvidence(report, behaviorRequirements('template', row), 'build', 'spec')).toBe('chờ kiểm chứng');
  }
  for (const invalid of [null, { ...report, buildFingerprint: 'old' }, { ...report, specFingerprint: 'old' },
    { ...report, localBuild: false }, { ...report, status: 'failed' }, { ...report, tests: [] },
    { ...report, tests: [{ ...report.tests[0], status: 'skipped' }] },
    { ...report, tests: [{ ...report.tests[0], project: 'webkit' }] },
  ]) expect(assessBehaviorEvidence(invalid, required, 'build', 'spec')).toBe('chờ kiểm chứng');
  expect(assessBehaviorEvidence(report, [], 'build', 'spec')).toBe('chờ kiểm chứng');
});

test('module evidence requires its editor, renderer and persistent workflow tests', () => {
  const required = behaviorRequirements('slideshow');
  expect(required.length).toBeGreaterThan(3);
  const report = { buildFingerprint: 'build', specFingerprint: 'spec', localBuild: true, status: 'passed', checkedAt: '2026-12-03',
    tests: required.map((t: any) => ({ ...t, project: 'chromium', status: 'passed' })) };
  expect(assessBehaviorEvidence(report, required, 'build', 'spec')).toBe('đạt');
  expect(assessBehaviorEvidence({ ...report, tests: report.tests.slice(1) }, required, 'build', 'spec')).toBe('chờ kiểm chứng');
  expect(assessBehaviorEvidence(report, behaviorRequirements('led'), 'build', 'spec')).toBe('chờ kiểm chứng');
});

test('ngoc-trai needs its interactive bar tests in addition to the generic invitation flow', () => {
  const report = { buildFingerprint: 'build', specFingerprint: 'spec', localBuild: true, status: 'passed', checkedAt: '2026-12-03',
    tests: [{ file: 'tests/e2e/reference-acceptance.spec.ts', title: 'reference acceptance ngoc-trai 390x844', project: 'chromium', status: 'passed' }] };
  expect(assessBehaviorEvidence(report, behaviorRequirements('template', { id: 'ngoc-trai', viewport: '390x844' }), 'build', 'spec')).toBe('chờ kiểm chứng');
});

test('adding a source checkpoint invalidates previous per-template behavior evidence', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'thiep-behavior-input-'));
  try {
    for (const dir of ['tests/e2e', 'tests/helpers', 'tests/visual/baselines']) fs.mkdirSync(path.join(root, dir), { recursive: true });
    fs.writeFileSync(path.join(root, 'tests/e2e/example.spec.ts'), 'test');
    const manifest = path.join(root, 'tests/visual/baselines/source-manifest.json');
    fs.writeFileSync(manifest, '[{"state":"closed"}]');
    const first = behaviorSpecFingerprint(root);
    fs.writeFileSync(manifest, '[{"state":"closed"},{"state":"scroll-4"}]');
    expect(behaviorSpecFingerprint(root)).not.toBe(first);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
