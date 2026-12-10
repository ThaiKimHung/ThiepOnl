import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const item = (file, title) => ({ file: `tests/e2e/${file}.spec.ts`, title });
export function behaviorRequirements(kind, row) {
  if (kind === 'template') return [item('reference-acceptance', `reference acceptance ${row.id} ${row.viewport}`),
    ...(row.id === 'vintage-1' ? [item('reference-persistent-gate', 'persistent vintage envelope permits scrolling before opening and never schedules automatic scrolling')] : []),
    // Nút đĩa than của hong-phan là nút bật/tắt nhạc thật (chunk 9972): phải có test bấm → tắt → bấm → phát.
    ...(row.id === 'hong-phan' ? [
      'hong-phan vinyl toggles music exactly once per click when music is blocked until the first tap',
      'hong-phan vinyl in the preview with its opening gate: click → pause → click → play',
      'hong-phan vinyl without music only flips its own state like the source',
    ].map(title => item('reference-music-toggle', title)) : []),
    ...(row.id === 'ngoc-trai' ? [
      'ngoc-trai interaction bar appears after opening and opens RSVP',
      'preview wishes do not post and hearts persist',
      'live bar respects disabled options and submits wishes',
      'gift opens its sheet and failed wish submission preserves text',
      'reduced-motion preview shows reference demo bubbles without heart animation',
      'live wish cannot be submitted twice while the request is pending',
    ].map(title => item('reference-bar', title)) : []),
  ];
  const workflow = item('personal-workflow', 'personal_workflow_preserves_all_modules');
  if (kind === 'slideshow') return [
    item('slideshow-renderer', 'all source transition shaders compile and draw in Chromium'),
    item('slideshow-renderer', 'source drawing core renders 28 layouts in three aspects and replays explicit time'),
    item('slideshow-editor', 'advanced layout changes are saved as V2 and survive reload'),
    item('slideshow-editor', 'exporting untouched default slideshow saves it before creating the job'),
    item('slideshow-editor', 'font loading failure is shown instead of silently exporting fallback text'), workflow,
  ];
  if (kind === 'led') return [
    item('led-workflow', 'LED reference choice and text survive revision save and reload'),
    item('led-workflow', 'LED synth source creates playable audio without inheriting wedding music'),
    item('reference-network', 'production_uses_local_reference_assets: 3 mẫu LED tham chiếu (trình sửa + màn chiếu)'), workflow,
  ];
  return [];
}

export function assessBehaviorEvidence(report, required, fingerprint, specFingerprint) {
  if (!fingerprint || !specFingerprint || !required.length || report?.buildFingerprint !== fingerprint ||
      report?.specFingerprint !== specFingerprint || report?.localBuild !== true || report?.status !== 'passed' ||
      !report?.checkedAt || !Array.isArray(report?.tests)) return 'chờ kiểm chứng';
  return required.every(want => report.tests.some(t => t.file === want.file && t.title === want.title &&
    t.project === 'chromium' && t.status === 'passed')) ? 'đạt' : 'chờ kiểm chứng';
}

export function behaviorSpecFingerprint(root = process.cwd()) {
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const file = path.join(dir, e.name); return e.isDirectory() ? walk(file) : [file];
  });
  const files = ['tests/e2e', 'tests/helpers'].flatMap(dir => walk(path.join(root, dir)));
  files.push(path.join(root, 'tests/visual/baselines/source-manifest.json'));
  const entries = files.map(file => [path.relative(root, file), crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')]).sort();
  return crypto.createHash('sha256').update(JSON.stringify(entries)).digest('hex');
}
