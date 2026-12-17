import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { AdminGate, Header, Toast, useToast } from '../components/Layout';
import { api } from '../lib/api';
import { copyText } from '../lib/clipboard';
import { downloadCsv, fromCsvCell, phoneCell } from '../lib/csv';
import { useWeddingDraft } from '../lib/useWeddingDraft';
import type { Guest, GuestPhoto, Rsvp, Side, WeddingData, Wish } from '../lib/types';

type Tab = 'tong' | 'rsvp' | 'wish' | 'guest' | 'photo' | 'send';
const SIDE: Record<string, string> = { groom: 'Nhà trai', bride: 'Nhà gái', '': '—' };
const ATT: Record<string, string> = { yes: 'Sẽ đến', no: 'Không đến', maybe: 'Chưa chắc' };

// ---------- Đọc bảng khách (CSV / dán từ bảng tính) ----------
// Khách có thêm số điện thoại (server lưu trường `phone`)
type GuestRow = Guest & { phone?: string };
type GuestDraft = { name: string; side?: Side; phone?: string; note?: string; code?: string };

// Bỏ dấu tiếng Việt để so khớp tiêu đề cột / tên bên
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();

/** Tách bảng theo chuẩn CSV: ô trong ngoặc kép có thể chứa dấu phân cách, xuống dòng, "" là một dấu ". */
function parseTable(input: string, delim?: string): string[][] {
  const text = input.replace(/^﻿/, '');
  if (!delim) {
    // Đoán dấu phân cách theo dòng đầu (ngoài ngoặc kép): tab, chấm phẩy (Excel bản Việt) hoặc phẩy
    const cnt: Record<string, number> = { '\t': 0, ';': 0, ',': 0 };
    let q = false;
    for (const ch of text) {
      if (ch === '"') q = !q;
      else if (!q && (ch === '\n' || ch === '\r')) break;
      else if (!q && ch in cnt) cnt[ch]++;
    }
    delim = ['\t', ';', ','].reduce((a, b) => (cnt[b] > cnt[a] ? b : a), ',');
  }
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let atStart = true;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && atStart) { quoted = true; atStart = false; continue; }
    if (ch === delim) { row.push(cell); cell = ''; atStart = true; continue; }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = []; cell = ''; atStart = true;
      continue;
    }
    cell += ch;
    atStart = false;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => fromCsvCell(c.trim()))).filter((r) => r.some(Boolean));
}

const sideOf = (s: string): Side => {
  const f = fold(s);
  return /trai|groom|chu re/.test(f) ? 'groom' : /gai|bride|co dau/.test(f) ? 'bride' : '';
};
const COLS: [keyof GuestDraft | 'link', RegExp][] = [
  ['name', /^(ho (va )?)?ten( khach( moi)?)?$|^name$|^khach( moi)?$/],
  ['side', /^ben$|^side$|^thuoc ben$/],
  ['phone', /dien thoai|^sdt$|^so dt$|phone/],
  ['note', /^ghi chu$|^note$/],
  ['code', /^ma( khach)?$|^code$/],
  ['link', /^link/],
];

/** Dòng → khách. Có dòng tiêu đề thì theo tên cột; không thì cột 1 tên, 2 bên, 3 điện thoại, 4 ghi chú. */
function toDrafts(rows: string[][]): GuestDraft[] {
  if (!rows.length) return [];
  const head = rows[0].map(fold);
  const idx: Partial<Record<keyof GuestDraft | 'link', number>> = {};
  head.forEach((h, i) => {
    const hit = COLS.find(([k, re]) => idx[k] === undefined && re.test(h));
    if (hit) idx[hit[0]] = i;
  });
  const hasHeader = idx.name !== undefined;
  const map = hasHeader ? idx : { name: 0, side: 1, phone: 2, note: 3 };
  const body = hasHeader ? rows.slice(1) : rows;
  const get = (r: string[], k: keyof GuestDraft | 'link') => (map[k] === undefined ? undefined : r[map[k]!] ?? '');
  return body
    .map((r) => {
      const d: GuestDraft = { name: get(r, 'name') || '' };
      const side = get(r, 'side');
      if (side !== undefined) d.side = sideOf(side);
      const phone = get(r, 'phone');
      if (phone !== undefined) d.phone = fromCsvCell(phone); // chấp nhận dạng ="0901…" của bảng tính
      const note = get(r, 'note');
      if (note !== undefined) d.note = note;
      let code = get(r, 'code') || '';
      const link = get(r, 'link');
      if (!code && link) {
        try { code = new URL(link).searchParams.get('g') || ''; } catch { /* link hỏng: bỏ qua */ }
      }
      if (code) d.code = code;
      return d;
    })
    .filter((d) => d.name);
}

