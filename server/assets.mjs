// Gửi JS/CSS đã nén sẵn và gợi ý trình duyệt tải sớm mẫu của thiệp đang mở.
import fs from 'node:fs';
import path from 'node:path';

const TYPES = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const YEAR = 'public, max-age=31536000, immutable';

/** /assets/*: tên tệp có mã băm nên lưu ở trình duyệt một năm; có bản nén thì gửi bản nén. */
export function builtAssets(dist) {
  const dir = path.join(dist, 'assets');
  const files = new Set(fs.existsSync(dir) ? fs.readdirSync(dir) : []);
  return (req, res, next) => {
    const name = req.path.slice(1);
    if (!files.has(name) || !['GET', 'HEAD'].includes(req.method)) return next();
    const type = TYPES[path.extname(name)];
    const headers = { 'cache-control': YEAR };
    let file = name;
    if (type && files.has(`${name}.br`)) {
      headers.vary = 'Accept-Encoding';
      const encoding = req.acceptsEncodings('br', 'gzip');
      if (encoding) {
        file = `${name}.${encoding === 'br' ? 'br' : 'gz'}`;
        headers['content-encoding'] = encoding;
        headers['content-type'] = type;
      }
    }
    res.sendFile(file, { root: dir, headers, cacheControl: false }, (e) => e && !res.headersSent && next(e));
  };
}

/** Thẻ preload cho JSON + CSS của mẫu tham chiếu; không có manifest hay mẫu lạ thì trả chuỗi rỗng. */
export function templatePreloads(dist) {
  let manifest = {};
  try { manifest = JSON.parse(fs.readFileSync(path.join(dist, '.vite/manifest.json'), 'utf8')); } catch { /* bản build cũ: bỏ qua, trang vẫn chạy */ }
  // Vite ghi khoá của CSS nạp bằng ?url theo đường dẫn tuyệt đối, của JSON theo đường dẫn tương đối: chỉ so phần đuôi.
  const files = new Map(Object.entries(manifest).flatMap(([key, item]) => { const m = /(?:^|\/)src\/templates\/generated\/templates\/([a-z0-9-]+\.(?:json|css))$/.exec(key); return m ? [[m[1], item.file]] : []; }));
  return (template) => {
    const id = /^invio:([a-z0-9-]+)$/.exec(template || '')?.[1];
    const entry = (ext) => files.get(`${id}.${ext}`);
    const js = id && entry('json'), css = id && entry('css');
    return [js && `<link rel="modulepreload" crossorigin href="/${js}">`, css && `<link rel="preload" as="style" crossorigin href="/${css}">`].filter(Boolean).join('\n    ');
  };
}
