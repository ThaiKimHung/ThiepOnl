// Giao diện duyệt. Một dòng chỉ tính "đã xem" khi cả ảnh nguồn và ảnh local đã tải, đang hiển thị
// trong tab đang mở ít nhất DWELL mili giây. Máy chủ kiểm lại bằng những ảnh nó đã gửi cho phiên này.
const DWELL = 300, FLICKER = 600;
const $ = id => document.getElementById(id);
const client = crypto.randomUUID();
const viewed = new Map(); // khóa dòng → chữ ký hash đã xem
const signature = r => `${r.baselineSha256}|${r.localSha256}|${r.buildFingerprint}`;
const hashes = r => ({ baselineSha256: r.baselineSha256, localSha256: r.localSha256, buildFingerprint: r.buildFingerprint });
const isViewed = r => viewed.get(r.key) === signature(r);
const approvable = r => r.visual === 'đạt' || (r.acceptanceMode === 'behavior-and-review' && r.visual !== 'chưa chạy');
const filters = {
  pending: r => r.review === 'chờ duyệt', approved: r => r.review === 'đã duyệt', rejected: r => r.review === 'từ chối',
  failed: r => r.visual === 'không đạt', timer: r => r.acceptanceMode === 'behavior-and-review', all: () => true,
};
const filterNames = { pending: 'chờ', approved: 'duyệt', rejected: 'từ chối', failed: 'không đạt', timer: 'hẹn giờ' };

let rows = [];
let group = null; // `${section}/${group}`, null = mọi nhóm
let currentKey = null;
let shown = null; // khóa dòng đang dựng ảnh
let flicker = false, fit = false, flickerTimer = null, dwellTimer = null, busy = false;

const groupId = r => `${r.section}/${r.group}`;
const visible = () => rows.filter(r => (!group || groupId(r) === group) && (filters[$('filter').value](r) || r.key === pinned));
let pinned = null; // dòng chọn trực tiếp từ dải dòng, hiện kể cả khi không khớp bộ lọc
const current = () => rows.find(r => r.key === currentKey) || null;
const countText = list => Object.entries(filterNames).map(([k, name]) => `${name} ${list.filter(filters[k]).length}`).join(' · ');

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(c => c != null));
  return node;
}
function message(text, error = false) {
  $('status').textContent = text;
  $('status').className = error ? 'error' : '';
}

async function load() {
  const response = await fetch('/api/rows');
  const data = await response.json();
  if (!response.ok) return message(data.error, true);
  rows = data.rows;
  $('warnings').replaceChildren(...data.warnings.map(w => el('div', { textContent: w })));
  $('warnings').title = data.manifestPath;
  shown = null;
  if (!current()) currentKey = null;
  render();
}

function select(key) {
  currentKey = key;
  $('comment').value = current()?.reviewComment || '';
  message('');
  render();
}

function renderNav() {
  const scroll = $('groups').scrollTop;
  const nodes = [el('button', { type: 'button', className: group ? '' : 'current', onclick: () => pickGroup(null) }, 'Mọi nhóm')];
  let section = null;
  const groups = new Map();
  for (const r of rows) groups.set(groupId(r), [...(groups.get(groupId(r)) || []), r]);
  for (const [id, list] of groups) {
    if (list[0].section !== section) {
      section = list[0].section;
      nodes.push(el('h2', { textContent: list[0].sectionLabel }));
    }
    nodes.push(el('button', { type: 'button', className: group === id ? 'current' : '', onclick: () => pickGroup(id) },
      `${list[0].group} (${list.length})`, el('small', { textContent: countText(list) })));
  }
  $('groups').replaceChildren(...nodes);
  $('groups').scrollTop = scroll;
}
function pickGroup(id) {
  group = id; pinned = null; currentKey = null;
  render();
}

function render() {
  let list = visible();
  if (!list.some(r => r.key === currentKey)) { currentKey = list[0]?.key ?? null; $('comment').value = current()?.reviewComment || ''; }
  $('counts').textContent = `${rows.length} dòng — ${countText(rows)}`;
  renderNav();
  renderInfo(list);
  renderStrip();
  if (shown !== currentKey) renderImages();
  renderButtons();
}

