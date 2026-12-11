// Gói lưu niệm: file .zip gồm trang kỷ niệm mở không cần mạng, toàn bộ ảnh,
// lời chúc, danh sách khách và phản hồi (CSV mở bằng Excel).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {fileURLToPath} from 'node:url';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');

// ── ZIP tối giản (deflate) ──
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  const d = new Date();
  const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8');
    const data = Buffer.isBuffer(f.data) ? f.data : Buffer.from(f.data, 'utf8');
    // ảnh đã nén sẵn → lưu nguyên (method 0); chữ → deflate (method 8)
    const store = /\.(webp|jpe?g|png|gif|avif|mp3|m4a|mp4|webm|woff2?)$/i.test(f.name);
    const body = store ? data : zlib.deflateRawSync(data, { level: 9 });
    const method = store ? 0 : 8;
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // tên file UTF-8
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    parts.push(local, name, body);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(method, 10);
    c.writeUInt16LE(dosTime, 12);
    c.writeUInt16LE(dosDate, 14);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(body.length, 20);
    c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(name.length, 28);
    c.writeUInt32LE(offset, 42);
    central.push(c, name);
    offset += local.length + name.length + body.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cd, end]);
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// Ô bắt đầu bằng = + - @ (hoặc tab/xuống dòng) bị bảng tính chạy như công thức: thêm ' phía trước để giữ nguyên là chữ.
const csvCell = (c) => { const s = String(c ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
const csv = (rows) => '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
const SIDE = { groom: 'Nhà trai', bride: 'Nhà gái', '': '' };
const ATT = { yes: 'Sẽ đến', no: 'Không đến', maybe: 'Chưa chắc' };
const vnDate = (iso) => (iso ? iso.split('-').reverse().join('.') : '');
const vnTime = (iso) => (iso ? new Date(iso).toLocaleString('vi-VN') : '');

export function buildSouvenir(w, { rsvps, wishes, guests, photos, uploadsDir, publicDir = path.join(ROOT,fs.existsSync(path.join(ROOT,'public'))?'public':'dist'), distDir = path.join(ROOT,'dist') }) {
  const files = [];
  const map = new Map(); // /uploads/x → anh/x
  const add = (url, folder = 'anh') => {
    if (!url || typeof url !== 'string' || !/^\/(uploads|reference|music)\//.test(url) || /[?#\\\0]/.test(url)) return '';
    if (map.has(url)) return map.get(url);
    const fromUpload=url.startsWith('/uploads/');
    const base=fromUpload?uploadsDir:publicDir;
    const relative=fromUpload?url.slice(9):url.slice(1);
    const p=path.resolve(base,decodeURIComponent(relative));
    if(!fs.existsSync(p)||!fs.statSync(p).isFile()||!fs.realpathSync(p).startsWith(fs.realpathSync(base)+path.sep))return '';
    const rel=`${folder}/${path.basename(p)}`;
    files.push({name:rel,data:fs.readFileSync(p)});map.set(url,rel);return rel;
  };

  const a = w.brideFirst ? w.bride : w.groom;
  const b = w.brideFirst ? w.groom : w.bride;
  const cover = add(w.cover);
  const cover2 = add(w.cover2);
  const gallery = (w.gallery || []).map((u) => add(u)).filter(Boolean);
  const story = (w.story || []).map((s) => ({ ...s, img: add(s.photo) }));
  const people = [a, b].map((p) => ({ ...p, img: add(p.photo) }));
  const guestPhotos = photos.map((p) => ({ ...p, img: add(p.url, 'anh-khach-gui') })).filter((p) => p.img);
  const yes = rsvps.filter((r) => r.attending === 'yes');
  const people_count = yes.reduce((s, r) => s + (r.count || 1), 0);

  const music=w.music?.enabled?add(w.music.src,'nhac'):'';
  const gifts=['groom','bride'].map(side=>({...w.gift?.[side],side,qr:add(w.gift?.[side]?.qrImage,'qr')})).filter(g=>g.qr||g.accountNumber);
  const collect=(value)=>{if(typeof value==='string'){if(/^\/(uploads|reference|music)\//.test(value))add(value,/\.(m4a|mp3|wav|ogg)$/i.test(value)?'nhac':/\.woff2?$/i.test(value)?'font':'tai-nguyen');}else if(Array.isArray(value))value.forEach(collect);else if(value&&typeof value==='object')Object.values(value).forEach(collect);};
  collect(w);
  let fontCss='';
  const fontDir=path.join(distDir,'assets');
  if(fs.existsSync(fontDir))for(const file of fs.readdirSync(fontDir).filter(n=>/^be-vietnam-pro-vietnamese-400-normal.*\.woff2$/.test(n))){files.push({name:'font/'+file,data:fs.readFileSync(path.join(fontDir,file))});fontCss=`@font-face{font-family:KyNiem;src:url('font/${file}')}body{font-family:KyNiem,Georgia,serif}`;break;}
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Kỷ niệm ngày cưới ${esc(a.name)} & ${esc(b.name)}</title>
<style>
${fontCss}
:root{--bg:#fbf7f2;--ink:#2b2433;--mute:#7a6f80;--rose:#c2465e;--line:#eadfe0}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 Georgia,'Times New Roman',serif}
.wrap{max-width:980px;margin:0 auto;padding:0 20px}
header{text-align:center;padding:70px 0 40px}
header small{letter-spacing:5px;text-transform:uppercase;color:var(--mute);font-size:12px}
h1{font-weight:400;font-style:italic;font-size:clamp(40px,7vw,76px);margin:10px 0;line-height:1.05}
h1 em{color:var(--rose);font-style:normal}
.date{letter-spacing:4px}
.cover{display:block;width:min(560px,100%);margin:30px auto 0;border-radius:200px 200px 12px 12px;box-shadow:0 30px 60px -30px rgba(0,0,0,.5)}
h2{font-weight:400;font-size:34px;text-align:center;margin:70px 0 24px}
h2 small{display:block;font-size:14px;letter-spacing:4px;text-transform:uppercase;color:var(--rose)}
.grid{columns:3 240px;column-gap:12px}.grid img{width:100%;margin:0 0 12px;border-radius:10px;break-inside:avoid;display:block}
.grid figure{margin:0 0 12px;break-inside:avoid}.grid figcaption{font-size:13px;color:var(--mute);margin-top:-6px}
.stats{display:flex;flex-wrap:wrap;justify-content:center;gap:12px}.stat{background:#fff;border:1px solid var(--line);border-radius:16px;padding:18px 26px;text-align:center}
.stat b{display:block;font-size:40px;font-weight:400;color:var(--rose)}
.wishes{columns:2 300px;column-gap:14px}.wish{break-inside:avoid;background:#fff;border:1px solid var(--line);border-radius:16px;padding:18px 20px;margin:0 0 14px}
.wish p{margin:0;font-style:italic;font-size:18px}.wish b{display:block;margin-top:8px;color:var(--rose);font-size:14px;font-family:system-ui,sans-serif}
.story{display:grid;gap:22px}.st{display:grid;grid-template-columns:200px 1fr;gap:20px;align-items:center}.st img{width:100%;border-radius:12px}
.st i{color:var(--rose)}.st h3{margin:2px 0 6px;font-weight:400;font-size:24px}
.couple{display:grid;grid-template-columns:1fr 1fr;gap:20px;text-align:center}.couple img{width:100%;border-radius:999px 999px 12px 12px}
footer{text-align:center;color:var(--mute);padding:70px 0;font-size:14px}
@media(max-width:600px){.st{grid-template-columns:1fr}}
</style></head><body><div class="wrap">
<header><small>Kỷ niệm ngày cưới</small><h1>${esc(a.name)} <em>&amp;</em> ${esc(b.name)}</h1><div class="date">${vnDate(w.mainDate)}</div>
${cover ? `<img class="cover" src="${cover}" alt="">` : ''}</header>
${w.quote ? `<p style="text-align:center;font-style:italic;font-size:22px;max-width:640px;margin:0 auto">“${esc(w.quote)}”</p>` : ''}
${people.some((p) => p.img) ? `<h2><small>Cô dâu &amp; chú rể</small>${esc(a.fullName || a.name)} &amp; ${esc(b.fullName || b.name)}</h2><div class="couple">${people.map((p) => `<div>${p.img ? `<img src="${p.img}" alt="">` : ''}<h3 style="font-weight:400">${esc(p.fullName || p.name)}</h3><p style="color:var(--mute)">${esc(p.bio)}</p></div>`).join('')}</div>` : ''}
<h2><small>Ngày vui</small>Những con số đáng nhớ</h2>
<div class="stats"><div class="stat"><b>${w.views || 0}</b>lượt mở thiệp</div><div class="stat"><b>${people_count}</b>khách xác nhận đến</div><div class="stat"><b>${wishes.length}</b>lời chúc</div><div class="stat"><b>${guestPhotos.length}</b>ảnh khách gửi</div></div>
${story.length ? `<h2><small>Chuyện tình yêu</small>Hành trình của chúng mình</h2><div class="story">${story.map((s) => `<div class="st">${s.img ? `<img src="${s.img}" alt="">` : '<div></div>'}<div><i>${esc(s.date)}</i><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></div></div>`).join('')}</div>` : ''}
${gallery.length ? `<h2><small>Album</small>Ảnh cưới</h2><div class="grid">${gallery.map((g) => `<img src="${g}" alt="" loading="lazy">`).join('')}</div>` : ''}
${wishes.length ? `<h2><small>Sổ lời chúc</small>Lời chúc từ mọi người</h2><div class="wishes">${wishes.map((x) => `<div class="wish"><p>${esc(x.message)}</p><b>— ${esc(x.name)}</b></div>`).join('')}</div>` : ''}
${guestPhotos.length ? `<h2><small>Tường ảnh</small>Khoảnh khắc khách gửi</h2><div class="grid">${guestPhotos.map((p) => `<figure><img src="${p.img}" alt="" loading="lazy">${p.name ? `<figcaption>${esc(p.name)}</figcaption>` : ''}</figure>`).join('')}</div>` : ''}
${music ? `<h2>Nhạc ngày cưới</h2><audio controls loop src="${esc(music)}" style="display:block;margin:0 auto;width:min(100%,500px)"></audio>` : ''}
${gifts.length&&w.sections?.gift!==false ? `<h2>Mừng cưới</h2><div class="couple">${gifts.map(g=>`<div><h3>${g.side==='groom'?'Nhà trai':'Nhà gái'}</h3><p>${esc(g.bankCode)}<br>${esc(g.accountName)}<br>${esc(g.accountNumber)}</p>${g.qr?`<img src="${esc(g.qr)}" alt="QR mừng cưới" style="border-radius:0;max-width:280px;object-fit:contain">`:''}</div>`).join('')}</div>`:''}
${cover2 ? `<img class="cover" style="margin-top:70px;border-radius:12px" src="${cover2}" alt="">` : ''}
<footer>${esc(w.thanks || 'Cảm ơn mọi người đã đến chung vui.')}<br><br>${esc(a.name)} &amp; ${esc(b.name)} · ${vnDate(w.mainDate)}</footer>
</div></body></html>`;

  files.unshift({ name: 'MO-TRANG-KY-NIEM.html', data: html });
  files.push({ name: 'du-lieu/loi-chuc.csv', data: csv([['Tên', 'Lời chúc', 'Thời gian'], ...wishes.map((x) => [x.name, x.message, vnTime(x.createdAt)])]) });
  files.push({
    name: 'du-lieu/xac-nhan-tham-du.csv',
    data: csv([['Tên', 'Bên', 'Tham dự', 'Số người', 'Điện thoại', 'Lời nhắn', 'Thời gian'], ...rsvps.map((r) => [r.name, SIDE[r.side], ATT[r.attending], r.attending === 'yes' ? r.count : 0, r.phone, r.message, vnTime(r.createdAt)])]),
  });
  files.push({ name: 'du-lieu/khach-moi.csv', data: csv([['Tên', 'Bên', 'Số lần mở thiệp', 'Lần đầu mở'], ...guests.map((g) => [g.name, SIDE[g.side], g.openCount || 0, vnTime(g.openedAt)])]) });
  files.push({ name: 'du-lieu/thiep.json', data: JSON.stringify({ wedding: w, rsvps, wishes, guests, photos, offlineAssets: Object.fromEntries(map) }, null, 2) });
  return zip(files);
}
