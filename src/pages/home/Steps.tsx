import { useState } from 'react';
import { Icon } from '../../components/Icons';
import { REFERENCE_TEMPLATES } from '../../templates/registry';
import { photo, STEPS } from './content';

const cover = (id: string) => REFERENCE_TEMPLATES.find((t) => t.id === id)?.coverUrl || '';
const PICKS = ['tinh-khoi', 'song-hy-kim', 'kem-sua', 'sao-bang'];

export function Steps({ onCreate }: { onCreate: () => void }) {
  const [step, setStep] = useState(0);
  const total = REFERENCE_TEMPLATES.length;
  return (
    <section className="home-sec home-steps" id="huong-dan" aria-labelledby="home-steps-title">
      <div className="wrap">
        <div className="home-head left">
          <span className="eyebrow">Làm gọn trong một buổi tối</span>
          <h2 id="home-steps-title">
            Tạo thiệp chỉ với <em>5</em> bước
          </h2>
          <p>Bấm vào từng bước để xem minh hoạ trên điện thoại.</p>
        </div>
        <div className="home-steps-grid">
          <div className="home-steps-main">
            <ol>
              {STEPS.map((s, i) => (
                <li key={s.title} className={i === step ? 'on' : ''}>
                  <h3>
                    <button type="button" id={`home-step-${i}`} aria-expanded={i === step} aria-controls={`home-step-panel-${i}`} onClick={() => setStep(i)}>
                      <span className="home-step-num">{i + 1}</span>
                      {s.title}
                    </button>
                  </h3>
                  <div className="home-step-panel" id={`home-step-panel-${i}`} role="region" aria-labelledby={`home-step-${i}`} hidden={i !== step}>
                    <p>{s.text}</p>
                    <span>{s.note(total)}</span>
                  </div>
                </li>
              ))}
            </ol>
            <button className="ui-btn primary big" onClick={onCreate}>
              Bắt đầu tạo thiệp <Icon name="arrow" />
            </button>
          </div>
          <div className="home-demo">
            <div className="home-demo-phone" role="img" aria-label={`Minh hoạ bước ${step + 1}: ${STEPS[step].title}`} data-step={step + 1}>
              <div className="home-demo-screen" key={step}>
                <StepScreen step={step} />
              </div>
            </div>
            <div className="home-demo-dots" aria-hidden="true">
              {STEPS.map((s, i) => (
                <i key={s.title} className={i === step ? 'on' : ''} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Màn hình minh hoạ (chỉ để nhìn, không bấm được) */
function StepScreen({ step }: { step: number }) {
  if (step === 0)
    return (
      <>
        <img className="home-demo-full" src={cover(PICKS[0])} alt="" width={600} height={1298} loading="lazy" />
        <div className="home-demo-thumbs">
          {PICKS.map((id) => (
            <img key={id} src={cover(id)} alt="" width={600} height={1298} loading="lazy" />
          ))}
        </div>
      </>
    );
  if (step === 1)
    return (
      <div className="home-demo-body">
        <b>Thông tin lễ cưới</b>
        {[
          ['Chú rể', 'Minh Hoàng'],
          ['Cô dâu', 'Ngọc Lan'],
          ['Ngày cưới', '12 . 12 . 2027'],
          ['Giờ đãi tiệc', '11:00'],
          ['Địa điểm', 'Nhà hàng Hoa Sen'],
        ].map(([label, value]) => (
          <p className="home-demo-field" key={label}>
            <small>{label}</small>
            {value}
          </p>
        ))}
      </div>
    );
  if (step === 2)
    return (
      <div className="home-demo-body">
        <b>Album cưới</b>
        <div className="home-demo-album">
          {['vo-chong-5', 'anh-nen-1', 'vo-chong-3', 'vo-chong-6', 'vo', 'cong-hoa'].map((n) => (
            <img key={n} src={photo(n)} alt="" width={200} height={200} loading="lazy" />
          ))}
        </div>
        <p className="home-demo-music">
          <Icon name="music" /> Canon in D — Pachelbel
        </p>
      </div>
    );
  if (step === 3)
    return (
      <div className="home-demo-body">
        <b>Bạn sẽ đến chung vui chứ?</b>
        <p className="home-demo-choice on">
          <Icon name="check" /> Mình sẽ đến
        </p>
        <p className="home-demo-choice">Tiếc quá, mình bận mất</p>
        <b>Gửi quà mừng</b>
        <div className="home-demo-qr">
          <Icon name="gift" size={34} />
          <small>Ảnh QR của bạn</small>
        </div>
      </div>
    );
  return (
    <div className="home-demo-body">
      <img className="home-demo-share" src={photo('vo-chong-2')} alt="" width={946} height={884} loading="lazy" />
      <b>Thiệp cưới Hoàng & Lan</b>
      <p className="home-demo-field">
        <small>Link riêng cho khách</small>
        /t/hoang-lan?g=a1b2c3
      </p>
      <p className="home-demo-choice on">
        <Icon name="link" /> Sao chép link
      </p>
      <p className="home-demo-choice">Gửi qua Zalo, Messenger…</p>
    </div>
  );
}
