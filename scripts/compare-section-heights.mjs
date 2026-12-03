// Chẩn đoán: chiều cao từng phần tử cấp đầu dưới .tpl-root, trang nguồn lưu trữ so với bản local, sau khi mở thiệp.
// Dùng: node scripts/compare-section-heights.mjs [--w=390] [id ...]   (cần dist/ đã build)
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process';
import { chromium } from 'playwright'; import { browserPath } from '../server/exports/browser.mjs';
const args = process.argv.slice(2);
const W = Number((args.find(a => a.startsWith('--w=')) || '--w=390').slice(4)), H = W === 390 ? 844 : W === 768 ? 1024 : 900;
const root = path.resolve('research/invio-assets');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'reference-data.json'), 'utf8'));
const generated = JSON.parse(fs.readFileSync('src/assets/reference.generated.json', 'utf8'));
const urls = new Map(manifest.downloadedAssets.map(a => [a.url, a]));
const paths = new Map(manifest.downloadedAssets.filter(a => a.url.startsWith('https://invio.click/')).map(a => [new URL(a.url).pathname, a]));
const ids = catalog.templates.items.map(t => t.id).filter(id => !args.filter(a => !a.startsWith('--')).length || args.includes(id));
const port = 44201; const srv = spawn(process.execPath, ['scripts/test-server.mjs'], { env: { ...process.env, TEST_PORT: String(port) }, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 2500));
const browser = await chromium.launch({ executablePath: browserPath() });
const DEPTH = Number(process.env.SECTION || -1);
const measure = (depth) => depth >= 0 ? (() => { const sec = Array.from(document.querySelector('.tpl-root')?.children || []).filter(e => !e.matches('.lx-gate, .dk, [data-reference-gate]'))[depth]; const out = []; const walk = (e, d) => { if (d > 3) return; for (const c of e.children) { const r = c.getBoundingClientRect(); out.push({ cls: '  '.repeat(d) + c.tagName.toLowerCase() + '.' + ((Array.from(c.classList).find(x => /__/.test(x)) || c.classList[0] || '').replace(/__.*/, '')) + ' ' + (c.textContent || '').trim().slice(0, 30), h: Math.round(r.height) }); walk(c, d + 1); } }; if (sec) walk(sec, 0); return out; })() :  Array.from(document.querySelector('.tpl-root')?.children || []).filter(e => !e.matches('.lx-gate, .dk, [data-reference-gate]')).map(e => { const r = e.getBoundingClientRect(); return { cls: (Array.from(e.classList).find(c => /__/.test(c)) || e.tagName).replace(/__.*/, ''), h: Math.round(r.height) }; });
async function open(page, local) {
  const gate = page.locator(local ? '[data-reference-gate]' : '.lx-gate, .tpl-root > section[class*="style_gate__"]').first();
  if (await gate.count() && await gate.isVisible()) {
    const target = local ? gate : page.locator('.lx-gate :is(button,[role=button]), .tpl-root > section[class*="style_gate__"] :is(button,[role=button])').first();
    await (await target.count() ? target : gate).click({ force: true });
    await gate.waitFor({ state: 'detached', timeout: 12000 }).catch(() => {});
  } else if (await page.locator('[data-opener]').count()) await page.locator('[data-opener]').first().click({ force: true });
  await page.keyboard.press('Shift'); await page.waitForTimeout(1500);
}
try {
  for (const id of ids) {
    const out = {};
    for (const side of ['source', 'local']) {
      const ctx = await browser.newContext({ viewport: { width: W, height: H } });
      if (side === 'source') await ctx.route('**/*', route => {
        const url = route.request().url(); const a = urls.get(url) || (url.startsWith('https://invio.click/') ? paths.get(new URL(url).pathname) : null);
        if (a && fs.existsSync(path.join(root, a.file))) return route.fulfill({ status: 200, contentType: a.contentType || undefined, path: path.join(root, a.file) });
        if (generated.assets.some(x => x.replacementFor === url)) return route.fulfill({ status: 404, body: '' });
        return route.abort();
      });
      await ctx.addInitScript(() => { try { localStorage.setItem('invio-consent', JSON.stringify({ analytics: false, at: 1, v: 1 })); } catch {} });
      const page = await ctx.newPage();
      await page.goto(side === 'source' ? `https://invio.click/mau/${id}/xem` : `http://127.0.0.1:${port}/mau/invio/${id}?fullscreen=1`, { waitUntil: 'load' });
      await page.waitForTimeout(3000); await open(page, side === 'local');
      out[side] = await page.evaluate(measure, DEPTH);
      await ctx.close();
    }
    const n = Math.max(out.source.length, out.local.length); const rows = []; let cum = 0;
    for (let i = 0; i < n; i++) {
      const s = out.source[i], l = out.local[i];
      const d = (l?.h ?? 0) - (s?.h ?? 0); cum += d;
      if (DEPTH >= 0) rows.push(`${s?.cls ?? '—'} [${s?.h}] | ${l?.cls ?? '—'} [${l?.h}]`); else if (Math.abs(d) > 2 || s?.cls !== l?.cls) rows.push(`#${i} ${s?.cls ?? '—'}(${s?.h ?? '-'}) vs ${l?.cls ?? '—'}(${l?.h ?? '-'}) Δ${d} Σ${cum}`);
    }
    console.log(`${id}: ${rows.length ? rows.join(DEPTH >= 0 ? '\n' : ' | ') : 'khớp'}`);
  }
} finally { await browser.close(); srv.kill(); }