/** Gộp vào danh sách hiện có: trùng mã khách thì cập nhật (giữ id → giữ lượt mở), còn lại thêm mới. */
function mergeGuests(cur: GuestRow[], drafts: GuestDraft[], opts: { byName: boolean; side: Side }) {
  const list: Partial<GuestRow>[] = cur.map((g) => ({ ...g }));
  const touched = new Set<Partial<GuestRow>>();
  const key = (s = '') => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  let added = 0;
  let updated = 0;
  for (const d of drafts) {
    let t = d.code ? list.find((g) => g.code === d.code) : undefined;
    if (!t && !d.code && opts.byName) {
      const same = list.filter((g) => !touched.has(g) && key(g.name) === key(d.name));
      if (same.length === 1) t = same[0];
    }
    if (t) {
      for (const k of ['name', 'side', 'phone', 'note'] as const) if (d[k] !== undefined) (t as Record<string, unknown>)[k] = d[k];
      if (!touched.has(t)) updated++;
      touched.add(t);
    } else {
      const n: Partial<GuestRow> = { name: d.name, side: d.side || opts.side, phone: d.phone || '', note: d.note || '' };
      if (d.code) n.code = d.code;
      list.push(n);
      touched.add(n);
      added++;
    }
  }
  return { list, added, updated };
}
const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '');

export default function Manage() {
  return (
    <AdminGate>
      <ManageIn />
    </AdminGate>
  );
}

