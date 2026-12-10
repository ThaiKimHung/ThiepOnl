// Chụp baseline NGUỒN cho hoạt ảnh mở thiệp (đầu / giữa / cuối) từ kho lưu trữ, chạy ngoại tuyến như
// capture-reference-baselines.mjs. Chỉ trang nguồn được ghi làm baseline, không bao giờ ảnh local.
// Dùng: node scripts/capture-template-motion-baselines.mjs [--viewports=390x844,1440x900] [--workers=3] [--verify] [id ...]
//  - Mặc định cả 390x844 và 1440x900.
//  - Mỗi mẫu được chụp HAI lần ở hai phiên độc lập; chỉ ghi baseline khi mọi mốc lệch ≤ 0,1% (threshold 0,2).
//  - --verify: chụp lại và so với baseline đã ghi (chứng minh tái lập được), không ghi gì vào tests/.
// Kết quả GỘP vào tests/visual/template-motion-baselines/source-manifest.json theo (id, viewport, mốc);
// mẫu không chụp lại giữ nguyên dòng và hash cũ.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { chromium } from 'playwright';
import { browserPath } from '../server/exports/browser.mjs';
import { installMotionClock, motionDriver, pixelRatio, PHASES, QUIET_MS, SETTLE_MS, SETTLE_STEP, SHIFT_AT, SOURCE_GATE, SOURCE_OPENER, STEP } from './lib/motion-clock.mjs';

const THRESHOLD = 0.2, MAX_REPEAT_RATIO = 0.001, CAP_MS = 10000;

const root = path.resolve('research/invio-assets');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'reference-data.json'), 'utf8'));
const generated = JSON.parse(fs.readFileSync('src/assets/reference.generated.json', 'utf8'));
const openers = JSON.parse(fs.readFileSync('src/templates/generated/openers.json', 'utf8'));
const urls = new Map(manifest.downloadedAssets.map(a => [a.url, a]));
const paths = new Map(manifest.downloadedAssets.filter(a => a.url.startsWith('https://invio.click/')).map(a => [new URL(a.url).pathname, a]));
const sha = value => crypto.createHash('sha256').update(value).digest('hex');

const args = process.argv.slice(2);
const option = (name, fallback) => (args.find(a => a.startsWith(`--${name}=`)) || `--${name}=${fallback}`).slice(name.length + 3);
const verify = args.includes('--verify');
const selected = args.filter(a => !a.startsWith('--'));
const viewports = option('viewports', '390x844,1440x900').split(',').map(v => { const [width, height] = v.split('x').map(Number); return { width, height }; });
const workers = Number(option('workers', '3'));
const ids = catalog.templates.items.map(t => t.id).filter(id => !selected.length || selected.includes(id));

const output = path.resolve('tests/visual/template-motion-baselines');
const manifestFile = path.join(output, 'source-manifest.json');
const previous = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : { rows: [], errors: [] };
const keyOf = r => `${r.id}@${r.size.width}x${r.size.height}@${r.phase}`;
const rows = new Map(previous.rows.map(r => [keyOf(r), r]));
const errors = new Map((previous.errors || []).map(e => [`${e.id}@${e.viewport}`, e]));

