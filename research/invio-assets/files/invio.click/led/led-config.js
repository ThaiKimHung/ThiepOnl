/*
 * Áp cấu hình màn hình LED (lưu trong tài khoản Invio) lên trang sao-roi-N.html — dùng chung cho cả ba trang.
 *   window.__LED: cấu hình khi mở link trình chiếu /chieu/<mã> (server chèn sẵn vào trang).
 *   postMessage { type: "led-config", config }: trình soạn gửi khi đang chỉnh (khung xem trước đổi ngay, không tải lại).
 * Dạng cấu hình: lib/led-schema.ts → ledPagePayload(). Trang tự mở cổng window.__ledApi (settings, rebuild, redraw, pause).
 */
(() => {
  "use strict";
  const api = window.__ledApi;
  if (!api) return;
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;

  const css = document.createElement("style");
  css.textContent = `
    .txt { --u: calc(min(1vw, 1.7778vh) * var(--led-k, 1)); translate: 0 calc(var(--led-oy, 0) * -1vh); }
    html.led-tone #sky, html.led-tone #stars, html.led-tone #gl, html.led-tone .neb { filter: var(--led-tone); }
    .led-lunar { margin-top: calc(var(--u) * .7); font-size: calc(var(--u) * 1.15); letter-spacing: .14em; opacity: .72; }
    .led-family { display: flex; justify-content: center; gap: calc(var(--u) * 9); text-align: center; }
    .led-family .h { margin-bottom: calc(var(--u) * 1.2); font-size: calc(var(--u) * 1.15); letter-spacing: .32em; padding-left: .32em; text-transform: uppercase; opacity: .7; }
    .led-family p { margin: 0; font-size: calc(var(--u) * 2.1); line-height: 1.55; text-shadow: 0 0 calc(var(--u) * .8) rgba(200, 215, 255, .45); }
    .txt.led-cycle > * { transition: opacity .7s ease, filter .7s ease; }
    .txt.led-cycle.led-out > * { opacity: 0 !important; filter: blur(10px); }
    .led-wm { position: fixed; right: 2.2vmin; bottom: 2.2vmin; z-index: 50; padding: .8vmin 1.8vmin; border-radius: 999px;
      background: rgba(0, 0, 0, .45); border: 1px solid rgba(255, 255, 255, .18); color: rgba(255, 255, 255, .82);
      font: 600 max(10px, 1.3vmin)/1.2 system-ui, -apple-system, "Segoe UI", sans-serif; letter-spacing: .02em; pointer-events: none; }`;
  document.head.appendChild(css);

  const initial = (s) => (String(s).trim().split(/\s+/).pop() || "").charAt(0).toUpperCase();
  const setText = (el, v, hideEmpty) => {
    if (!el || typeof v !== "string") return;
    el.textContent = v;
    if (hideEmpty) el.style.display = v.trim() ? "" : "none";
  };
  let lastDensity = null;
  // ?densk: nhân mật độ hạt (xuất MP4 1080p: số hạt cố định theo cảnh nên khung lớn trông thưa hơn lúc xem trong cửa sổ)
  const DENSK = Number(new URLSearchParams(location.search).get("densk")) || 1;

  // ---------- font từng dòng: nạp Google Fonts khi cần (mỗi họ font một lần) ----------
  const loaded = new Set();
  const loadFont = (g) => {
    if (!g || loaded.has(g)) return;
    loaded.add(g);
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = `https://fonts.googleapis.com/css2?family=${g}&display=swap`;
    document.head.appendChild(l);
  };
  const setFont = (els, f) => {
    if (f) loadFont(f.g);
    for (const el of els) if (el) el.style.fontFamily = f ? `"${f.css}", ${/Vibes|Script|Brush|Charm|Playball/.test(f.css) ? "cursive" : "serif"}` : "";
  };

  // ---------- cảnh gia đình hai bên ----------
  function family(fam) {
    let el = $("led-family");
    const any = fam && (fam.groom.length || fam.bride.length);
    if (!any) {
      if (el) el.remove();
      return null;
    }
    if (!el) {
      el = document.createElement("div");
      el.id = "led-family";
      el.className = "led-family";
      ($("q") || $("d")).after(el);
    }
    el.replaceChildren();
    for (const [h, list] of [["Nhà trai", fam.groom], ["Nhà gái", fam.bride]]) {
      if (!list.length) continue;
      const col = document.createElement("div");
      const head = document.createElement("div");
      head.className = "h";
      head.textContent = h;
      col.appendChild(head);
      for (const n of list) {
        const p = document.createElement("p");
        p.textContent = n;
        col.appendChild(p);
      }
      el.appendChild(col);
    }
    return el;
  }

  // ---------- chế độ chuyển cảnh: tên → ngày → gia đình → lời nhắn ----------
  const txt = document.querySelector(".txt");
  let cycle = null;
  let curMode = null;
  let showScene = () => {};
  let sceneI = 0;
  const scenes = () => {
    // bỏ dòng trống (ẩn vì không có chữ); dòng chỉ đang chờ tới lượt (data-led-hidden) vẫn tính
    const pick = (...els) => els.filter((e) => e && !(e.style.display === "none" && !e.dataset.ledHidden) && e.textContent.trim());
    return [
      pick(document.querySelector(".mono"), $("t"), document.querySelector(".names"), document.querySelector(".orn")),
      pick($("d"), $("led-lunar")),
      pick($("led-family")),
      pick($("q")),
    ].filter((g) => g.length);
  };
  function setMode(mode) {
    curMode = mode;
    showScene = () => {};
    const all = txt ? [...txt.children] : [];
    clearInterval(cycle);
    cycle = null;
    txt?.classList.remove("led-cycle", "led-out");
    for (const el of all) el.classList.remove("led-hide");
    if (mode !== "cycle" || !txt) {
      for (const el of all) {
        el.style.removeProperty("animation");
        el.style.removeProperty("opacity");
        if (el.dataset.ledHidden) { el.style.display = ""; delete el.dataset.ledHidden; }
      }
      return;
    }
    // hiệu ứng hiện chữ của trang tắt hẳn (tự chạy lại mỗi lần hiện) — chuyển cảnh dùng mờ dần của riêng nó
    for (const el of all) { el.style.animation = "none"; el.style.opacity = "1"; }
    txt.classList.add("led-cycle");
    sceneI = 0;
    const show = () => {
      const list = scenes();
      if (!list.length) return;
      sceneI %= list.length;
      const i = sceneI;
      for (const el of txt.children) {
        const on = list[i].includes(el);
        if (!on && el.style.display !== "none") { el.style.display = "none"; el.dataset.ledHidden = "1"; }
        if (on && el.dataset.ledHidden) { el.style.display = ""; delete el.dataset.ledHidden; }
      }
    };
    show();
    showScene = show;
    cycle = setInterval(() => {
      txt.classList.add("led-out");
      setTimeout(() => {
        sceneI++;
        show();
        txt.classList.remove("led-out");
      }, 750);
    }, 6500);
  }

  function apply(c) {
    if (!c || typeof c !== "object") return;
    const t = c.text || {};
    setText($("a"), t.a);
    setText($("b"), t.b);
    if (t.title !== null) setText($("t"), t.title, true);
    if (t.amp !== null) for (const el of document.querySelectorAll(".amp")) setText(el, t.amp);
    setText($("d"), t.date, true);
    setText($("q"), t.message, true);
    // dòng âm lịch ngay dưới ngày cưới (tạo khi cần, hiện cùng nhịp với ngày)
    const d = $("d");
    let l = $("led-lunar");
    if (d && t.lunar && !l) {
      l = document.createElement("p");
      l.id = "led-lunar";
      l.className = "led-lunar r";
      const dl = getComputedStyle(d).getPropertyValue("--dl").trim();
      if (dl) l.style.setProperty("--dl", `calc(${dl} + .3s)`);
      d.after(l);
    }
    if (l) setText(l, t.lunar || "", true);
    family(c.family);
    const fonts = c.fonts || {};
    if ("names" in fonts) setFont([document.querySelector(".names"), document.querySelector(".mono")], fonts.names);
    if ("title" in fonts) setFont([$("t")], fonts.title);
    if ("date" in fonts) setFont([$("d"), $("led-lunar"), $("led-family")], fonts.date);
    if ("message" in fonts) setFont([$("q")], fonts.message);
    if ($("m1") && $("a") && $("b")) {
      const mono = initial($("a").textContent) + initial($("b").textContent);
      $("m1").textContent = mono.charAt(0);
      $("m2").textContent = mono.charAt(1);
    }

    // tông màu bầu trời, cỡ chữ, vị trí khối chữ
    const tone = typeof c.tone === "string" ? c.tone : "";
    root.classList.toggle("led-tone", Boolean(tone));
    root.style.setProperty("--led-tone", tone || "none");
    if (typeof c.scale === "number") root.style.setProperty("--led-k", String(c.scale));
    if (typeof c.offset === "number") root.style.setProperty("--led-oy", String(c.offset));

    // hiệu ứng (mỗi trang có bộ thanh riêng; trang 1 gọi tần suất sao băng là "meteors")
    const s = api.settings;
    for (const [k, v] of Object.entries(c.fx || {})) {
      if (typeof v !== "number") continue;
      if (k in s) s[k] = k === "density" ? v * DENSK : v;
      else if (k === "rain" && "meteors" in s) s.meteors = v;
    }
    if (s.density !== lastDensity) {
      lastDensity = s.density;
      api.rebuild();
    }
    if (typeof c.play === "boolean") api.pause(!c.play);

    // dấu nhỏ góc màn (gói dùng thử)
    let wm = document.querySelector(".led-wm");
    if (c.wm && !wm) {
      wm = document.createElement("div");
      wm.className = "led-wm";
      document.body.appendChild(wm);
    }
    if (wm) {
      wm.textContent = c.wm || "";
      wm.style.display = c.wm ? "" : "none";
    }
    // đổi chế độ → dựng lại vòng chuyển cảnh; chỉ sửa chữ → giữ cảnh đang hiện, làm mới nội dung
    if (c.mode && c.mode !== curMode) setMode(c.mode);
    else if (cycle) {
      for (const el of txt.children) if (!el.dataset.ledHidden) { el.style.animation = "none"; el.style.opacity = "1"; }
      showScene();
    }
    api.redraw();
  }

  // Mở trực tiếp trang công khai (không qua link /chieu/<mã>): chữ mẫu + chữ ký invio.click; trừ lúc quay khung video nền.
  // ---------- xuất MP4 (trình soạn, màn đã nâng cấp): vẽ lớp nền + chụp lớp chữ ra canvas ----------
  const shadowList = (v) => {
    if (!v || v === "none") return [];
    return v.split(/,(?![^(]*\))/).map((p) => {
      const color = (p.match(/rgba?\([^)]*\)|#[0-9a-f]{3,8}/i) || ["rgba(255,255,255,.5)"])[0];
      const nums = (p.replace(color, "").match(/-?[\d.]+px/g) || []).map(parseFloat);
      return { color, blur: nums[2] || 0 };
    });
  };
  /** Vẽ lớp nền hiện tại (canvas WebGL / 2D, tinh vân CSS của mẫu 1) vào ctx kích thước W×H, kèm tông màu (CSS filter). */
  function drawBg(ctx, W, H) {
    const sx = W / innerWidth;
    const sy = H / innerHeight;
    ctx.save();
    if ($("sky") || $("stars")) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#05060f");
      g.addColorStop(0.55, "#0a0919");
      g.addColorStop(1, "#120a24");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      for (const n of document.querySelectorAll(".neb")) {
        const r = n.getBoundingClientRect();
        const cs = getComputedStyle(n);
        const cx = (r.left + r.width / 2) * sx;
        const cy = (r.top + r.height / 2) * sy;
        const rad = (r.width / 2) * sx;
        const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad * 0.68);
        rg.addColorStop(0, cs.getPropertyValue("--c").trim() || "#6a3ca0");
        rg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = parseFloat(cs.opacity) || 0;
        ctx.fillStyle = rg;
        ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      }
      ctx.globalAlpha = 1;
    }
    for (const cv of [$("sky"), $("stars"), $("gl")]) {
      if (!cv) continue;
      const f = getComputedStyle(cv).filter;
      ctx.filter = f && f !== "none" ? f : "none";
      ctx.drawImage(cv, 0, 0, W, H);
    }
    ctx.restore();
  }
  /** Chụp chữ đang hiện ra canvas W×H: vẽ từng từ đúng vị trí / font / cỡ / giãn chữ / quầng sáng; hình trái tim SVG giữa hai tên. */
  function textLayer(W, H) {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d");
    const sx = W / innerWidth;
    const sy = H / innerHeight;
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement;
      if (!el || !n.textContent.trim() || !el.closest(".txt, .led-wm") || !el.getClientRects().length) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden") continue;
      const size = parseFloat(cs.fontSize) * sx;
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${size}px ${cs.fontFamily}`;
      ctx.letterSpacing = `${(parseFloat(cs.letterSpacing) || 0) * sx}px`;
      ctx.fillStyle = cs.color;
      ctx.textBaseline = "alphabetic";
      const up = cs.textTransform === "uppercase";
      const shadows = shadowList(cs.textShadow);
      const re = /\S+/g;
      for (let m = re.exec(n.textContent); m; m = re.exec(n.textContent)) {
        const range = document.createRange();
        range.setStart(n, m.index);
        range.setEnd(n, m.index + m[0].length);
        const r = range.getBoundingClientRect();
        if (!r.width) continue;
        const word = up ? m[0].toLocaleUpperCase("vi") : m[0];
        const met = ctx.measureText(word);
        const x = r.left * sx;
        const y = r.top * sy + met.fontBoundingBoxAscent;
        for (const sh of shadows) {
          ctx.shadowColor = sh.color;
          ctx.shadowBlur = sh.blur * sx;
          ctx.fillText(word, x, y);
        }
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.fillText(word, x, y);
      }
    }
    for (const svg of document.querySelectorAll(".txt svg")) {
      const p = svg.querySelector("path");
      if (!p || !svg.getClientRects().length) continue;
      const r = svg.getBoundingClientRect();
      const vb = svg.viewBox.baseVal;
      const cs = getComputedStyle(svg);
      ctx.save();
      ctx.translate(r.left * sx, r.top * sy);
      ctx.scale((r.width * sx) / vb.width, (r.height * sy) / vb.height);
      ctx.globalAlpha = parseFloat(cs.opacity) || 1;
      ctx.fillStyle = cs.color;
      ctx.fill(new Path2D(p.getAttribute("d")));
      ctx.restore();
    }
    return c;
  }
  /** Các lớp chữ để ghép video: tĩnh → 1 lớp; chuyển cảnh → mỗi cảnh một lớp (theo thứ tự). Chữ hiện hết, không hiệu ứng. */
  function textLayers(W, H) {
    for (const el of document.querySelectorAll(".txt .r, .txt > *")) {
      el.style.animation = "none";
      el.style.opacity = "1";
    }
    if (curMode !== "cycle" || !txt) return [textLayer(W, H)];
    clearInterval(cycle);
    cycle = null;
    txt.classList.remove("led-out");
    const out = [];
    const count = scenes().length;
    for (let k = 0; k < count; k++) {
      sceneI = k;
      showScene();
      out.push(textLayer(W, H));
    }
    return out;
  }
  window.__ledExport = { drawBg, textLayers };

  if (window.__LED) apply(window.__LED);
  else if (!api.cap) apply({ wm: "invio.click" });
  addEventListener("message", (e) => {
    if (e.origin !== location.origin || !e.data || e.data.type !== "led-config") return;
    apply(e.data.config);
  });
})();
