import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function sourceFingerprint(root) {
  const files = [];
  const walk = file => {
    if (!fs.existsSync(file)) return;
    if (fs.statSync(file).isDirectory()) for (const entry of fs.readdirSync(file)) walk(path.join(file, entry));
    else files.push(file);
  };
  for (const entry of ['src', 'public', 'server', 'index.html', 'package.json', 'package-lock.json', 'vite.config.ts', 'tsconfig.json', 'tsconfig.app.json',
    'playwright.config.ts', 'scripts/test-server.mjs', 'scripts/write-build-provenance.mjs', 'scripts/compress-build.mjs', 'scripts/lib/build-provenance.mjs']) walk(path.join(root, entry));
  const entries = files.map(file => [path.relative(root, file), crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')]).sort();
  return crypto.createHash('sha256').update(JSON.stringify(entries)).digest('hex');
}
export function writeBuildProvenance(root = process.cwd()) {
  if (!fs.existsSync(path.join(root, 'dist/index.html'))) throw Error('Cần build dist trước khi ghi nguồn build');
  fs.writeFileSync(path.join(root, 'dist/build-provenance.json'), JSON.stringify({ schemaVersion: 1, sourceFingerprint: sourceFingerprint(root) }) + '\n');
}
export function hasCurrentBuildProvenance(root = process.cwd()) {
  try {
    const proof = JSON.parse(fs.readFileSync(path.join(root, 'dist/build-provenance.json'), 'utf8'));
    return proof.schemaVersion === 1 && proof.sourceFingerprint === sourceFingerprint(root);
  } catch { return false; }
}
