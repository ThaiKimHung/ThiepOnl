import { test, expect } from '@playwright/test';
import { assessModuleEvidence } from '../../scripts/lib/module-evidence.mjs';

test('module evidence needs the actual image and current injected renderer as well as dist', () => {
  const source = { baselineSha256: 'baseline' };
  const hashes = { rendererSha256: 'renderer', schemaSha256: 'schema' };
  const result = { ...hashes, baselineSha256: 'baseline', buildFingerprint: 'build', buildFingerprintAfter: 'build', localSha256: 'image', passed: true };
  const review = { ...result, visual: 'đạt', review: 'đã duyệt', reviewer: 'Lan' };
  expect(assessModuleEvidence(source, result, review, 'build', hashes, true)).toEqual({ visual: 'đạt', review: 'đã duyệt' });
  for (const invalid of [{ ...result, buildFingerprintAfter: 'changed' }, { ...result, rendererSha256: 'old' },
    { ...result, schemaSha256: 'old' }, { ...result, baselineSha256: 'other-baseline' }, null,
  ]) expect(assessModuleEvidence(source, invalid, review, 'build', hashes, true).visual).toBe('chưa chạy');
  expect(assessModuleEvidence(source, result, review, 'build', hashes, false).visual).toBe('chưa chạy');
  expect(assessModuleEvidence(source, { ...result, passed: false }, review, 'build', hashes, true)).toEqual({ visual: 'không đạt', review: 'chờ duyệt' });
});
