// Server nhỏ: API + lưu ảnh/nhạc tải lên + phục vụ bản build.
// Chạy: npm run dev (phát triển) hoặc npm run build && npm start (thật).
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createStore } from './store.mjs';
import { migrateWedding } from './migrate.mjs';
import { applyPatch } from './revisions.mjs';
import { createExportManager } from './exports/jobs.mjs';
import { registerExportRoutes } from './exports/routes.mjs';
import { buildSouvenir } from './souvenir.mjs';
import { builtAssets, templatePreloads } from './assets.mjs';
import { createThumbs } from './thumbs.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.DATA_DIR || path.join(ROOT, 'data');
const UPLOADS = path.join(DATA, 'uploads');
const DIST = path.join(ROOT, 'dist');
const PROD = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT || (PROD ? 3000 : process.env.API_PORT || 3001));
// Không bắt buộc. Nếu đặt ADMIN_KEY thì trang soạn/quản lý sẽ hỏi mã này một lần
// (để khách có link không sửa được thiệp). Không đặt = mở hoàn toàn (dùng ở máy nhà).
const ADMIN_KEY = process.env.ADMIN_KEY || '';

fs.mkdirSync(UPLOADS, { recursive: true });
const store = createStore(DATA);
const thumbs = createThumbs(UPLOADS);
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);

const id = () => crypto.randomBytes(8).toString('hex');
const now = () => new Date().toISOString();
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/;
const clip = (v, n = 500) => String(v ?? '').trim().slice(0, n);

