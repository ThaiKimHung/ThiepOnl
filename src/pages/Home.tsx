import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminGate, Header } from '../components/Layout';
import { CreateDialog } from '../components/CreateDialog';
import { Device, Lazy } from '../components/Device';
import { Card } from '../card/Card';
import { api } from '../lib/api';
import { demoWedding } from '../lib/defaults';
import { dotDate } from '../lib/date';
import { placeholder } from '../lib/placeholder';
import type { WeddingSummary } from '../lib/types';
import { getTheme, THEMES } from '../themes';
import { getReferenceTemplate, REFERENCE_TEMPLATES } from '../templates/registry';

const FEATURES = [
  ['💌', 'Hiệu ứng mở thiệp', 'Phong bì niêm sáp, cửa đôi, khăn voan, rèm nhung, máy ảnh chớp đèn, cuộn phim…'],
  ['🎵', 'Nhạc nền', 'Thư viện nhạc cổ điển có sẵn hoặc tải nhạc riêng của bạn lên.'],
  ['📍', 'Bản đồ & lịch', 'Nút chỉ đường Google Maps và thêm sự kiện vào lịch điện thoại.'],
  ['✅', 'Xác nhận tham dự', 'Khách bấm sẽ đến / không đến, số người — bạn xem thống kê theo nhà trai, nhà gái.'],
  ['📝', 'Sổ lời chúc', 'Khách gửi lời chúc ngay trên thiệp, bạn có thể duyệt, ghim hoặc ẩn.'],
  ['👤', 'Link tên từng khách', 'Dán danh sách từ Excel, mỗi khách có link riêng hiện đúng tên mình.'],
  ['🗓', 'Âm lịch tự động', 'Tự đổi ngày dương sang âm lịch kèm can chi.'],
  ['🎞', 'Trình chiếu ảnh', 'Slideshow ảnh cưới với 17 kiểu chuyển cảnh, nhạc nền, xuất video MP4 tới 4K.'],
  ['✨', 'Màn hình LED', 'Phông nền sao rơi, pháo hoa, đèn trời… có tên hai bạn, chiếu lên màn LED tại tiệc.'],
  ['📸', 'Khách gửi ảnh qua QR', 'In thẻ QR đặt bàn, khách gửi ảnh, hiện trên tường ảnh chiếu tại tiệc.'],
  ['🎁', 'Gói lưu niệm', 'Tải file .zip gồm trang kỷ niệm, toàn bộ ảnh, lời chúc và danh sách khách.'],
  ['🔤', 'Font & màu riêng', 'Đổi font, màu nhấn, hiệu ứng rơi, thứ tự các mục, tải font của bạn.'],
];

export default function Home() {
  return (
    <AdminGate>
      <HomeIn />
    </AdminGate>
  );
}

function HomeIn() {
  const [list, setList] = useState<WeddingSummary[] | null>(null);
  const [err, setErr] = useState('');
  const [create, setCreate] = useState(false);

  useEffect(() => {
    api
      .list()
      .then(setList)
      .catch(() => setErr('Không kết nối được server. Bạn đã chạy "npm run dev" chưa?'));
  }, []);

  return (
    <div className="app">
      <Header right={<button className="ui-btn primary" onClick={() => setCreate(true)}>+ Tạo thiệp</button>} />
      <main>
        <section className="home-hero">
          <div className="wrap">
            <span className="eyebrow">Thiệp cưới online · dùng riêng</span>
            <h1>
              Thiệp cưới online <em>xinh xắn, gửi trao trong phút chốc</em>
            </h1>
            <p>Chọn mẫu, điền thông tin, gửi link qua Zalo hay Facebook. Có sẵn nhạc nền, bản đồ, xác nhận tham dự và sổ lời chúc.</p>
            <div className="row center">
              <button className="ui-btn primary big" onClick={() => setCreate(true)}>
                Tạo thiệp cưới
              </button>
              <Link to="/mau" className="ui-btn big">
                Xem thư viện mẫu thiệp
              </Link>
            </div>
          </div>
        </section>

        <section className="wrap block">
          <h2 className="block-title">Thiệp của tôi</h2>
          {err && <div className="notice">{err}</div>}
          {list && list.length === 0 && (
            <div className="empty">
              <p>Chưa có thiệp nào. Bắt đầu bằng việc chọn một mẫu bạn thích nhé!</p>
              <button className="ui-btn primary" onClick={() => setCreate(true)}>
                + Tạo thiệp đầu tiên
              </button>
            </div>
          )}
          <div className="my-grid">
            {list?.map((w) => {
              const t = getTheme(w.template);
              const reference = w.template.startsWith('invio:') ? getReferenceTemplate(w.template) : undefined;
              return (
                <div className="my-card" key={w.slug}>
                  <div className="my-cover" style={{ background: t.vars.bg2 }}>
                    <img src={w.cover || placeholder(1, 600, 400, t.name)} alt="" />
                  </div>
                  <div className="my-body">
                    <h3>
                      {w.groom} & {w.bride}
                    </h3>
                    <div className="muted small">
                      {dotDate(w.mainDate, '.')} · Mẫu {reference?.name || t.name}
                    </div>
                    <div className="my-stats">
                      <span>👁 {w.views} lượt xem</span>
                      <span>✅ {w.rsvps} phản hồi</span>
                      <span>📝 {w.wishes} lời chúc</span>
                    </div>
                    <div className="row">
                      <Link className="ui-btn primary sm" to={`/soan/${w.slug}`}>
                        Sửa thiệp
                      </Link>
                      <Link className="ui-btn sm" to={`/quan-ly/${w.slug}`}>
                        Khách & lời chúc
                      </Link>
                      <Link className="ui-btn sm" to={`/trinh-chieu/${w.slug}`}>
                        Trình chiếu
                      </Link>
                      <Link className="ui-btn sm" to={`/led/${w.slug}`}>
                        Màn LED
                      </Link>
                      <a className="ui-btn sm" href={`/t/${w.slug}`} target="_blank" rel="noreferrer">
                        Xem ↗
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="wrap block">
          <div className="row between">
            <h2 className="block-title">Mẫu mới nhất</h2>
            <Link to="/mau" className="link">
              Xem tất cả mẫu →
            </Link>
          </div>
          <div className="strip">
            {REFERENCE_TEMPLATES.slice(0, 8).map(t => <Link to={`/mau/invio/${t.id}`} className="strip-item" key={t.id}><div className="reference-cover">{t.coverUrl && <img src={t.coverUrl} alt={`Bìa ${t.name}`} />}</div><b>{t.name}</b><small>{t.categoryLabel}</small></Link>)}
          </div>
        </section>

        <section className="wrap block">
          <h2 className="block-title">Một tấm thiệp, đủ mọi thứ cho ngày cưới</h2>
          <div className="feat-grid">
            {FEATURES.map(([ico, h, p]) => (
              <div className="feat" key={h}>
                <span>{ico}</span>
                <h3>{h}</h3>
                <p>{p}</p>
              </div>
            ))}
          </div>
        </section>
        <footer className="app-foot wrap">Thiệp cưới online · dùng cá nhân</footer>
      </main>
      <CreateDialog open={create} onClose={() => setCreate(false)} />
    </div>
  );
}
