import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useCard } from './ctx';
import { SectionTitle } from './Sections';
import { parseISO } from '../lib/date';
import { api } from '../lib/api';
import type { Wish } from '../lib/types';

// ───────────── Đếm ngược ─────────────
export function Countdown() {
  const { w, mode } = useCard();
  const target = useMemo(() => parseISO(w.mainDate, w.mainTime)?.getTime() || 0, [w.mainDate, w.mainTime]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (mode === 'thumb') return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [mode]);
  if (!target) return null;
  const diff = Math.max(0, target - now);
  const d = Math.floor(diff / 864e5);
  const h = Math.floor((diff / 36e5) % 24);
  const m = Math.floor((diff / 6e4) % 60);
  const s = Math.floor((diff / 1e3) % 60);
  const past = target - now < 0;
  const sameDay = past && now - target < 864e5;
  return (
    <section className="sec sec-countdown">
      <SectionTitle kicker="Counting down" title={past ? (sameDay ? 'Hôm nay là ngày vui!' : 'Chúng mình đã về chung một nhà') : 'Còn lại'} />
      {!past && (
        <div className="cd" data-reveal>
          {[
            [d, 'Ngày'],
            [h, 'Giờ'],
            [m, 'Phút'],
            [s, 'Giây'],
          ].map(([v, l]) => (
            <div className="cd-box" key={l}>
              <b>{String(v).padStart(2, '0')}</b>
              <small>{l}</small>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// ───────────── Album + xem ảnh lớn ─────────────
export function Gallery() {
  const { w, img, mode } = useCard();
  const [open, setOpen] = useState<number | null>(null);
  // link thật: bỏ ô ảnh trống; xem trước: hiện ảnh tạm
  const photos = (mode === 'live' ? w.gallery.filter(Boolean) : w.gallery).map((src, i) => img(src, 30 + i, `Ảnh ${i + 1}`));
  if (!photos.length) return null;
  return (
    <section className="sec sec-gallery">
      <SectionTitle kicker="Gallery" title="Album ảnh cưới" />
      <div className="gal">
        {photos.map((src, i) => (
          <button key={i} className={`gal-item g${i % 6}`} onClick={() => mode !== 'thumb' && setOpen(i)} data-reveal>
            <img src={src} alt="" loading="lazy" />
          </button>
        ))}
      </div>
      {open !== null && <Lightbox photos={photos} index={open} onClose={() => setOpen(null)} onIndex={setOpen} />}
    </section>
  );
}

function Lightbox({ photos, index, onClose, onIndex }: { photos: string[]; index: number; onClose: () => void; onIndex: (i: number) => void }) {
  const startX = useRef(0);
  const go = (d: number) => onIndex((index + d + photos.length) % photos.length);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  const root = document.querySelector('.card-shell.is-live') || document.body;
  return createPortal(
    <div
      className="lightbox"
      onClick={onClose}
      onTouchStart={(e) => (startX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - startX.current;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
      }}
    >
      <img src={photos[index]} alt="" onClick={(e) => e.stopPropagation()} />
      <button className="lb-btn prev" onClick={(e) => (e.stopPropagation(), go(-1))} aria-label="Ảnh trước">
        ‹
      </button>
      <button className="lb-btn next" onClick={(e) => (e.stopPropagation(), go(1))} aria-label="Ảnh sau">
        ›
      </button>
      <div className="lb-count">
        {index + 1} / {photos.length}
      </div>
    </div>,
    root,
  );
}

// ───────────── Xác nhận tham dự ─────────────
export function Rsvp() {
  const { w, mode, guest, pairSide } = useCard();
  const storeKey = `rsvp:${w.slug}:${guest?.code || ''}`;
  const [done, setDone] = useState<string | null>(() => (mode === 'live' ? localStorage.getItem(storeKey) : null));
  const [name, setName] = useState(guest?.name || '');
  const [side, setSide] = useState<string>(guest?.side || '');
  const [attending, setAttending] = useState<'yes' | 'no'>('yes');
  const [count, setCount] = useState(1);
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (guest?.name) setName(guest.name);
    if (guest?.side) setSide(guest.side);
  }, [guest?.name, guest?.side]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!name.trim()) return setErr('Bạn nhập tên giúp mình nhé');
    if (mode !== 'live') {
      setDone(attending);
      return;
    }
    setBusy(true);
    try {
      await api.rsvp(w.slug, { name, side: side as never, attending, count: attending === 'yes' ? count : 0, phone, message, guestCode: guest?.code });
      localStorage.setItem(storeKey, attending);
      setDone(attending);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const deadline = parseISO(w.rsvp.deadline);
  return (
    <section className="sec sec-rsvp" id="rsvp">
      <SectionTitle kicker="R.S.V.P" title="Xác nhận tham dự" />
      {deadline && (
        <p className="rsvp-note" data-reveal>
          Bạn phản hồi giúp chúng mình trước ngày {deadline.toLocaleDateString('vi-VN')} nhé.
        </p>
      )}
      {done ? (
        <div className="paper rsvp-done" data-reveal>
          <div className="big-ico">{done === 'yes' ? '💌' : '🤍'}</div>
          <b>{done === 'yes' ? 'Cảm ơn bạn! Hẹn gặp bạn trong ngày vui nhé.' : 'Tiếc quá! Cảm ơn bạn đã báo cho chúng mình.'}</b>
          <button className="btn btn-ghost btn-sm" onClick={() => setDone(null)}>
            Sửa phản hồi
          </button>
        </div>
      ) : (
        <form className="paper form" onSubmit={submit} data-reveal>
          <label>
            <span>Tên của bạn</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Anh Nam & chị Hoa" maxLength={120} />
          </label>
          {!guest?.side && (
            <div className="seg">
              <span>Bạn là khách của</span>
              <div>
                {pairSide.map((s) => (
                  <button type="button" key={s} className={side === s ? 'on' : ''} onClick={() => setSide(s)}>
                    {s === 'groom' ? 'Nhà trai' : 'Nhà gái'}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="seg big">
            <span>Bạn sẽ đến chứ?</span>
            <div>
              <button type="button" className={attending === 'yes' ? 'on' : ''} onClick={() => setAttending('yes')}>
                Chắc chắn rồi!
              </button>
              <button type="button" className={attending === 'no' ? 'on' : ''} onClick={() => setAttending('no')}>
                Tiếc quá, không đến được
              </button>
            </div>
          </div>
          {attending === 'yes' && w.rsvp.askCount && (
            <div className="stepper">
              <span>Số người tham dự</span>
              <div>
                <button type="button" onClick={() => setCount(Math.max(1, count - 1))} aria-label="Bớt">
                  −
                </button>
                <b>{count}</b>
                <button type="button" onClick={() => setCount(Math.min(20, count + 1))} aria-label="Thêm">
                  +
                </button>
              </div>
            </div>
          )}
          {w.rsvp.askPhone && (
            <label>
              <span>Số điện thoại</span>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={20} />
            </label>
          )}
          <label>
            <span>Nhắn gì đó cho cô dâu chú rể (không bắt buộc)</span>
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={2} maxLength={1000} />
          </label>
          {err && <div className="form-err">{err}</div>}
          <button className="btn btn-block" disabled={busy}>
            {busy ? 'Đang gửi…' : 'Gửi xác nhận'}
          </button>
          {mode !== 'live' && <small className="form-hint">Bản xem thử — phản hồi sẽ không được lưu.</small>}
        </form>
      )}
    </section>
  );
}

// ───────────── Sổ lời chúc ─────────────
const SAMPLE_WISHES: Wish[] = [
  { id: 's1', wedding: '', name: 'Minh Anh', message: 'Chúc hai bạn trăm năm hạnh phúc, sớm có tin vui nha!', side: '', createdAt: '', approved: true, hidden: false },
  { id: 's2', wedding: '', name: 'Hội bạn đại học', message: 'Cuối cùng cũng chờ được ngày này! Hạnh phúc mãi nhé hai đứa 🥂', side: '', createdAt: '', approved: true, hidden: false },
  { id: 's3', wedding: '', name: 'Chị Thảo', message: 'Mãi yêu thương và luôn nắm chặt tay nhau như hôm nay nhé.', side: '', createdAt: '', approved: true, hidden: false },
];
const QUICK = ['Trăm năm hạnh phúc! 💕', 'Chúc mừng hạnh phúc hai bạn!', 'Sớm có tin vui nha 👶', 'Mãi bên nhau nhé 🥂'];

export function Wishes() {
  const { w, mode, guest } = useCard();
  const [list, setList] = useState<Wish[]>(mode === 'live' ? [] : SAMPLE_WISHES);
  const [name, setName] = useState(guest?.name || '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [burst, setBurst] = useState(0);

  useEffect(() => {
    if (mode !== 'live') return;
    api.wishes(w.slug).then(setList).catch(() => {});
  }, [mode, w.slug]);
  useEffect(() => {
    if (guest?.name) setName(guest.name);
  }, [guest?.name]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNote('');
    if (!name.trim() || !message.trim()) return setNote('Bạn nhập tên và lời chúc giúp mình nhé');
    setBusy(true);
    try {
      if (mode === 'live') {
        const wish = await api.wish(w.slug, { name, message, side: guest?.side });
        if (wish.approved) setList((l) => [wish, ...l]);
        else setNote('Đã gửi! Lời chúc sẽ hiện sau khi cô dâu chú rể duyệt.');
      } else {
        setList((l) => [{ ...SAMPLE_WISHES[0], id: String(Date.now()), name, message }, ...l]);
      }
      setMessage('');
      setBurst((b) => b + 1);
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="sec sec-wishes" id="wishes">
      <SectionTitle kicker="Guest book" title="Sổ lời chúc" />
      <form className="paper form" onSubmit={submit} data-reveal>
        <label>
          <span>Tên của bạn</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        </label>
        <label>
          <span>Lời chúc</span>
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} maxLength={1000} placeholder="Gửi đôi lời chúc tới cô dâu chú rể…" />
        </label>
        <div className="chips">
          {QUICK.map((q) => (
            <button type="button" key={q} onClick={() => setMessage(q)}>
              {q}
            </button>
          ))}
        </div>
        {note && <div className="form-err">{note}</div>}
        <button className="btn btn-block" disabled={busy}>
          {busy ? 'Đang gửi…' : 'Gửi lời chúc'}
        </button>
        {burst > 0 && (
          <div className="burst" key={burst} aria-hidden>
            {Array.from({ length: 10 }, (_, i) => (
              <span key={i} style={{ '--i': i } as React.CSSProperties}>
                ♥
              </span>
            ))}
          </div>
        )}
      </form>
      <div className="wish-list">
        {list.length === 0 && <p className="muted center">Hãy là người đầu tiên gửi lời chúc nhé!</p>}
        {list.map((x) => (
          <div className={`wish ${x.pinned ? 'pinned' : ''}`} key={x.id} data-reveal>
            <p>{x.message}</p>
            <b>— {x.name}</b>
          </div>
        ))}
      </div>
    </section>
  );
}