function isAdmin(req) {
  if (!ADMIN_KEY) return true;
  const k = req.get('x-admin-key') || '';
  const a = Buffer.from(k), b = Buffer.from(ADMIN_KEY);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function admin(req, res, next) {
  if (isAdmin(req)) return next();
  res.status(401).json({ error: 'Cần mã quản lý' });
}
// Tra theo khoá riêng của object: "constructor", "__proto__"… không phải tên thiệp.
const findWedding = (slug) => (Object.hasOwn(store.db.weddings, slug) ? store.db.weddings[slug] : undefined);
function wedding(req, res, next) {
  const w = findWedding(req.params.slug);
  if (!w) return res.status(404).json({ error: 'Không tìm thấy thiệp' });
  req.w = w;
  next();
}

// Giới hạn đơn giản chống spam cho form công khai
const hits = new Map();
function limit(max, windowMs) {
  return (req, res, next) => {
    const key = req.ip + req.path;
    const t = Date.now();
    const arr = (hits.get(key) || []).filter((x) => t - x < windowMs);
    if (arr.length >= max) return res.status(429).json({ error: 'Bạn gửi nhanh quá, thử lại sau nhé' });
    arr.push(t);
    hits.set(key, arr);
    next();
  };
}

app.use('/api', express.json({ limit: '2mb' }));
const exportsManager = createExportManager({dataDir: DATA, root: ROOT, uploads: UPLOADS, origin: `http://127.0.0.1:${PORT}`});
registerExportRoutes(app,{manager:exportsManager,admin,wedding});

// ---------- Xác thực ----------
app.get('/api/auth', (req, res) => res.json({ required: !!ADMIN_KEY, ok: isAdmin(req) }));

// Thư viện tải lên chỉ dành cho trang quản lý; không đưa snapshot/job xuất vào danh sách.
app.get('/api/media', admin, (req,res) => {
 const kind=extension=>/^(png|jpe?g|webp|gif|avif|heic|heif)$/.test(extension)?'image':/^(mp3|m4a|aac|ogg|wav)$/.test(extension)?'audio':/^(mp4|webm)$/.test(extension)?'video':/^(ttf|otf|woff2?)$/.test(extension)?'font':null;
 const media=fs.readdirSync(UPLOADS,{withFileTypes:true}).filter(entry=>entry.isFile()).flatMap(entry=>{
  const type=kind(path.extname(entry.name).slice(1).toLowerCase());if(!type)return [];
  const stat=fs.statSync(path.join(UPLOADS,entry.name));return [{url:'/uploads/'+encodeURIComponent(entry.name),name:entry.name,type,bytes:stat.size,modifiedAt:stat.mtime.toISOString()}];
 });
 media.sort((a,b)=>b.modifiedAt.localeCompare(a.modifiedAt));res.json(media);
});


// ---------- Thiệp ----------
app.get('/api/weddings', admin, (req, res) => {
  const list = Object.values(store.db.weddings).map((w) => ({
    slug: w.slug,
    template: w.template,
    groom: w.groom?.name,
    bride: w.bride?.name,
    mainDate: w.mainDate,
    cover: w.cover,
    updatedAt: w.updatedAt,
    views: w.views || 0,
    rsvps: store.db.rsvps.filter((r) => r.wedding === w.slug).length,
    wishes: store.db.wishes.filter((r) => r.wedding === w.slug).length,
  }));
  list.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  res.json(list);
});

app.post('/api/weddings', admin, (req, res) => {
  const data = req.body || {};
  const slug = clip(data.slug, 60).toLowerCase();
  if (!SLUG.test(slug)) return res.status(400).json({ error: 'Đường link chỉ gồm chữ thường không dấu, số và dấu gạch ngang' });
  if (findWedding(slug)) return res.status(409).json({ error: 'Đường link này đã có, chọn tên khác nhé' });
  const w = migrateWedding({ ...data, slug, createdAt: now(), updatedAt: now(), views: 0, revision: 0 });
  store.db.weddings[slug] = w;
  store.db.guests[slug] = [];
  store.save();
  res.json(w);
});

app.get('/api/weddings/:slug', wedding, (req, res) => {
  const w = migrateWedding(req.w);
  // Chủ thiệp tắt mục mừng cưới: khách không được thấy số tài khoản / ảnh QR trong dữ liệu trả về.
  if (!isAdmin(req) && w.sections?.gift !== true) { const { gift, ...rest } = w; return res.json(rest); }
  res.json(w);
});

function patchWeddingRoute(req, res, next) {
  try {
    const w=store.transaction(db=>{const result=applyPatch(db.weddings[req.params.slug],req.body);db.weddings[req.params.slug]=result;return result;});
    res.json(w);
  } catch(e) { if(e.status)return res.status(e.status).json({error:e.message,revision:e.revision,current:e.current});next(e); }
}
app.patch('/api/weddings/:slug', admin, wedding, patchWeddingRoute);
app.put('/api/weddings/:slug', admin, wedding, (req,res,next)=>{
  if(req.body?.baseRevision===undefined)return res.status(428).json({error:'Bản lưu cũ không có revision. Hãy tải lại trang.'});
  patchWeddingRoute(req,res,next);
});
app.post('/api/weddings/:slug/clone', admin, wedding, (req,res)=>{
 const to=clip(req.body?.to,60).toLowerCase();
 if(!SLUG.test(to))return res.status(400).json({error:'Đường link không hợp lệ'});
 if(findWedding(to))return res.status(409).json({error:'Đường link đã tồn tại'});
 const copy=migrateWedding({...structuredClone(req.w),slug:to,revision:0,views:0,createdAt:now(),updatedAt:now()});
 store.transaction(db=>{db.weddings[to]=copy;db.guests[to]=[];});res.json(copy);
});

app.post('/api/weddings/:slug/rename', admin, wedding, (req, res) => {
  const to = clip(req.body?.to, 60).toLowerCase();
  if (!SLUG.test(to)) return res.status(400).json({ error: 'Đường link không hợp lệ' });
  if (findWedding(to)) return res.status(409).json({ error: 'Đường link này đã có' });
  const from = req.w.slug;
  store.db.weddings[to] = { ...req.w, slug: to, updatedAt: now() };
  delete store.db.weddings[from];
  store.db.guests[to] = store.db.guests[from] || [];
  delete store.db.guests[from];
  for (const r of store.db.rsvps) if (r.wedding === from) r.wedding = to;
  for (const r of store.db.wishes) if (r.wedding === from) r.wedding = to;
  for (const r of store.db.photos) if (r.wedding === from) r.wedding = to;
  store.save();
  res.json(store.db.weddings[to]);
});

app.delete('/api/weddings/:slug', admin, wedding, (req, res) => {
  const s = req.w.slug;
  delete store.db.weddings[s];
  delete store.db.guests[s];
  store.db.rsvps = store.db.rsvps.filter((r) => r.wedding !== s);
  store.db.wishes = store.db.wishes.filter((r) => r.wedding !== s);
  store.db.photos = store.db.photos.filter((r) => r.wedding !== s);
  store.save();
  res.json({ ok: true });
});

// ---------- Khách mời (link riêng có tên) ----------
app.get('/api/weddings/:slug/guests', admin, wedding, (req, res) => res.json(store.db.guests[req.w.slug] || []));

app.put('/api/weddings/:slug/guests', admin, wedding, (req, res) => {
  const prevList = store.db.guests[req.w.slug] || [];
  const old = new Map(prevList.map((g) => [g.id, g]));
  // Không có id (vd. nhập CSV) thì khớp theo mã khách để giữ thống kê lượt mở
  const byCode = new Map(prevList.map((g) => [g.code, g]));
  const usedIds = new Set(), usedCodes = new Set();
  const list = (Array.isArray(req.body) ? req.body : []).slice(0, 3000).map((g) => {
    g = g && typeof g === 'object' ? g : {};
    let prev = (g.id && old.get(g.id)) || (g.code && byCode.get(clip(g.code, 40))) || {};
    if (prev.id && usedIds.has(prev.id)) prev = {};
    let code = clip(g.code || prev.code, 40);
    if (!code || usedCodes.has(code)) code = id().slice(0, 6);
    if (prev.id) usedIds.add(prev.id);
    usedCodes.add(code);
    return {
      id: prev.id || id(),
      code,
      name: clip(g.name, 120),
      side: ['groom', 'bride'].includes(g.side) ? g.side : '',
      phone: clip(g.phone, 30),
      note: clip(g.note, 200),
      openCount: prev.openCount || 0,
      openedAt: prev.openedAt || null,
      lastOpenedAt: prev.lastOpenedAt || null,
    };
  }).filter((g) => g.name);
  store.db.guests[req.w.slug] = list;
  store.save();
  res.json(list);
});

// Khách mở thiệp: trả về tên khách (nếu có mã) + ghi nhận lượt xem
app.post('/api/public/:slug/open', wedding, limit(30, 60_000), (req, res) => {
  const code = clip(req.body?.g, 40);
  req.w.views = (req.w.views || 0) + 1;
  let guest = null;
  if (code) {
    const g = (store.db.guests[req.w.slug] || []).find((x) => x.code === code);
    if (g) {
      g.openCount = (g.openCount || 0) + 1;
      g.openedAt = g.openedAt || now();
      g.lastOpenedAt = now();
      guest = { name: g.name, side: g.side, code: g.code };
    }
  }
  store.save();
  res.json({ guest });
});

// ---------- Xác nhận tham dự ----------
app.post('/api/public/:slug/rsvp', wedding, limit(6, 60_000), (req, res) => {
  const b = req.body || {};
  const name = clip(b.name, 120);
  if (!name) return res.status(400).json({ error: 'Bạn nhập tên giúp mình nhé' });
  const code = clip(b.guestCode, 40);
  const r = {
    id: id(),
    wedding: req.w.slug,
    guestCode: code,
    name,
    phone: clip(b.phone, 30),
    side: ['groom', 'bride'].includes(b.side) ? b.side : '',
    attending: ['yes', 'no', 'maybe'].includes(b.attending) ? b.attending : 'yes',
    count: Math.max(0, Math.min(20, parseInt(b.count, 10) || 1)),
    event: clip(b.event, 80),
    message: clip(b.message, 1000),
    createdAt: now(),
  };
  // Khách có link riêng gửi lại thì cập nhật bản cũ
  const i = code ? store.db.rsvps.findIndex((x) => x.wedding === r.wedding && x.guestCode === code) : -1;
  if (i >= 0) store.db.rsvps[i] = { ...r, id: store.db.rsvps[i].id };
  else store.db.rsvps.push(r);
  store.save();
  res.json({ ok: true });
});

app.get('/api/weddings/:slug/rsvps', admin, wedding, (req, res) =>
  res.json(store.db.rsvps.filter((r) => r.wedding === req.w.slug)));

app.delete('/api/rsvps/:id', admin, (req, res) => {
  store.db.rsvps = store.db.rsvps.filter((r) => r.id !== req.params.id);
  store.save();
  res.json({ ok: true });
});

// ---------- Sổ lời chúc ----------
app.get('/api/public/:slug/wishes', wedding, (req, res) => {
  const all = isAdmin(req) && req.query.all === '1';
  const list = store.db.wishes
    .filter((x) => x.wedding === req.w.slug && (all || (!x.hidden && x.approved !== false)))
    .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.createdAt.localeCompare(a.createdAt));
  res.json(list);
});

