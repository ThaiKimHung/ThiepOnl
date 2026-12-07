import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeBuildProvenance, hasCurrentBuildProvenance } from '../../scripts/lib/build-provenance.mjs';

test('source-bundled visual evidence cannot approve an old production build', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'thiep-provenance-'));
  try {
    fs.mkdirSync(path.join(root, 'src')); fs.mkdirSync(path.join(root, 'dist'));
    fs.writeFileSync(path.join(root, 'src/renderer.ts'), 'first renderer');
    fs.writeFileSync(path.join(root, 'dist/index.html'), 'built page');
    expect(hasCurrentBuildProvenance(root)).toBe(false);
    writeBuildProvenance(root);
    expect(hasCurrentBuildProvenance(root)).toBe(true);
    fs.writeFileSync(path.join(root, 'src/renderer.ts'), 'fixed renderer, not built yet');
    expect(hasCurrentBuildProvenance(root)).toBe(false);
    writeBuildProvenance(root);
    expect(hasCurrentBuildProvenance(root)).toBe(true);
    fs.mkdirSync(path.join(root, 'server'));
    fs.writeFileSync(path.join(root, 'server/index.mjs'), 'new API implementation');
    expect(hasCurrentBuildProvenance(root)).toBe(false);
    writeBuildProvenance(root);
    fs.writeFileSync(path.join(root, 'server/index.mjs'), 'API behavior changed after testing');
    expect(hasCurrentBuildProvenance(root)).toBe(false);
    writeBuildProvenance(root);
    fs.renameSync(path.join(root, 'src/renderer.ts'), path.join(root, 'src/renamed.ts'));
    expect(hasCurrentBuildProvenance(root)).toBe(false);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
