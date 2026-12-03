// Quan sát trang nguồn ĐÃ LƯU TRỮ (chặn mọi request ra ngoài, giống capture-reference-baselines):
// với các mẫu có nút mở nằm trong bìa ([data-opener]), ghi lại thay đổi class/thuộc tính sau khi bấm.
// Kết quả (dữ liệu tĩnh) ở src/templates/generated/openers.json; app chỉ áp lại thay đổi, không chạy code nguồn.
// Dùng: node scripts/extract-opener-states.mjs [id ...]
import fs from 'node:fs'; import path from 'node:path';
import { chromium } from 'playwright'; import { browserPath } from '../server/exports/browser.mjs';
const root = path.resolve('research/invio-assets');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'reference-data.json'), 'utf8'));
const generated = JSON.parse(fs.readFileSync('src/assets/reference.generated.json', 'utf8'));
const urls = new Map(manifest.downloadedAssets.map(a => [a.url, a]));
const paths = new Map(manifest.downloadedAssets.filter(a => a.url.startsWith('https://invio.click/')).map(a => [new URL(a.url).pathname, a]));
const selected = process.argv.slice(2);
const heroes = JSON.parse(fs.readFileSync('src/templates/generated/heroes.json', 'utf8'));
// Hai loại: nút mở nằm trong bìa ([data-opener], ngoài màn mở) và màn mở riêng (gate) — với loại sau ghi thay đổi trên bìa sau khi mở.
const ids = catalog.templates.items.map(t => t.id).filter(id => (!selected.length || selected.includes(id)) && (heroes[id]?.gate || fs.readFileSync(path.join(root, `files/invio.click/mau/${id}/xem/index.html`), 'utf8').includes('data-opener')));
// Gộp vào kết quả cũ: chạy với vài id không làm mất dữ liệu các mẫu khác.
const outFile = 'src/templates/generated/openers.json';
const out = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {};
const browser = await chromium.launch({ headless: true, executablePath: browserPath() });
// Khoá nhận dạng phần tử dùng chung với app (src/templates/opener.ts): thẻ + lớp nguồn đầu tiên + thứ tự trong bìa.
const snapshotFn = (heroCls) => {
  let hero = document.querySelector('[data-snap-hero]');
  if (!hero && heroCls) { hero = document.querySelector(`.tpl-root > .${heroCls}`); hero?.setAttribute('data-snap-hero', ''); }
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
    await page.goto(`https://invio.click/mau/${id}/xem`, { waitUntil: 'load' });
    await page.waitForTimeout(3500);
    const gateMode = !!heroes[id]?.gate;
    let leaveMs = 0;
    const heroCls = gateMode ? (heroes[id].hero.a.class || '').split(/\s+/)[0] : '';
    const before = await page.evaluate(snapshotFn, heroCls);
    if (!before) { console.log(id, 'không tìm thấy bìa'); await context.close(); continue; }
    if (gateMode) {
      const GATE = '.lx-gate, .tpl-root > section[class*="style_gate__"]';
      const target = page.locator(`:is(${GATE}) :is(button, [role=button])`).first();
      const t0 = Date.now();
      if (await target.count()) await target.click({ force: true }); else await page.locator(GATE).first().click({ force: true });
      // Thời gian màn mở rời đi (is-leaving + timeline riêng của mẫu) tới khi bị gỡ và mở khoá cuộn.
      await page.locator(GATE).first().waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
      const gone = await page.locator(GATE).count() === 0;
      // Màn mở không bị gỡ (vd vintage-1: màn mở chính là bìa) → không ghi, app dùng mặc định.
      leaveMs = gone ? Math.round((Date.now() - t0) / 50) * 50 : 0;
      await page.waitForTimeout(Math.max(0, 3000 - (Date.now() - t0)));
    } else {
      await page.locator('[data-opener]').first().click({ force: true }); // nút có hoạt ảnh lơ lửng
      await page.waitForTimeout(4500);
    }
    const after = await page.evaluate(snapshotFn, heroCls);
    const changes = [];
    for (const [key, b] of Object.entries(before || {})) {
      const a = after?.[key];
      if (!a) { changes.push({ key, removed: true }); continue; }
      const add = a.classes.filter(c => !b.classes.includes(c)), remove = b.classes.filter(c => !a.classes.includes(c));
      const change = { key };
      if (add.length) change.add = add; if (remove.length) change.remove = remove;
      if (a.on !== b.on) change.on = a.on;
      if (Object.keys(change).length > 1) changes.push(change);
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