app.post('/api/public/:slug/wishes', wedding, limit(5, 60_000), (req, res) => {
  const name = clip(req.body?.name, 80);
  const message = clip(req.body?.message, 1000);
  if (!name || !message) return res.status(400).json({ error: 'Bạn nhập tên và lời chúc giúp mình nhé' });
  const moderate = !!req.w.wishes?.moderate;
  const wish = {
    id: id(),
    wedding: req.w.slug,
    name,
    message,
    side: ['groom', 'bride'].includes(req.body?.side) ? req.body.side : '',
    createdAt: now(),
    approved: !moderate,
    hidden: false,
  };
  store.db.wishes.push(wish);
  store.save();
  res.json(wish);
});

app.patch('/api/wishes/:id', admin, (req, res) => {
  const w = store.db.wishes.find((x) => x.id === req.params.id);
  if (!w) return res.status(404).json({ error: 'Không tìm thấy' });
  for (const k of ['hidden', 'approved', 'pinned']) if (k in (req.body || {})) w[k] = !!req.body[k];
  store.save();
  res.json(w);
});

app.delete('/api/wishes/:id', admin, (req, res) => {
  store.db.wishes = store.db.wishes.filter((r) => r.id !== req.params.id);
  store.save();
  res.json({ ok: true });
});

