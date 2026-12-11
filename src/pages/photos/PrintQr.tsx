import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { themeStyle } from '../../card/Card';
import { api } from '../../lib/api';
import { dotDate } from '../../lib/date';
import { normalize } from '../../lib/defaults';
import type { WeddingData } from '../../lib/types';
import { getTheme } from '../../themes';
import './photos.css';

/** Trang in thẻ QR đặt bàn (A4, 4 thẻ): /in-qr/:slug?loai=anh|thiep */
export default function PrintQr() {
  const { slug = '' } = useParams();
  const kind = new URLSearchParams(location.search).get('loai') === 'thiep' ? 'thiep' : 'anh';
  const [w, setW] = useState<WeddingData | null>(null);
  const [qr, setQr] = useState('');
  const [err, setErr] = useState('');
  const url = kind === 'anh' ? `${location.origin}/anh/${slug}` : `${location.origin}/t/${slug}`;

  useEffect(() => {
    api.get(slug).then((d) => setW(normalize(d))).catch((e) => setErr(e.status === 404 ? 'Không tìm thấy thiệp' : 'Không tải được thiệp, tải lại trang nhé'));
    QRCode.toDataURL(url, { width: 600, margin: 1, errorCorrectionLevel: 'M' }).then(setQr);
  }, [slug, url]);

  if (!w) return <div className="page-loading">{err || 'Đang tải…'}</div>;
  const t = getTheme(w.template);
  const a = w.brideFirst ? w.bride : w.groom;
  const b = w.brideFirst ? w.groom : w.bride;

  return (
    <div className="pq" style={themeStyle(t, w)}>
      <div className="pq-bar">
        <Link to={`/quan-ly/${slug}`} className="ui-btn sm">
          ← Quay lại
        </Link>
        <span>
          Khổ A4 · 4 thẻ / trang · {kind === 'anh' ? 'Thẻ gửi ảnh đặt bàn' : 'Thẻ mở thiệp online'}
        </span>
        <button className="ui-btn primary sm" onClick={() => window.print()}>
          🖨 In
        </button>
      </div>
      <div className="pq-sheet">
        {[0, 1, 2, 3].map((i) => (
          <div className="pq-card" key={i}>
            <small>{kind === 'anh' ? 'Chia sẻ khoảnh khắc' : 'Thiệp cưới online'}</small>
            <h2>
              {a.name} <em>&</em> {b.name}
            </h2>
            {w.mainDate && <span className="pq-date">{dotDate(w.mainDate)}</span>}
            {qr && <img src={qr} alt="" />}
            <p>{kind === 'anh' ? 'Quét mã bằng camera điện thoại để gửi ảnh bạn chụp trong tiệc cho cô dâu chú rể nhé!' : 'Quét mã để xem thiệp, bản đồ và xác nhận tham dự.'}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
