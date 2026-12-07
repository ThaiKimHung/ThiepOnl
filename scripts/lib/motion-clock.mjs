// Điều khiển thời gian hoạt ảnh mở thiệp, dùng CHUNG cho chụp nguồn
// (scripts/capture-template-motion-baselines.mjs) và so sánh bản local (tests/visual/template-motion.spec.ts).
//  - Hẹn giờ/GSAP/rAF/Date: page.clock đứng yên từ trước khi tải trang, chỉ chạy bằng runFor theo bước cố định.
//  - Hoạt ảnh CSS/transition/WAAPI không theo page.clock: sau mỗi bước đều bị tạm dừng và đặt currentTime
//    = thời gian ảo đã trôi từ lúc xuất hiện (hoạt ảnh bị CSS cho dừng thì không cộng thời gian).
//  - Hoạt ảnh lặp vô hạn (trôi, lắc, lấp lánh): đóng tại currentTime = số ms kể từ lúc bấm mở (trước khi bấm: 0).
// Không che vùng nào, không tắt/bỏ hoạt ảnh.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const compare = require(fileURLToPath(new URL('../../node_modules/playwright-core/lib/server/utils/comparators.js', import.meta.url))).getComparator('image/png');

/** Tỷ lệ pixel khác theo bộ so ảnh của Playwright (threshold 0,2); khác kích thước = 1. */
export function pixelRatio(actual, expected, { width, height }) {
  const result = compare(actual, expected, { threshold: 0.2, maxDiffPixels: 0 });
  if (!result) return 0;
  const match = result.errorMessage.match(/(\d+) pixels \(ratio/);
  return match && !/Expected an image/.test(result.errorMessage) ? Number(match[1]) / (width * height) : 1;
}

export const STEP = 20;
export const SETTLE_MS = 3500;
export const SETTLE_STEP = 100;
export const SHIFT_AT = 300; // như capture-reference-baselines: phím Shift huỷ lượt tự cuộn sau nút mở trong bìa
export const QUIET_MS = 800; // khoảng lặng kết thúc đợt hoạt ảnh mở (đổi ảnh tự động về sau không tính)
export const SOURCE_GATE = '.lx-gate, .tpl-root > section[class*="style_gate__"]';
export const SOURCE_OPENER = '.tpl-root > :not(.lx-gate) [data-opener]';
export const LOCAL_GATE = '[data-reference-gate]';
export const LOCAL_OPENER = '[data-opener]';
export const PHASES = ['t0', 'tmid', 'tend'];

/** Gọi TRƯỚC page.goto. Mọi script khởi tạo đặt ở context để chạy trước đồng hồ giả (giữ rAF thật). */
export async function installMotionClock(page, clockTime) {
  const context = page.context();
  await context.addInitScript(() => {
    window.__nativeRaf = window.requestAnimationFrame.bind(window);
    try { localStorage.setItem('invio-consent', JSON.stringify({ analytics: false, at: 1, v: 1 })); } catch { /* bỏ qua */ }
    let seed = 1234567;
    Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  });
  await page.clock.install({ time: new Date(clockTime - 60000) });
  await page.clock.pauseAt(new Date(clockTime));
  // performance.now và rAF giả của Playwright lệch nhau ~1ms giữa các lần tải (do phát lại nhật ký đồng hồ),
  // đủ làm tween JS khác khung. Date.now giả thì chính xác: suy cả hai từ Date.now + setTimeout giả.
  await context.addInitScript(start => {
    const elapsed = () => Date.now() - start;
    Object.defineProperty(window.performance, 'now', { configurable: true, value: elapsed });
    window.requestAnimationFrame = callback => window.setTimeout(() => callback(elapsed()), 16 - (elapsed() % 16));
    window.cancelAnimationFrame = id => window.clearTimeout(id);
  }, clockTime);
}

/** Chờ (thời gian thật) hai khung vẽ: React, observer và việc tạo hoạt ảnh CSS kịp diễn ra; đồng hồ ảo vẫn đứng. */
const frames = page => page.evaluate(() => new Promise(done => window.__nativeRaf(() => window.__nativeRaf(() => done(null)))));

/** Tạm dừng mọi hoạt ảnh và đặt đúng thời điểm. dt: thời gian ảo vừa trôi; since: ms từ lúc bấm (null = chưa bấm). */
function syncInPage({ dt, since }) {
  const records = (window.__motion ||= new WeakMap());
  let fresh = 0;
  for (const animation of document.getAnimations()) {
    const effect = animation.effect;
    if (!effect) continue;
    const timing = effect.getComputedTiming();
    let held = false;
    if (animation.constructor.name === 'CSSAnimation' && effect.target) {
      const style = getComputedStyle(effect.target, effect.pseudoElement || null);
      const names = style.animationName.split(',').map(s => s.trim());
      const states = style.animationPlayState.split(',').map(s => s.trim());
      const index = names.indexOf(animation.animationName);
      held = index >= 0 && states[index % states.length] === 'paused';
    }
    let record = records.get(animation);
    if (record?.done && animation.playState === 'running') record = undefined;
    if (!record) {
      record = { elapsed: 0, born: since, done: false }; records.set(animation, record); fresh++;
      // Khoảng hoạt động của hoạt ảnh hữu hạn sinh ra sau cú bấm (để đo lúc kết thúc phần mở).
      if (since !== null && !held && Number.isFinite(timing.endTime) && timing.endTime > 0) window.__activity?.spans.push([since, since + Number(timing.endTime)]);
    }
    else if (!held) record.elapsed += dt * Math.abs(animation.playbackRate || 1);
    if (record.done) continue;
    if (timing.iterations === Infinity || timing.endTime === Infinity) {
      animation.pause();
      animation.currentTime = held ? 0 : Math.max(0, since ?? 0);
      continue;
    }
    if (!held && record.elapsed >= Number(timing.endTime)) { record.done = true; animation.finish(); }
    else { animation.pause(); animation.currentTime = record.elapsed; }
  }
  // SMIL trong SVG không nằm trong getAnimations.
  for (const svg of document.querySelectorAll('svg')) {
    if (!svg.querySelector('animate, animateTransform, animateMotion, set')) continue;
    svg.pauseAnimations(); svg.setCurrentTime(Math.max(0, since ?? 0) / 1000);
  }
  for (const video of document.querySelectorAll('video')) { video.pause(); video.currentTime = Math.max(0, since ?? 0) / 1000; }
  const activity = window.__activity;
  if (activity) {
    for (const el of activity.changed) { if (!activity.mutations.has(el)) activity.mutations.set(el, []); activity.mutations.get(el).push(since); }
    activity.changed.clear();
  }
  return { fresh };
}

/** Ảnh (thẻ img và nền CSS) đang trong khung nhìn đã tải, giải mã; phông đã sẵn sàng. */
async function decodeVisible(page) {
  await page.evaluate(async () => {
    const inView = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth; };
    const waits = Array.from(document.images).filter(inView).map(img => img.decode().catch(() => {}));
    const urls = new Set();
    for (const el of document.querySelectorAll('body *')) {
      if (!inView(el)) continue;
      for (const pseudo of [null, '::before', '::after']) {
        for (const match of getComputedStyle(el, pseudo).backgroundImage.matchAll(/url\("([^"]+)"\)/g)) urls.add(match[1]);
      }
    }
    for (const url of urls) { const img = new Image(); img.src = url; waits.push(img.decode().catch(() => {})); }
    await Promise.all(waits);
    await document.fonts.ready;
  });
}

/**
 * Chromium đôi khi giữ bản raster ảnh trống (ảnh có filter trong hoạt ảnh lồng nhau) khi nhiều trang chạy song song.
 * Đổi will-change rồi trả lại để vẽ lại; thuộc tính này không tạo transition nên không đổi thời điểm hoạt ảnh.
 */
async function reraster(page) {
  await page.evaluate(() => {
    window.__reraster = Array.from(document.images).filter(img => { const r = img.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; })
      .map(img => { const previous = img.style.willChange; img.style.willChange = 'transform'; return [img, previous]; });
  });
  await frames(page);
  await page.evaluate(() => { for (const [img, previous] of window.__reraster) img.style.willChange = previous; });
  await frames(page);
}

export function motionDriver(page) {
  let since = null;
  const sync = dt => page.evaluate(syncInPage, { dt, since });
  const step = async ms => {
    await page.clock.runFor(ms);
    if (since !== null) since += ms;
    await frames(page);
    await sync(ms);
  };
  /** Lặp tới khi không còn hoạt ảnh mới xuất hiện (render bất đồng bộ), không cho thời gian trôi. */
  const stabilise = async () => {
    for (let i = 0; i < 10; i++) { await frames(page); if (!(await sync(0)).fresh) return; }
  };
  return {
    get since() { return since; },
    /**
     * Lúc kết thúc đợt hoạt ảnh mở: gộp khoảng hoạt ảnh hữu hạn và lần đổi style/class (GSAP) từ cú bấm,
     * dừng ở khoảng lặng đầu tiên ≥ QUIET_MS. Phần tử còn đổi liên tục tới trần quan sát là hiệu ứng lặp, bỏ qua.
     */
    openingEnd: cap => page.evaluate(({ cap, quiet }) => {
      const spans = [...window.__activity.spans];
      for (const times of window.__activity.mutations.values()) if (times[times.length - 1] < cap - 300) for (const t of times) spans.push([t, t]);
      let end = 0;
      for (const [start, stop] of spans.sort((a, b) => a[0] - b[0])) { if (start > end + quiet) break; end = Math.max(end, stop); }
      return end;
    }, { cap, quiet: QUIET_MS }),
    /** Sau load: chờ thật cho mạng/phông/nhạc, rồi chạy SETTLE_MS thời gian ảo như nhau ở hai phía. */
    async settle() {
      await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
      await decodeVisible(page);
      // Nhạc tự phát phụ thuộc thời gian thật: chờ trước khi cho đồng hồ ảo chạy (gợi ý "bật nhạc" hẹn 400ms).
      if (await page.locator('.dk-music, .lx-music').count()) await page.locator('.dk-music.on, .lx-music.on').first().waitFor({ state: 'attached', timeout: 2500 }).catch(() => {});
      await stabilise();
      for (let t = 0; t < SETTLE_MS; t += SETTLE_STEP) await step(SETTLE_STEP);
      await decodeVisible(page);
      await stabilise();
    },
    async click(gateSelector, openerSelector) {
      await page.evaluate(() => {
        const activity = window.__activity = { spans: [], mutations: new Map(), changed: new Set() };
        new MutationObserver(list => { for (const m of list) activity.changed.add(m.target); }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
      });
      const gate = page.locator(gateSelector).first();
      if (await gate.count() && await gate.isVisible()) {
        const target = page.locator(`:is(${gateSelector}) :is(button, [role=button])`).first();
        if (await target.count()) await target.click({ timeout: 5000, force: true }); else await gate.click({ timeout: 5000, force: true });
      } else await page.locator(openerSelector).first().click({ timeout: 5000, force: true });
      since = 0;
      // Nhạc bật bởi cú bấm: trạng thái nút nhạc đổi theo thời gian thật.
      if (await page.locator('.dk-music, .lx-music').count()) await page.locator('.dk-music.on, .lx-music.on').first().waitFor({ state: 'attached', timeout: 2500 }).catch(() => {});
      await stabilise();
    },
    /** Chạy tới mốc t (ms từ lúc bấm) theo lịch bước cố định; shift: nhấn Shift tại SHIFT_AT. */
    async runTo(t, { shift = false, onStep } = {}) {
      while (since < t) {
        const next = Math.min(t, since + STEP, shift && since < SHIFT_AT ? SHIFT_AT : Infinity);
        await step(next - since);
        if (shift && since === SHIFT_AT) { await page.keyboard.press('Shift'); await stabilise(); }
        if (onStep) await onStep(since);
      }
    },
    async capture() {
      await stabilise();
      await decodeVisible(page);
      await reraster(page);
      await stabilise();
      // Không dùng animations:'disabled' (sẽ tua hết hoạt ảnh); caret 'initial' để không chèn style gây transition mới.
      return page.screenshot({ animations: 'allow', caret: 'initial' });
    },
  };
}
