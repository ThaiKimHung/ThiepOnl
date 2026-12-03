// Cổng bàn giao (Task I1). Chạy SAU: typecheck, build, test, test:e2e, test:visual.
// - Baseline nguồn không bị ghi đè bằng ảnh local (hash khớp source-manifest).
// - Tổng hợp kết quả so sánh từng dòng vào tests/visual/parity-manifest.json.
// - Bản build không chứa research/, dữ liệu cá nhân hoặc analytics; công cụ xuất video có sẵn.
// Exit 0 chỉ khi mọi kiểm tra bắt buộc đạt. Không đánh dấu đạt bằng tổng số mẫu.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { browserPath } from '../server/exports/browser.mjs';
import { assessEvidence, buildFingerprint } from './lib/parity-evidence.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const rel = p => path.join(root, p);
const problems = [];
const notes = [];
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

// 1. Baseline nguồn còn nguyên.
const baselineDir = rel('tests/visual/baselines');
const sourceRows = JSON.parse(fs.readFileSync(path.join(baselineDir, 'source-manifest.json'), 'utf8'));
const catalog = JSON.parse(fs.readFileSync(rel('research/invio-assets/reference-data.json'), 'utf8'));
const templateIds = catalog.templates.items.map(t => t.id);
for (const row of sourceRows) {
  if (row.error) { problems.push(`Baseline lỗi khi chụp: ${row.id} ${row.viewport?.width}x${row.viewport?.height}: ${row.error}`); continue; }
  const file = path.join(baselineDir, row.baseline);
  if (!fs.existsSync(file)) problems.push(`Thiếu baseline ${row.baseline}`);
  else if (sha(file) !== row.baselineSha256) problems.push(`Baseline ${row.baseline} đã bị thay đổi so với lúc chụp nguồn (hash khác)`);
}
const covered = new Set(sourceRows.filter(r => !r.error).map(r => r.id));
for (const id of templateIds) if (!covered.has(id)) problems.push(`Mẫu ${id} chưa có baseline nguồn`);

