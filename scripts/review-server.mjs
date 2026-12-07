// Công cụ duyệt ảnh bằng mắt: chạy cục bộ (chỉ 127.0.0.1), không build, không gọi ra ngoài.
// Đọc tests/visual/parity-manifest.json (đổi bằng REVIEW_MANIFEST) và CHỈ ghi các cột duyệt
// (review, reviewer, reviewedAt, reviewComment) theo thao tác của người dùng. Không tự duyệt.
// Một dòng chỉ được duyệt/từ chối khi trình duyệt đã tải đúng ảnh của dòng đó trong phiên máy chủ này
// và hash trên đĩa, trong manifest và phía người xem vẫn khớp nhau.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildFingerprint } from './lib/parity-evidence.mjs';
import { hasCurrentBuildProvenance } from './lib/build-provenance.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const uiDir = path.join(repoRoot, 'scripts/review-ui');
const modules = { slideshow: ['Slideshow tĩnh', 'slideshow'], slideshowMotion: ['Slideshow chuyển động', 'slideshow-motion'],
  led: ['LED', 'led'], templateMotion: ['Hoạt ảnh thiệp', 'template-motion'] };
const APPROVED = 'đã duyệt', REJECTED = 'từ chối';
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const fail = (status, message) => Object.assign(new Error(message), { status });
const hashKeys = ['baselineSha256', 'localSha256', 'buildFingerprint'];
const signature = row => hashKeys.map(k => row[k] ?? '').join('|');

const moduleGroup = (key, row) => {
  if (key === 'slideshow') return row.layout || 'khác';
  if (key === 'slideshowMotion') return row.baseline.split('-')[0];
  return typeof row.id === 'string' ? row.id : row.baseline.split('/')[0];
};

/** Mọi dòng của manifest kèm khóa ổn định; `row` là tham chiếu để ghi lại đúng chỗ. */
function indexRows(manifest) {
  const entries = (manifest.rows || []).map(row => ({ key: `templates:${row.id}@${row.viewport}@${row.state}`,
    section: 'templates', sectionLabel: 'Mẫu thiệp', group: row.id, dir: 'tests/visual/baselines', row }));
  for (const [name, [label, dir]] of Object.entries(modules)) {
    for (const row of manifest.modules?.[name]?.rows || []) {
      entries.push({ key: `${name}:${row.baseline}`, section: name, sectionLabel: label, group: moduleGroup(name, row),
        dir: `tests/visual/${dir}-baselines`, row });
    }
  }
  return new Map(entries.map(e => [e.key, e]));
}

/** Chỉ cho đọc file nằm trong repository. */
function inside(root, ...parts) {
  const file = path.resolve(root, ...parts);
  return file.startsWith(path.resolve(root) + path.sep) ? file : null;
}
const rowImage = (root, entry, role) => role === 'baseline' ? inside(root, entry.dir, entry.row.baseline)
  : entry.row.localImage ? inside(root, entry.row.localImage) : null;
const fileSha = file => file && fs.existsSync(file) ? sha(fs.readFileSync(file)) : null;

const pixelFailed = row => row.visual === 'không đạt' || row.pixelComparison === 'không đạt';

/** Ảnh diff của Playwright chỉ được nhận khi ảnh expected/actual cạnh nó đúng bằng cặp ảnh của dòng. */
function diffIndex(root) {
  const found = [];
  const walk = (dir, depth) => {
    let list;
    try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; } // Playwright đang chạy có thể vừa xóa thư mục
    for (const entry of list) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) { if (depth < 4) walk(file, depth + 1); }
      else if (entry.name.endsWith('-diff.png')) found.push(file);
    }
  };
  const results = path.join(root, 'test-results');
  if (fs.existsSync(results)) walk(results, 0);
  return found;
}
function findDiff(files, entry) {
  const { row } = entry;
  if (!row.localSha256 || !pixelFailed(row)) return null;
  const suffix = entry.section === 'templates' ? `/${row.id}/${row.viewport}-${row.state}-diff.png`
    : `/${row.baseline.replace(/\.png$/, '-diff.png')}`;
  return files.find(file => file.split(path.sep).join('/').endsWith(suffix) &&
    fileSha(file.replace(/-diff\.png$/, '-actual.png')) === row.localSha256 &&
    fileSha(file.replace(/-diff\.png$/, '-expected.png')) === row.baselineSha256) || null;
}