function renderInfo(list) {
  const r = current();
  if (!r) return $('info').replaceChildren(el('div', { textContent: 'Không có dòng nào khớp bộ lọc.' }));
  const ratio = r.diffRatio == null ? 'không ghi' : `${(r.diffRatio * 100).toFixed(2)}%`;
  const pixel = r.pixelComparison ? `${r.pixelComparison} (chỉ tham khảo)` : r.visual;
  const parts = [
    el('div', {}, el('strong', { textContent: `${list.findIndex(x => x.key === r.key) + 1}/${list.length} · ${r.sectionLabel} · ${r.id}` }),
      ` · ${r.viewport || '—'} · ${r.state || '—'} · ${r.baseline}`),
    el('div', { className: r.visual === 'không đạt' ? 'bad' : '', textContent: `Pixel: ${pixel} · diffRatio: ${ratio} · acceptanceMode: ${r.acceptanceMode} · E2E: ${r.e2e || 'chưa có'}` }),
    el('div', { textContent: `Duyệt: ${r.review}${r.reviewer ? ` — ${r.reviewer}` : ''}${r.reviewedAt ? ` (${new Date(r.reviewedAt).toLocaleString('vi-VN')})` : ''}${r.reviewComment ? ` — “${r.reviewComment}”` : ''}` }),
  ];
  if (r.acceptanceMode === 'behavior-and-review') {
    parts.push(el('div', { className: 'note', textContent: `${r.acceptanceNote || 'Dòng phụ thuộc bộ hẹn giờ'}. Kết quả pixel chỉ để tham khảo; E2E hành vi: ${r.e2e || 'chưa có'}.` }));
  } else if (r.acceptanceNote) parts.push(el('div', { className: 'note', textContent: r.acceptanceNote }));
  $('info').replaceChildren(...parts);
}

function renderStrip() {
  const r = current();
  const id = group || (r && groupId(r));
  $('strip').replaceChildren(...rows.filter(x => groupId(x) === id).map(x => el('button', {
    type: 'button', textContent: `${x.viewport || ''} ${x.state || x.baseline}`.trim(), title: `${x.baseline} — ${x.review}`,
    className: [x.key === currentKey && 'current', isViewed(x) && 'viewed', x.review === 'đã duyệt' && 'approved', x.review === 'từ chối' && 'rejected'].filter(Boolean).join(' '),
    onclick: () => { pinned = x.key; select(x.key); },
  })));
}

function renderImages() {
  clearInterval(flickerTimer); clearTimeout(dwellTimer);
  shown = currentKey;
  const box = $('images');
  box.className = fit ? 'fit' : '';
  const r = current();
  if (!r) return box.replaceChildren();
  const loaded = new Set();
  const img = role => {
    const query = new URLSearchParams({ key: r.key, role, client });
    if (role !== 'diff') query.set('sha', role === 'baseline' ? r.baselineSha256 : r.localSha256);
    const node = el('img', { alt: role });
    node.onload = () => {
      if (role === 'diff') return;
      loaded.add(role);
      if (loaded.size === 2) markViewed(r);
    };
    node.onerror = async () => {
      if (shown !== r.key) return;
      const response = await fetch(node.src).catch(() => null);
      const body = response && !response.ok ? await response.json().catch(() => null) : null;
      message(`Không tải được ảnh ${role}: ${body?.error || 'lỗi mạng'}`, true);
    };
    node.src = `/img?${query}`;
    return node;
  };
  const pane = (title, content) => {
    const heading = el('h3', { textContent: title });
    const scroll = el('div', { className: 'scroll' }, content);
    return { node: el('div', { className: 'pane' }, heading, scroll), heading, scroll };
  };
  const source = img('baseline');
  const local = r.hasLocal ? img('local') : el('div', { textContent: 'Chưa có ảnh local (dòng chưa chạy).' });
  let panes;
  if (flicker && r.hasLocal) {
    local.classList.add('hidden');
    const p = pane('Lật ảnh: NGUỒN', el('div', { className: 'stack' }, source, local));
    let showLocal = false;
    flickerTimer = setInterval(() => {
      showLocal = !showLocal;
      source.classList.toggle('hidden', showLocal);
      local.classList.toggle('hidden', !showLocal);
      p.heading.textContent = `Lật ảnh: ${showLocal ? 'LOCAL' : 'NGUỒN'}`;
    }, FLICKER);
    panes = [p];
  } else panes = [pane('Nguồn (baseline)', source), pane('Local', local)];
  panes.push(r.hasDiff ? pane('Diff (Playwright)', img('diff')) : null);
  panes = panes.filter(Boolean);
  // Cuộn đồng bộ để so cùng một vùng ở kích thước thật.
  for (const a of panes) a.scroll.onscroll = () => {
    for (const b of panes) if (b !== a) { b.scroll.scrollTop = a.scroll.scrollTop; b.scroll.scrollLeft = a.scroll.scrollLeft; }
  };
  if (!r.hasDiff) panes[panes.length - 1].heading.textContent += ' · không có ảnh diff';
  box.replaceChildren(...panes.map(p => p.node));
}

function markViewed(r) {
  clearTimeout(dwellTimer);
  dwellTimer = setTimeout(() => {
    if (shown !== r.key) return;
    if (document.hidden) return markViewed(r);
    viewed.set(r.key, signature(r));
    renderStrip();
    renderButtons();
  }, flicker ? DWELL + FLICKER : DWELL); // khi lật ảnh phải kịp hiện cả ảnh local
}

