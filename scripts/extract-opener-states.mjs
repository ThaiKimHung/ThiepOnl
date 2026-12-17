// Quan sát trang nguồn ĐÃ LƯU TRỮ (chặn mọi request ra ngoài, giống capture-reference-baselines):
// với các mẫu có nút mở nằm trong bìa ([data-opener]), ghi lại thay đổi class/thuộc tính sau khi bấm.
// Kết quả (dữ liệu tĩnh) ở src/templates/generated/openers.json; app chỉ áp lại thay đổi, không chạy code nguồn.
// Dùng: node scripts/extract-opener-states.mjs [id ...]
import fs from 'node:fs'; import path from 'node:path';
import { chromium } from 'playwright'; import { browserPath } from '../server/exports/browser.mjs';
import { installMotionClock, motionDriver, SOURCE_GATE, SOURCE_OPENER } from './lib/motion-clock.mjs';
import { readReferenceTemplates } from './lib/reference-templates.mjs';
const root = path.resolve('research/invio-assets');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'reference-data.json'), 'utf8'));
const generated = JSON.parse(fs.readFileSync('src/assets/reference.generated.json', 'utf8'));
const urls = new Map(manifest.downloadedAssets.map(a => [a.url, a]));
const paths = new Map(manifest.downloadedAssets.filter(a => a.url.startsWith('https://invio.click/')).map(a => [new URL(a.url).pathname, a]));
const selected = process.argv.slice(2);
const heroes = readReferenceTemplates();
// Hai loại: nút mở nằm trong bìa ([data-opener], ngoài màn mở) và màn mở riêng (gate) — với loại sau ghi thay đổi trên bìa sau khi mở.
const ids = catalog.templates.items.map(t => t.id).filter(id => (!selected.length || selected.includes(id)) && (heroes[id]?.gate || fs.readFileSync(path.join(root, `files/invio.click/mau/${id}/xem/index.html`), 'utf8').includes('data-opener')));
// Gộp vào kết quả cũ: chạy với vài id không làm mất dữ liệu các mẫu khác.
const outFile = 'src/templates/generated/openers.json';
const out = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};
const CLOCK = Date.parse('2026-12-03T00:00:00Z');
const STOP = new Error('stop');
const browser = await chromium.launch({ headless: true, executablePath: browserPath() });
// Khoá nhận dạng phần tử dùng chung với app (src/templates/opener.ts): thẻ + lớp nguồn đầu tiên + thứ tự trong bìa.
const snapshotFn = (heroCls) => {
  let hero = document.querySelector('[data-snap-hero]');
  // Màn mở có thể dùng chung lớp nền với bìa (nhung-do): phải loại màn mở khi tìm bìa.
  if (!hero && heroCls) { hero = document.querySelector(`.tpl-root > .${heroCls}:not(.lx-gate):not([class*="style_gate__"])`); hero?.setAttribute('data-snap-hero', ''); }
  if (!hero) { const opener = document.querySelector('[data-opener]'); if (!opener || opener.closest('.lx-gate')) return null; hero = opener.closest('.tpl-root > *'); hero?.setAttribute('data-snap-hero', ''); }
  if (!hero) return null;
  const counts = {}; const map = {};
  for (const el of [hero, ...hero.querySelectorAll('*')]) {
    const cls = Array.from(el.classList).find(c => /__/.test(c)) || Array.from(el.classList)[0] || '';
    if (!cls) continue;
    const base = `${el.tagName.toLowerCase()}.${cls}`; const n = counts[base] = (counts[base] || 0) + 1; const key = `${base}#${n}`;
    map[key] = { classes: Array.from(el.classList), on: el.getAttribute('data-on'), hidden: el.hasAttribute('hidden') };
  }
  return map;
};
try {
  for (const id of ids) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route('**/*', route => {
      const url = route.request().url(); const asset = urls.get(url) || (url.startsWith('https://invio.click/') ? paths.get(new URL(url).pathname) : null);
      if (asset && fs.existsSync(path.join(root, asset.file))) return route.fulfill({ status: 200, contentType: asset.contentType || undefined, path: path.join(root, asset.file), headers: { 'access-control-allow-origin': '*' } });
      if (generated.assets.some(a => a.replacementFor === url)) return route.fulfill({ status: 404, body: '' });
      return route.abort();
    });
    await context.addInitScript(() => { try { localStorage.setItem('invio-consent', JSON.stringify({ analytics: false, at: 1, v: 1 })); } catch {} });
    const page = await context.newPage();
    const gateMode = !!heroes[id]?.gate;
    // Màn mở: đo bằng đồng hồ giả dùng chung với bộ so hoạt ảnh (tính từ lúc phát cú bấm tới khi màn mở bị gỡ).
    if (gateMode) await installMotionClock(page, CLOCK);
    await page.goto(`https://invio.click/mau/${id}/xem`, { waitUntil: 'load' });
    const driver = gateMode ? motionDriver(page) : null;
    if (driver) await driver.settle(); else await page.waitForTimeout(3500);
    let leaveMs = 0, during = null;
    const heroCls = gateMode ? (heroes[id].hero.a.class || '').split(/\s+/)[0] : '';
    const before = await page.evaluate(snapshotFn, heroCls);
    if (!before) { console.log(id, 'không tìm thấy bìa'); await context.close(); continue; }
    if (driver) {
      await driver.click(SOURCE_GATE, SOURCE_OPENER);
      // Thay đổi đã có ngay khi màn mở bắt đầu rời đi (vd style_go) phân biệt với thay đổi lúc gỡ màn mở.
      await driver.runTo(100);
      during = await page.evaluate(snapshotFn, heroCls);
      let detach = null;
      await driver.runTo(10000, { onStep: async since => {
        if (detach === null && await page.locator(SOURCE_GATE).count() === 0) detach = since;
        if (detach !== null) throw STOP;
      } }).catch(error => { if (error !== STOP) throw error; });
      // Màn mở không bị gỡ (vd vintage-1: màn mở chính là bìa) → 0, app dùng mặc định.
      leaveMs = detach ?? 0;
      if (detach !== null) await driver.runTo(Math.max(3000, detach + 1000));
    } else {
      await page.locator('[data-opener]').first().click({ force: true }); // nút có hoạt ảnh lơ lửng
      await page.waitForTimeout(4500);
    }
    const after = await page.evaluate(snapshotFn, heroCls);
    const changes = [];
    const diff = (b, a) => ({ add: a.classes.filter(c => !b.classes.includes(c)), remove: b.classes.filter(c => !a.classes.includes(c)) });
    for (const [key, b] of Object.entries(before || {})) {
      const a = after?.[key];
      if (!a) { changes.push({ key, removed: true }); continue; }
      const add = a.classes.filter(c => !b.classes.includes(c)), remove = b.classes.filter(c => !a.classes.includes(c));
      const change = { key };
      if (add.length) change.add = add; if (remove.length) change.remove = remove;
      if (a.on !== b.on) change.on = a.on;
      if (Object.keys(change).length > 1) {
        const mid = during?.[key];
        if (mid && add.length && add.every(c => diff(b, mid).add.includes(c))) change.early = true;
        changes.push(change);
      }
    }
    // DOM bìa sau khi mở (đã ổn định) để bộ sinh làm sạch thành heroOpen; bỏ style inline của thư viện hoạt ảnh.
    // Màn mở không bị gỡ sau khi bấm (vd vintage-1: màn mở là bìa) → lưu DOM màn mở đã mở để dựng lại.
    if (gateMode && !leaveMs) {
      const html = await page.evaluate(() => { const el = document.querySelector('.lx-gate, .tpl-root > section[class*="style_gate__"]')?.cloneNode(true); if (!el) return ''; el.querySelectorAll('[style]').forEach(e => { const st = e.getAttribute('style') || ''; if (/(^|;)\s*(translate|rotate|scale|visibility|opacity)\s*:/.test(st) && !/--/.test(st)) e.removeAttribute('style'); }); return el.outerHTML; });
      fs.mkdirSync('src/templates/generated/opened-gate', { recursive: true });
      fs.writeFileSync(`src/templates/generated/opened-gate/${id}.html`, html);
    }
    if (gateMode) { out[id] = { kind: 'gate', leaveMs, changes: changes.filter(c => !c.removed), observedAt: new Date().toISOString() }; console.log(id, 'màn mở:', out[id].changes.length, 'thay đổi trên bìa, rời đi', leaveMs, 'ms'); await context.close(); continue; }
    const html = await page.evaluate(() => { const el = document.querySelector('[data-snap-hero]')?.cloneNode(true); if (!el) return ''; el.removeAttribute('data-snap-hero'); el.querySelectorAll('[style]').forEach(e => { const st = e.getAttribute('style') || ''; if (/(^|;)\s*(translate|rotate|scale|visibility|opacity)\s*:/.test(st) && !/--/.test(st)) e.removeAttribute('style'); }); return el.outerHTML; });
    fs.mkdirSync('src/templates/generated/opened-hero', { recursive: true });
    fs.writeFileSync(`src/templates/generated/opened-hero/${id}.html`, html);
    out[id] = { kind: 'opener', changes, observedAt: new Date().toISOString() };
    console.log(id, changes.length, 'thay đổi');
    await context.close();
  }
} finally { await browser.close(); }
fs.writeFileSync(outFile, JSON.stringify(out, null, 1) + '\n');