// ---------- Tải lên ảnh / nhạc / font ----------
const EXT = {
  'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/avif': 'avif',
  'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac',
  'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/webm': 'webm',
  'font/ttf': 'ttf', 'font/otf': 'otf', 'font/woff': 'woff', 'font/woff2': 'woff2',
  'video/mp4': 'mp4', 'video/webm': 'webm',
};
const OK_EXT = new Set(Object.values(EXT));
app.post('/api/upload', admin, express.raw({ type: () => true, limit: '40mb' }), (req, res) => {
  const type = (req.get('content-type') || '').split(';')[0].trim().toLowerCase();
  let ext = EXT[type];
  const qext = String(req.query.ext || '').toLowerCase();
  if (!ext && OK_EXT.has(qext)) ext = qext;
  if (!ext) return res.status(400).json({ error: 'Định dạng file không hỗ trợ' });
  if (!req.body?.length) return res.status(400).json({ error: 'File rỗng' });
  const name = `${Date.now().toString(36)}-${id()}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS, name), req.body);
  res.json({ url: `/uploads/${name}` });
});

// ---------- Tường ảnh: khách gửi ảnh qua QR ----------
const IMG_EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/avif': 'avif', 'image/heic': 'heic', 'image/heif': 'heic' };
app.post('/api/public/:slug/photos', wedding, limit(40, 10 * 60_000), express.raw({ type: () => true, limit: '15mb' }), (req, res) => {
  const cfg = req.w.photoWall || {};
  if (cfg.enabled === false) return res.status(403).json({ error: 'Cô dâu chú rể chưa mở nhận ảnh' });
  const max = cfg.limit || 500;
  const count = store.db.photos.filter((p) => p.wedding === req.w.slug).length;
  if (count >= max) return res.status(403).json({ error: 'Tường ảnh đã đủ số ảnh, cảm ơn bạn nhé!' });
  const ext = IMG_EXT[(req.get('content-type') || '').split(';')[0].trim().toLowerCase()];
  if (!ext) return res.status(400).json({ error: 'Chỉ nhận file ảnh' });
  if (!req.body?.length) return res.status(400).json({ error: 'File rỗng' });
  const name = `g-${Date.now().toString(36)}-${id()}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS, name), req.body);
  const p = {
    id: id(),
    wedding: req.w.slug,
    url: `/uploads/${name}`,
    name: clip(req.query.name, 80),
    caption: clip(req.query.caption, 200),
    createdAt: now(),
    approved: !cfg.moderate,
    hidden: false,
  };
  store.db.photos.push(p);
  store.save();
  res.json(p);
  thumbs.make(name, (thumb) => {
    // Ảnh có thể đã bị xoá trong lúc chờ.
    const saved = store.db.photos.find((x) => x.id === p.id);
    if (!saved) return thumbs.remove(thumb);
    saved.thumb = thumb;
    store.save();
  });
});

app.get('/api/public/:slug/photos', wedding, (req, res) => {
  const all = isAdmin(req) && req.query.all === '1';
  res.json(
    store.db.photos
      .filter((p) => p.wedding === req.w.slug && (all || (p.approved && !p.hidden)))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  );
});

app.patch('/api/photos/:id', admin, (req, res) => {
  const p = store.db.photos.find((x) => x.id === req.params.id);
  if (!p) return res.status(404).json({ error: 'Không tìm thấy' });
  for (const k of ['hidden', 'approved']) if (k in (req.body || {})) p[k] = !!req.body[k];
  store.save();
  res.json(p);
});