export function createReviewServer({ root = repoRoot, manifestPath = path.join(root, 'tests/visual/parity-manifest.json') } = {}) {
  // client → khóa dòng → chữ ký hash của những ảnh đã gửi. Mất khi tắt máy chủ.
  const served = new Map();
  let diffs = new Map();
  const readManifest = () => JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const writeManifest = manifest => {
    const tmp = `${manifestPath}.${process.pid}.tmp`;
    try { fs.writeFileSync(tmp, JSON.stringify(manifest, null, 2) + '\n'); fs.renameSync(tmp, manifestPath); }
    finally { fs.rmSync(tmp, { force: true }); }
  };

  function listRows() {
    const manifest = readManifest();
    const diffFiles = diffIndex(root);
    diffs = new Map();
    const rows = [...indexRows(manifest).values()].map(entry => {
      const { row, key, section, sectionLabel, group } = entry;
      const diff = findDiff(diffFiles, entry);
      if (diff) diffs.set(key, { file: diff, signature: signature(row) });
      return { key, section, sectionLabel, group,
        id: section === 'templates' || typeof row.id === 'string' ? row.id : row.baseline,
        baseline: row.baseline, viewport: row.viewport ?? null, state: row.state ?? (row.time != null ? `t=${row.time}` : row.phase) ?? null,
        visual: row.visual, acceptanceMode: row.acceptanceMode || 'pixel', acceptanceNote: row.acceptanceNote ?? null,
        pixelComparison: row.pixelComparison ?? null, diffRatio: row.diffRatio ?? null, e2e: row.e2e ?? null,
        baselineSha256: row.baselineSha256 ?? null, localSha256: row.localSha256 ?? null, buildFingerprint: row.buildFingerprint ?? null,
        review: row.review || 'chờ duyệt', reviewer: row.reviewer ?? null, reviewedAt: row.reviewedAt ?? null,
        reviewComment: row.reviewComment ?? null, hasLocal: Boolean(row.localImage), hasDiff: Boolean(diff) };
    });
    const warnings = [];
    if (!hasCurrentBuildProvenance(root)) warnings.push('Bản build không khớp mã nguồn hiện tại: nếu chạy check:release lúc này, mọi lượt duyệt sẽ bị bỏ. Hãy build, chạy lại test và check:release rồi mới duyệt.');
    else {
      const current = buildFingerprint(path.join(root, 'dist'));
      if (rows.some(r => r.buildFingerprint && r.buildFingerprint !== current)) warnings.push('Bảng nghiệm thu thuộc bản build khác với dist/ hiện tại: chạy lại test:visual và check:release trước khi duyệt.');
    }
    return { manifestPath, generatedAt: manifest.generatedAt, warnings, rows };
  }

  /** Kiểm một yêu cầu cho một dòng; ném lỗi, không ghi gì. */
  function check(entries, client, key, hashes, decision) {
    const entry = entries.get(key);
    if (!entry) throw fail(404, `Không có dòng ${key}`);
    const { row } = entry;
    if (!hashes || hashKeys.some(k => (hashes[k] ?? null) !== (row[k] ?? null))) throw fail(409, 'ảnh đã đổi, tải lại');
    if (served.get(client)?.get(key)?.size !== 2 || [...served.get(client).get(key).values()].some(s => s !== signature(row))) {
      throw fail(403, `Chưa xem ảnh của dòng ${key} trong phiên này`);
    }
    if (fileSha(rowImage(root, entry, 'baseline')) !== row.baselineSha256 || fileSha(rowImage(root, entry, 'local')) !== row.localSha256) {
      throw fail(409, 'ảnh đã đổi, tải lại');
    }
    if (decision === APPROVED && !approvable(row)) throw fail(422, `Dòng ${key} đang “${row.visual}”: check:release không nhận duyệt, chỉ có thể từ chối`);
    return entry;
  }
  const approvable = row => row.visual === 'đạt' || (row.acceptanceMode === 'behavior-and-review' && row.visual !== 'chưa chạy');

  function stamp(row, decision, reviewer, comment) {
    Object.assign(row, { review: decision, reviewer, reviewedAt: new Date().toISOString(), reviewComment: comment || null });
  }
  const written = (key, row) => ({ key, review: row.review, reviewer: row.reviewer, reviewedAt: row.reviewedAt, reviewComment: row.reviewComment });

  function parseCommon(body) {
    const reviewer = typeof body.reviewer === 'string' ? body.reviewer.trim() : '';
    if (!reviewer || reviewer.length > 100) throw fail(400, 'Cần tên người duyệt (tối đa 100 ký tự)');
    const comment = typeof body.comment === 'string' ? body.comment.trim() : '';
    if (comment.length > 2000) throw fail(400, 'Ghi chú quá dài (tối đa 2000 ký tự)');
    if (typeof body.client !== 'string' || !body.client) throw fail(400, 'Thiếu mã phiên xem');
    return { reviewer, comment, client: body.client };
  }

  function review(body) {
    const { reviewer, comment, client } = parseCommon(body);
    const decision = body.decision === 'approve' ? APPROVED : body.decision === 'reject' ? REJECTED : null;
    if (!decision) throw fail(400, 'decision phải là approve hoặc reject');
    // Đọc – kiểm – ghi đồng bộ nên hai yêu cầu không chen nhau trong máy chủ này.
    const manifest = readManifest();
    const { row } = check(indexRows(manifest), client, body.key, body.hashes, decision);
    stamp(row, decision, reviewer, comment);
    writeManifest(manifest);
    return { rows: [written(body.key, row)] };
  }

  // Duyệt cả mẫu: mọi dòng của mẫu phải đã xem. Dòng đã từ chối/đã duyệt giữ nguyên, dòng không đủ điều kiện bị bỏ qua.
  function reviewTemplate(body) {
    const { reviewer, comment, client } = parseCommon(body);
    const manifest = readManifest();
    const entries = indexRows(manifest);
    const group = [...entries.values()].filter(e => e.section === 'templates' && e.group === body.id);
    if (!group.length) throw fail(404, `Không có mẫu ${body.id}`);
    const seen = new Map((Array.isArray(body.rows) ? body.rows : []).map(r => [r?.key, r?.hashes]));
    if (seen.size !== group.length || group.some(e => !seen.has(e.key))) throw fail(409, 'Danh sách dòng của mẫu đã đổi, tải lại');
    // Dòng chưa chạy không có ảnh local để xem nên mẫu đó chưa thể duyệt cả mẫu.
    for (const e of group) check(entries, client, e.key, seen.get(e.key));
    const targets = group.filter(e => approvable(e.row) && ![APPROVED, REJECTED].includes(e.row.review));
    if (!targets.length) throw fail(422, 'Mẫu này không còn dòng chờ duyệt đủ điều kiện');
    for (const e of targets) stamp(e.row, APPROVED, reviewer, comment);
    writeManifest(manifest);
    return { rows: targets.map(e => written(e.key, e.row)), skipped: group.filter(e => !targets.includes(e)).map(e => ({ key: e.key, review: e.row.review, visual: e.row.visual })) };
  }

  function image(res, url) {
    const key = url.searchParams.get('key'), role = url.searchParams.get('role'), client = url.searchParams.get('client');
    if (!['baseline', 'local', 'diff'].includes(role)) throw fail(400, 'role không hợp lệ');
    const entry = indexRows(readManifest()).get(key);
    if (!entry) throw fail(404, 'Không có dòng');
    const { row } = entry;
    let file, expected;
    if (role === 'diff') {
      const diff = diffs.get(key);
      if (!diff || diff.signature !== signature(row)) throw fail(404, 'Không có ảnh diff');
      file = diff.file;
    } else {
      file = rowImage(root, entry, role);
      expected = role === 'baseline' ? row.baselineSha256 : row.localSha256;
      if (url.searchParams.get('sha') !== expected) throw fail(409, 'ảnh đã đổi, tải lại');
    }
    if (!file || !fs.existsSync(file)) throw fail(404, 'Thiếu file ảnh');
    const data = fs.readFileSync(file);
    if (role !== 'diff' && sha(data) !== expected) throw fail(409, 'File ảnh trên đĩa không còn khớp bảng nghiệm thu: chạy lại check:release rồi tải lại');
    res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': data.length, 'Cache-Control': 'no-store' });
    if (role !== 'diff' && client) {
      res.on('finish', () => {
        const rows = served.get(client) || new Map();
        const roles = rows.get(key) || new Map();
        roles.set(role, signature(row));
        served.set(client, rows.set(key, roles));
      });
    }
    res.end(data);
  }

  const json = (res, status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  const readBody = req => new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', chunk => { size += chunk.length; if (size > 1_000_000) { reject(fail(413, 'Yêu cầu quá lớn')); req.destroy(); } else chunks.push(chunk); });
    req.on('end', () => { try { const value = JSON.parse(Buffer.concat(chunks).toString('utf8')); resolve(value && typeof value === 'object' ? value : {}); } catch { reject(fail(400, 'JSON không hợp lệ')); } });
    req.on('error', reject);
  });
  const statics = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'] };

  return http.createServer(async (req, res) => {
    try {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'");
      // Chặn DNS rebinding và trang web khác gửi lệnh duyệt thay người dùng.
      const host = req.headers.host || '';
      if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) throw fail(403, 'Host không được phép');
      const url = new URL(req.url, `http://${host}`);
      if (req.method === 'GET' && statics[url.pathname]) {
        const [name, type] = statics[url.pathname];
        res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' });
        return res.end(fs.readFileSync(path.join(uiDir, name)));
      }
      if (req.method === 'GET' && url.pathname === '/api/rows') return json(res, 200, listRows());
      if (req.method === 'GET' && url.pathname === '/img') return image(res, url);
      if (req.method === 'POST' && ['/api/review', '/api/review-template'].includes(url.pathname)) {
        if (!/^application\/json\b/.test(req.headers['content-type'] || '')) throw fail(415, 'Chỉ nhận application/json');
        if (req.headers.origin && req.headers.origin !== `http://${host}`) throw fail(403, 'Origin không được phép');
        const body = await readBody(req);
        return json(res, 200, url.pathname === '/api/review' ? review(body) : reviewTemplate(body));
      }
      throw fail(404, 'Không tìm thấy');
    } catch (error) {
      if (!error.status) console.error(error);
      if (!res.headersSent) json(res, error.status || 500, { error: error.message });
      else res.end();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const manifestPath = path.resolve(process.env.REVIEW_MANIFEST || path.join(repoRoot, 'tests/visual/parity-manifest.json'));
  const port = Number(process.env.REVIEW_PORT || 44300);
  if (!fs.existsSync(manifestPath)) { console.error(`Không có bảng nghiệm thu ${manifestPath} (chạy npm run check:release)`); process.exit(1); }
  createReviewServer({ manifestPath }).listen(port, '127.0.0.1', () => {
    console.log(`Công cụ duyệt: http://127.0.0.1:${port}\nBảng nghiệm thu: ${manifestPath}`);
  });
}
