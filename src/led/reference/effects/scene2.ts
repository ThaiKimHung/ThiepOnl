// Port of invio.click/led/sao-roi-2.html effect and shaders; no page runtime.
// @ts-nocheck
import { createSeededRandom } from './random';
export function createEffect(canvas, settings, seed) {
 const random=createSeededRandom(seed), rand=(a,b)=>a+random()*(b-a), TAU=Math.PI*2;
 const BG=false, CAP=null, capOk=()=>true, reduced=false, PSZ=1;
  const F = 1.6, Y_OFF = 0.05, Z0 = 1.0, Z1 = 6.6;
  const SPOT_Z = 2.7, SPOT_RX = 0.95, SPOT_RZ = 0.58; // vòng đèn trên sàn (toạ độ thế giới)

  const cv = canvas;
  let gl = null;
  try { gl = cv.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: true }); } catch {}

  const COMMON = `const float F=${F.toFixed(3)}, Y_OFF=${Y_OFF.toFixed(3)}, Z0=${Z0.toFixed(3)}, Z1=${Z1.toFixed(3)};
    const float SZ=${SPOT_Z.toFixed(3)}, SRX=${SPOT_RX.toFixed(3)}, SRZ=${SPOT_RZ.toFixed(3)};
    float spotE(float x, float z){ float a = x / SRX, b = (z - SZ) / SRZ; return a * a + b * b; }
    uniform vec4 rip[6];  // gợn sóng trên sàn: (x, z, bán kính, độ sáng) — toạ độ thế giới
    // độ sáng các vòng sóng tại điểm (x, z) trên sàn: 3 vòng đồng tâm lan ra như mặt nước
    float ripple(float x, float z){
      float s = 0.;
      for (int i = 0; i < 6; i++) {
        vec4 r = rip[i];
        if (r.w <= 0.) continue;
        float d = length(vec2(x - r.x, z - r.y)), w = .028 + r.z * .04;
        float k1 = (d - r.z) / w, k2 = (d - r.z * .64) / w, k3 = (d - r.z * .32) / w;
        s += (exp(-k1 * k1) + .55 * exp(-k2 * k2) + .28 * exp(-k3 * k3)) * r.w;
      }
      return s;
    }`;

  // Lớp nền: màu đêm, sương ở mép trần / chân trời, quầng đèn sàn (tính đúng phối cảnh), vệt sáng dọc.
  const STAGE_V = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  const STAGE_F = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    ${COMMON}
    uniform vec2 res; uniform float aspect, spot;
    uniform vec4 beam[5]; uniform float beamW[5];
    uniform vec4 drop[6]; uniform float dropW[6]; uniform float ripF[6];
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    void main(){
      vec2 n = gl_FragCoord.xy / res * 2. - 1.;
      vec3 c = mix(vec3(.004, .005, .012), vec3(.014, .018, .04), smoothstep(-1., .1, n.y) * smoothstep(1.1, .1, n.y));
      float yc = (n.y - (F / Z1 + Y_OFF)) / .17, yf = (n.y - (-F / Z1 + Y_OFF)) / .09;
      c += vec3(.28, .33, .55) * (exp(-yc * yc) * .075 + exp(-yf * yf) * .05);
      float sy = n.y - Y_OFF;
      if (sy < -.001) {
        float z = -F / sy, x = n.x * aspect * z / F;     // điểm trên sàn mà điểm ảnh này nhìn thấy
        float e = spotE(x, z);
        c += vec3(.55, .63, 1.) * (exp(-e * 1.5) * .32 + exp(-e * .16) * .06) * spot * smoothstep(Z1, 4., z);
        // gợn sóng + chớp sáng chỗ sao chạm sàn
        float flash = 0.;
        for (int i = 0; i < 6; i++) {
          if (ripF[i] <= 0.) continue;
          vec2 q = vec2(x - rip[i].x, z - rip[i].y);
          flash += exp(-dot(q, q) / .01) * ripF[i];
        }
        c += vec3(.6, .7, 1.) * (ripple(x, z) * .3 + flash * 1.1) * smoothstep(Z1 + .8, Z1 - 1., z);
      }
      // sao rơi dọc: vệt sáng từ trên xuống, đầu sao có quầng
      for (int i = 0; i < 6; i++) {
        vec4 d = drop[i];
        if (d.w <= 0.) continue;
        float dx = (n.x - d.x) * res.x * .5, dy = (n.y - d.y) * res.y * .5, w = dropW[i];
        float v = (n.y - d.y) / (d.z - d.y);               // 0 ở đầu sao → 1 ở cuối đuôi
        float tail = step(0., v) * (1. - smoothstep(0., 1., v));
        float core = exp(-dx * dx / (w * w));
        float r2 = dx * dx + dy * dy;
        float head = exp(-r2 / (w * w * 6.)) * 1.3 + exp(-sqrt(r2) / (w * 5.)) * .3;
        c += vec3(.82, .88, 1.) * (core * tail * .9 + head) * d.w;
      }
      for (int i = 0; i < 5; i++) {
        vec4 b = beam[i];
        if (b.w <= 0.) continue;
        float dx = (n.x - b.x) * res.x * .5, w = beamW[i];
        float core = exp(-dx * dx / (w * w)), halo = exp(-abs(dx) / (w * 7.));
        float v = (n.y - b.z) / (b.y - b.z);              // 0 ở sàn → 1 ở trần
        float env = smoothstep(0., .3, v) * smoothstep(1.05, .78, v) * (.25 + .75 * v);
        c += vec3(.62, .72, 1.) * (core * .6 + halo * .14) * env * b.w;
      }
      c += (hash(gl_FragCoord.xy) - .5) / 255.;            // khử sọc màu tối
      gl_FragColor = vec4(c, 1.);
    }`;

  // Hạt kim tuyến. a = (x, y, z ban đầu, loại) — loại 0 sàn, 1 trần, 2 bụi lơ lửng, 3 cụm dưới đèn; b = (pha, tốc độ lấp lánh, ngẫu nhiên)
  const PT_V = `
    ${COMMON}
    attribute vec4 a; attribute vec3 b;
    uniform float t, travel, aspect, px, spot;
    varying float vA; varying vec3 vC;
    void main(){
      float kind = a.w;
      float z = kind > 2.5 ? a.z : Z0 + mod(a.z - travel - Z0, Z1 - Z0); // trôi dần về phía người xem, hết thì quay lại phía xa
      float y = a.y;
      if (kind > 1.5 && kind < 2.5) y = mod(a.y + 1. + t * .03 * b.y, 2.) - 1.; // bụi bay lên chậm
      float wave = (kind < .5 || kind > 2.5) ? ripple(a.x, z) : 0.;          // kim tuyến sàn nhô lên & sáng theo vòng sóng
      y += wave * .028 * ${BG ? "0." : "1."}; // quay nền trình chiếu: chỉ sáng lên, không dời (video nhẹ hơn nhiều)
      gl_Position = vec4(a.x / z * F / aspect, y / z * F + Y_OFF, 0., 1.);
      float tw = .5 + .5 * sin(t * b.y * ${BG ? ".4" : "1."} + b.x); tw = tw * tw * tw; // nền trình chiếu: lấp lánh chậm hơn cho video nhẹ; // lấp lánh: phần lớn thời gian mờ, thỉnh thoảng loé
      float fade = smoothstep(Z1, Z1 - 1.4, z) * smoothstep(Z0, Z0 + .5, z);
      float lit = (kind < .5 || kind > 2.5) ? exp(-spotE(a.x, z) * 1.3) * spot : 0.;
      float base = kind > 2.5 ? .28 : (kind > 1.5 ? .3 : .2);
      float sz = (.8 + 1.7 * b.z * b.z) * px * 2.2 / z;
      if (kind > 1.5 && kind < 2.5) sz *= 1.3;
      vA = (base + .95 * tw + lit * 2.4 + wave * ${BG ? "3.2" : "2.2"}) * fade * clamp(2.4 / z, .45, 1.3) * min(1., sz);
      gl_PointSize = clamp(sz, 1., 5.5 * px);
      vC = mix(vec3(.64, .72, 1.), vec3(1.), min(1., b.z * .7 + lit * .4 + wave * .5));
    }`;
  const PT_F = `
    precision mediump float;
    varying float vA; varying vec3 vC;
    void main(){
      float d = length(gl_PointCoord - .5) * 2.;
      gl_FragColor = vec4(vC * vA * (1. - smoothstep(.15, 1., d)), 1.);
    }`;

  let stage = null, pts = null, triBuf, aBuf, bBuf, count = 0;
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
    const nF = Math.round(36000 * k), nC = Math.round(22000 * k), nD = Math.round(1200 * k), nS = Math.round(3500 * k);
    count = nF + nC + nD + nS;
    const A = new Float32Array(count * 4), B = new Float32Array(count * 3);
    let i = 0;
    const put = (x, y, z, kind) => {
      A[i * 4] = x; A[i * 4 + 1] = y; A[i * 4 + 2] = z; A[i * 4 + 3] = kind;
      B[i * 3] = random() * TAU; B[i * 3 + 1] = rand(0.6, 2.8); B[i * 3 + 2] = random();
      i++;
    };
    for (let j = 0; j < nF; j++) put(rand(-8, 8), -1 + rand(-0.03, 0.03), rand(Z0, Z1), 0);
    for (let j = 0; j < nC; j++) put(rand(-8, 8), 1 + rand(-0.07, 0.07), rand(Z0, Z1), 1);
    for (let j = 0; j < nD; j++) put(rand(-4, 4), rand(-1, 1), rand(Z0, Z1), 2);
    for (let j = 0; j < nS; j++) {
      const ang = random() * TAU, r = Math.pow(random(), 0.75); // dày ở giữa, thưa dần ra mép vòng đèn
      put(Math.cos(ang) * r * SPOT_RX * 1.05, -1 + rand(-0.02, 0.02), SPOT_Z + Math.sin(ang) * r * SPOT_RZ * 1.05, 3);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, aBuf);
    gl.bufferData(gl.ARRAY_BUFFER, A, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, bBuf);
    gl.bufferData(gl.ARRAY_BUFFER, B, gl.STATIC_DRAW);
  }
  buildParticles();

  // ---------- vệt sáng dọc ----------
  const beams = Array.from({ length: 5 }, (_, i) => ({ xn: 0, bz: 4, age: 0, life: 1, wait: rand(0.5, 3) + i * 1.2 }));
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
  if (reduced) { spawnBeam(beams[0]); spawnBeam(beams[1]); beams[0].wait = beams[1].wait = 0; beams[0].age = beams[0].life / 2; beams[1].age = beams[1].life / 2; }

  // ---------- sao rơi dọc → chạm sàn thì gợn sóng ----------
  const MAX_FX = 6;
  const drops = [];
  const ripples = [];
  let dropIn = 2.5;
  function spawnDrop() {
    if (drops.length >= 2) return; // thưa: tối đa 2 ngôi đang rơi cùng lúc
    const z = rand(1.8, 5.4);
    // chừa khoảng giữa cho chữ; thỉnh thoảng rơi trúng vòng đèn sân khấu (vệt đi sau chữ nên vẫn đọc được)
    const xn = random() < 0.18 ? rand(-0.12, 0.12) : (random() < 0.5 ? -1 : 1) * rand(0.28, 0.92);
    // bắt đầu gần như đứng yên rồi rơi nhanh dần theo trọng lực → cảm giác nặng
    drops.push({ x: (xn * (W / H) * z) / F, z, y: 1.15, vy: rand(0.15, 0.3), age: 0 });
  }
  function addRipple(x, z) {
    if (ripples.length >= MAX_FX) ripples.shift();
    ripples.push({ x, z, age: 0, life: rand(3.4, 4.2), size: rand(1.05, 1.35) });
  }
  function updateFx(dt) {
    if (settings.rain > 0) {
      dropIn -= dt * settings.rain;
      if (dropIn <= 0) { if (capOk(5.5)) spawnDrop(); dropIn = rand(3, 6); }
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.age += dt;
      d.vy += 5.5 * dt; // trọng lực mạnh: chậm lúc đầu, lao xuống ở cuối
      d.y -= d.vy * dt;
      if (d.y <= -1) { addRipple(d.x, d.z); drops.splice(i, 1); }
    }
    for (let i = ripples.length - 1; i >= 0; i--) {
      ripples[i].age += dt;
      if (ripples[i].age >= ripples[i].life) ripples.splice(i, 1);
    }
  }
  const dropData = new Float32Array(MAX_FX * 4), dropWidth = new Float32Array(MAX_FX);
  const ripData = new Float32Array(MAX_FX * 4), ripFlash = new Float32Array(MAX_FX);
  function packFx() {
    dropData.fill(0);
    ripData.fill(0);
    ripFlash.fill(0);
    drops.forEach((d, i) => {
      const tail = Math.min(0.85, 0.06 + d.vy * 0.13); // đuôi kéo dài theo vận tốc
      const head = d.y / d.z * F + Y_OFF, top = Math.min(d.y + tail, 1.3) / d.z * F + Y_OFF;
      dropData.set([d.x / d.z * F / (W / H), head, top, Math.min(1, d.age / 0.35)], i * 4);
      dropWidth[i] = Math.max(1, 1.8 * dpr * (3 / d.z));
    });
    ripples.forEach((r, i) => {
      const k = r.age / r.life;
      // cú chạm mạnh: vòng bật ra nhanh lúc đầu rồi lan chậm, tắt dần lâu
      ripData.set([r.x, r.z, r.size * (1 - Math.exp(-r.age * 1.1)), 1.25 * Math.pow(1 - k, 1.5)], i * 4);
      ripFlash[i] = 1.6 * Math.exp(-r.age * 4.5);
    });
  }

  // ---------- đèn sân khấu: thở nhẹ + thỉnh thoảng loé sáng ----------
  let flareIn = rand(6, 10), flareAge = -1;
  function spotLevel(realT) {
    const intro = reduced ? 1 : Math.min(1, realT / 3.5);
    const breathe = 0.88 + 0.12 * Math.sin((time * TAU) / 7);
    const flare = flareAge >= 0 ? 0.7 * Math.exp(-Math.pow((flareAge - 0.8) / 0.45, 2)) : 0;
    return settings.spot * intro * (breathe + flare);
  }

  // ---------- vẽ ----------
  let W = 0, H = 0, dpr = 1;
  let time = 0, travel = 0, realT = BG ? 99 : 0; // nền: đèn sáng sẵn, không chạy đoạn bật đèn
  const beamData = new Float32Array(20), beamWidth = new Float32Array(5);

  function draw() {
    if (!gl) return;
    const aspect = W / H, spot = spotLevel(realT);
    gl.viewport(0, 0, cv.width, cv.height);

    // nền
    gl.disable(gl.BLEND);
    gl.useProgram(stage.p);
    beams.forEach((b, i) => {
      const k = b.wait > 0 ? 1 : b.age / b.life;
      const alpha = b.wait > 0 ? 0 : Math.pow(Math.sin(Math.PI * k), 1.5) * (0.85 + 0.15 * Math.sin(b.age * 6 + i));
      beamData.set([b.xn, F / b.bz + Y_OFF, -F / b.bz + Y_OFF, alpha], i * 4);
      beamWidth[i] = 1.4 * dpr * (4 / b.bz);
    });
    gl.uniform2f(stage.u.res, cv.width, cv.height);
    gl.uniform1f(stage.u.aspect, aspect);
    gl.uniform1f(stage.u.spot, spot);
    gl.uniform4fv(stage.u["beam[0]"], beamData);
    gl.uniform1fv(stage.u["beamW[0]"], beamWidth);
    packFx();
    gl.uniform4fv(stage.u["drop[0]"], dropData);
    gl.uniform1fv(stage.u["dropW[0]"], dropWidth);
    gl.uniform4fv(stage.u["rip[0]"], ripData);
    gl.uniform1fv(stage.u["ripF[0]"], ripFlash);
    const sp = stage.attr("p");
    gl.bindBuffer(gl.ARRAY_BUFFER, triBuf);
    gl.enableVertexAttribArray(sp);
    gl.vertexAttribPointer(sp, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disableVertexAttribArray(sp);

    // kim tuyến, cộng sáng
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(pts.p);
    gl.uniform1f(pts.u.t, time);
    gl.uniform1f(pts.u.travel, travel);
    gl.uniform1f(pts.u.aspect, aspect);
    gl.uniform1f(pts.u.px, dpr * PSZ);
    gl.uniform1f(pts.u.spot, spot);
    gl.uniform4fv(pts.u["rip[0]"], ripData);
    const la = pts.attr("a"), lb = pts.attr("b");
    gl.bindBuffer(gl.ARRAY_BUFFER, aBuf);
    gl.enableVertexAttribArray(la);
    gl.vertexAttribPointer(la, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, bBuf);
    gl.enableVertexAttribArray(lb);
    gl.vertexAttribPointer(lb, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.POINTS, 0, count);
    gl.disableVertexAttribArray(la);
    gl.disableVertexAttribArray(lb);
  }

  function update(realDt) {
    realT += realDt;
    const dt = realDt * settings.speed;
    time += dt;
    // nền trình chiếu: kim tuyến đứng yên (chỉ lấp lánh) — cả cánh đồng trôi lệch từng chút mỗi khung làm video nặng gấp nhiều lần
    if (!BG) travel = (travel + dt * 0.12) % (Z1 - Z0); // kim tuyến trôi chậm về phía người xem (giữ số nhỏ cho shader chính xác)
    updateBeams(dt);
    updateFx(dt);
    flareIn -= dt;
    if (flareIn <= 0) { if (capOk(2.1)) flareAge = 0; flareIn = rand(8, 14); }
    if (flareAge >= 0) { flareAge += dt; if (flareAge > 2) flareAge = -1; }
  }


 // The source page applies its default LED config after initialization, rebuilding particles.
 buildParticles();
 return { canvas:cv, resize(width,height){ W=width;H=height;dpr=1;cv.width=width;cv.height=height; }, step(dt){update(dt)}, draw(){if(!gl)throw new Error('WebGL LED bị mất');draw()}, dispose(){gl?.getExtension('WEBGL_lose_context')?.loseContext();} };
}
