import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { themeStyle } from '../../card/Card';
import { api } from '../../lib/api';
import { dotDate } from '../../lib/date';
import { normalize } from '../../lib/defaults';
import type { GuestPhoto, WeddingData } from '../../lib/types';
import { getTheme } from '../../themes';
import './photos.css';

/** Tường ảnh chiếu lên màn hình tại tiệc: /tuong-anh/:slug */
export default function PhotoWall() {
  const { slug = '' } = useParams();
  const [w, setW] = useState<WeddingData | null>(null);
  const [photos, setPhotos] = useState<GuestPhoto[]>([]);
  const [hero, setHero] = useState(0);
  const [qr, setQr] = useState('');
  const [idle, setIdle] = useState(false);
  const [err, setErr] = useState('');
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.get(slug).then((d) => setW(normalize(d))).catch((e) => setErr(e.status === 404 ? 'Không tìm thấy thiệp' : 'Không tải được thiệp, tải lại trang nhé'));
    QRCode.toDataURL(`${location.origin}/anh/${slug}`, { width: 360, margin: 1 }).then(setQr);
    const load = () => api.photos(slug).then(setPhotos).catch(() => {});
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 8000);
    return () => clearInterval(t);
  }, [slug]);

  // đổi ảnh lớn mỗi 6 giây
  useEffect(() => {
    const t = setInterval(() => setHero((h) => h + 1), 6000);
    return () => clearInterval(t);
  }, []);

  // ẩn nút & con trỏ khi không di chuột
  useEffect(() => {
    let t = 0;
    const move = () => {
      setIdle(false);
      clearTimeout(t);
      t = window.setTimeout(() => setIdle(true), 3000);
    };
    move();
    window.addEventListener('mousemove', move);
    return () => window.removeEventListener('mousemove', move);
  }, []);

  if (!w) return <div className="page-loading">{err || 'Đang tải…'}</div>;
  const t = getTheme(w.template);
  const a = w.brideFirst ? w.bride : w.groom;
  const b = w.brideFirst ? w.groom : w.bride;
  const big = photos.length ? photos[hero % photos.length] : null;
  const tiles = photos.slice(0, 24);

  return (
    <div ref={root} className={`pwall ${idle ? 'idle' : ''}`} style={themeStyle(t, w)}>
      <div className="pwall-side">
        <small>Khoảnh khắc ngày cưới</small>
        <h1>
          {a.name}
          <em>&</em>
          {b.name}
        </h1>
        {w.mainDate && <span className="pwall-date">{dotDate(w.mainDate)}</span>}
        {qr && (
          <div className="pwall-qr">
            <img src={qr} alt="Mã QR gửi ảnh" />
            <b>Quét mã để gửi ảnh</b>
            <span>Mở camera điện thoại, quét mã, chọn ảnh là xong!</span>
          </div>
        )}
        <div className="pwall-count">{photos.length} ảnh đã gửi</div>
      </div>
      <div className="pwall-main">
        {big ? (
          <figure className="pwall-hero" key={big.id + hero}>
            <img src={big.url} alt="" />
            {big.name && <figcaption>📷 {big.name}</figcaption>}
          </figure>
        ) : (
          <div className="pwall-empty">Chưa có ảnh nào — hãy là người đầu tiên gửi ảnh nhé! 📸</div>
        )}
        <div className="pwall-strip">
          {tiles.map((p) => (
            <img key={p.id} src={p.thumb || p.url} alt="" decoding="async" />
          ))}
        </div>
      </div>
      <button className="pwall-fs" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : root.current?.requestFullscreen())}>
        ⛶ Toàn màn hình
      </button>
    </div>
  );
}
