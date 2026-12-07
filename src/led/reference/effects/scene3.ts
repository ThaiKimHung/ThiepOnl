// Port of invio.click/led/sao-roi-3.html effect and shaders; no page runtime.
// @ts-nocheck
import { createSeededRandom } from './random';
export function createEffect(canvas, settings, seed) {
 const random=createSeededRandom(seed), rand=(a,b)=>a+random()*(b-a), TAU=Math.PI*2;
 const BG=false, CAP=null, capOk=()=>true, reduced=false, PSZ=1;
  const F = 1.6, Y_OFF = 0.05, Z0 = 1.0, Z1 = 6.6;
  const PLANE = 2.31;
  const ZC = 5.36; // chỗ sao rơi chạm nước: chính giữa, dưới khối chữ — cũng là tâm vòng đèn sân khấu
  const SPOT_RX = 1.8, SPOT_RZ = 0.75;
  const MAX_RIP = 4;

  const cv = canvas;
  let gl = null;
  try { gl = cv.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: true }); } catch {}

  const COMMON = `const float F=${F.toFixed(3)}, Y_OFF=${Y_OFF.toFixed(3)}, Z0=${Z0.toFixed(3)}, Z1=${Z1.toFixed(3)}, P=${PLANE.toFixed(3)};
    uniform float t, spot;
    const float SZ=${ZC.toFixed(3)}, SRX=${SPOT_RX.toFixed(3)}, SRZ=${SPOT_RZ.toFixed(3)};
    float spotE(float x, float z){ float a = x / SRX, b = (z - SZ) / SRZ; return a * a + b * b; } // < 1: trong vòng đèn
    uniform vec4 rip[${MAX_RIP}]; // sóng: (x, z, tuổi giây, biên độ) — toạ độ thế giới trên mặt nước
    // độ cao mặt nước tại (x, z): lăn tăn nhẹ thường trực + các đợt sóng tròn lan từ chỗ sao rơi ra tới mép
    float wave(float x, float z){
      // lăn tăn thường trực — tắt khi quay nền trình chiếu (làm cả mặt nước đổi mỗi khung → video rất nặng)
      float h = ${BG ? "0." : ".006 * sin(z * 7. + x * 1.3 + t * 1.4) + .004 * sin(x * 5. - z * 2. - t * 1.1)"};
      for (int i = 0; i < ${MAX_RIP}; i++) {
        vec4 r = rip[i];
        if (r.w <= 0.) continue;
        float d = length(vec2(x - r.x, z - r.y));
        float R = r.z * 1.7;                         // mép sóng lan 1.7 đơn vị / giây
        float behind = R - d;                        // > 0: đã nằm trong vùng sóng
        float env = smoothstep(-.12, .3, behind) * exp(-max(behind, 0.) * .5) / (1. + d * .15);
        h += r.w * sin((d - R) * 8.) * env;          // nhiều ngấn sóng nhấp nhô, chạy dần ra ngoài
      }
      return h;
    }`;

  // Lớp nền: màu đêm, sương ở mép trần và mép nước, ngấn sóng sáng trên mặt nước, khối sáng lúc mở đầu, vệt sao rơi.
  const STAGE_V = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  const STAGE_F = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    ${COMMON}
    uniform vec2 res; uniform float aspect, orb;
    uniform vec4 drop[2]; uniform float dropW[2];
    uniform vec4 beam[5]; uniform float beamW[5];
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    void main(){
      vec2 n = gl_FragCoord.xy / res * 2. - 1.;
      float hz = n.y - Y_OFF;
      vec3 c = vec3(.005, .006, .014) + vec3(.012, .015, .034) * exp(-hz * hz / .12);
      float yc = (n.y - (F * P / Z1 + Y_OFF)) / .17, yf = (n.y - (-F * P / Z1 + Y_OFF)) / .17;
      c += vec3(.28, .33, .55) * (exp(-yc * yc) * .11 + exp(-yf * yf) * .085);
      // quầng sáng dọc hai mép sao sát đường chân trời, đậm nhất ở giữa màn
      float yc2 = (n.y - (F * P / Z1 + Y_OFF)) / .07, yf2 = (n.y - (-F * P / Z1 + Y_OFF)) / .07, cx = exp(-n.x * n.x / .5);
      c += vec3(.4, .46, .75) * (exp(-yc2 * yc2) * .07 + exp(-yf2 * yf2) * .055) * (.5 + .5 * cx);
      if (hz < -.001) {
        float z = -F * P / hz, x = n.x * aspect * z / F;   // điểm trên mặt nước mà điểm ảnh này nhìn thấy
        float fade = smoothstep(Z1 + 1., Z1 - 1.5, z);
        float e = spotE(x, z);                                         // vòng đèn sân khấu trên mặt nước (đúng phối cảnh)
        c += vec3(.55, .63, 1.) * (exp(-e * 1.5) * .32 + exp(-e * .16) * .06) * spot * smoothstep(Z1 + .3, Z1 - .6, z);
        c += vec3(.5, .6, 1.) * max(wave(x, z), 0.) * ${BG ? "2.2" : "1.3"} * fade;   // ngấn sóng bắt sáng
        float fl = 0.;
        for (int i = 0; i < ${MAX_RIP}; i++) {
          if (rip[i].w <= 0.) continue;
          vec2 q = vec2(x - rip[i].x, z - rip[i].y);
          fl += exp(-dot(q, q) / .03) * exp(-rip[i].z * 4.);         // chớp sáng chỗ sao chạm nước
        }
        c += vec3(.6, .7, 1.) * fl * 1.4;
      }
      vec2 o = (n - vec2(0., Y_OFF)) * vec2(aspect, 1.);
      float r2 = dot(o, o);
      c += vec3(.78, .84, 1.) * (exp(-r2 / .0006) * 1.6 + exp(-r2 / .02) * .35 + exp(-r2 / .15) * .08) * orb; // khối sáng mở đầu
      for (int i = 0; i < 5; i++) {                    // vệt sáng dọc nối trần với mặt nước
        vec4 b = beam[i];
        if (b.w <= 0.) continue;
        float dx = (n.x - b.x) * res.x * .5, w = beamW[i];
        float core = exp(-dx * dx / (w * w)), halo = exp(-abs(dx) / (w * 7.));
        float v = (n.y - b.z) / (b.y - b.z);
        float env = smoothstep(0., .3, v) * smoothstep(1.05, .78, v) * (.25 + .75 * v);
        c += vec3(.62, .72, 1.) * (core * .6 + halo * .14) * env * b.w;
      }
      for (int i = 0; i < 2; i++) {                    // [0] sao rơi, [1] ảnh của nó dưới nước
        vec4 d = drop[i];
        if (d.w <= 0.) continue;
        float dx = (n.x - d.x) * res.x * .5, dy = (n.y - d.y) * res.y * .5, w = dropW[i];
        float v = (n.y - d.y) / (d.z - d.y);           // 0 ở đầu sao → 1 ở cuối đuôi
        float tail = step(0., v) * (1. - smoothstep(0., 1., v));
        float r = dx * dx + dy * dy;
        float head = exp(-r / (w * w * 6.)) * 1.3 + exp(-sqrt(r) / (w * 5.)) * .3;
        c += vec3(.82, .88, 1.) * (exp(-dx * dx / (w * w)) * tail * .9 + head) * d.w;
      }
      c += (hash(gl_FragCoord.xy) - .5) / 255.;
      gl_FragColor = vec4(c, 1.);
    }`;

  // Sao: a = (x, y, z ban đầu, loại) — loại 1 trần, 2 bụi lơ lửng; b = (pha, tốc độ lấp lánh, ngẫu nhiên).
  // Vẽ hai lượt: lượt thường (trần + bụi) và lượt phản chiếu (chỉ trần, lật xuống mặt nước, nhấp nhô theo sóng).
  const PT_V = `
    ${COMMON}
    attribute vec4 a; attribute vec3 b;
    uniform float travel, aspect, px, intro, mirror;
    varying float vA; varying vec3 vC;
    void main(){
      // a.z là vị trí đều u ∈ [0, 1); đổi sang chiều sâu theo hàm mũ < 1 → càng xa (càng gần đường chân trời giữa màn)
      // sao càng dày. Trôi theo u nên phân bố dày ở giữa luôn giữ nguyên khi sao trôi về phía người xem.
      bool pool = a.w > 2.5;                           // cụm kim tuyến dưới đèn sân khấu: đứng yên trên mặt nước, a.z là z thật
      float z = pool ? a.z : Z0 + (Z1 - Z0) * pow(mod(a.z - travel, 1.), .45);
      float x = a.x, y = a.y;
      bool dust = a.w > 1.5 && !pool;
      if (dust) y = mod(a.y + 1. + t * .03 * b.y, 2.) - 1.;
      float bright = 1., lit = 0.;
      if (mirror > .5 || pool) {
        float h = wave(x, z);
        y = (pool ? y : -y) - h * .35 * ${BG ? "0." : "1."};  // ảnh phản chiếu dập dềnh theo mặt nước (quay nền: chỉ sáng tối — dời cả mặt nước làm video nặng gấp 3)
        bright = clamp(.85 + h * ${BG ? "13." : "8."}, .15, 2.2);         // sườn sóng hắt sáng / tối; gần sáng bằng trần → mặt nước dày sao
        lit = exp(-spotE(x, z) * 1.3) * spot;          // sáng rực trong vòng đèn sân khấu
      }
      vec2 s = vec2(x / z * F / aspect, y * P / z * F + Y_OFF);
      // mở đầu: mọi ngôi sao tụ ở giữa màn rồi bung ra chỗ của mình (mỗi ngôi trễ một chút)
      float p = clamp((intro - .5 - b.z * .9) / 2.6, 0., 1.);
      float e = 1. - (1. - p) * (1. - p) * (1. - p);
      vec2 c0 = vec2(0., Y_OFF) + vec2(cos(b.x) / aspect, sin(b.x)) * .015 * b.y;
      gl_Position = vec4(mix(c0, s, e), 0., 1.);
      float tw = .5 + .5 * sin(t * b.y * ${BG ? ".4" : "1."} + b.x); tw = tw * tw * tw; // nền trình chiếu: lấp lánh chậm hơn cho video nhẹ;
      float fade = smoothstep(Z1, Z1 - .45, z) * smoothstep(Z0, Z0 + .5, z);
      float mid = smoothstep(Z0 + 1., Z1 - .4, z);    // 0 ở gần người xem → 1 sát đường chân trời
      float sz = (.8 + 1.7 * b.z * b.z) * px * 2.2 / z;
      if (dust) sz *= 1.3;
      vA = ((dust ? .3 : .26 + .3 * mid) + .95 * tw + lit * 2.4) * fade * mix(.6, 1.6, mid) * min(1., sz) * bright * mix(.05, 1., e);
      gl_PointSize = clamp(sz, 1., 5.5 * px);
      vC = (mirror > .5 || pool) ? mix(vec3(.58, .68, 1.), vec3(.95, .97, 1.), min(1., b.z * .7 + lit * .4)) : mix(vec3(.64, .72, 1.), vec3(1.), b.z * .7);
    }`;
  const PT_F = `
    precision mediump float;
    varying float vA; varying vec3 vC;
    void main(){
      float d = length(gl_PointCoord - .5) * 2.;
      gl_FragColor = vec4(vC * vA * (1. - smoothstep(.15, 1., d)), 1.);
    }`;

  let stage = null, pts = null, triBuf, aBuf, bBuf, count = 0, ceilCount = 0;
  function program(vs, fs) {
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = new Proxy({}, { get: (c, k) => (k in c ? c[k] : (c[k] = gl.getUniformLocation(p, k))) });
    return { p, u, attr: (n) => gl.getAttribLocation(p, n) };
  }
  try {
    if (gl) {
      stage = program(STAGE_V, STAGE_F);
      pts = program(PT_V, PT_F);
      triBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, triBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      aBuf = gl.createBuffer();
      bBuf = gl.createBuffer();
    }
  } catch (e) {
    console.warn("Không dựng được WebGL:", e);
    gl = null;
  }
  if (!gl) throw new Error("Không hỗ trợ WebGL cho hiệu ứng LED");
  cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); gl = null; });

  function buildParticles() {
    if (!gl) return;
    const k = settings.density;
    ceilCount = Math.round(75000 * k); // trần dày đặc; nằm đầu bộ đệm để lượt phản chiếu chỉ vẽ phần này
    const nD = Math.round(1000 * k), nS = Math.round(6000 * k);
    count = ceilCount + nS + nD;
    const A = new Float32Array(count * 4), B = new Float32Array(count * 3);
    let i = 0;
    const put = (x, y, z, kind) => {
      A[i * 4] = x; A[i * 4 + 1] = y; A[i * 4 + 2] = z; A[i * 4 + 3] = kind;
      B[i * 3] = random() * TAU; B[i * 3 + 1] = rand(0.6, 2.8); B[i * 3 + 2] = random();
      i++;
    };
    // chiều ngang: phần lớn rải đều, một phần dồn về giữa → giữa màn dày & sáng hơn hai bên
    const gx = () => {
      if (random() < 0.6) return rand(-8, 8);
      const g = (random() + random() + random() - 1.5) * 2; // xấp xỉ phân bố chuẩn
      return Math.max(-8, Math.min(8, g * 2.2));
    };
    for (let j = 0; j < ceilCount; j++) put(gx(), 1 + rand(-0.07, 0.07), random(), 1);
    for (let j = 0; j < nS; j++) {
      const ang = random() * TAU, r = Math.pow(random(), 0.75); // dày ở giữa, thưa dần ra mép vòng đèn
      put(Math.cos(ang) * r * SPOT_RX * 1.05, -1 + rand(-0.02, 0.02), ZC + Math.sin(ang) * r * SPOT_RZ * 1.05, 3);
    }
    for (let j = 0; j < nD; j++) put(rand(-4, 4), rand(-1, 1), random(), 2);
    gl.bindBuffer(gl.ARRAY_BUFFER, aBuf);
    gl.bufferData(gl.ARRAY_BUFFER, A, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, bBuf);
    gl.bufferData(gl.ARRAY_BUFFER, B, gl.STATIC_DRAW);
  }
  buildParticles();

  // ---------- sao rơi chính giữa → sóng lan ra tới mép ----------
  let drop = null;
  let dropIn = CAP ? 2 : 4.5; // ngôi đầu tiên rơi ngay sau màn mở đầu
  const ripples = [];
  function updateFx(dt) {
    if (!drop && settings.rain > 0) {
      dropIn -= dt * settings.rain;
      // bắt đầu gần như đứng yên rồi rơi nhanh dần theo trọng lực → cảm giác nặng
      if (dropIn <= 0) { if (capOk(10.2)) drop = { y: 1.15, vy: rand(0.15, 0.3), age: 0 }; dropIn = rand(5, 8); }
    }
    if (drop) {
      drop.age += dt;
      drop.vy += 5.5 * dt;
      drop.y -= drop.vy * dt;
      if (drop.y <= -1) {
        if (ripples.length >= MAX_RIP) ripples.shift();
        ripples.push({ age: 0, life: 9 });
        drop = null;
        flareAge = 0; // đèn sân khấu loé lên đúng lúc sao chạm nước
      }
    }
    for (let i = ripples.length - 1; i >= 0; i--) {
      ripples[i].age += dt;
      if (ripples[i].age >= ripples[i].life) ripples.splice(i, 1);
    }
  }
  const ripData = new Float32Array(MAX_RIP * 4);
  const dropData = new Float32Array(8), dropWidth = new Float32Array(2);
  function packFx() {
    ripData.fill(0);
    dropData.fill(0);
    ripples.forEach((r, i) => {
      const amp = 0.085 * settings.wave * Math.exp(-r.age * 0.2) * Math.min(1, (r.life - r.age) / 1.5);
      ripData.set([0, ZC, r.age, amp], i * 4);
    });
    if (drop) {
      const tail = Math.min(0.85, 0.06 + drop.vy * 0.13); // đuôi kéo dài theo vận tốc
      const al = Math.min(1, drop.age / 0.35);
      const sy = (y) => (y * PLANE / ZC) * F + Y_OFF;
      dropData.set([0, sy(drop.y), sy(Math.min(drop.y + tail, 1.3)), al], 0);
      // ảnh dưới nước: đối xứng qua mặt nước y = -1, trồi lên gặp sao đúng lúc chạm nước
      dropData.set([0, sy(-2 - drop.y), sy(-2 - drop.y - tail), al * 0.4], 4);
      dropWidth[0] = dropWidth[1] = 1.9 * dpr;
    }
  }

  // ---------- vệt sáng dọc ----------
  const beams = Array.from({ length: 5 }, (_, i) => ({ xn: 0, bz: 4, age: 0, life: 1, wait: 3 + i * 1.3 + rand(0, 1.5) }));
  function spawnBeam(b) {
    b.xn = (random() < 0.5 ? -1 : 1) * rand(0.14, 0.95); // chừa khoảng giữa cho chữ
    b.bz = rand(3, 6.2);
    b.age = 0;
    b.life = rand(4, 8);
  }
  function updateBeams(dt) {
    for (const b of beams) {
      if (b.wait > 0) {
        b.wait -= dt;
        if (b.wait <= 0) { spawnBeam(b); if (!capOk(b.life)) b.wait = 0.5; }
        continue;
      }
      b.age += dt;
      if (b.age >= b.life) b.wait = rand(1, 5);
    }
  }
  if (reduced) for (const b of beams.slice(0, 2)) { spawnBeam(b); b.wait = 0; b.age = b.life / 2; }
  const beamData = new Float32Array(20), beamWidth = new Float32Array(5);
  function packBeams() {
    beams.forEach((b, i) => {
      const k = b.age / b.life;
      const alpha = b.wait > 0 ? 0 : Math.pow(Math.sin(Math.PI * k), 1.5) * (0.85 + 0.15 * Math.sin(b.age * 6 + i));
      beamData.set([b.xn, F * PLANE / b.bz + Y_OFF, -F * PLANE / b.bz + Y_OFF, alpha], i * 4);
      beamWidth[i] = 1.4 * dpr * (4 / b.bz);
    });
  }

  // ---------- đèn sân khấu: hiện lên sau màn mở đầu, thở nhẹ, loé khi sao chạm nước ----------
  let flareAge = -1;
  function spotLevel() {
    const intro = Math.min(1, Math.max(0, (introT - 2) / 3));
    const breathe = 0.88 + 0.12 * Math.sin((time * TAU) / 7);
    const flare = flareAge >= 0 ? 0.8 * Math.exp(-Math.pow((flareAge - 0.25) / 0.45, 2)) : 0;
    return settings.spot * intro * (breathe + flare);
  }

  // ---------- vẽ ----------
  let W = 0, H = 0, dpr = 1;
  let time = 0, travel = 0, introT = reduced || BG ? 99 : 0;

  function orbLevel() {
    // khối sáng: hiện lên, giữ một nhịp, rồi tan khi sao bung ra
    const k = introT;
    return Math.min(1, k / 0.5) * (1 - Math.min(1, Math.max(0, (k - 0.9) / 1.9)));
  }

  function draw() {
    if (!gl) return;
    const aspect = W / H;
    packFx();
    packBeams();
    const spot = spotLevel();
    gl.viewport(0, 0, cv.width, cv.height);

    gl.disable(gl.BLEND);
    gl.useProgram(stage.p);
    gl.uniform2f(stage.u.res, cv.width, cv.height);
    gl.uniform1f(stage.u.aspect, aspect);
    gl.uniform1f(stage.u.t, time);
    gl.uniform1f(stage.u.orb, orbLevel());
    gl.uniform4fv(stage.u["rip[0]"], ripData);
    gl.uniform4fv(stage.u["drop[0]"], dropData);
    gl.uniform1fv(stage.u["dropW[0]"], dropWidth);
    gl.uniform4fv(stage.u["beam[0]"], beamData);
    gl.uniform1fv(stage.u["beamW[0]"], beamWidth);
    gl.uniform1f(stage.u.spot, spot);
    const sp = stage.attr("p");
    gl.bindBuffer(gl.ARRAY_BUFFER, triBuf);
    gl.enableVertexAttribArray(sp);
    gl.vertexAttribPointer(sp, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(sp);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(pts.p);
    gl.uniform1f(pts.u.t, time);
    gl.uniform1f(pts.u.travel, travel);
    gl.uniform1f(pts.u.aspect, aspect);
    gl.uniform1f(pts.u.px, dpr * PSZ);
    gl.uniform1f(pts.u.intro, introT);
    gl.uniform4fv(pts.u["rip[0]"], ripData);
    gl.uniform1f(pts.u.spot, spot);
    const la = pts.attr("a"), lb = pts.attr("b");
    gl.bindBuffer(gl.ARRAY_BUFFER, aBuf);
    gl.enableVertexAttribArray(la);
    gl.vertexAttribPointer(la, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, bBuf);
    gl.enableVertexAttribArray(lb);
    gl.vertexAttribPointer(lb, 3, gl.FLOAT, false, 0, 0);
    gl.uniform1f(pts.u.mirror, 0);
    gl.drawArrays(gl.POINTS, 0, count);     // trần + bụi
    gl.uniform1f(pts.u.mirror, 1);
    gl.drawArrays(gl.POINTS, 0, ceilCount); // ảnh phản chiếu trên mặt nước
    gl.disableVertexAttribArray(la);
    gl.disableVertexAttribArray(lb);
  }

  function update(realDt) {
    introT += realDt; // màn mở đầu chạy theo thời gian thật, không theo thanh tốc độ
    const dt = realDt * settings.speed;
    time += dt;
    // nền trình chiếu: kim tuyến đứng yên (chỉ lấp lánh) — cả cánh đồng trôi lệch từng chút mỗi khung làm video nặng gấp nhiều lần
    if (!BG) travel = (travel + dt * 0.016) % 1;
    updateBeams(dt);
    if (flareAge >= 0) { flareAge += dt; if (flareAge > 2) flareAge = -1; }
    if (introT > 3) updateFx(dt);
  }


 // The source page applies its default LED config after initialization, rebuilding particles.
 buildParticles();
 return { canvas:cv, resize(width,height){ W=width;H=height;dpr=1;cv.width=width;cv.height=height; }, step(dt){update(dt)}, draw(){if(!gl)throw new Error('WebGL LED bị mất');draw()}, dispose(){gl?.getExtension('WEBGL_lose_context')?.loseContext();} };
}
