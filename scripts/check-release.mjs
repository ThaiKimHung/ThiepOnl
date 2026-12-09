// Cổng bàn giao (Task I1). Chạy SAU: typecheck, build, test, test:e2e, test:visual.
// - Baseline nguồn không bị ghi đè bằng ảnh local (hash khớp source-manifest).
// - Tổng hợp kết quả so sánh từng dòng vào tests/visual/parity-manifest.json.
// - Bản build không chứa research/, dữ liệu cá nhân hoặc analytics; công cụ xuất video có sẵn.
// Exit 0 chỉ khi mọi kiểm tra bắt buộc đạt. Không đánh dấu đạt bằng tổng số mẫu.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';
import { browserPath } from '../server/exports/browser.mjs';
import { assessEvidence, assessRotationEvidence, buildFingerprint, reviewFields, timerAcceptance } from './lib/parity-evidence.mjs';
import { assessBehaviorEvidence, behaviorRequirements, behaviorSpecFingerprint } from './lib/behavior-evidence.mjs';
import { assessModuleEvidence } from './lib/module-evidence.mjs';
import { auditBuildText } from './lib/build-audit.mjs';
import { hasCurrentBuildProvenance } from './lib/build-provenance.mjs';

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
const currentBuild = hasCurrentBuildProvenance(root);
const fingerprint = currentBuild ? buildFingerprint(rel('dist')) : null;
if (!currentBuild) problems.push('Bản build chưa có bằng chứng khớp mã nguồn hiện tại (chạy npm run build)');
const rotationReportPath = 'test-results/reference-rotation/results.json';
const rotationReport = fs.existsSync(rel(rotationReportPath)) ? JSON.parse(fs.readFileSync(rel(rotationReportPath), 'utf8')) : null;
const rotationE2e = assessRotationEvidence(rotationReport, fingerprint, sha(rel('tests/e2e/reference-rotation.spec.ts')));
const behaviorReportPath = 'test-results/release-e2e/results.json';
const behaviorReport = fs.existsSync(rel(behaviorReportPath)) ? JSON.parse(fs.readFileSync(rel(behaviorReportPath), 'utf8')) : null;
const behaviorFingerprint = behaviorSpecFingerprint(root);
const behaviorStatus = (kind, row) => assessBehaviorEvidence(behaviorReport, behaviorRequirements(kind, row), fingerprint, behaviorFingerprint);
const rows = sourceRows.filter(r => !r.error).map(r => {
  const viewport = `${r.viewport.width}x${r.viewport.height}`;
  const resultFile = path.join(resultDir, `${r.id}-${viewport}-${r.state}.json`);
  const result = fs.existsSync(resultFile) ? JSON.parse(fs.readFileSync(resultFile, 'utf8')) : null;
  const key = `${r.id}@${viewport}@${r.state}`;
  const imageFile = result?.localImage ? rel(result.localImage) : null;
  const imageValid = imageFile && fs.existsSync(imageFile) && result.localSha256 && sha(imageFile) === result.localSha256;
  const evidence = assessEvidence(r, imageValid ? result : null, reviews.get(key), fingerprint);
  const timer = timerAcceptance(r);
  const current = evidence.visual !== 'chưa chạy';
  const flowE2e = behaviorStatus('template', { id: r.id, viewport });
  const e2e = timer && rotationE2e !== 'đạt' ? 'chờ kiểm chứng' : flowE2e;
  return {
    id: r.id, viewport, state: r.state,
    baseline: r.baseline, baselineSha256: r.baselineSha256, sourceHtmlSha256: r.sourceHtmlSha256, capturedAt: r.capturedAt,
    buildFingerprint: fingerprint,
    visual: evidence.visual,
    acceptanceMode: timer?.mode || 'pixel',
    acceptanceNote: timer ? `${timer.reason} — nghiệm thu bằng E2E hành vi và duyệt bằng mắt` : null,
    pixelComparison: timer && current ? (result.passed ? 'đạt' : 'không đạt') : null,
    diffRatio: current ? result?.diffRatio ?? null : null, checkedAt: current ? result?.checkedAt ?? null : null,
    localImage: current ? result.localImage : null, localSha256: current ? result.localSha256 : null,
    e2e,
    behaviorEvidence: e2e === 'đạt' ? { file: behaviorReportPath, checkedAt: behaviorReport.checkedAt, buildFingerprint: fingerprint, specFingerprint: behaviorFingerprint,
      rotation: timer ? { file: rotationReportPath, checkedAt: rotationReport.checkedAt, specSha256: rotationReport.specSha256 } : null } : null,
    ...reviewFields(evidence.review, reviews.get(key)),
  };
});
const missingResults = rows.filter(r => r.visual === 'chưa chạy');
if (missingResults.length) problems.push(`${missingResults.length} dòng chưa có kết quả visual (chạy npm run test:visual trước)`);
const pendingE2e = rows.filter(r => r.e2e !== 'đạt');
if (pendingE2e.length) problems.push(`${pendingE2e.length} dòng chưa có bằng chứng E2E được kiểm chứng`);
const failed = rows.filter(r => r.visual === 'không đạt');
for (const r of failed) problems.push(`Không đạt ${r.id} ${r.viewport} ${r.state}: lệch ${r.diffRatio == null ? 'không xác định' : (r.diffRatio * 100).toFixed(0) + '%'} (tối đa 1%)`);
const unreviewed = rows.filter(r => r.visual === 'đạt' && r.review === 'chờ duyệt');
if (unreviewed.length) problems.push(`${unreviewed.length} dòng đạt pixel nhưng chưa có người duyệt bằng mắt (cột review trong parity-manifest.json)`);
const timerRows = rows.filter(r => r.acceptanceMode === 'behavior-and-review');
const pendingTimers = timerRows.filter(r => r.visual === 'chưa chạy' || r.e2e !== 'đạt' || r.review !== 'đã duyệt');
if (pendingTimers.length) problems.push(`${pendingTimers.length} dòng nguồn bất định do bộ hẹn giờ chưa đủ ảnh đối chiếu, E2E hành vi hoặc duyệt bằng mắt`);
// Every module keeps source checksums, actual image bytes, renderer hashes and human review.
// Resolve by baseline key rather than array order; missing evidence remains pending.
const bundleSha = async (entry, globalName) => {
  const result = await build({ entryPoints: [rel(entry)], bundle: true, platform: 'browser', format: 'iife', globalName,
    outdir: '/tmp/thiep-browser-module', write: false, external: ['/reference/*'], logLevel: 'silent' });
  return crypto.createHash('sha256').update(result.outputFiles.find(f => f.path.endsWith('.js') || f.path === '<stdout>').text).digest('hex');
};
const moduleDefinitions = [
  { key: 'slideshow', label: 'slideshow tĩnh', dir: 'slideshow', behavior: 'slideshow',
    hashes: { rendererSha256: ['src/slideshow/engine.ts', 'BaselineEngine'], schemaSha256: ['src/slideshow/schema.ts', 'BaselineSchema'] } },
  { key: 'slideshowMotion', label: 'slideshow chuyển động', dir: 'slideshow-motion', behavior: 'slideshow',
    hashes: { rendererSha256: ['src/slideshow/engine.ts', 'MotionEngine'], schemaSha256: ['src/slideshow/schema.ts', 'MotionSchema'] } },
  { key: 'led', label: 'LED', dir: 'led', behavior: 'led',
    hashes: { rendererSha256: ['src/led/reference/renderer.ts', 'LedBaselineEngine'], configSha256: ['src/led/reference/config.ts', 'LedBaselineConfig'] } },
  { key: 'templateMotion', label: 'hoạt ảnh thiệp', dir: 'template-motion', behavior: 'template', hashes: {} },
];
const modules = {};
for (const def of moduleDefinitions) {
  const manifestPath = rel(`tests/visual/${def.dir}-baselines/source-manifest.json`);
  if (!fs.existsSync(manifestPath)) { problems.push(`Thiếu baseline nguồn ${def.label}: ${manifestPath}`); modules[def.key] = { rows: [] }; continue; }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const entries = Array.isArray(manifest) ? manifest : manifest.rows || manifest.scenes || [];
  if (!entries.length) problems.push(`Baseline nguồn ${def.label} không có dòng`);
  const outcomesPath = rel(`test-results/${def.dir}-parity/results-manifest.json`);
  const oldOutcomes = fs.existsSync(outcomesPath) ? JSON.parse(fs.readFileSync(outcomesPath, 'utf8')).rows || [] : [];
  const oldRows = new Map((previous.modules?.[def.key]?.rows || oldOutcomes).map(r => [r.baseline, r]));
  const expectedHashes = Object.fromEntries(await Promise.all(Object.entries(def.hashes).map(async ([key, args]) => [key, await bundleSha(...args)])));
  const outcomes = entries.map(r => {
    const baselineSha256 = r.baselineSha256 || r.sha256;
    const baselineFile = path.join(path.dirname(manifestPath), r.baseline);
    if (!baselineSha256 || !fs.existsSync(baselineFile) || sha(baselineFile) !== baselineSha256) problems.push(`Baseline ${def.label} không hợp lệ: ${r.baseline}`);
    const resultFile = rel(`test-results/${def.dir}-parity/${r.baseline.replace(/\.png$/, '.json')}`);
    const result = fs.existsSync(resultFile) ? JSON.parse(fs.readFileSync(resultFile, 'utf8')) : null;
    const imageFile = result?.localImage ? rel(result.localImage) : null;
    const imageValid = Boolean(imageFile && fs.existsSync(imageFile) && result.localSha256 && sha(imageFile) === result.localSha256);
    const prior = oldRows.get(r.baseline);
    const evidence = assessModuleEvidence({ baselineSha256 }, result, prior, fingerprint, expectedHashes, imageValid);
    const current = evidence.visual !== 'chưa chạy';
    const size = r.size || manifest.dimensions?.[0];
    const viewport = size ? `${size.width}x${size.height}` : null;
    const e2e = behaviorStatus(def.behavior, { id: r.id, viewport });
    return { baseline: r.baseline, baselineSha256, layout: r.layout || null, id: r.id || r.scene || null,
      viewport, time: r.tMs ?? r.time ?? null, phase: current ? result.phase : null,
      buildFingerprint: fingerprint, ...expectedHashes, visual: evidence.visual, passed: evidence.visual === 'đạt',
      localImage: current ? result.localImage : null, localSha256: current ? result.localSha256 : null,
      checkedAt: current ? result.checkedAt : null, ...reviewFields(evidence.review, prior),
      e2e, behaviorEvidence: e2e === 'đạt' ? { file: behaviorReportPath, checkedAt: behaviorReport.checkedAt, specFingerprint: behaviorFingerprint } : null };
  });
  modules[def.key] = { rows: outcomes, summary: { rows: outcomes.length, passed: outcomes.filter(r => r.visual === 'đạt').length,
    failed: outcomes.filter(r => r.visual === 'không đạt').length, notRun: outcomes.filter(r => r.visual === 'chưa chạy').length,
    behaviorPassed: outcomes.filter(r => r.e2e === 'đạt').length, reviewed: outcomes.filter(r => r.review === 'đã duyệt').length } };
  const pending = outcomes.filter(r => r.visual !== 'đạt' || r.review !== 'đã duyệt');
  if (pending.length) problems.push(`${pending.length} dòng ${def.label} chưa đạt hoặc chưa được duyệt`);
  if (outcomes.some(r => r.e2e !== 'đạt')) problems.push(`Chưa có bằng chứng E2E được kiểm chứng cho ${def.label}`);
  fs.mkdirSync(path.dirname(outcomesPath), { recursive: true });
  fs.writeFileSync(outcomesPath, JSON.stringify({ generatedAt: new Date().toISOString(), rows: outcomes }, null, 2) + '\n');
}
for (const r of [...rows, ...Object.values(modules).flatMap(m => m.rows)].filter(r => r.review === 'từ chối')) {
  problems.push(`Người duyệt ${r.reviewer} từ chối ${r.state ? `${r.id} ${r.viewport} ${r.state}` : r.baseline}${r.reviewComment ? `: ${r.reviewComment}` : ''}`);
}
fs.writeFileSync(rel('tests/visual/parity-manifest.json'), JSON.stringify({
  generatedAt: new Date().toISOString(),
  criteria: 'threshold 0,2; sai khác ≤ 1% pixel; không che vùng nào',
  timerCriteria: 'Dòng nguồn bất định do bộ hẹn giờ không tính đạt/không đạt pixel; cần ảnh đối chiếu nguyên vẹn, E2E hành vi khớp bản build và duyệt bằng mắt.',
  notCovered: [
    'Bìa mở/nội dung sau cuộn chỉ được nghiệm thu khi có baseline nguồn và kết quả so sánh tương ứng; album/QR/form và hoạt ảnh còn cần kiểm riêng.',
    'Màn quản trị/tài khoản sau đăng nhập của nguồn chưa từng được quan sát: không có baseline, không gắn nhãn pixel-perfect.',
    'Mobile hẹp 360×800 chỉ kiểm tràn ngang, không có baseline nguồn.',
    'Baseline LED hiện đối chiếu nền tại các mốc 0/3/10/20 giây; chưa chứng minh typography, monogram và mọi trạng thái chữ luân phiên.',
    'Slideshow được đối chiếu theo 84 ảnh và 159 checkpoint đã ghi trong manifest; chưa chứng minh mọi chuỗi preset và mọi tổ hợp chữ/sticker/crop.',
  ],
  summary: { rows: rows.length, passed: rows.filter(r => r.visual === 'đạt').length, failed: failed.length, notRun: missingResults.length,
    timerDependent: timerRows.length, timerCaptured: timerRows.filter(r => r.visual !== 'chưa chạy').length,
    timerBehaviorPassed: timerRows.filter(r => r.e2e === 'đạt').length,
    timerAccepted: timerRows.length - pendingTimers.length },
  rows,
  modules,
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
  const trustedAssets = JSON.parse(fs.readFileSync(rel('src/assets/reference.generated.json'), 'utf8')).assets;
  const violations = new Set(files.filter(f => /\.(js|css|html)$/.test(f)).flatMap(f => auditBuildText(fs.readFileSync(f, 'utf8'), f, trustedAssets)));
  for (const label of violations) problems.push(`dist/ chứa ${label}`);
}

// 5. Công cụ xuất video.
try { execFileSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-hide_banner', '-encoders'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().includes('libx264') || problems.push('FFmpeg thiếu libx264'); }
catch { problems.push('Không tìm thấy FFmpeg (cài ffmpeg hoặc đặt FFMPEG_PATH)'); }
const chrome = browserPath();
if (!chrome || !fs.existsSync(chrome)) problems.push('Không tìm thấy Chromium cho bộ xuất video (npx playwright install chromium hoặc đặt CHROMIUM_PATH)');

const summary = rows.filter(r => r.visual === 'đạt').length;
console.log(`Bảng nghiệm thu: ${summary}/${rows.length} dòng đạt pixel; ${timerRows.length} dòng phụ thuộc bộ hẹn giờ (${timerRows.length - pendingTimers.length} đã nghiệm thu); ${rows.filter(r => r.review === 'đã duyệt').length} dòng đã duyệt bằng mắt → tests/visual/parity-manifest.json`);
for (const n of notes) console.log('Ghi chú:', n);
if (problems.length) {
  console.error(`\nChưa đủ điều kiện bàn giao (${problems.length} vấn đề):`);
  for (const p of problems.slice(0, 60)) console.error(' -', p);
  if (problems.length > 60) console.error(` … và ${problems.length - 60} vấn đề khác`);
  process.exit(1);
}
console.log('Đủ điều kiện bàn giao.');