// 2. Bảng nghiệm thu từng dòng.
const resultDir = rel('test-results/template-parity');
const previous = fs.existsSync(rel('tests/visual/parity-manifest.json')) ? JSON.parse(fs.readFileSync(rel('tests/visual/parity-manifest.json'), 'utf8')) : { rows: [] };
const reviews = new Map(previous.rows.map(r => [`${r.id}@${r.viewport}@${r.state}`, r]));
const fingerprint = buildFingerprint(rel('dist'));
const rows = sourceRows.filter(r => !r.error).map(r => {
  const viewport = `${r.viewport.width}x${r.viewport.height}`;
  const resultFile = path.join(resultDir, `${r.id}-${viewport}-${r.state}.json`);
  const result = fs.existsSync(resultFile) ? JSON.parse(fs.readFileSync(resultFile, 'utf8')) : null;
  const key = `${r.id}@${viewport}@${r.state}`;
  const imageFile = result?.localImage ? rel(result.localImage) : null;
  const imageValid = imageFile && fs.existsSync(imageFile) && result.localSha256 && sha(imageFile) === result.localSha256;
  const evidence = assessEvidence(r, imageValid ? result : null, reviews.get(key), fingerprint);
  const current = evidence.visual !== 'chưa chạy';
  return {
    id: r.id, viewport, state: r.state,
    baseline: r.baseline, baselineSha256: r.baselineSha256, sourceHtmlSha256: r.sourceHtmlSha256, capturedAt: r.capturedAt,
    buildFingerprint: fingerprint,
    visual: evidence.visual,
    diffRatio: current ? result?.diffRatio ?? null : null, checkedAt: current ? result?.checkedAt ?? null : null,
    localImage: current ? result.localImage : null, localSha256: current ? result.localSha256 : null,
    e2e: 'chờ kiểm chứng', review: evidence.review, reviewer: evidence.review === 'đã duyệt' ? reviews.get(key).reviewer : null,
  };
});
const missingResults = rows.filter(r => r.visual === 'chưa chạy');
if (missingResults.length) problems.push(`${missingResults.length} dòng chưa có kết quả visual (chạy npm run test:visual trước)`);
const pendingE2e = rows.filter(r => r.e2e !== 'đạt');
if (pendingE2e.length) problems.push(`${pendingE2e.length} dòng chưa có bằng chứng E2E được kiểm chứng`);
const failed = rows.filter(r => r.visual === 'không đạt');
for (const r of failed) problems.push(`Không đạt ${r.id} ${r.viewport} ${r.state}: lệch ${r.diffRatio == null ? 'không xác định' : (r.diffRatio * 100).toFixed(0) + '%'} (tối đa 1%)`);
const unreviewed = rows.filter(r => r.visual === 'đạt' && r.review !== 'đã duyệt');
if (unreviewed.length) problems.push(`${unreviewed.length} dòng đạt pixel nhưng chưa có người duyệt bằng mắt (cột review trong parity-manifest.json)`);
// Slideshow static source rows use a separate manifest and results directory.
const slideshowManifest = rel('tests/visual/slideshow-baselines/source-manifest.json');
const previousSlides = new Map((previous.modules?.slideshow?.rows || []).map(r => [`${r.layout}@${r.viewport}`, r]));
let slideshowRows = [];
if (!fs.existsSync(slideshowManifest)) problems.push('Thiếu baseline slideshow tĩnh');
else {
  const manifest = JSON.parse(fs.readFileSync(slideshowManifest, 'utf8'));
  slideshowRows = (manifest.scenes || []).map(r => {
    const viewport = `${r.size.width}x${r.size.height}`;
    const baselineFile = rel(`tests/visual/slideshow-baselines/${r.baseline}`);
    if (!fs.existsSync(baselineFile) || sha(baselineFile) !== r.sha256) problems.push(`Baseline slideshow không hợp lệ: ${r.baseline}`);
    const resultFile = rel(`test-results/slideshow-parity/${r.baseline.replace(/\.png$/, '.json')}`);
    const result = fs.existsSync(resultFile) ? JSON.parse(fs.readFileSync(resultFile, 'utf8')) : null;
    const previousRow = previousSlides.get(`${r.layout}@${viewport}`);
    const evidence = assessEvidence({ baselineSha256: r.sha256 }, result, previousRow, fingerprint);
    return { layout: r.layout, viewport, baseline: r.baseline, baselineSha256: r.sha256, buildFingerprint: fingerprint,
      visual: evidence.visual, review: evidence.review, reviewer: evidence.review === 'đã duyệt' ? previousRow.reviewer : null,
      localImage: result?.localImage || null, localSha256: result?.localSha256 || null, e2e: 'chờ kiểm chứng' };
  });
  if (!slideshowRows.length) problems.push('Baseline slideshow tĩnh không có dòng');
  const pending = slideshowRows.filter(r => r.visual !== 'đạt' || r.review !== 'đã duyệt').length;
  if (pending) problems.push(`${pending} dòng slideshow tĩnh chưa đạt hoặc chưa được duyệt`);
  if (slideshowRows.some(r => r.e2e !== 'đạt')) problems.push('Chưa có bằng chứng E2E được kiểm chứng cho slideshow');
}
// I1 also requires source checkpoints for motion and LED; a manifest alone is
// not evidence of matching local renders or reviews.
for (const [label, file] of [
  ['slideshow chuyển động', 'tests/visual/slideshow-motion-baselines/source-manifest.json'],
  ['LED', 'tests/visual/led-baselines/source-manifest.json'],
  ['hoạt ảnh thiệp', 'tests/visual/template-motion-baselines/source-manifest.json'],
]) {
  if (!fs.existsSync(rel(file))) problems.push(`Thiếu baseline nguồn ${label}: ${file}`);
  else {
    const manifest = JSON.parse(fs.readFileSync(rel(file), 'utf8'));
    const entries = Array.isArray(manifest) ? manifest : manifest.rows || manifest.scenes || [];
    const missing = entries.filter(r => !r.baseline || !(r.baselineSha256 || r.sha256) || !fs.existsSync(path.join(path.dirname(rel(file)), r.baseline)) || sha(path.join(path.dirname(rel(file)), r.baseline)) !== (r.baselineSha256 || r.sha256));
    if (!entries.length || missing.length) problems.push(`Baseline nguồn ${label} chưa đầy đủ: ${file}`);
    const resultManifest = rel(file.replace('-baselines/source-manifest.json', '-parity/results-manifest.json').replace('tests/visual/', 'test-results/'));
    if (!fs.existsSync(resultManifest)) problems.push(`Thiếu kết quả và duyệt ${label}: ${resultManifest}`);
    else {
      const outcomes = JSON.parse(fs.readFileSync(resultManifest, 'utf8'));
      const validated = Array.isArray(outcomes) ? outcomes : outcomes.rows || [];
      if (validated.length !== entries.length || entries.some((r, i) => {
        const evidence = validated[i];
        return assessEvidence({ baselineSha256: r.baselineSha256 || r.sha256 }, evidence, evidence, fingerprint).review !== 'đã duyệt';
      })) problems.push(`Kết quả ${label} chưa đầy đủ hoặc chưa được duyệt`);
    }
  }
}
fs.writeFileSync(rel('tests/visual/parity-manifest.json'), JSON.stringify({
  generatedAt: new Date().toISOString(),
  criteria: 'threshold 0,2; sai khác ≤ 1% pixel; không che vùng nào',
  notCovered: [
    'Bìa mở/nội dung sau cuộn chỉ được nghiệm thu khi có baseline nguồn và kết quả so sánh tương ứng; album/QR/form và hoạt ảnh còn cần kiểm riêng.',
    'Màn quản trị/tài khoản sau đăng nhập của nguồn chưa từng được quan sát: không có baseline, không gắn nhãn pixel-perfect.',
    'Mobile hẹp 360×800 chỉ kiểm tràn ngang, không có baseline nguồn.',
  ],
  summary: { rows: rows.length, passed: rows.filter(r => r.visual === 'đạt').length, failed: failed.length, notRun: missingResults.length },
  rows,
  modules: { slideshow: { rows: slideshowRows } },
}, null, 2) + '\n');

