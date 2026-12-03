// Generated from source module 87331, with statically extracted bindings.
// @ts-nocheck
import { sourceTransitions } from './source-transitions';
const $ = {D: sourceTransitions};
const ee = (e, t) => {
  var n, l;
  return null != (l = null == (n = e.tr) ? void 0 : n[t]) ? l : e.transSec;
};
function et(e, t) {
  var n;
  let l = 0;
  for (; l < t.count - 1 && t.starts[l + 1] <= e;) l++;
  let a = l > 0 ? ee(t, l) : 0;
  return l > 0 && e < t.starts[l] + a ? {
    i: l - 1,
    local: e - t.starts[l - 1],
    trans: (e - t.starts[l]) / a
  } : {
    i: l,
    local: e - (null != (n = t.starts[l]) ? n : 0),
    trans: null
  };
}
const el = e => e - Math.floor(e);
const eK = {
  none: 0,
  film: 1,
  petals: 2,
  sparkle: 3,
  hearts: 4,
  bokeh: 5
};
const eY = [{
  id: "khong",
  name: "Kh\xf4ng d\xf9ng",
  desc: "Chỉ mờ dần giữa c\xe1c cảnh",
  transitions: [{
    name: "fade"
  }],
  overlay: eK.none,
  sepia: 0,
  tint: [1, 1, 1],
  tintAmt: 0,
  grain: 0,
  vignette: 0,
  flicker: 0,
  card: {
    bg: ["#FBFAF8", "#ECE7E1"],
    ink: "#2B2433",
    accent: "#B08A4F",
    kicker: "We're getting married",
    outro: "Thank you \xb7 Cảm ơn bạn"
  },
  swatch: ["#FFFFFF", "#D9D4CE"]
}, {
  id: "lang-man",
  name: "L\xe3ng mạn",
  desc: "Lật trang album \xb7 c\xe1nh hoa rơi",
  transitions: [{
    name: "Dreamy"
  }, {
    name: "InvertedPageCurl"
  }, {
    name: "DreamyZoom",
    params: {
      rotation: 3,
      scale: 1.15
    }
  }, {
    name: "heart"
  }],
  overlay: eK.petals,
  sepia: 0,
  tint: [1.06, .98, 1],
  tintAmt: .5,
  grain: .025,
  vignette: .35,
  flicker: 0,
  card: {
    bg: ["#FFF4F1", "#F6D9DE"],
    ink: "#5B3A44",
    accent: "#C42F55",
    kicker: "Save the date",
    outro: "Cảm ơn bạn đ\xe3 đến chung vui"
  },
  swatch: ["#F9DDE3", "#C42F55"]
}, {
  id: "phim-xua",
  name: "Phim xưa",
  desc: "Hạt phim \xb7 ch\xe1y phim \xb7 trượt ngang",
  transitions: [{
    name: "FilmBurn"
  }, {
    name: "Directional",
    params: {
      direction: [1, 0]
    }
  }, {
    name: "fadegrayscale",
    params: {
      intensity: .4
    }
  }, {
    name: "burn",
    params: {
      color: [.95, .55, .25]
    }
  }],
  overlay: eK.film,
  sepia: .55,
  tint: [1.04, .98, .9],
  tintAmt: .6,
  grain: .09,
  vignette: .75,
  flicker: 1,
  card: {
    bg: ["#2A211B", "#120E0B"],
    ink: "#F2E3C6",
    accent: "#D9A65A",
    kicker: "Our wedding",
    outro: "Thank you \xb7 Cảm ơn bạn"
  },
  swatch: ["#5A4632", "#D9A65A"]
}, {
  id: "ngot-ngao",
  name: "Ngọt ng\xe0o",
  desc: "Tim bay \xb7 ph\xf3ng nhẹ",
  transitions: [{
    name: "heart"
  }, {
    name: "SimpleZoom",
    params: {
      zoom_quickness: .7
    }
  }, {
    name: "Dreamy"
  }, {
    name: "crosswarp"
  }],
  overlay: eK.hearts,
  sepia: 0,
  tint: [1.05, .97, .99],
  tintAmt: .4,
  grain: .02,
  vignette: .3,
  flicker: 0,
  card: {
    bg: ["#FFE9EE", "#FFD1DC"],
    ink: "#7A2E45",
    accent: "#E0466E",
    kicker: "Hạnh ph\xfac",
    outro: "Cảm ơn bạn đ\xe3 đến chung vui"
  },
  swatch: ["#FFD1DC", "#E0466E"]
}, {
  id: "anh-nen",
  name: "\xc1nh nến",
  desc: "Đốm s\xe1ng ấm \xb7 mờ dần",
  transitions: [{
    name: "Dreamy"
  }, {
    name: "LinearBlur",
    params: {
      intensity: .08
    }
  }, {
    name: "DreamyZoom",
    params: {
      rotation: 2,
      scale: 1.1
    }
  }, {
    name: "Dreamy"
  }],
  overlay: eK.bokeh,
  sepia: .12,
  tint: [1.08, .98, .86],
  tintAmt: .55,
  grain: .03,
  vignette: .55,
  flicker: 0,
  card: {
    bg: ["#2B1D16", "#4A2E1E"],
    ink: "#FBE9CF",
    accent: "#E9B872",
    kicker: "Ng\xe0y chung đ\xf4i",
    outro: "Cảm ơn bạn đ\xe3 đến chung vui"
  },
  swatch: ["#4A2E1E", "#E9B872"]
}, {
  id: "hien-dai",
  name: "Hiện đại",
  desc: "Qu\xe9t ch\xe9o \xb7 lấp l\xe1nh tối giản",
  transitions: [{
    name: "directionalwipe",
    params: {
      direction: [1, -1],
      smoothness: .4
    }
  }, {
    name: "SimpleZoom"
  }, {
    name: "LinearBlur"
  }, {
    name: "crosswarp"
  }],
  overlay: eK.sparkle,
  sepia: 0,
  tint: [1, 1, 1],
  tintAmt: 0,
  grain: .015,
  vignette: .2,
  flicker: 0,
  card: {
    bg: ["#FBFAF8", "#ECE7E1"],
    ink: "#2B2433",
    accent: "#B08A4F",
    kicker: "We're getting married",
    outro: "Thank you \xb7 Cảm ơn bạn"
  },
  swatch: ["#ECE7E1", "#2B2433"]
}, {
  id: "studio",
  name: "Studio",
  desc: "M\xe0n trập m\xe1y ảnh \xb7 \xe1nh đ\xe8n studio",
  transitions: [{
    name: "Shutter"
  }, {
    name: "SimpleZoom",
    params: {
      zoom_quickness: .6
    }
  }, {
    name: "directionalwipe",
    params: {
      direction: [1, 0],
      smoothness: .3
    }
  }, {
    name: "LinearBlur"
  }],
  overlay: eK.sparkle,
  sepia: 0,
  tint: [1, 1, 1.02],
  tintAmt: .2,
  grain: .015,
  vignette: .22,
  flicker: 0,
  card: {
    bg: ["#F2F0ED", "#DAD6D0"],
    ink: "#2A2A2E",
    accent: "#B07D3E",
    kicker: "Our love story",
    outro: "Cảm ơn bạn đ\xe3 đến chung vui"
  },
  swatch: ["#DAD6D0", "#2A2A2E"]
}, {
  id: "tinh-nghich",
  name: "Tinh nghịch",
  desc: "Bật nảy \xb7 tim bay vui nhộn",
  transitions: [{
    name: "Pop"
  }, {
    name: "heart"
  }, {
    name: "SimpleZoom",
    params: {
      zoom_quickness: .7
    }
  }, {
    name: "crosswarp"
  }],
  overlay: eK.hearts,
  sepia: 0,
  tint: [1.04, 1, 1],
  tintAmt: .3,
  grain: .012,
  vignette: .12,
  flicker: 0,
  card: {
    bg: ["#FFF4CC", "#FFD3E2"],
    ink: "#5A3A7A",
    accent: "#FF4F86",
    kicker: "Y\xeau nhau rồi cưới!",
    outro: "Cảm ơn cả nh\xe0 đ\xe3 đến chung vui!"
  },
  swatch: ["#FFE08A", "#FF4F86"]
}];
const td = {
  Shutter: 1.8,
  Pop: 1.4,
  Curtain: 2.6,
  BookOpen: 2,
  InvertedPageCurl: 1.8,
  CardSlide: 2,
  Flash: 1.5,
  Glow: 1.9,
  LightSweep: 1.6
};
class en {
  program(e, t) {
    let n = this.gl,
      l = (e, t) => {
        let l = n.createShader(e);
        if (n.shaderSource(l, t), n.compileShader(l), !n.getShaderParameter(l, n.COMPILE_STATUS)) throw Error("Shader lỗi: ".concat(n.getShaderInfoLog(l)));
        return l;
      },
      a = n.createProgram();
    if (n.attachShader(a, l(n.VERTEX_SHADER, "#version 300 es\nin vec2 pos; out vec2 vUv;\nvoid main(){ vUv = pos * 0.5 + 0.5; gl_Position = vec4(pos, 0.0, 1.0); }")), n.attachShader(a, l(n.FRAGMENT_SHADER, e)), n.bindAttribLocation(a, 0, "pos"), n.linkProgram(a), !n.getProgramParameter(a, n.LINK_STATUS)) throw Error("Shader lỗi: ".concat(n.getProgramInfoLog(a)));
    return {
      p: a,
      u: Object.fromEntries(t.map(e => [e, n.getUniformLocation(a, e)]))
    };
  }
  transProgram(e) {
    var t;
    let n = this.trans.get(e);
    if (n) return n;
    let l = null != (t = $.D[e]) ? t : $.D.Dreamy;
    return n = this.program("#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 o;\nuniform sampler2D from, to; uniform float progress, ratio;\nvec4 getFromColor(vec2 uv){ return texture(from, uv); }\nvec4 getToColor(vec2 uv){ return texture(to, uv); }\n" + l.glsl + "\nvoid main(){ o = transition(vUv); }", ["from", "to", "progress", "ratio", ...Object.keys(l.paramsTypes)]), this.trans.set(e, n), n;
  }
  allocTargets() {
    let e = this.gl;
    for (let t of this.targets) e.deleteFramebuffer(t.fb), e.deleteTexture(t.tex);
    this.targets = [0, 1, 2].map(() => {
      let t = e.createTexture();
      e.bindTexture(e.TEXTURE_2D, t), e.texImage2D(e.TEXTURE_2D, 0, e.RGBA8, this.width, this.height, 0, e.RGBA, e.UNSIGNED_BYTE, null), e.texParameteri(e.TEXTURE_2D, e.TEXTURE_MIN_FILTER, e.LINEAR), e.texParameteri(e.TEXTURE_2D, e.TEXTURE_MAG_FILTER, e.LINEAR), e.texParameteri(e.TEXTURE_2D, e.TEXTURE_WRAP_S, e.CLAMP_TO_EDGE), e.texParameteri(e.TEXTURE_2D, e.TEXTURE_WRAP_T, e.CLAMP_TO_EDGE);
      let n = e.createFramebuffer();
      return e.bindFramebuffer(e.FRAMEBUFFER, n), e.framebufferTexture2D(e.FRAMEBUFFER, e.COLOR_ATTACHMENT0, e.TEXTURE_2D, t, 0), {
        fb: n,
        tex: t
      };
    }), e.bindFramebuffer(e.FRAMEBUFFER, null);
  }
  resize(e, t) {
    if (e === this.width && t === this.height) return;
    this.width = e, this.height = t;
    let n = this.gl.canvas;
    n.width = e, n.height = t, this.allocTargets();
  }
  setWatermark(e) {
    let t = this.gl;
    if (this.wmTex && t.deleteTexture(this.wmTex.tex), this.wmTex = null, !e) return;
    let n = t.createTexture();
    t.bindTexture(t.TEXTURE_2D, n), t.texImage2D(t.TEXTURE_2D, 0, t.RGBA8, t.RGBA, t.UNSIGNED_BYTE, e), t.generateMipmap(t.TEXTURE_2D), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_MIN_FILTER, t.LINEAR_MIPMAP_LINEAR), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_MAG_FILTER, t.LINEAR), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_WRAP_S, t.CLAMP_TO_EDGE), t.texParameteri(t.TEXTURE_2D, t.TEXTURE_WRAP_T, t.CLAMP_TO_EDGE), this.wmTex = {
      tex: n,
      w: e.width,
      h: e.height
    }, e.close();
  }
  setBackground(e) {
    let t = arguments.length > 1 && void 0 !== arguments[1] ? arguments[1] : 0,
      n = arguments.length > 2 && void 0 !== arguments[2] ? arguments[2] : 0,
      l = arguments.length > 3 && void 0 !== arguments[3] ? arguments[3] : 1,
      a = this.gl;
    if (!e || !t || !n) {
      this.bg && a.deleteTexture(this.bg.tex), this.bg = null;
      return;
    }
    if (!this.bg) {
      let e = a.createTexture();
      a.bindTexture(a.TEXTURE_2D, e), a.texParameteri(a.TEXTURE_2D, a.TEXTURE_MIN_FILTER, a.LINEAR), a.texParameteri(a.TEXTURE_2D, a.TEXTURE_MAG_FILTER, a.LINEAR), a.texParameteri(a.TEXTURE_2D, a.TEXTURE_WRAP_S, a.CLAMP_TO_EDGE), a.texParameteri(a.TEXTURE_2D, a.TEXTURE_WRAP_T, a.CLAMP_TO_EDGE), this.bg = {
        tex: e,
        w: t,
        h: n,
        dim: l
      };
    }
    a.bindTexture(a.TEXTURE_2D, this.bg.tex), a.texImage2D(a.TEXTURE_2D, 0, a.RGBA8, a.RGBA, a.UNSIGNED_BYTE, e), Object.assign(this.bg, {
      w: t,
      h: n,
      dim: l
    });
  }
  get hasBackground() {
    return null !== this.bg;
  }
  replaceSource(e, t) {
    e < 0 || e >= this.sources.length || (this.sources = this.sources.map((n, l) => l === e ? t : n), this.dropPhoto(e), this.dropOverlay(e));
  }
  replaceOverlay(e, t) {
    e < 0 || e >= this.sources.length || (this.sources = this.sources.map((n, l) => l === e ? {
      ...t,
      load: n.load
    } : n), this.dropOverlay(e));
  }
  dropPhoto(e) {
    let t = this.textures.get(e);
    t && this.gl.deleteTexture(t.tex), this.textures.delete(e), this.loading.delete(e);
  }
  dropOverlay(e) {
    let t = this.overlays.get(e);
    t && this.gl.deleteTexture(t), this.overlays.delete(e), this.overLoading.delete(e);
  }
  setSlides(e) {
    for (let e of [...this.textures.keys()]) this.dropPhoto(e);
    for (let e of [...this.overlays.keys()]) this.dropOverlay(e);
    this.loading.clear(), this.overLoading.clear(), this.sources = e;
  }
  ready(e) {
    return e < 0 || e >= this.sources.length || this.textures.has(e) && (!this.sources[e].overlay || this.overlays.has(e));
  }
  ensure(e) {
    return e < 0 || e >= this.sources.length ? Promise.resolve() : Promise.all([this.ensurePhoto(e), this.ensureOverlay(e)]).then(() => void 0);
  }
  ensureOverlay(e) {
    let t = this.sources[e].overlay;
    if (!t || this.overlays.has(e)) return Promise.resolve();
    let n = this.overLoading.get(e);
    return n || (n = t().then(l => {
      var a;
      if ((null == (a = this.sources[e]) ? void 0 : a.overlay) !== t) {
        l.close(), this.overLoading.get(e) === n && this.overLoading.delete(e);
        return;
      }
      let i = this.gl,
        r = i.createTexture();
      i.bindTexture(i.TEXTURE_2D, r), i.texImage2D(i.TEXTURE_2D, 0, i.RGBA8, i.RGBA, i.UNSIGNED_BYTE, l), i.texParameteri(i.TEXTURE_2D, i.TEXTURE_MIN_FILTER, i.LINEAR), i.texParameteri(i.TEXTURE_2D, i.TEXTURE_MAG_FILTER, i.LINEAR), i.texParameteri(i.TEXTURE_2D, i.TEXTURE_WRAP_S, i.CLAMP_TO_EDGE), i.texParameteri(i.TEXTURE_2D, i.TEXTURE_WRAP_T, i.CLAMP_TO_EDGE), this.overlays.set(e, r), l.close();
    }), this.overLoading.set(e, n)), n;
  }
  ensurePhoto(e) {
    if (this.textures.has(e)) return Promise.resolve();
    let t = this.loading.get(e);
    if (!t) {
      let n = this.sources[e].load;
      t = n().then(l => {
        var a;
        if ((null == (a = this.sources[e]) ? void 0 : a.load) !== n) {
          l.close(), this.loading.get(e) === t && this.loading.delete(e);
          return;
        }
        let i = this.gl,
          r = i.createTexture();
        i.bindTexture(i.TEXTURE_2D, r), i.texImage2D(i.TEXTURE_2D, 0, i.RGBA8, i.RGBA, i.UNSIGNED_BYTE, l), i.generateMipmap(i.TEXTURE_2D), i.texParameteri(i.TEXTURE_2D, i.TEXTURE_MIN_FILTER, i.LINEAR_MIPMAP_LINEAR), i.texParameteri(i.TEXTURE_2D, i.TEXTURE_MAG_FILTER, i.LINEAR), i.texParameteri(i.TEXTURE_2D, i.TEXTURE_WRAP_S, i.CLAMP_TO_EDGE), i.texParameteri(i.TEXTURE_2D, i.TEXTURE_WRAP_T, i.CLAMP_TO_EDGE), this.textures.set(e, {
          tex: r,
          w: l.width,
          h: l.height
        }), l.close();
      }), this.loading.set(e, t);
    }
    return t;
  }
  keepNear(e) {
    for (let t of [e - 1, e, e + 1, e + 2]) this.ensure(t);
    for (let t of [...this.textures.keys()]) (t < e - 1 || t > e + 2) && this.dropPhoto(t);
    for (let t of [...this.overlays.keys()]) (t < e - 1 || t > e + 2) && this.dropOverlay(t);
  }
  drawPhoto(e, t, n, l) {
    let a,
      i,
      r = arguments.length > 4 && void 0 !== arguments[4] ? arguments[4] : null,
      o = this.gl;
    o.bindFramebuffer(o.FRAMEBUFFER, l.fb), o.viewport(0, 0, this.width, this.height);
    let s = this.textures.get(e);
    if (this.bg ? (o.useProgram(this.bgProg.p), o.activeTexture(o.TEXTURE0), o.bindTexture(o.TEXTURE_2D, this.bg.tex), o.uniform1i(this.bgProg.u.img, 0), o.uniform2f(this.bgProg.u.imgSize, this.bg.w, this.bg.h), o.uniform2f(this.bgProg.u.outSize, this.width, this.height), o.uniform1f(this.bgProg.u.dim, this.bg.dim), o.drawArrays(o.TRIANGLES, 0, 6)) : (o.clearColor(.08, .06, .07, 1), o.clear(o.COLOR_BUFFER_BIT)), !s) return;
    let c = this.sources[e],
      h = t => el(43758.5453 * Math.sin((e + 1) * 12.9898 + 78.233 * t)),
      d = Math.min(1, Math.max(0, t / n)),
      u = d * d * (3 - 2 * d),
      m = "card" === c.kind;
    if (r) {
      let e = m ? 1.06 : 1.14,
        t = "in" === r ? [1, e] : "out" === r ? [e, 1] : "still" === r ? [1, 1] : [m ? 1.06 : 1.12, m ? 1.06 : 1.12];
      a = t[0] + (t[1] - t[0]) * u, i = ["left" === r ? .9 - 1.8 * u : "right" === r ? -.9 + 1.8 * u : 0, 0];
    } else {
      let e = h(1) > .5,
        t = m || e ? 1 : 1.12;
      a = t + ((m ? 1.04 : e ? 1.12 : 1) - t) * u;
      let n = h(2) * Math.PI * 2,
        l = .8 * !m;
      i = [Math.cos(n) * l * (u - .5), Math.sin(n) * l * (u - .5)];
    }
    let p = "photo" === c.kind && this.bg ? 1 : 0,
      g = +!!("photo" === c.kind && Math.abs(Math.log(s.w / s.h / (this.width / this.height))) > .38),
      {
        p: f,
        u: x
      } = this.photo;
    o.useProgram(f), o.activeTexture(o.TEXTURE0), o.bindTexture(o.TEXTURE_2D, s.tex), o.uniform1i(x.img, 0), o.uniform2f(x.imgSize, s.w, s.h), o.uniform2f(x.outSize, this.width, this.height), o.uniform1f(x.zoom, a), o.uniform2f(x.pan, i[0], i[1]), o.uniform1f(x.contain, g), o.uniform1f(x.framed, p), o.enable(o.BLEND), o.blendFunc(o.ONE, o.ONE_MINUS_SRC_ALPHA), o.drawArrays(o.TRIANGLES, 0, 6), o.disable(o.BLEND);
    let b = this.overlays.get(e);
    b && (o.useProgram(this.over.p), o.bindTexture(o.TEXTURE_2D, b), o.uniform1i(this.over.u.img, 0), o.enable(o.BLEND), o.blendFuncSeparate(o.SRC_ALPHA, o.ONE_MINUS_SRC_ALPHA, o.ONE, o.ONE_MINUS_SRC_ALPHA), o.drawArrays(o.TRIANGLES, 0, 6), o.disable(o.BLEND));
  }
  draw(e, t, n) {
    var l, a, i, r, o, s, c, h, d, u;
    let m = this.gl;
    m.bindVertexArray(this.vao);
    let {
      i: p,
      local: g,
      trans: f
    } = et(e, t);
    this.keepNear(p);
    let [x, b, y] = this.targets;
    this.drawPhoto(p, g, null != (a = t.durs[p]) ? a : 4, x, null != (i = null == (l = t.motion) ? void 0 : l[p]) ? i : null);
    let v = x;
    if (null !== f) {
      this.drawPhoto(p + 1, e - t.starts[p + 1], null != (s = t.durs[p + 1]) ? s : 4, b, null != (c = null == (r = t.motion) ? void 0 : r[p + 1]) ? c : null);
      let l = null == (o = t.trans) ? void 0 : o[p + 1],
        a = l && $.D[l] ? {
          name: l,
          params: t.transParams?.[p + 1]
        } : n.transitions[p % n.transitions.length],
        i = null != (h = $.D[a.name]) ? h : $.D.Dreamy,
        {
          p: g,
          u: k
        } = this.transProgram(i.name);
      for (let [e, t] of (m.bindFramebuffer(m.FRAMEBUFFER, y.fb), m.viewport(0, 0, this.width, this.height), m.useProgram(g), m.activeTexture(m.TEXTURE0), m.bindTexture(m.TEXTURE_2D, x.tex), m.uniform1i(k.from, 0), m.activeTexture(m.TEXTURE1), m.bindTexture(m.TEXTURE_2D, b.tex), m.uniform1i(k.to, 1), m.uniform1f(k.progress, f * f * (3 - 2 * f)), m.uniform1f(k.ratio, this.width / this.height), Object.entries(i.paramsTypes))) {
        let n = null != (u = null == (d = a.params) ? void 0 : d[e]) ? u : i.defaultParams[e],
          l = k[e];
        null != l && void 0 !== n && ("float" === t ? m.uniform1f(l, Number(n)) : "int" === t || "bool" === t ? m.uniform1i(l, Number(n)) : "vec2" === t ? m.uniform2fv(l, n) : "vec3" === t ? m.uniform3fv(l, n) : "vec4" === t && m.uniform4fv(l, n));
      }
      m.drawArrays(m.TRIANGLES, 0, 6), v = y;
    }
    m.bindFramebuffer(m.FRAMEBUFFER, null), m.viewport(0, 0, this.width, this.height);
    let {
      p: k,
      u: w
    } = this.post;
    if (m.useProgram(k), m.activeTexture(m.TEXTURE0), m.bindTexture(m.TEXTURE_2D, v.tex), m.uniform1i(w.src, 0), m.uniform1f(w.time, e), m.uniform1f(w.ratio, this.width / this.height), m.uniform1f(w.sepia, n.sepia), m.uniform3fv(w.tint, n.tint), m.uniform1f(w.tintAmt, n.tintAmt), m.uniform1f(w.grain, n.grain), m.uniform1f(w.vignette, n.vignette), m.uniform1f(w.flicker, n.flicker), m.uniform1f(w.fade, Math.min(1, e / .8, (t.total - e) / 1.2)), m.uniform1i(w.mode, n.overlay), m.uniform2f(w.res, this.width, this.height), m.uniform1f(w.scale, this.width < this.height ? .8 : 1), m.drawArrays(m.TRIANGLES, 0, 6), this.wmTex) {
      let e = Math.min(this.width, this.height),
        t = .07 * e,
        n = t * this.wmTex.w / this.wmTex.h,
        l = .03 * e,
        a = 1 - l / this.width,
        i = l / this.height;
      m.useProgram(this.wm.p), m.activeTexture(m.TEXTURE0), m.bindTexture(m.TEXTURE_2D, this.wmTex.tex), m.uniform1i(this.wm.u.img, 0), m.uniform4f(this.wm.u.rect, a - n / this.width, i, a, i + t / this.height), m.enable(m.BLEND), m.blendFuncSeparate(m.SRC_ALPHA, m.ONE_MINUS_SRC_ALPHA, m.ONE, m.ONE_MINUS_SRC_ALPHA), m.drawArrays(m.TRIANGLES, 0, 6), m.disable(m.BLEND);
    }
  }
  dispose() {
    var e;
    let t = this.gl;
    for (let e of this.textures.values()) t.deleteTexture(e.tex);
    for (let e of this.overlays.values()) t.deleteTexture(e);
    for (let e of (this.bg && t.deleteTexture(this.bg.tex), this.wmTex && t.deleteTexture(this.wmTex.tex), this.targets)) t.deleteFramebuffer(e.fb), t.deleteTexture(e.tex);
    null == (e = t.getExtension("WEBGL_lose_context")) || e.loseContext();
  }
  constructor(e, t, n) {
    this.bg = null, this.wmTex = null, this.overlays = new Map(), this.overLoading = new Map(), this.trans = new Map(), this.targets = [], this.textures = new Map(), this.loading = new Map(), this.sources = [];
    let l = e.getContext("webgl2", {
      alpha: !1,
      antialias: !1,
      premultipliedAlpha: !1,
      preserveDrawingBuffer: !0
    });
    if (!l) throw Error("WebGL2 kh\xf4ng khả dụng");
    this.gl = l, this.width = t, this.height = n, e.width = t, e.height = n;
    let a = l.createVertexArray();
    l.bindVertexArray(a);
    let i = l.createBuffer();
    l.bindBuffer(l.ARRAY_BUFFER, i), l.bufferData(l.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), l.STATIC_DRAW), l.enableVertexAttribArray(0), l.vertexAttribPointer(0, 2, l.FLOAT, !1, 0, 0), this.vao = a, this.photo = this.program("#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 o;\nuniform sampler2D img; uniform vec2 imgSize, outSize; uniform float zoom; uniform vec2 pan; uniform float contain, framed;\nvec2 coverUv(vec2 uv, float z, vec2 pn){\n  float oa = outSize.x / outSize.y, ia = imgSize.x / imgSize.y;\n  vec2 s = oa > ia ? vec2(1.0, ia / oa) : vec2(oa / ia, 1.0);\n  vec2 vis = s / z;\n  return (uv - 0.5) * vis + 0.5 + pn * (1.0 - vis) * 0.5;\n}\nvec4 tex(vec2 uv, float bias){ return texture(img, vec2(uv.x, 1.0 - uv.y), bias); }\nvoid main(){\n  if (framed > 0.5) {\n    float oa = outSize.x / outSize.y, ia = imgSize.x / imgSize.y;\n    vec2 fit = (oa > ia ? vec2(ia / oa, 1.0) : vec2(1.0, oa / ia)) * 0.84;\n    vec2 q = (vUv - 0.5) / fit + 0.5;\n    vec2 vis = vec2(1.0 / zoom);\n    vec3 fg = tex((q - 0.5) * vis + 0.5 + pan * (1.0 - vis) * 0.5, 0.0).rgb;\n    // phủ m\xe9p khung theo điểm ảnh (khử răng cưa)\n    vec2 e = (fit * 0.5 - abs(vUv - 0.5)) * outSize;\n    float cov = clamp(min(e.x, e.y) + 0.5, 0.0, 1.0);\n    vec2 d = max(abs(vUv - 0.5) - fit * 0.5, 0.0) * outSize / outSize.y;\n    float sh = 0.6 * exp(-length(d) * 26.0) * step(0.0001, length(d));\n    o = vec4(fg * cov, cov + sh * (1.0 - cov));\n    return;\n  }\n  if (contain < 0.5) { vec4 c = tex(coverUv(vUv, zoom, pan), 0.0); o = vec4(c.rgb * c.a, c.a); return; }\n  // nền: ch\xednh ảnh phủ k\xedn, mờ (mipmap) + tối bớt\n  vec3 bg = tex(coverUv(vUv, 1.08, vec2(0.0)), 5.0).rgb * 0.55;\n  // ảnh ch\xednh vừa khung (thu 92%), ph\xf3ng nhẹ theo Ken Burns\n  float oa = outSize.x / outSize.y, ia = imgSize.x / imgSize.y;\n  vec2 fit = oa > ia ? vec2(ia / oa, 1.0) : vec2(1.0, oa / ia);\n  fit *= 0.92 * zoom;\n  vec2 uv = (vUv - 0.5) / fit + 0.5 + pan * 0.02;\n  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);\n  // b\xf3ng mềm quanh ảnh\n  vec2 d = max(abs(vUv - 0.5) - fit * 0.5, 0.0) * outSize / outSize.y;\n  float shadow = (1.0 - inside) * 0.45 * exp(-length(d) * 40.0);\n  vec3 fg = tex(uv, 0.0).rgb;\n  o = vec4(mix(bg * (1.0 - shadow), fg, inside), 1.0);\n}", ["img", "imgSize", "outSize", "zoom", "pan", "contain", "framed"]), this.over = this.program("#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 o;\nuniform sampler2D img;\nvoid main(){ o = texture(img, vec2(vUv.x, 1.0 - vUv.y)); }", ["img"]), this.wm = this.program("#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 o;\nuniform sampler2D img; uniform vec4 rect;\nvoid main(){\n  vec2 t = (vUv - rect.xy) / (rect.zw - rect.xy);\n  if (t.x < 0.0 || t.x > 1.0 || t.y < 0.0 || t.y > 1.0) discard;\n  o = texture(img, vec2(t.x, 1.0 - t.y));\n}", ["img", "rect"]), this.bgProg = this.program("#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 o;\nuniform sampler2D img; uniform vec2 imgSize, outSize; uniform float dim;\nvoid main(){\n  float oa = outSize.x / outSize.y, ia = imgSize.x / imgSize.y;\n  vec2 s = oa > ia ? vec2(1.0, ia / oa) : vec2(oa / ia, 1.0);\n  vec2 uv = (vUv - 0.5) * s + 0.5;\n  o = vec4(texture(img, vec2(uv.x, 1.0 - uv.y)).rgb * dim, 1.0);\n}", ["img", "imgSize", "outSize", "dim"]), this.post = this.program("#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 o;\nuniform sampler2D src; uniform float time, ratio, sepia, tintAmt, grain, vignette, flicker, fade, scale; uniform vec3 tint; uniform int mode; uniform vec2 res;\nfloat h1(float n){ return fract(sin(n * 91.3458) * 47453.5453); }\nfloat h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nvec2 rot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }\nvec3 overlay(vec3 c){\n  vec2 uv = vUv;\n  for (int k = 0; k < 22; k++) {\n    float i = float(k);\n    float s1 = h1(i + 1.0), s2 = h1(i + 7.3), s3 = h1(i + 13.7), s4 = h1(i + 21.1);\n    if (mode == 2) {          // c\xe1nh hoa rơi xoay\n      float sp = 0.035 + s2 * 0.045;\n      float y = fract(s3 - time * sp);\n      float x = fract(s1 + 0.04 * sin(time * (0.6 + s4) + i));\n      vec2 p = vec2((uv.x - x) * ratio, uv.y - y);\n      p = rot(p, time * (0.8 + s2) + i);\n      float sz = (0.010 + s4 * 0.010) * scale;\n      float d = length(p / vec2(sz, sz * 0.55));\n      float a = smoothstep(1.0, 0.55, d) * 0.85;\n      vec3 col = mix(vec3(1.0, 0.80, 0.84), vec3(1.0, 0.92, 0.94), s3) * (0.85 + 0.15 * smoothstep(0.0, 1.0, p.x / sz));\n      c = mix(c, col, a);\n    } else if (mode == 4) {   // tim bay l\xean\n      float sp = 0.03 + s2 * 0.04;\n      float y = fract(s3 + time * sp);\n      float x = fract(s1 + 0.03 * sin(time * (0.7 + s4) + i * 2.0));\n      vec2 p = vec2((uv.x - x) * ratio, uv.y - y) / ((0.012 + s4 * 0.012) * scale);\n      p.y += 0.25;\n      float f = pow(p.x * p.x + p.y * p.y - 1.0, 3.0) - p.x * p.x * p.y * p.y * p.y;\n      float a = smoothstep(0.05, -0.05, f) * (0.55 + 0.3 * s2) * smoothstep(0.0, 0.15, y) * smoothstep(1.0, 0.8, y);\n      c = mix(c, mix(vec3(0.95, 0.35, 0.50), vec3(1.0, 0.62, 0.72), s1), a);\n    } else if (mode == 3) {   // lấp l\xe1nh\n      vec2 q = vec2(s1, fract(s3 + time * 0.004));\n      vec2 p = vec2((uv.x - q.x) * ratio, uv.y - q.y) / scale;\n      float tw = pow(max(0.0, sin(time * (1.2 + s2 * 1.5) + i * 1.7)), 6.0);\n      float star = exp(-abs(p.x) * 900.0) * exp(-abs(p.y) * 70.0) + exp(-abs(p.y) * 900.0) * exp(-abs(p.x) * 70.0);\n      float glow = exp(-length(p) * 160.0);\n      c += vec3(1.0, 0.95, 0.82) * (star * 0.9 + glow * 0.6) * tw;\n    } else if (mode == 5) {   // đốm s\xe1ng ấm\n      float y = fract(s3 + time * (0.006 + s2 * 0.01));\n      float x = fract(s1 + 0.02 * sin(time * 0.3 + i));\n      vec2 p = vec2((uv.x - x) * ratio, uv.y - y);\n      float r = (0.03 + s4 * 0.05) * scale;\n      float a = smoothstep(r, r * 0.6, length(p)) * (0.08 + 0.1 * s2) * (0.6 + 0.4 * sin(time * (0.5 + s1) + i));\n      c += vec3(1.0, 0.78, 0.45) * a;\n    }\n  }\n  return c;\n}\nvoid main(){\n  vec3 c = texture(src, vUv).rgb;\n  vec3 sp = vec3(dot(c, vec3(0.393, 0.769, 0.189)), dot(c, vec3(0.349, 0.686, 0.168)), dot(c, vec3(0.272, 0.534, 0.131)));\n  c = mix(c, sp, sepia);\n  c = mix(c, c * tint, tintAmt);\n  if (mode == 1) {\n    float fr = floor(time * 12.0);\n    c *= 1.0 + flicker * (h1(fr) - 0.5) * 0.10;\n    float lx = h1(fr * 0.37 + 3.0);\n    float line = smoothstep(0.0016, 0.0, abs(vUv.x - lx)) * step(0.55, h1(fr + 9.0));\n    c = mix(c, vec3(0.92, 0.88, 0.80), line * 0.30);\n    float dust = step(0.9993, h2(floor(vUv * res / 3.0) + fr));\n    c = mix(c, vec3(0.1), dust * 0.6);\n  } else if (mode > 1) {\n    c = overlay(c);\n  }\n  c += (h2(vUv * res + fract(time * 7.13) * 100.0) - 0.5) * grain;\n  vec2 d = vUv - 0.5; d.x *= ratio;\n  c *= 1.0 - vignette * 0.85 * smoothstep(0.35, 1.15, length(d)); // tối dần mềm về g\xf3c, kh\xf4ng th\xe0nh v\xf2m\n  o = vec4(c * fade, 1.0);\n}", ["src", "time", "ratio", "sepia", "tint", "tintAmt", "grain", "vignette", "flicker", "fade", "mode", "res", "scale"]), this.allocTargets();
  }
}
export {en as SourceDynamicRenderer, eY as sourceEffects, td as sourceTransitionDurations};
