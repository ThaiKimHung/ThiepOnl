import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import { AdminGate, Header, SiteFooter } from '../components/Layout';
import { CreateDialog } from '../components/CreateDialog';
import { Icon } from '../components/Icons';
import { REFERENCE_TEMPLATES } from '../templates/registry';
import { FAQ, FEATURES, HIGHLIGHTS, photo } from './home/content';
import { MyWeddings, useMyWeddings } from './home/MyWeddings';
import { Steps } from './home/Steps';
import { TemplateStrip } from './home/TemplateStrip';

const HERO_PHOTOS = ['anh-nen-1', 'vo-chong-2', 'vo-chong-5', 'vo-chong-3', 'cong-hoa', 'nhan-cuoi-1'];
const END_PHOTOS = ['vo-chong-4', 'vo-chong-6', 'ban-tiec', 'vo'];
const FAN = ['huong-cang', 'hoai-niem', 'moc-thu', 'hy-su-vintage', 'vintage-1', 'do-son'];

export default function Home() {
  return (
    <AdminGate>
      <HomeIn />
    </AdminGate>
  );
}

function Polaroids({ names }: { names: string[] }) {
  return (
    <div className="home-polaroids" aria-hidden="true">
      {names.map((n) => (
        <span key={n}>
          <img src={photo(n)} alt="" width={300} height={360} loading="lazy" decoding="async" />
        </span>
      ))}
    </div>
  );
}

/** Cuộn tới mục theo #hash; chạy lại khi danh sách thiệp tải xong vì phần trên đổi chiều cao */
function useHashScroll(ready: boolean) {
  const { hash, key } = useLocation();
  const type = useNavigationType();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else if (type === 'PUSH') window.scrollTo(0, 0);
  }, [hash, key, type, ready]);
}

function HomeIn() {
  const { list, err, load } = useMyWeddings();
  const [create, setCreate] = useState(false);
  const open = () => setCreate(true);
  const total = REFERENCE_TEMPLATES.length;
  useHashScroll(!!list || !!err);

  return (
    <div className="app home">
      <Header
        right={
          <button className="ui-btn primary" onClick={open}>
            Tạo thiệp
          </button>
        }
      />
      <main>
        <section className="home-hero">
          <Polaroids names={HERO_PHOTOS} />
          <div className="wrap home-hero-in">
            <span className="home-pill">{total} mẫu thiết kế sẵn</span>
            <h1>
              Thiệp cưới online <em>xinh xắn, gửi trao trong phút chốc</em>
            </h1>
            <p>Chọn một mẫu hợp ý, điền tên và ngày vui, rồi gửi đường link cho người thân. Nhạc nền, bản đồ, xác nhận tham dự và sổ lời chúc đã nằm sẵn trong thiệp.</p>
            <div className="home-cta">
              <button className="ui-btn primary big" onClick={open}>
                Tạo thiệp cưới <Icon name="arrow" />
              </button>
              <Link to="/mau" className="ui-btn big home-outline">
                <Icon name="heart" /> Xem mẫu thiệp
              </Link>
            </div>
            <ul className="home-checks">
              {['Không cần đăng nhập', 'Khách mở bằng trình duyệt', 'Dữ liệu do bạn tự giữ'].map((x) => (
                <li key={x}>
                  <Icon name="check" size={15} /> {x}
                </li>
              ))}
            </ul>
            <Link to="/#thiep-cua-toi" className="home-down" aria-label="Xuống mục Thiệp của tôi">
              <Icon name="down" />
            </Link>
          </div>
        </section>

        <MyWeddings list={list} err={err} onRetry={load} onCreate={open} />

        <TemplateStrip />

        <section className="home-sec home-story" aria-labelledby="home-story-title">
          <div className="wrap home-head">
            <span className="home-pill">Mỗi mẫu một không khí</span>
            <h2 id="home-story-title">
              Mỗi tấm thiệp <em>kể một câu chuyện riêng</em>
            </h2>
            <p>Đỏ son ngày lễ, lá thư giấy mộc hay trang tạp chí hiện đại: chọn nét nào giống hai bạn nhất, rồi đặt ảnh cưới của mình vào.</p>
          </div>
          <div className="home-fan">
            {FAN.map((id) => {
              const t = REFERENCE_TEMPLATES.find((x) => x.id === id);
              return (
                t && (
                  <Link key={id} to={`/mau/invio/${id}`} aria-label={`Xem mẫu ${t.name}`}>
                    <img src={t.coverUrl} alt="" width={600} height={900} loading="lazy" decoding="async" />
                  </Link>
                )
              );
            })}
          </div>
          <div className="home-center">
            <Link to="/mau" className="ui-btn primary big">
              Xem thư viện mẫu <Icon name="arrow" />
            </Link>
          </div>
        </section>

        <section className="home-sec" aria-labelledby="home-feat-title">
          <div className="wrap">
            <div className="home-head">
              <span className="eyebrow">Trong thiệp có gì</span>
              <h2 id="home-feat-title">
                Một tấm thiệp, <em>đủ mọi thứ cho ngày cưới</em>
              </h2>
            </div>
            <ol className="home-highlights">
              {HIGHLIGHTS.map((h, i) => (
                <li key={h.title} className={`tone-${h.tone}`}>
                  <span className="home-hl-icon">
                    <Icon name={h.icon} size={24} />
                  </span>
                  <span className="home-hl-num" aria-hidden="true">
                    0{i + 1}
                  </span>
                  <h3>{h.title}</h3>
                  <p>{h.text(total)}</p>
                  <span className="home-hl-mark">
                    <Icon name={h.icon} size={130} />
                  </span>
                </li>
              ))}
            </ol>
            <ul className="home-features">
              {FEATURES.map(([icon, title, text]) => (
                <li key={title}>
                  <span>
                    <Icon name={icon} size={20} />
                  </span>
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <Steps onCreate={open} />

        <section className="home-sec" id="hoi-dap" aria-labelledby="home-faq-title">
          <div className="wrap home-faq">
            <div className="home-head">
              <span className="eyebrow">Hỏi nhanh đáp gọn</span>
              <h2 id="home-faq-title">Câu hỏi thường gặp</h2>
            </div>
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>
                  <span aria-hidden="true">?</span>
                  {q}
                  <i aria-hidden="true">
                    <Icon name="plus" />
                  </i>
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="home-end" aria-labelledby="home-end-title">
          <Polaroids names={END_PHOTOS} />
          <div className="wrap home-end-in">
            <h2 id="home-end-title">
              Ngày vui đã hẹn, <em>mời nhau một tấm thiệp</em>
            </h2>
            <p>Làm thử một tấm ngay bây giờ, chữ nào chưa ưng thì sửa sau.</p>
            <div className="home-cta">
              <button className="ui-btn primary big" onClick={open}>
                Tạo thiệp cưới <Icon name="arrow" />
              </button>
              <Link to="/mau" className="ui-btn big home-outline">
                Xem mẫu thiệp
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
      <CreateDialog open={create} onClose={() => setCreate(false)} />
    </div>
  );
}