// 3. Bốn asset thay thế được ghi rõ, không giả là bản gốc.
const replacements = JSON.parse(fs.readFileSync(rel('public/reference/replacements.json'), 'utf8'));
for (const r of replacements) {
  if (!r.replacementFor || !/không phải tài nguyên gốc/i.test(r.attribution || '')) problems.push(`Asset thay thế thiếu ghi chú nguồn: ${r.localUrl}`);
  if (!fs.existsSync(rel('public' + r.localUrl))) problems.push(`Asset thay thế không tồn tại: ${r.localUrl}`);
}
notes.push(`Asset thay thế (không phải bản gốc): ${replacements.map(r => r.replacementFor.split('/').slice(-2).join('/')).join(', ')}`);

// 4. Bản build sạch.
const dist = rel('dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) problems.push('Chưa có bản build dist/ (chạy npm run build)');
else {
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);
  const files = walk(dist);
  if (files.some(f => /research|invio-assets|db\.json/.test(path.relative(dist, f)))) problems.push('dist/ chứa research/ hoặc dữ liệu cá nhân');
  const text = files.filter(f => /\.(js|css|html)$/.test(f)).map(f => fs.readFileSync(f, 'utf8')).join('\n');
  for (const [label, pattern] of [['Google Analytics', /googletagmanager\.com|google-analytics\.com/], ['Cloudflare Insights', /cloudflareinsights/], ['Google Fonts CSS', /fonts\.googleapis\.com\/css/], ['Next.js runtime', /(?:self|window)\.(?:webpackChunk_N_E|__next_f)|id=["']__NEXT_DATA__["']/]]) {
    if (pattern.test(text)) problems.push(`dist/ chứa ${label}`);
  }
}

// 5. Công cụ xuất video.
try { execFileSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-hide_banner', '-encoders'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().includes('libx264') || problems.push('FFmpeg thiếu libx264'); }
catch { problems.push('Không tìm thấy FFmpeg (cài ffmpeg hoặc đặt FFMPEG_PATH)'); }
const chrome = browserPath();
if (!chrome || !fs.existsSync(chrome)) problems.push('Không tìm thấy Chromium cho bộ xuất video (npx playwright install chromium hoặc đặt CHROMIUM_PATH)');

const summary = rows.filter(r => r.visual === 'đạt').length;
console.log(`Bảng nghiệm thu: ${summary}/${rows.length} dòng đạt pixel; ${rows.filter(r => r.review === 'đã duyệt').length} dòng đã duyệt bằng mắt → tests/visual/parity-manifest.json`);
for (const n of notes) console.log('Ghi chú:', n);
if (problems.length) {
  console.error(`\nChưa đủ điều kiện bàn giao (${problems.length} vấn đề):`);
  for (const p of problems.slice(0, 60)) console.error(' -', p);
  if (problems.length > 60) console.error(` … và ${problems.length - 60} vấn đề khác`);
  process.exit(1);
}
console.log('Đủ điều kiện bàn giao.');
