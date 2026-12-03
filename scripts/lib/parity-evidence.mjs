import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Hash both the relative path and contents so renames and deletions invalidate evidence.
export function buildFingerprint(dist) {
  if (!fs.existsSync(path.join(dist, 'index.html'))) return null;
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(file) : entry.isFile() ? [file] : [];
  });
  const files = walk(dist);
  const entries = files.map(file => [path.relative(dist, file).split(path.sep).join('/'), crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')]);
  entries.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  return crypto.createHash('sha256').update(JSON.stringify(entries)).digest('hex');
}

export function assessEvidence(source, result, previous, fingerprint) {
  const current = Boolean(fingerprint && source.baselineSha256 && result && result.baselineSha256 === source.baselineSha256 && result.buildFingerprint === fingerprint);
  const visual = !current ? 'chưa chạy' : result.passed === true ? 'đạt' : 'không đạt';
  const reviewed = visual === 'đạt' && previous?.visual === 'đạt' && previous?.baselineSha256 === source.baselineSha256 && previous?.buildFingerprint === fingerprint && previous?.review === 'đã duyệt' && typeof previous?.reviewer === 'string' && previous.reviewer.trim().length > 0 && Boolean(result.localSha256) && previous?.localSha256 === result.localSha256;
  return { visual, review: reviewed ? 'đã duyệt' : 'chờ duyệt' };
}