function templateRows() {
  const r = current();
  return r?.section === 'templates' ? rows.filter(x => groupId(x) === groupId(r)) : [];
}
function renderButtons() {
  const r = current();
  const named = Boolean($('reviewer').value.trim());
  $('approve').disabled = busy || !r || !named || !isViewed(r) || !approvable(r);
  $('reject').disabled = busy || !r || !named || !isViewed(r);
  const list = templateRows();
  const seen = list.filter(isViewed).length;
  const targets = list.filter(x => x.review === 'chờ duyệt' && approvable(x)).length;
  $('approveTemplate').hidden = !list.length;
  $('approveTemplate').disabled = busy || !named || !targets || seen !== list.length;
  $('approveTemplate').textContent = `Duyệt cả mẫu (đã xem ${seen}/${list.length}, sẽ duyệt ${targets})`;
  $('flicker').setAttribute('aria-pressed', flicker);
  $('zoom').setAttribute('aria-pressed', fit);
}

function step(delta) {
  const list = visible();
  const index = list.findIndex(r => r.key === currentKey);
  const next = list[index + delta];
  if (next) { pinned = null; select(next.key); }
}

/** Giải thích vì sao phím duyệt chưa có tác dụng. */
function blocked(decision) {
  const r = current();
  if (!r) return 'Không có dòng.';
  if (!$('reviewer').value.trim()) return 'Nhập tên người duyệt trước.';
  if (!isViewed(r)) return 'Chờ ảnh nguồn và local hiển thị xong.';
  if (decision === 'approve' && !approvable(r)) return `Dòng “${r.visual}” không thể duyệt, chỉ có thể từ chối.`;
  return null;
}

async function post(url, body) {
  busy = true; renderButtons();
  try {
    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, client, reviewer: $('reviewer').value.trim(), comment: $('comment').value }) });
    const data = await response.json();
    if (!response.ok) { message(data.error, true); return null; }
    for (const w of data.rows) Object.assign(rows.find(r => r.key === w.key) || {}, w);
    return data;
  } catch (error) {
    message(`Không gửi được: ${error.message}`, true);
    return null;
  } finally { busy = false; renderButtons(); }
}

async function decide(decision) {
  const why = blocked(decision);
  if (why) return message(why, true);
  if (busy) return;
  const r = current();
  const list = visible();
  const index = list.findIndex(x => x.key === r.key);
  if (!await post('/api/review', { key: r.key, decision, hashes: hashes(r) })) return;
  pinned = null;
  const next = list[index + 1] || list[index - 1] || r;
  select(next.key);
  message(`${decision === 'approve' ? 'Đã duyệt' : 'Đã từ chối'}: ${r.id} ${r.viewport || ''} ${r.state || ''}`);
}

async function approveTemplate() {
  const list = templateRows();
  if (!confirm(`Duyệt mọi dòng chờ duyệt đủ điều kiện của mẫu ${list[0].group}?`)) return;
  const data = await post('/api/review-template', { id: list[0].group, rows: list.map(r => ({ key: r.key, hashes: hashes(r) })) });
  if (!data) return;
  pinned = null; currentKey = null;
  render();
  message(`Đã duyệt ${data.rows.length} dòng của mẫu ${list[0].group}; giữ nguyên ${data.skipped.length} dòng.`);
}

function toggle(name) {
  if (name === 'flicker') flicker = !flicker; else fit = !fit;
  shown = null;
  render();
}

$('reviewer').value = localStorage.getItem('reviewerName') || '';
$('reviewer').oninput = () => { localStorage.setItem('reviewerName', $('reviewer').value); renderButtons(); };
$('filter').onchange = () => { pinned = null; currentKey = null; message(''); render(); };
$('reload').onclick = () => { message(''); load(); };
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('approve').onclick = () => decide('approve');
$('reject').onclick = () => decide('reject');
$('flicker').onclick = () => toggle('flicker');
$('zoom').onclick = () => toggle('zoom');
$('approveTemplate').onclick = approveTemplate;
// Không giữ tiêu điểm trên nút để Enter/Space không lặp lại thao tác vừa bấm.
document.addEventListener('click', e => e.target.closest('button')?.blur());
document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input, select, textarea')) return;
  const key = e.key.toLowerCase();
  if (key === 'arrowleft') step(-1);
  else if (key === 'arrowright') step(1);
  else if (e.repeat) return;
  else if (key === 'a') decide('approve');
  else if (key === 'r') decide('reject');
  else if (key === 'f') toggle('flicker');
  else if (key === 'z') toggle('zoom');
  else return;
  e.preventDefault();
});
load();