/** Trang nguồn lưu trữ, mọi request được trả từ kho; ngoài kho thì chặn và ghi lại. */
async function withSource(browser, id, viewport, clockTime, run) {
  const context = await browser.newContext({ viewport });
  const missing = new Set();
  try {
    await context.route('**/*', async route => {
      const url = route.request().url(); const asset = urls.get(url) || (url.startsWith('https://invio.click/') ? paths.get(new URL(url).pathname) : null);
      if (asset && fs.existsSync(path.join(root, asset.file))) return route.fulfill({ status: 200, contentType: asset.contentType || undefined, path: path.join(root, asset.file), headers: { 'access-control-allow-origin': '*' } });
      if (generated.assets.some(a => a.replacementFor === url)) return route.fulfill({ status: 404, body: '' }); // nguồn thật trả 404 ở đây
      if (/google-analytics|googletagmanager|cloudflareinsights|\/api\//i.test(url)) return route.abort();
      if (!url.startsWith('data:') && !url.startsWith('blob:')) missing.add(url);
      return route.abort();
    });
    const page = await context.newPage();
    await installMotionClock(page, clockTime);
    await page.goto(`https://invio.click/mau/${id}/xem`, { waitUntil: 'load', timeout: 30000 });
    const driver = motionDriver(page);
    await driver.settle();
    // Không chụp trạng thái nhạc bị chặn ("Chạm để bật nhạc", SOUND OFF, chú thích đĩa): lỗi rõ ràng cho dòng này.
    if (await page.locator('.dk-music, .lx-music').count() && !(await page.locator('.dk-music.on, .lx-music.on').count()))
      throw new Error('nhạc nguồn không tự phát (.dk-music.on không xuất hiện); không chụp trạng thái bị chặn');
    return await run(page, driver, missing);
  } finally { await context.close(); }
}

/** Mốc thời gian của mẫu, đo trên nguồn: màn mở theo leaveMs/lúc bị gỡ; nút trong bìa theo hoạt ảnh quan sát được. */
async function planFor(browser, id, viewport, clockTime) {
  return withSource(browser, id, viewport, clockTime, async (page, driver) => {
    const gate = page.locator(SOURCE_GATE).first();
    const hasGate = await gate.count() > 0 && await gate.isVisible();
    if (!hasGate && !(await page.locator(SOURCE_OPENER).count())) return null;
    const leaveMs = hasGate ? openers[id]?.leaveMs || 0 : 0;
    const opening = hasGate ? (leaveMs ? 'gate' : 'persistent-gate') : 'opener';
    const shift = opening === 'opener';
    await driver.click(SOURCE_GATE, SOURCE_OPENER);
    let detach = null;
    const watch = async since => { if (opening === 'gate' && detach === null && await page.locator(SOURCE_GATE).count() === 0) detach = since; };
    await driver.runTo(opening === 'gate' ? leaveMs + 400 : CAP_MS, { shift, onStep: watch });
    if (opening === 'gate') {
      if (detach === null) throw new Error(`màn mở chưa bị gỡ sau ${leaveMs + 400}ms`);
      return { opening, shift, leaveMs, sourceDetachMs: detach, animationEndMs: null,
        times: { t0: STEP, tmid: Math.round(leaveMs / 2 / STEP) * STEP, tend: Math.ceil(Math.max(leaveMs, detach) / 100) * 100 + 100 } };
    }
    const end = await driver.openingEnd(CAP_MS);
    const tend = Math.min(CAP_MS, Math.max(400, Math.ceil(end / 100) * 100 + 100));
    return { opening, shift, leaveMs: null, sourceDetachMs: null, animationEndMs: Math.round(end),
      times: { t0: STEP, tmid: Math.round(tend / 200) * 100, tend } };
  });
}

async function shoot(browser, id, viewport, clockTime, plan) {
  return withSource(browser, id, viewport, clockTime, async (page, driver, missing) => {
    await driver.click(SOURCE_GATE, SOURCE_OPENER);
    const images = {};
    for (const phase of PHASES) { await driver.runTo(plan.times[phase], { shift: plan.shift }); images[phase] = await driver.capture(); }
    return { images, missing: [...missing] };
  });
}

// Nhạc luôn ở trạng thái đang phát (như bản local và capture-reference-baselines.mjs): bỏ chặn tự phát; withSource báo lỗi nếu .on không xuất hiện.
const browser = await chromium.launch({ headless: true, executablePath: browserPath(), args: ['--autoplay-policy=no-user-gesture-required'] });
const failures = [];
const queue = ids.flatMap(id => viewports.map(viewport => ({ id, viewport })));
async function one({ id, viewport }) {
  const size = `${viewport.width}x${viewport.height}`;
  const existing = PHASES.map(phase => rows.get(keyOf({ id, size: viewport, phase }))).filter(Boolean);
  try {
    if (verify) {
      if (existing.length !== PHASES.length) return;
      const [first] = existing;
      const plan = { shift: first.shift, times: Object.fromEntries(existing.map(r => [r.phase, r.tMs])) };
      const { images } = await shoot(browser, id, viewport, Date.parse(first.clockTime), plan);
      const results = PHASES.map(phase => {
        const row = existing.find(r => r.phase === phase); const file = fs.readFileSync(path.join(output, row.baseline));
        if (sha(file) !== row.baselineSha256) throw new Error(`hash baseline ${row.baseline} khác manifest`);
        const value = pixelRatio(images[phase], file, viewport);
        if (value > MAX_REPEAT_RATIO) {
          failures.push(`${id} ${size} ${phase}: ${(value * 100).toFixed(3)}%`);
          const dir = path.resolve('test-results/template-motion-verify', id); fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(path.join(dir, `${size}-${phase}.png`), images[phase]);
        }
        return `${phase}@${row.tMs}ms=${(value * 100).toFixed(4)}%${images[phase].equals(file) ? ' (trùng byte)' : ''}`;
      });
      console.log('verify', id, size, results.join(' | '));
      return;
    }
    const source = paths.get(`/mau/${id}/xem`);
    const clockTime = Math.floor(Date.now() / 1000) * 1000;
    const plan = await planFor(browser, id, viewport, clockTime);
    if (!plan) return;
    const first = await shoot(browser, id, viewport, clockTime, plan);
    const second = await shoot(browser, id, viewport, clockTime, plan);
    const repeat = Object.fromEntries(PHASES.map(phase => [phase, pixelRatio(second.images[phase], first.images[phase], viewport)]));
    const summary = PHASES.map(phase => `${phase}@${plan.times[phase]}ms=${(repeat[phase] * 100).toFixed(4)}%${first.images[phase].equals(second.images[phase]) ? ' (trùng byte)' : ''}`).join(' | ');
    const unstable = PHASES.filter(phase => repeat[phase] > MAX_REPEAT_RATIO);
    if (unstable.length) {
      const dir = path.resolve('test-results/template-motion-verify', id); fs.mkdirSync(dir, { recursive: true });
      for (const phase of unstable) { fs.writeFileSync(path.join(dir, `${size}-${phase}-a.png`), first.images[phase]); fs.writeFileSync(path.join(dir, `${size}-${phase}-b.png`), second.images[phase]); }
      throw new Error(`hai lần chụp nguồn không khớp: ${summary}`);
    }
    fs.mkdirSync(path.join(output, id), { recursive: true });
    for (const phase of PHASES) {
      const baseline = `${id}/${size}-${phase}.png`;
      fs.writeFileSync(path.join(output, baseline), first.images[phase]);
      rows.set(keyOf({ id, size: viewport, phase }), {
        id, size: viewport, phase, tMs: plan.times[phase], baseline, baselineSha256: sha(first.images[phase]),
        opening: plan.opening, shift: plan.shift, leaveMs: plan.leaveMs, sourceDetachMs: plan.sourceDetachMs, animationEndMs: plan.animationEndMs,
        sourceUrl: `https://invio.click/mau/${id}/xem`, sourceHtmlSha256: source?.sha256,
        clockTime: new Date(clockTime).toISOString(), capturedAt: new Date().toISOString(), chromium: browser.version(),
        determinism: { captures: 2, threshold: THRESHOLD, maxRatio: MAX_REPEAT_RATIO, ratio: repeat[phase], identicalBytes: first.images[phase].equals(second.images[phase]) },
        missing: first.missing, review: 'pending',
      });
    }
    errors.delete(`${id}@${size}`);
    console.log('captured', id, size, plan.opening, plan.sourceDetachMs == null ? '' : `gỡ@${plan.sourceDetachMs}ms leaveMs=${plan.leaveMs}`, summary);
  } catch (error) {
    failures.push(`${id} ${size}: ${error.message}`);
    if (!verify) errors.set(`${id}@${size}`, { id, viewport: size, error: String(error.message), at: new Date().toISOString() });
    console.error('LỖI', id, size, error.message);
  }
}
try {
  await Promise.all(Array.from({ length: workers }, async () => { for (let job; (job = queue.shift());) await one(job); }));
} finally {
  await browser.close();
  if (!verify) {
    const order = catalog.templates.items.map(t => t.id);
    const sorted = [...rows.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id) || a.size.width - b.size.width || PHASES.indexOf(a.phase) - PHASES.indexOf(b.phase));
    fs.mkdirSync(output, { recursive: true });
    fs.writeFileSync(manifestFile, JSON.stringify({
      generatedAt: new Date().toISOString(),
      method: {
        source: 'kho research/invio-assets, ngoại tuyến; Math.random gieo cố định; invio-consent chỉ cần thiết',
        clock: `page.clock đứng yên từ trước khi tải (performance.now và rAF suy từ Date.now giả); sau load chạy ${SETTLE_MS}ms (bước ${SETTLE_STEP}ms), sau bấm chạy bước ${STEP}ms`,
        animations: 'CSS/transition/WAAPI tạm dừng sau mỗi bước, currentTime = thời gian ảo từ lúc xuất hiện; lặp vô hạn: currentTime = ms từ lúc bấm',
        milestones: `t0 = ${STEP}ms (khung đầu sau bấm). Màn mở: tmid = leaveMs/2, tend = max(leaveMs, lúc nguồn gỡ màn mở) làm tròn 100ms + 100ms. Nút trong bìa/màn mở không gỡ: tend = lúc hết đợt hoạt ảnh quan sát trên nguồn (khoảng lặng đầu ≥ ${QUIET_MS}ms, bỏ hiệu ứng lặp) + 100ms, tmid = tend/2`,
        shift: `nút mở trong bìa: nhấn Shift tại ${SHIFT_AT}ms (huỷ tự cuộn)`,
        masking: 'không che vùng nào',
      },
      rows: sorted, errors: [...errors.values()],
    }, null, 2) + '\n');
  }
}
if (failures.length) { console.error(`\n${failures.length} vấn đề:\n - ${failures.join('\n - ')}`); process.exit(1); }
console.log(verify ? 'Xác minh tái lập: mọi mốc lệch ≤ 0,1%.' : 'Hoàn tất chụp nguồn.');
