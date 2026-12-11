import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Explicit coverage contract: a filtered/subset run cannot approve timer rows.
export const rotationTestNames = [
  ...['preview', 'wedding'].flatMap(kind => [
    `nhung_hy_fan_and_album_rotate_like_source_${kind}`,
    `o_liu_tiles_rotate_on_their_own_timers_${kind}`,
    `nhung-hy_does_not_rotate_with_reduced_motion_${kind}`,
    `o-liu_does_not_rotate_with_reduced_motion_${kind}`,
  ]),
  'nhung-hy_does_not_rotate_with_2_photos',
  'o-liu_hides_album_with_0_photos',
  'o-liu_does_not_rotate_with_1_photos',
  'o_liu_rotates_with_5_photos',
  ...[2, 3, 4].map(n => `o_liu_shows_each_of_${n}_photos_once`),
  ...[1, 2, 3].map(n => `nhung_hy_album_shows_each_of_${n}_photos_once`),
  ...['nhung-hy', 'o-liu'].map(id => `${id}_pauses_ticks_when_document_hidden_and_resumes_when_visible`),
];

export function isLocalRotationRun(config) {
  const baseURL = `http://127.0.0.1:${process.env.TEST_PORT || '43981'}`;
  const project = config.projects?.find(p => p.name === 'chromium');
  const server = config.webServer;
  return Boolean(config.configFile === path.resolve('playwright.config.ts') && project?.use?.baseURL === baseURL &&
    server?.command === 'node scripts/test-server.mjs' && server.url === `${baseURL}/api/auth` &&
    server.reuseExistingServer === false && (!server.cwd || path.resolve(server.cwd) === process.cwd()) &&
    (!server.env || Object.keys(server.env).length === 0));
}

export function timerAcceptance(source) {
  const viewport = typeof source.viewport === 'string' ? source.viewport : `${source.viewport?.width}x${source.viewport?.height}`;
  if (!['390x844', '768x1024', '1440x900'].includes(viewport)) return null;
  if ((source.id === 'nhung-hy' && ['scroll-1', 'scroll-3'].includes(source.state)) ||
      (source.id === 'o-liu' && source.state === 'scroll-3')) {
    return { mode: 'behavior-and-review', reason: 'nguồn bất định do bộ hẹn giờ', evidence: 'test-results/reference-rotation/results.json' };
  }
  return null;
}

export function assessRotationEvidence(report, fingerprint, specSha256) {
  if (!fingerprint || !specSha256 || report?.buildFingerprint !== fingerprint || report?.specSha256 !== specSha256 ||
      report?.localBuild !== true || report?.status !== 'passed' || !report?.checkedAt || !Array.isArray(report?.tests) ||
      !report.tests.every(t => t.project === 'chromium' && t.status === 'passed')) return 'chờ kiểm chứng';
  return rotationTestNames.every(title => report.tests.some(t => t.title === title && t.project === 'chromium' && t.status === 'passed')) ? 'đạt' : 'chờ kiểm chứng';
}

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
  const timer = timerAcceptance(source);
  const current = Boolean(fingerprint && source.baselineSha256 && result && result.baselineSha256 === source.baselineSha256 && result.buildFingerprint === fingerprint && (!timer || result.integrityPassed === true));
  const visual = !current ? 'chưa chạy' : timer ? timer.reason : result.passed === true ? 'đạt' : 'không đạt';
  const sameEvidence = current && previous?.visual === visual && previous?.baselineSha256 === source.baselineSha256 && previous?.buildFingerprint === fingerprint && typeof previous?.reviewer === 'string' && previous.reviewer.trim().length > 0 && Boolean(result.localSha256) && previous?.localSha256 === result.localSha256;
  // Từ chối được giữ ở mọi trạng thái pixel; duyệt chỉ nhận cho dòng đạt pixel hoặc dòng bộ hẹn giờ.
  const rejected = sameEvidence && previous.review === 'từ chối';
  const approved = sameEvidence && previous.review === 'đã duyệt' && (visual === 'đạt' || Boolean(timer));
  return { visual, review: rejected ? 'từ chối' : approved ? 'đã duyệt' : 'chờ duyệt' };
}

// Cột duyệt ghi lại vào bảng nghiệm thu: chỉ dòng còn hiệu lực mới giữ người duyệt, thời điểm và ghi chú.
export function reviewFields(review, previous) {
  if (review === 'chờ duyệt') return { review, reviewer: null };
  return { review, reviewer: previous.reviewer, reviewedAt: previous.reviewedAt ?? null, reviewComment: previous.reviewComment ?? null };
}