function ManageIn() {
  const { slug = '' } = useParams();
  const { data: w, edit, status, error, reload, flush } = useWeddingDraft(slug);
  const [rsvps, setRsvps] = useState<Rsvp[]>([]);
  const [wishes, setWishes] = useState<Wish[]>([]);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [photos, setPhotos] = useState<GuestPhoto[]>([]);
  const [tab, setTab] = useState<Tab>('tong');
  const [toast, setToast] = useToast();

  const load = () => {
    const failed = (e: Error) => setToast(`Không tải được dữ liệu: ${e.message}`);
    api.rsvps(slug).then(setRsvps).catch(failed);
    api.wishes(slug, true).then(setWishes).catch(failed);
    api.guests(slug).then(setGuests).catch(failed);
    api.photos(slug, true).then(setPhotos).catch(failed);
  };
  useEffect(load, [slug]);
  // Nút ↻: tải cả thông tin thiệp (lượt mở) lẫn các danh sách.
  const refresh = () => {
    load();
    if (status === 'saved') void reload();
  };
  /** Thao tác với server: lỗi (mất mạng, hết quyền) thì báo, không im lặng. */
  const attempt = (job: () => Promise<unknown>) => void job().catch((e: Error) => setToast(`Chưa làm được: ${e.message}`));

  const stats = useMemo(() => {
    const yes = rsvps.filter((r) => r.attending === 'yes');
    const by = (s: Side) => yes.filter((r) => r.side === s).reduce((a, r) => a + (r.count || 1), 0);
    return {
      total: rsvps.length,
      yes: yes.length,
      no: rsvps.filter((r) => r.attending === 'no').length,
      people: yes.reduce((a, r) => a + (r.count || 1), 0),
      groom: by('groom'),
      bride: by('bride'),
      unknown: by(''),
      opened: guests.filter((g) => g.openCount > 0).length,
    };
  }, [rsvps, guests]);

  if (!w) return <div className="page-loading">{error ? String(error) : 'Đang tải…'}</div>;
  const base = `${location.origin}/t/${w.slug}`;

  return (
    <div className="app">
      <Header
        right={
          <>
            <Link className="ui-btn sm" to={`/trinh-chieu/${w.slug}`}>
              🎞 Trình chiếu
            </Link>
            <Link className="ui-btn sm" to={`/led/${w.slug}`}>
              ✨ Màn LED
            </Link>
            <Link className="ui-btn sm" to={`/soan/${w.slug}`}>
              ← Sửa thiệp
            </Link>
          </>
        }
      />
      <main className="wrap manage">
        <div className="page-head left">
          <span className="eyebrow">Quản lý thiệp</span>
          <h1>
            {w.groom.name} <em>&</em> {w.bride.name}
          </h1>
        </div>
        <nav className="pills">
          {(
            [
              ['tong', 'Tổng quan'],
              ['rsvp', `Xác nhận (${rsvps.length})`],
              ['wish', `Lời chúc (${wishes.length})`],
              ['guest', `Khách mời (${guests.length})`],
              ['photo', `Ảnh khách gửi (${photos.length})`],
              ['send', 'Gửi thiệp'],
            ] as [Tab, string][]
          ).map(([k, l]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
              {l}
            </button>
          ))}
          <button onClick={refresh} title="Tải lại" aria-label="Tải lại">
            ↻
          </button>
        </nav>

        {tab === 'tong' && (
          <div className="stat-grid">
            <Stat n={w.views || 0} l="Lượt mở thiệp" />
            <Stat n={stats.total} l="Phản hồi" />
            <Stat n={stats.people} l="Người sẽ đến" accent />
            <Stat n={stats.no} l="Không đến" />
            <Stat n={stats.groom} l="Khách nhà trai" />
            <Stat n={stats.bride} l="Khách nhà gái" />
            <Stat n={stats.unknown} l="Chưa rõ bên" />
            <Stat n={`${stats.opened}/${guests.length}`} l="Khách mời đã mở link" />
            <Stat n={wishes.length} l="Lời chúc" />
            <Stat n={photos.length} l="Ảnh khách gửi" />
            <div className="stat souvenir">
              <span>Gói lưu niệm (.zip): trang kỷ niệm mở không cần mạng, toàn bộ ảnh, lời chúc, danh sách khách.</span>
              <button
                className="ui-btn primary sm"
                onClick={async () => {
                  try {
                    setToast('Đang đóng gói…');
                    const blob = await api.souvenir(w.slug);
                    const a = document.createElement('a');
                    a.href = URL.createObjectURL(blob);
                    a.download = `luu-niem-${w.slug}.zip`;
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
                  } catch (e) {
                    setToast((e as Error).message);
                  }
                }}
              >
                ⬇ Tải gói lưu niệm
              </button>
            </div>
          </div>
        )}

        {tab === 'rsvp' && (
          <section>
            <div className="row between">
              <p className="muted">Danh sách khách đã phản hồi. Xuất CSV để xếp bàn.</p>
              <button
                className="ui-btn sm"
                onClick={() =>
                  downloadCsv(`xac-nhan-${w.slug}.csv`, [
                    ['Tên', 'Bên', 'Tham dự', 'Số người', 'Điện thoại', 'Lời nhắn', 'Thời gian'],
                    ...rsvps.map((r) => [r.name, SIDE[r.side], ATT[r.attending], r.attending === 'yes' ? r.count : 0, phoneCell(r.phone), r.message, fmt(r.createdAt)]),
                  ])
                }
              >
                ⬇ Xuất CSV
              </button>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Tên</th>
                    <th>Bên</th>
                    <th>Tham dự</th>
                    <th>Số người</th>
                    <th>Lời nhắn</th>
                    <th>Lúc</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rsvps.length === 0 && (
                    <tr>
                      <td colSpan={7} className="muted center">
                        Chưa có phản hồi nào
                      </td>
                    </tr>
                  )}
                  {[...rsvps].reverse().map((r) => (
                    <tr key={r.id}>
                      <td>
                        <b>{r.name}</b>
                        {r.phone && <div className="muted small">{r.phone}</div>}
                      </td>
                      <td>{SIDE[r.side]}</td>
                      <td>
                        <span className={`badge ${r.attending}`}>{ATT[r.attending]}</span>
                      </td>
                      <td>{r.attending === 'yes' ? r.count : '—'}</td>
                      <td className="msg">{r.message}</td>
                      <td className="muted small">{fmt(r.createdAt)}</td>
                      <td>
                        <button
                          className="icon-btn"
                          title="Xoá"
                          aria-label={`Xoá phản hồi của ${r.name}`}
                          onClick={() => {
                            if (!confirm(`Xoá phản hồi của ${r.name}?`)) return;
                            attempt(async () => {
                              await api.deleteRsvp(r.id);
                              setRsvps((l) => l.filter((x) => x.id !== r.id));
                            });
                          }}
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === 'wish' && (
          <section>
            <div className="row between">
              <p className="muted">{w.wishes.moderate ? 'Đang bật duyệt: lời chúc mới cần bạn duyệt mới hiện trên thiệp.' : 'Lời chúc hiện ngay trên thiệp. Bạn có thể ẩn hoặc ghim.'}</p>
              <button
                className="ui-btn sm"
                onClick={() => downloadCsv(`loi-chuc-${w.slug}.csv`, [['Tên', 'Lời chúc', 'Thời gian'], ...wishes.map((x) => [x.name, x.message, fmt(x.createdAt)])])}
              >
                ⬇ Xuất CSV
              </button>
            </div>
            <div className="wish-admin">
              {wishes.length === 0 && <p className="muted">Chưa có lời chúc nào.</p>}
              {wishes.map((x) => {
                const patch = (p: Partial<Wish>) => attempt(async () => {
                  const n = await api.patchWish(x.id, p);
                  setWishes((l) => l.map((y) => (y.id === x.id ? n : y)));
                });
                return (
                  <div className={`wa ${x.hidden ? 'hidden' : ''} ${x.approved === false ? 'pending' : ''}`} key={x.id}>
                    <p>{x.message}</p>
                    <div className="row between">
                      <span>
                        <b>{x.name}</b> <span className="muted small">· {fmt(x.createdAt)}</span>
                        {x.approved === false && <span className="badge maybe">Chờ duyệt</span>}
                        {x.hidden && <span className="badge no">Đã ẩn</span>}
                        {x.pinned && <span className="badge yes">Đã ghim</span>}
                      </span>
                      <span className="row">
                        {x.approved === false && (
                          <button className="ui-btn sm primary" onClick={() => patch({ approved: true })}>
                            Duyệt
                          </button>
                        )}
                        <button className="ui-btn sm" onClick={() => patch({ pinned: !x.pinned })}>
                          {x.pinned ? 'Bỏ ghim' : 'Ghim'}
                        </button>
                        <button className="ui-btn sm" onClick={() => patch({ hidden: !x.hidden })}>
                          {x.hidden ? 'Hiện' : 'Ẩn'}
                        </button>
                        <button
                          className="ui-btn sm ghost"
                          onClick={() => {
                            if (!confirm('Xoá lời chúc này?')) return;
                            attempt(async () => {
                              await api.deleteWish(x.id);
                              setWishes((l) => l.filter((y) => y.id !== x.id));
                            });
                          }}
                        >
                          Xoá
                        </button>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {tab === 'guest' && <Guests w={w} guests={guests} setGuests={setGuests} base={base} toast={setToast} />}
        {tab === 'photo' && <Photos w={w} edit={edit} status={status} reload={reload} flush={flush} photos={photos} setPhotos={setPhotos} toast={setToast} />}
        {tab === 'send' && <Send base={base} slug={w.slug} toast={setToast} />}
      </main>
      <Toast msg={toast} />
    </div>
  );
}

function Stat({ n, l, accent }: { n: number | string; l: string; accent?: boolean }) {
  return (
    <div className={`stat ${accent ? 'accent' : ''}`}>
      <b>{n}</b>
      <span>{l}</span>
    </div>
  );
}

function Guests({ w, guests, setGuests, base, toast }: { w: WeddingData; guests: Guest[]; setGuests: (g: Guest[]) => void; base: string; toast: (m: string) => void }) {
  const [paste, setPaste] = useState('');
  const [side, setSide] = useState<Side>('');
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const link = (g: Guest) => `${base}?g=${encodeURIComponent(g.code)}`;
  const rows = guests as GuestRow[];

  // API lưu cả danh sách nên các lần lưu phải nối tiếp nhau; mỗi lần áp thay đổi lên danh sách mới nhất trên server
  // (sửa hai khách liền nhau, hay vừa thêm ở tab khác, không ghi đè lẫn nhau).
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const change = <T extends { list: Partial<GuestRow>[] }>(fn: (list: GuestRow[]) => T): Promise<T> => {
    const job = queue.current.then(async () => {
      const r = fn((await api.guests(w.slug)) as GuestRow[]);
      setGuests(await api.saveGuests(w.slug, r.list));
      return r;
    });
    queue.current = job.catch(() => {});
    return job;
  };
  const save = (fn: (list: GuestRow[]) => GuestRow[]) => void change((list) => ({ list: fn(list) })).catch((e: Error) => toast(`Chưa lưu được: ${e.message}`));
  const patch = (id: string, fields: Partial<GuestRow>) => save((list) => list.map((x) => (x.id === id ? { ...x, ...fields } : x)));
  const apply = (drafts: GuestDraft[], byName: boolean) => change((cur) => mergeGuests(cur, drafts, { byName, side }));

  const add = async () => {
    // Dán từ bảng tính (có tab) thì tách cột; không có tab thì mỗi dòng một tên (tên có dấu phẩy vẫn giữ nguyên)
    const table = paste.includes('\t') ? parseTable(paste, '\t') : paste.split(/\r?\n/).map((l) => [l.trim()]).filter((r) => r[0]);
    const drafts = toDrafts(table);
    if (!drafts.length) return toast('Không đọc được tên khách nào');
    setBusy(true);
    try {
      const r = await apply(drafts, false);
      setPaste('');
      toast(r.updated ? `Đã thêm ${r.added} khách, cập nhật ${r.updated} khách` : `Đã thêm ${r.added} khách`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const importCsv = async (file: File) => {
    setBusy(true);
    try {
      const buf = await file.arrayBuffer();
      let text = new TextDecoder('utf-8').decode(buf);
      // File lưu bằng bảng mã cũ (không phải UTF-8) → thử Windows-1258 (tiếng Việt)
      if (text.includes('�')) text = new TextDecoder('windows-1258').decode(buf);
      const drafts = toDrafts(parseTable(text));
      if (!drafts.length) return toast('File CSV không có dòng khách nào (cần cột “Tên”)');
      const r = await apply(drafts, true);
      toast(`Đã nhập ${drafts.length} dòng: thêm ${r.added} khách, cập nhật ${r.updated} khách`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () =>
    downloadCsv(`khach-moi-${w.slug}.csv`, [
      ['Tên', 'Bên', 'Điện thoại', 'Ghi chú', 'Mã khách', 'Link riêng', 'Số lần mở', 'Lần đầu mở', 'Lần mở gần nhất'],
      ...rows.map((g) => [g.name, g.side ? SIDE[g.side] : '', phoneCell(g.phone || ''), g.note || '', g.code, link(g), g.openCount || 0, fmt(g.openedAt), fmt(g.lastOpenedAt)]),
    ]);

  const copyLink = (g: Guest) => copyText(link(g)).then((ok) => toast(ok ? `Đã sao chép link của ${g.name}` : 'Không sao chép được, bấm “Xem” rồi chép link trên thanh địa chỉ'));
  const shown = rows.filter((g) => !filter || fold(`${g.name} ${g.phone || ''}`).includes(fold(filter)));

  return (
    <section className="guests">
      <div className="box">
        <h3>Thêm khách mời</h3>
        <p className="muted small">
          Mỗi dòng một tên. Có thể dán thẳng bảng chép từ bảng tính (Excel, Google Sheets): cột 1 tên, cột 2 “nhà trai”/“nhà gái”, cột 3 số điện thoại, cột 4 ghi chú (các cột sau
          không bắt buộc; nếu có dòng tiêu đề như “Tên, Bên, Điện thoại, Ghi chú” thì đọc theo tiêu đề). Mỗi khách sẽ có link riêng hiện đúng tên trên thiệp.
        </p>
        <textarea aria-label="Danh sách khách cần thêm" rows={5} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'Anh Nam & chị Hoa\nGia đình chú Tư\nBạn Minh Anh'} />
        <div className="row between">
          <div className="seg-ui small">
            {(['', 'groom', 'bride'] as Side[]).map((s) => (
              <button key={s} className={side === s ? 'on' : ''} onClick={() => setSide(s)}>
                {s ? SIDE[s] : 'Chưa chọn bên'}
              </button>
            ))}
          </div>
          <button className="ui-btn primary" onClick={add} disabled={busy || !paste.trim()}>
            Thêm vào danh sách
          </button>
        </div>
      </div>

      <div className="row between">
        <input className="search" aria-label="Tìm khách" placeholder="Tìm khách…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <div className="row">
          <label className="ui-btn sm" title="File CSV (UTF-8) có dòng tiêu đề: Tên, Bên, Điện thoại, Ghi chú, Mã khách. Trùng mã khách thì cập nhật, không thêm trùng.">
            ⬆ Nhập CSV
            <input
              type="file"
              accept=".csv,text/csv"
              hidden
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void importCsv(f);
              }}
            />
          </label>
          <button className="ui-btn sm" onClick={exportCsv} disabled={!rows.length}>
            ⬇ Xuất CSV kèm link
          </button>
        </div>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Tên khách</th>
              <th>Bên</th>
              <th>Điện thoại</th>
              <th>Đã mở</th>
              <th>Link riêng</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={6} className="muted center">
                  Chưa có khách nào
                </td>
              </tr>
            )}
            {shown.map((g) => (
              <tr key={g.id}>
                <td>
                  <input
                    key={g.name}
                    className="inline"
                    aria-label="Tên khách"
                    defaultValue={g.name}
                    maxLength={120}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    onBlur={(e) => {
                      const name = e.target.value.trim();
                      // Tên trống không lưu được: trả lại tên cũ để màn hình không khác dữ liệu.
                      if (!name) e.target.value = g.name;
                      else if (name !== g.name) patch(g.id, { name });
                    }}
                  />
                </td>
                <td>
                  <select aria-label={`Bên của ${g.name}`} value={g.side} onChange={(e) => patch(g.id, { side: e.target.value as Side })}>
                    <option value="">—</option>
                    <option value="groom">Nhà trai</option>
                    <option value="bride">Nhà gái</option>
                  </select>
                </td>
                <td>
                  <input key={g.phone || ''} className="inline" aria-label="Điện thoại" maxLength={30} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} inputMode="tel" placeholder="—" defaultValue={g.phone || ''} onBlur={(e) => e.target.value !== (g.phone || '') && patch(g.id, { phone: e.target.value.trim() })} />
                </td>
                <td>{g.openCount ? <span className="badge yes">✓ {g.openCount} lần</span> : <span className="muted small">Chưa mở</span>}</td>
                <td>
                  <div className="row">
                    <button className="ui-btn sm" onClick={() => copyLink(g)}>
                      Sao chép link
                    </button>
                    <a className="ui-btn sm ghost" href={link(g)} target="_blank" rel="noreferrer">
                      Xem
                    </a>
                  </div>
                </td>
                <td>
                  <button className="icon-btn" title="Xoá" aria-label={`Xoá ${g.name}`} onClick={() => confirm(`Xoá ${g.name}?`) && save((list) => list.filter((x) => x.id !== g.id))}>
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Send({ base, slug, toast }: { base: string; slug: string; toast: (m: string) => void }) {
  const [qr, setQr] = useState('');
  const links = [
    ['Link chung', base, 'Gửi cho mọi người. Khách tự chọn nhà trai / nhà gái khi xác nhận.'],
    ['Link khách nhà trai', `${base}?ben=nha-trai`, 'Phản hồi qua link này tự tính là khách nhà trai.'],
    ['Link khách nhà gái', `${base}?ben=nha-gai`, 'Phản hồi qua link này tự tính là khách nhà gái.'],
  ];
  useEffect(() => {
    QRCode.toDataURL(base, { width: 600, margin: 2, color: { dark: '#2B2433', light: '#FFFFFF' } }).then(setQr);
  }, [base]);
  return (
    <section className="send">
      {links.map(([l, u, d]) => (
        <div className="box" key={l}>
          <h3>{l}</h3>
          <p className="muted small">{d}</p>
          <div className="copy-row">
            <input readOnly value={u} onFocus={(e) => e.target.select()} />
            <button className="ui-btn sm primary" onClick={() => copyText(u).then((ok) => toast(ok ? 'Đã sao chép' : 'Không sao chép được, hãy chọn link rồi chép tay'))}>
              Sao chép
            </button>
            <a className="ui-btn sm" href={`https://zalo.me/share?url=${encodeURIComponent(u)}`} target="_blank" rel="noreferrer">
              Zalo
            </a>
            <a className="ui-btn sm" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(u)}`} target="_blank" rel="noreferrer">
              Facebook
            </a>
          </div>
        </div>
      ))}
      <div className="box qr-box">
        <div>
          <h3>Mã QR mở thiệp</h3>
          <p className="muted small">In lên thiệp giấy để khách quét bằng camera là mở được thiệp online.</p>
          <div className="row">
            {qr && (
              <a className="ui-btn sm primary" href={qr} download="ma-qr-thiep-cuoi.png">
                ⬇ Tải mã QR
              </a>
            )}
            <Link className="ui-btn sm" to={`/in-qr/${slug}?loai=thiep`}>
              🖨 In thẻ QR (A4)
            </Link>
          </div>
        </div>
        {qr && <img src={qr} alt="Mã QR mở thiệp" />}
      </div>
      <p className="hint">
        Lưu ý: link chỉ mở được trên máy khác khi web đã được đưa lên mạng (xem hướng dẫn trong README.md). Khi đang chạy ở máy nhà (localhost), chỉ máy bạn mở được.
      </p>
    </section>
  );
}

function Photos({ w, edit, status, reload, flush, photos, setPhotos, toast }: {
  w: WeddingData;
  edit: (fn: (w: WeddingData) => WeddingData) => void;
  status: string;
  reload: () => Promise<void>;
  flush: () => Promise<WeddingData>;
  photos: GuestPhoto[];
  setPhotos: (fn: (p: GuestPhoto[]) => GuestPhoto[]) => void;
  toast: (m: string) => void;
}) {
  const cfg = { enabled: true, moderate: false, limit: 500, ...w.photoWall };
  const setCfg = (patch: Partial<typeof cfg>) => edit(current => ({ ...current, photoWall: { enabled: true, moderate: false, limit: 500, ...current.photoWall, ...patch } }));
  const failed = (e: Error) => toast(`Chưa làm được: ${e.message}`);
  const patch = (p: GuestPhoto, body: Partial<GuestPhoto>) => api.patchPhoto(p.id, body).then((n) => setPhotos((l) => l.map((x) => (x.id === p.id ? n : x)))).catch(failed);
  const pending = photos.filter((p) => !p.approved).length;
  return (
    <section className="photos-admin">
      <div className="box">
        <h3>Khách gửi ảnh qua mã QR</h3>
        <p className="small">{status === 'saved' ? '✓ Đã lưu cài đặt' : status === 'saving' ? 'Đang lưu…' : status === 'conflict' ? 'Xung đột dữ liệu; bản nháp được giữ.' : status === 'error' ? 'Lưu cài đặt thất bại.' : 'Chưa lưu'}</p>
        {(status === 'conflict' || status === 'error') && <div className="row">{status === 'error' && <button className="ui-btn sm" onClick={() => void flush().catch(() => {})}>Thử lưu lại</button>}<button className="ui-btn sm" onClick={() => { if (window.confirm('Tải lại sẽ bỏ thay đổi chưa lưu. Tiếp tục?')) void reload(); }}>Tải lại bản đã lưu</button></div>}
        <p className="muted small">In thẻ QR đặt lên bàn tiệc. Khách quét bằng camera điện thoại là gửi ảnh được, không cần cài app. Ảnh hiện trên tường kỷ niệm chiếu tại tiệc.</p>
        <div className="row">
          <label className="toggle">
            <input type="checkbox" checked={cfg.enabled} onChange={(e) => setCfg({ enabled: e.target.checked })} />
            <i />
            <span>Đang nhận ảnh</span>
          </label>
          <label className="toggle">
            <input type="checkbox" checked={cfg.moderate} onChange={(e) => setCfg({ moderate: e.target.checked })} />
            <i />
            <span>Duyệt trước khi hiện</span>
          </label>
          <label className="row small muted">
            Tối đa
            <input className="search" style={{ width: 90 }} type="number" min={10} max={5000} value={cfg.limit} onChange={(e) => setCfg({ limit: Number(e.target.value) || 500 })} />
            ảnh
          </label>
        </div>
        <div className="row">
          <Link className="ui-btn sm primary" to={`/in-qr/${w.slug}?loai=anh`}>
            🖨 In thẻ QR đặt bàn
          </Link>
          <a className="ui-btn sm" href={`/tuong-anh/${w.slug}`} target="_blank" rel="noreferrer">
            🖼 Mở tường ảnh (chiếu tại tiệc) ↗
          </a>
          <a className="ui-btn sm" href={`/anh/${w.slug}`} target="_blank" rel="noreferrer">
            📷 Trang gửi ảnh của khách ↗
          </a>
        </div>
      </div>
      {pending > 0 && <div className="notice">{pending} ảnh đang chờ duyệt</div>}
      <div className="photo-grid">
        {photos.length === 0 && <p className="muted">Chưa có ảnh nào.</p>}
        {photos.map((p) => (
          <div key={p.id} className={`ph ${p.hidden ? 'hidden' : ''} ${!p.approved ? 'pending' : ''}`}>
            <a href={p.url} target="_blank" rel="noreferrer">
              <img src={p.url} alt="" loading="lazy" />
            </a>
            <div className="ph-meta">
              <span className="small">{p.name || 'Khách'}</span>
              <span className="row">
                {!p.approved && (
                  <button className="ui-btn sm primary" onClick={() => patch(p, { approved: true })}>
                    Duyệt
                  </button>
                )}
                <button className="ui-btn sm" onClick={() => patch(p, { hidden: !p.hidden })}>
                  {p.hidden ? 'Hiện' : 'Ẩn'}
                </button>
                <button
                  className="icon-btn"
                  title="Xoá"
                  aria-label="Xoá ảnh"
                  onClick={() => {
                    if (!confirm('Xoá ảnh này?')) return;
                    api.deletePhoto(p.id).then(() => setPhotos((l) => l.filter((x) => x.id !== p.id))).catch(failed);
                  }}
                >
                  ✕
                </button>
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
