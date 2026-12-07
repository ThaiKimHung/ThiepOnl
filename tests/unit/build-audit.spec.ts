import { test, expect } from '@playwright/test';
import { auditBuildText } from '../../scripts/lib/build-audit.mjs';

const asset = { id: 'url:abc', sourceUrl: 'https://fonts.googleapis.com/css2?family=Test', localUrl: '/reference/files/test.css', sha256: 'abc' };
const record = (a = asset) => `const asset=${JSON.stringify(a)};`;

test('allows only the exact trusted asset provenance in bundled JavaScript', () => {
  expect(auditBuildText(record(), 'bundle.js', [asset])).toEqual([]);
  expect(auditBuildText(record({ ...asset, sha256: 'changed' }), 'bundle.js', [asset])).toContain('Google Fonts CSS');
  expect(auditBuildText(record({ ...asset, sourceUrl: asset.sourceUrl + '&changed' }), 'bundle.js', [asset])).toContain('Google Fonts CSS');
});

test('detects actual external font references even alongside trusted metadata', () => {
  for (const [filename, text] of [
    ['bundle.js', `${record()}fetch('${asset.sourceUrl}')`],
    ['page.html', `<link rel="stylesheet" href="${asset.sourceUrl}">`],
    ['style.css', `@import url('${asset.sourceUrl}');`],
  ]) expect(auditBuildText(text, filename, [asset])).toContain('Google Fonts CSS');
});

test('detects analytics and Next runtime even inside trusted asset records', () => {
  expect(auditBuildText(record({ ...asset, attribution: 'google-analytics.com' }), 'bundle.js', [asset])).toContain('Google Analytics');
  expect(auditBuildText('cloudflareinsights', 'bundle.js', [])).toContain('Cloudflare Insights');
  expect(auditBuildText('self.__next_f=[]', 'bundle.js', [])).toContain('Next.js runtime');
});
