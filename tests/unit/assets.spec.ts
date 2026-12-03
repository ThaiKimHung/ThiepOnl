import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { listAssets, resolveAsset, catalog } from '../../src/assets/registry';

test('assets are closed, local and stable', () => {
  expect(new Set(catalog.templates.items.map((x) => x.id)).size).toBe(41);
  const before = listAssets();
  expect(before.length).toBeGreaterThan(0);
  for (const asset of before) {
    expect(resolveAsset(asset.id)).toBe(asset.localUrl);
    expect(asset.localUrl).toMatch(/^\/reference\//);
    expect(asset.localUrl).not.toContain('invio.click');
    const path = `public${asset.localUrl}`;
    expect(existsSync(path)).toBe(true);
    expect(createHash('sha256').update(readFileSync(path)).digest('hex')).toBe(asset.sha256);
  }
  expect(before.filter((x) => x.replacementFor)).toHaveLength(4);
  execFileSync('node', ['scripts/import-reference-assets.mjs']);
  const regenerated = JSON.parse(readFileSync('src/assets/reference.generated.json', 'utf8'));
  expect(regenerated.assets).toEqual(before);
});

test('synth tracks retain complete note and chord sequences', () => {
  const tracks = catalog.slideshow.synthMelodies.items;
  expect(tracks.map((x) => x.id)).toEqual(['canon', 'bridal', 'joy', 'jesu', 'minuet']);
  expect(tracks.map((x) => x.melody.length)).toEqual([48, 32, 62, 36, 64]);
  expect(tracks.map((x) => x.chords.length)).toEqual([32, 13, 20, 9, 13]);
});
