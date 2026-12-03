// Port of invio.click/led/sao-roi-1.html effect and shaders; no page runtime.
// @ts-nocheck
import { createSeededRandom } from './random';
export function createEffect(canvas, settings, seed) {
 const random=createSeededRandom(seed), rand=(a,b)=>a+random()*(b-a), TAU=Math.PI*2;
 const BG=false, capOk=()=>true; const sky=document.createElement('canvas');
 let W=0,H=0,dpr=1,unit=1,time=0;
  // ---------- sprite vẽ sẵn ----------
  const makeCanvas = (s) => { const c = document.createElement("canvas"); c.width = c.height = s; return c; };

  const starSprite = (() => {
    const s = 64, c = makeCanvas(s), g = c.getContext("2d");
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.16, "rgba(255,255,255,.9)");
    gr.addColorStop(0.38, "rgba(215,225,255,.28)");
    gr.addColorStop(1, "rgba(215,225,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, s, s);
    return c;
  })();

  // trái tim phát sáng (shadowBlur chỉ chạy một lần ở đây, không chạy mỗi khung hình)
  const HEART_PX = 96;
  const heartSprite = (() => {
    const c = makeCanvas(HEART_PX), g = c.getContext("2d");
    g.translate(HEART_PX / 2, HEART_PX / 2 + 2);
    g.shadowColor = "rgba(255,140,185,.95)";
    g.shadowBlur = 18;
    const gr = g.createRadialGradient(-4, -8, 2, 0, 0, 28);
    gr.addColorStop(0, "#fff2f7");
    gr.addColorStop(0.5, "#ffb9d0");
    gr.addColorStop(1, "#ff86ad");
    g.fillStyle = gr;
    g.beginPath();
    for (let i = 0; i <= 64; i++) {
      const t = (i / 64) * TAU;
      const x = 16 * Math.sin(t) ** 3;
      const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      i ? g.lineTo(x * 1.45, y * 1.45) : g.moveTo(x * 1.45, y * 1.45);
    }
    g.closePath();
    g.fill();
    g.fill(); // tô hai lần cho quầng đậm hơn
    return c;
  })();

  // ---------- lớp ngân hà (WebGL) ----------
  const GL_SCALE = 0.5; // dải ngân hà vốn mờ → vẽ nửa độ phân giải rồi phóng, nhẹ GPU
  const glCv = sky;
  let gl = null, uRes, uT, uGlow;
  const VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  const FRAG = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform vec2 res; uniform float t; uniform float glow;
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p){
      vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
      return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), u.x), u.y);
    }
    float fbm(vec2 p){
      float v = 0., a = .5;
      for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= .5; }
      return v;
    }
    void main(){
      vec2 uv = (gl_FragCoord.xy - .5 * res) / res.y;
      float an = .5;                                   // dải chéo từ dưới trái lên trên phải
      vec2 p = vec2(cos(an) * uv.x + sin(an) * uv.y, -sin(an) * uv.x + cos(an) * uv.y);
      float warp = fbm(p * 1.4 + vec2(t * .012, 0.)) - .5;
      float d = p.y + .14 * warp + .04 * sin(p.x * 2.3);  // khoảng cách tới trục dải, uốn theo nhiễu
      float core = exp(-d * d / .010);                  // lõi sáng
      float halo = exp(-d * d / .075);                  // quầng loang ra hai bên
      float n = fbm(p * vec2(3., 6.) + vec2(t * .008, 0.));
      float dust = fbm(p * vec2(9., 15.) - 3.);
      float lane = smoothstep(.48, .72, fbm(p * vec2(5., 11.) + 7.)); // vệt bụi tối cắt ngang lõi
      float I = (core * (.5 + .7 * n) + halo * .38 * n) * (1. - .6 * lane * core);
      I *= (.7 + .55 * dust) * glow;
      vec3 blue = vec3(.80, .87, 1.), pink = vec3(1., .80, .90);
      vec3 col = mix(blue, pink, smoothstep(.38, .68, fbm(p * 2. + 11.)));
      col = mix(col, vec3(1.), core * .35);
      float a = clamp(I * .5, 0., 1.);
      gl_FragColor = vec4(col * a, a);                  // alpha nhân sẵn
    }`;

  try {
    gl = glCv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true });
    if (gl) {
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      const prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); // một tam giác phủ màn
      const loc = gl.getAttribLocation(prog, "p");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      uRes = gl.getUniformLocation(prog, "res");
      uT = gl.getUniformLocation(prog, "t");
      uGlow = gl.getUniformLocation(prog, "glow");
    }
  } catch (e) {
    console.warn("Bỏ qua lớp ngân hà:", e);
    gl = null;
  }
  if (!gl) throw new Error("Không hỗ trợ WebGL cho hiệu ứng LED");
  glCv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); gl = null; });

  function drawGL() {
    if (!gl) return;
    gl.uniform2f(uRes, glCv.width, glCv.height);
    gl.uniform1f(uT, time);
    gl.uniform1f(uGlow, 1 + 0.1 * Math.sin((time * TAU) / 8)); // "thở" ±10%, chu kỳ 8 giây
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---------- sao, sao băng, trái tim (Canvas 2D) ----------
  const cv = canvas;
  const ctx = cv.getContext("2d");
  const stars = [];
  const meteors = [];
  const hearts = [];
  let meteorIn = rand(1.5, 4);
  let heartIn = rand(5, 9);

  function makeStar() {
    const r = rand(0.5, 2);
    // sao to trôi nhanh hơn chút → cảm giác chiều sâu
    return { x: random(), y: random(), r, ph: rand(0, TAU), tw: rand(0.5, 1.5), v: 2 + r * 4 + rand(0, 2) };
  }
  function syncStars() {
    const n = Math.round(250 * settings.density);
    while (stars.length < n) stars.push(makeStar());
    stars.length = n;
  }
  syncStars();

  function spawnMeteor() {
    const dir = random() < 0.5 ? 1 : -1;
    const ang = (rand(20, 35) * Math.PI) / 180;
    const sp = rand(750, 1150) * unit;
    meteors.push({
      x: dir > 0 ? rand(-0.05, 0.65) * W : rand(0.35, 1.05) * W,
      y: rand(0, 0.45) * H,
      ux: Math.cos(ang) * dir, uy: Math.sin(ang), sp,
      len: rand(120, 250) * unit,
      life: rand(0.8, 1.5), age: 0,
    });
  }
  function spawnHeart() {
    if (hearts.length >= 6) return;
    hearts.push({
      x0: rand(0.08, 0.92) * W, y: -30 * unit, vy: rand(22, 38) * unit,
      size: rand(12, 22) * unit, amp: rand(12, 26) * unit, f: rand(0.6, 1.1), ph: rand(0, TAU), t: 0,
    });
  }

  function update(dt) {
    time += dt;
    for (const s of stars) {
      s.y += (s.v * dt) / H;
      if (s.y > 1.01) { s.y -= 1.02; s.x = random(); }
    }
    if (settings.meteors > 0) {
      meteorIn -= dt * settings.meteors;
      if (meteorIn <= 0) { if (capOk(1.6)) spawnMeteor(); meteorIn = rand(1.5, 4); }
      heartIn -= dt * settings.meteors;
      if (heartIn <= 0) { if (!BG) spawnHeart(); // nền trình chiếu: bỏ tim (rơi quá lâu, vắt qua chỗ nối vòng lặp)
        heartIn = rand(6, 12); }
    }
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      m.age += dt;
      m.x += m.ux * m.sp * dt;
      m.y += m.uy * m.sp * dt;
      if (m.age >= m.life) meteors.splice(i, 1);
    }
    for (let i = hearts.length - 1; i >= 0; i--) {
      const h = hearts[i];
      h.t += dt;
      h.y += h.vy * dt;
      if (h.y > H + 40 * unit) hearts.splice(i, 1);
    }
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // sao nhấp nháy
    ctx.globalCompositeOperation = "source-over";
    for (const s of stars) {
      ctx.globalAlpha = 0.12 + (0.28 * (Math.sin(time * s.tw + s.ph) + 1)) / 2;
      const d = s.r * 5;
      ctx.drawImage(starSprite, s.x * W - d / 2, s.y * H - d / 2, d, d);
    }

    ctx.globalCompositeOperation = "lighter";

    // trái tim rơi chậm, lắc nhẹ
    for (const h of hearts) {
      const sw = Math.sin(h.t * h.f + h.ph);
      const x = h.x0 + sw * h.amp;
      const fadeIn = Math.min(1, h.t / 1.5);
      const fadeOut = Math.min(1, Math.max(0, (H + 20 * unit - h.y) / (H * 0.25)));
      const D = h.size * 2;
      const rot = sw * 0.25;
      const c = Math.cos(rot) * dpr, s = Math.sin(rot) * dpr;
      ctx.setTransform(c, s, -s, c, x * dpr, h.y * dpr);
      ctx.globalAlpha = 0.75 * fadeIn * fadeOut * (0.85 + 0.15 * Math.sin(h.t * 3));
      ctx.drawImage(heartSprite, -D / 2, -D / 2, D, D);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // sao băng
    ctx.lineCap = "round";
    for (const m of meteors) {
      const k = m.age / m.life;
      const a = k < 0.2 ? k / 0.2 : Math.pow(1 - (k - 0.2) / 0.8, 1.6); // sáng lên rồi tắt dần
      const L = m.len * Math.min(1, 0.15 + k / 0.3); // đuôi dài ra lúc mới xuất hiện
      const tx = m.x - m.ux * L, ty = m.y - m.uy * L;
      const g = ctx.createLinearGradient(m.x, m.y, tx, ty);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.25, "rgba(225,232,255,.55)");
      g.addColorStop(1, "rgba(200,215,255,0)");
      ctx.strokeStyle = g;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(tx, ty);
      ctx.globalAlpha = a * 0.25;
      ctx.lineWidth = 4.5 * unit;
      ctx.stroke(); // quầng mờ quanh vệt
      ctx.globalAlpha = a;
      ctx.lineWidth = 1.6 * unit;
      ctx.stroke(); // vệt chính
      const hd = 20 * unit;
      ctx.drawImage(starSprite, m.x - hd / 2, m.y - hd / 2, hd, hd); // đầu sao có quầng
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function frame(dt) {
    if (dt > 0) update(dt);
    draw();
    drawGL();
  }


 return { canvas:cv, resize(width,height){W=width;H=height;dpr=1;unit=Math.max(.35,Math.min(W/1920,H/1080));cv.width=width;cv.height=height;glCv.width=Math.max(1,Math.round(width*GL_SCALE));glCv.height=Math.max(1,Math.round(height*GL_SCALE));gl.viewport(0,0,glCv.width,glCv.height)}, step(dt){update(dt*settings.speed)}, draw(){if(!gl)throw new Error('WebGL LED bị mất');frame(0)}, sky, dispose(){gl?.getExtension('WEBGL_lose_context')?.loseContext()} };
}