app.delete('/api/photos/:id', admin, (req, res) => {
  const p = store.db.photos.find((x) => x.id === req.params.id);
  store.db.photos = store.db.photos.filter((x) => x.id !== req.params.id);
  if (p) { fs.rm(path.join(UPLOADS, path.basename(p.url)), () => {}); thumbs.remove(p.thumb); }
  store.save();
  res.json({ ok: true });
});

// ---------- Gói lưu niệm (.zip) ----------
app.get('/api/weddings/:slug/souvenir.zip', admin, wedding, (req, res) => {
  const buf = buildSouvenir(req.w, {
    rsvps: store.db.rsvps.filter((r) => r.wedding === req.w.slug),
    wishes: store.db.wishes.filter((r) => r.wedding === req.w.slug && !r.hidden),
    guests: store.db.guests[req.w.slug] || [],
    photos: store.db.photos.filter((r) => r.wedding === req.w.slug && !r.hidden),
    uploadsDir: UPLOADS,
  });
  res.set('content-type', 'application/zip');
  res.set('content-disposition', `attachment; filename="luu-niem-${req.w.slug}.zip"`);
  res.send(buf);
});

// nosniff: file khách gửi luôn được hiểu đúng theo đuôi file, trình duyệt không tự đoán thành trang web.
app.use('/uploads', express.static(UPLOADS, { maxAge: '30d', immutable: true, setHeaders: (res) => res.setHeader('x-content-type-options', 'nosniff') }));
app.use('/api', (req, res) => res.status(404).json({ error: 'Không có API này' }));

// ---------- Phục vụ bản build + ảnh xem trước khi gửi link ----------
if (fs.existsSync(DIST)) {
  const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const preloads = templatePreloads(DIST);
  app.use('/assets', builtAssets(DIST));
  app.use(express.static(DIST, { index: false, maxAge: '7d' }));
  app.get('*', (req, res) => {
    let out = html;
    const m = req.path.match(/^\/t\/([a-z0-9-]+)/);
    const w = m && findWedding(m[1]);
    if (w) {
      const origin = `${req.protocol}://${req.get('host')}`;
      const title = w.share?.title || `Thiệp cưới ${w.groom?.name || ''} & ${w.bride?.name || ''}`;
      const desc = w.share?.description || 'Trân trọng kính mời bạn tới dự lễ cưới của chúng mình 💌';
      const img = w.share?.image || w.cover || '';
      const abs = img && (img.startsWith('http') ? img : origin + img);
      const tags = [
        `<meta property="og:type" content="website">`,
        `<meta property="og:title" content="${esc(title)}">`,
        `<meta property="og:description" content="${esc(desc)}">`,
        `<meta property="og:url" content="${esc(origin + req.originalUrl)}">`,
        abs && `<meta property="og:image" content="${esc(abs)}">`,
        `<meta name="twitter:card" content="summary_large_image">`,
        `<meta name="description" content="${esc(desc)}">`,
      ].filter(Boolean).join('\n    ');
      // Thay bằng hàm: tiêu đề có "$'" hay "$&" không bị hiểu thành mẫu thay thế.
      out = out.replace(/<title>.*?<\/title>/, () => `<title>${esc(title)}</title>`).replace('<!--OG-->', () => [tags, preloads(w.template)].filter(Boolean).join('\n    '));
    }
    res.type('html').send(out);
  });
}

app.use((err,req,res,next)=>{
  console.error('[api]',err.message);
  if(res.headersSent)return;
  if(err.type==='entity.too.large')return res.status(413).json({error:`File hoặc nội dung quá lớn (tối đa ${Math.round(err.limit/1024/1024)}MB)`});
  if(err.type==='entity.parse.failed')return res.status(400).json({error:'Dữ liệu gửi lên không đọc được'});
  res.status(500).json({error:'Không ghi được dữ liệu. Bản sửa chưa được lưu.'});
});

const httpServer = app.listen(PORT, () => {
  console.log(`[server] http://localhost:${PORT}  ${PROD ? '(production)' : '(API dev)'}  ADMIN_KEY: ${ADMIN_KEY ? 'bật' : 'tắt'}`);
});

for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{exportsManager.shutdown();httpServer.close(()=>process.exit(0));setTimeout(()=>process.exit(0),3000).unref();});
