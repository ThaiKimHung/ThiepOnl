import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { themeStyle } from '../../card/Card';
import { api } from '../../lib/api';
import { dotDate } from '../../lib/date';
import { normalize } from '../../lib/defaults';
import { compressImage } from '../../lib/image';
import type { GuestPhoto, WeddingData } from '../../lib/types';
import { getTheme } from '../../themes';
import './photos.css';

interface Item {
  key: string;
  preview: string;
  state: 'wait' | 'up' | 'ok' | 'err';
  msg?: string;
}

/** Trang khách quét QR ở bàn tiệc để gửi ảnh: /anh/:slug */
export default function PhotoUpload() {
  const { slug = '' } = useParams();
  const [w, setW] = useState<WeddingData | null>(null);
  const [err, setErr] = useState('');
  const [name, setName] = useState(() => localStorage.getItem('pw-name') || '');
  const [items, setItems] = useState<Item[]>([]);
  const [recent, setRecent] = useState<GuestPhoto[]>([]);
  const [skipped, setSkipped] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.get(slug).then((d) => setW(normalize(d))).catch(() => setErr('Không tìm thấy thiệp'));
    const load = () => api.photos(slug).then(setRecent).catch(() => {});
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 15000);
    return () => clearInterval(t);
  }, [slug]);

  useEffect(() => {
    if (w) document.title = `Gửi ảnh cho ${w.groom.name} & ${w.bride.name}`;
  }, [w]);

  // Ảnh xem trước giữ tệp gốc trong bộ nhớ: gửi xong thì thay bằng bản thu nhỏ, rời trang thì giải phóng hết.
  const previews = useRef(new Set<string>());
  useEffect(() => { const urls = previews.current; return () => urls.forEach((u) => URL.revokeObjectURL(u)); }, []);
  const openPreview = (blob: Blob) => { const url = URL.createObjectURL(blob); previews.current.add(url); return url; };
  const shrinkPreview = async (key: string, f: File, old: string) => {
    const small = await compressImage(f, 240, 0.7).catch(() => f);
    if (small === f || !previews.current.has(old)) return;
    const preview = openPreview(small);
    setItems((x) => x.map((i) => (i.key === key ? { ...i, preview } : i)));
    URL.revokeObjectURL(old);
    previews.current.delete(old);
  };

  const send = async (files: FileList | null) => {
    if (!files?.length) return;
    localStorage.setItem('pw-name', name);
    setSkipped(Math.max(0, files.length - 20));
    const list = Array.from(files).slice(0, 20).map((f) => ({ f, key: Math.random().toString(36).slice(2), preview: openPreview(f) }));
    setItems((x) => [...list.map(({ key, preview }) => ({ key, preview, state: 'wait' as const })), ...x]);
    for (const { f, key, preview } of list) {
      setItems((x) => x.map((i) => (i.key === key ? { ...i, state: 'up' } : i)));
      try {
        if (f.type && !f.type.startsWith('image/')) throw new Error(`“${f.name}” không phải file ảnh`);
        const blob = await compressImage(f, 2000, 0.86);
        await api.sendPhoto(slug, blob, name);
        setItems((x) => x.map((i) => (i.key === key ? { ...i, state: 'ok' } : i)));
      } catch (e) {
        setItems((x) => x.map((i) => (i.key === key ? { ...i, state: 'err', msg: (e as Error).message } : i)));
      }
      await shrinkPreview(key, f, preview);
    }
    api.photos(slug).then(setRecent).catch(() => {});
  };

  if (err) return <div className="page-loading">{err}</div>;
  if (!w) return <div className="page-loading">Đang tải…</div>;
  const t = getTheme(w.template);
  const a = w.brideFirst ? w.bride : w.groom;
  const b = w.brideFirst ? w.groom : w.bride;
  const off = w.photoWall?.enabled === false;
  const done = items.filter((i) => i.state === 'ok').length;

  return (
    <div className={`pw-page ${t.dark ? 'dark' : ''}`} style={themeStyle(t, w)}>
      <header className="pw-head">
        <small>Chia sẻ khoảnh khắc</small>
        <h1>
          {a.name} <em>&</em> {b.name}
        </h1>
        {w.mainDate && <span>{dotDate(w.mainDate)}</span>}
      </header>

      {off ? (
        <div className="pw-card">Cô dâu chú rể chưa mở nhận ảnh. Bạn quay lại sau nhé!</div>
      ) : (
        <div className="pw-card">
          <p>Bạn chụp được tấm nào xinh thì gửi cho cô dâu chú rể nhé! Ảnh sẽ hiện trên tường kỷ niệm{w.photoWall?.moderate ? ' sau khi được duyệt' : ''}.</p>
          <label className="pw-field">
            <span>Tên của bạn (không bắt buộc)</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Bàn số 5 – Minh Anh" maxLength={80} />
          </label>
          <button className="pw-btn" onClick={() => input.current?.click()}>
            📷 Chọn ảnh để gửi
          </button>
          <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => (send(e.target.files), (e.target.value = ''))} />
          {items.length > 0 && (
            <>
              <div className="pw-status" role="status">
                Đã gửi {done}/{items.length} ảnh {done === items.length && '— cảm ơn bạn! 💕'}
              </div>
              {skipped > 0 && <div className="pw-err">Mỗi lần gửi tối đa 20 ảnh, còn {skipped} ảnh chưa gửi. Bạn chọn gửi tiếp nhé.</div>}
              <div className="pw-items">
                {items.map((i) => (
                  <div key={i.key} className={`pw-item ${i.state}`} title={i.msg}>
                    <img src={i.preview} alt="" />
                    <span>{i.state === 'ok' ? '✓' : i.state === 'err' ? '!' : i.state === 'up' ? '…' : ''}</span>
                  </div>
                ))}
              </div>
              {items.some((i) => i.state === 'err') && <div className="pw-err">{items.find((i) => i.state === 'err')?.msg}</div>}
            </>
          )}
        </div>
      )}

      {recent.length > 0 && (
        <section className="pw-recent">
          <h2>Ảnh mọi người đã gửi</h2>
          <div className="pw-grid">
            {recent.slice(0, 30).map((p) => (
              <img key={p.id} src={p.thumb || p.url} alt="" loading="lazy" />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
