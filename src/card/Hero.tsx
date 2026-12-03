import { useCard } from './ctx';
import { Corner, Hy, Ornament } from './Ornaments';
import { dotDate, parts, viTime } from '../lib/date';
import { initials } from '../lib/defaults';

function Names({ className = '' }: { className?: string }) {
  const { pair } = useCard();
  return (
    <h1 className={`hero-names ${className}`}>
      <span>{pair[0].name}</span>
      <em>&</em>
      <span>{pair[1].name}</span>
    </h1>
  );
}

function GuestLine() {
  const { guest, w } = useCard();
  if (!guest?.name) return null;
  return (
    <div className="hero-guest" data-reveal>
      <small>{w.guestGreeting || 'Trân trọng kính mời'}</small>
      <b>{guest.name}</b>
    </div>
  );
}

export function Hero() {
  const { w, t, img, pair, lunar } = useCard();
  const cover = img(w.cover, 1, 'Ảnh bìa');
  const cover2 = img(w.cover2 || w.gallery[0], 2, 'Ảnh phụ');
  const p = parts(w.mainDate);
  const date = dotDate(w.mainDate);
  const [i1, i2] = initials(w);

  switch (t.cover) {
    case 'arch':
      return (
        <section className="hero hero-arch">
          <div className="hero-kicker" data-reveal>
            {w.headline}
          </div>
          <div className="arch-wrap" data-reveal>
            <div className="arch-frame">
              <img src={cover} alt="" />
            </div>
            <Corner kind={t.ornament} className="arch-orn l" />
            <Corner kind={t.ornament} className="arch-orn r" />
          </div>
          <Names />
          <div className="hero-date" data-reveal>
            {p.wd} · {date}
          </div>
          <Ornament kind={t.ornament} className="hero-orn" />
          <GuestLine />
        </section>
      );

    case 'oval':
      return (
        <section className="hero hero-oval">
          <Ornament kind={t.ornament} className="hero-orn top" />
          <div className="hero-kicker" data-reveal>
            {w.headline}
          </div>
          <div className="oval-wrap" data-reveal>
            <div className="oval-frame">
              <img src={cover} alt="" />
            </div>
          </div>
          <Names />
          <div className="hero-date" data-reveal>
            {date}
          </div>
          {w.showLunar && lunar && (
            <div className="hero-lunar" data-reveal>
              {lunar}
            </div>
          )}
          <GuestLine />
        </section>
      );

    case 'polaroid':
      return (
        <section className="hero hero-polaroid">
          <div className="hero-kicker" data-reveal>
            {w.headline}
          </div>
          <div className="pola-stack" data-reveal>
            <div className="pola back">
              <img src={cover2} alt="" />
            </div>
            <div className="pola front">
              <span className="tape t1" />
              <span className="tape t2" />
              <img src={cover} alt="" />
              <div className="pola-cap">{dotDate(w.mainDate, '.')} ♥</div>
            </div>
          </div>
          <Names />
          <div className="hero-date" data-reveal>
            {date}
          </div>
          <GuestLine />
        </section>
      );

    case 'poster':
      return (
        <section className="hero hero-poster">
          <div className="poster-img">
            <img src={cover} alt="" />
          </div>
          <div className="poster-body">
            <div className="poster-top" data-reveal>
              Một bộ phim về tình yêu
            </div>
            <Names />
            <div className="poster-credits" data-reveal>
              <span>Diễn viên chính</span> {pair[0].fullName || pair[0].name} · {pair[1].fullName || pair[1].name}
              <br />
              <span>Đạo diễn</span> Duyên Số · <span>Kịch bản</span> Hai Trái Tim
            </div>
            <div className="poster-date" data-reveal>
              Khởi chiếu <b>{date}</b> · {viTime(w.mainTime)}
            </div>
            <GuestLine />
          </div>
        </section>
      );

    case 'magazine':
      return (
        <section className="hero hero-mag">
          <div className="mag-img">
            <img src={cover} alt="" />
          </div>
          <div className="mag-mast">
            <span>The</span>Wedding
          </div>
          <div className="mag-issue">
            Số đặc biệt · Tháng {p.m}/{p.y}
          </div>
          <div className="mag-lines">
            <p>
              <b>Độc quyền</b>Chuyện tình {p.year - 2019 > 0 ? p.year - 2019 : 'nhiều'} năm
            </p>
            <p>
              <b>Hậu trường</b>Album cưới chưa từng công bố
            </p>
            <p>
              <b>Lịch hẹn</b>
              {date}
            </p>
          </div>
          <div className="mag-names">
            <Names />
          </div>
          <div className="mag-barcode" aria-hidden />
          <GuestLine />
        </section>
      );

    case 'circle': {
      const ring = `${w.headline || 'Save the date'} • ${date} • ${pair[0].name} & ${pair[1].name} • `;
      return (
        <section className="hero hero-circle">
          <div className="circle-wrap" data-reveal>
            <svg className="circle-ring" viewBox="0 0 300 300" aria-hidden>
              <defs>
                <path id="ringpath" d="M150 150m-132 0a132 132 0 1 1 264 0a132 132 0 1 1 -264 0" />
              </defs>
              <text>
                <textPath href="#ringpath" textLength="826">
                  {ring.toUpperCase()}
                </textPath>
              </text>
            </svg>
            <div className="circle-frame">
              <img src={cover} alt="" />
            </div>
          </div>
          <Names />
          <div className="hero-date" data-reveal>
            {p.wd} · {date}
          </div>
          <Ornament kind={t.ornament} className="hero-orn" />
          <GuestLine />
        </section>
      );
    }

    case 'moongate':
      return (
        <section className="hero hero-moon">
          <div className="moon-top" data-reveal>
            <Hy className="moon-hy" />
            <div className="hero-kicker">Lễ Thành Hôn</div>
          </div>
          <div className="moon-wrap" data-reveal>
            <div className="moon-frame">
              <img src={cover} alt="" />
            </div>
          </div>
          <div className="moon-names" data-reveal>
            <div>
              <small>{w.brideFirst ? 'Cô dâu' : 'Chú rể'}</small>
              <b>{pair[0].name}</b>
            </div>
            <Hy className="moon-mid" />
            <div>
              <small>{w.brideFirst ? 'Chú rể' : 'Cô dâu'}</small>
              <b>{pair[1].name}</b>
            </div>
          </div>
          <div className="hero-date" data-reveal>
            {date}
          </div>
          {w.showLunar && lunar && (
            <div className="hero-lunar" data-reveal>
              ({lunar})
            </div>
          )}
          <GuestLine />
        </section>
      );

    case 'frame':
      return (
        <section className="hero hero-frame">
          <div className="sunburst" aria-hidden />
          <div className="hero-kicker" data-reveal>
            {w.headline}
          </div>
          <div className="deco-wrap" data-reveal>
            <div className="deco-frame">
              <img src={cover} alt="" />
            </div>
            <Corner kind="deco" className="deco-c tl" />
            <Corner kind="deco" className="deco-c tr" />
            <Corner kind="deco" className="deco-c bl" />
            <Corner kind="deco" className="deco-c br" />
          </div>
          <Names />
          <Ornament kind={t.ornament} className="hero-orn" />
          <div className="hero-date" data-reveal>
            {date}
          </div>
          <GuestLine />
        </section>
      );

    case 'heart':
      return (
        <section className="hero hero-heart">
          <div className="hero-kicker" data-reveal>
            {w.headline}
          </div>
          <div className="heart-wrap" data-reveal>
            <div className="wc-blob" />
            <div className="heart-frame">
              <img src={cover} alt="" />
            </div>
          </div>
          <Names />
          <div className="hero-date" data-reveal>
            {p.wd} · {date}
          </div>
          <Ornament kind={t.ornament} className="hero-orn" />
          <GuestLine />
        </section>
      );

    case 'ticket':
      return (
        <section className="hero hero-ticket">
          <div className="hero-kicker" data-reveal>
            {w.headline}
          </div>
          <Names />
          <div className="ticket-photo" data-reveal>
            <img src={cover} alt="" />
            <svg className="wave-edge" viewBox="0 0 400 24" preserveAspectRatio="none" aria-hidden>
              <path d="M0 12c25-12 50-12 75 0s50 12 75 0 50-12 75 0 50 12 75 0 50-12 75 0 50 12 25 6v12H0z" />
            </svg>
          </div>
          <div className="ticket" data-reveal>
            <div className="ticket-main">
              <div className="ticket-head">
                <span>Boarding pass</span>
                <span>✈ LOVE-{p.d}{p.m}</span>
              </div>
              <div className="ticket-route">
                <div>
                  <small>Từ</small>
                  <b>{i1}</b>
                  <span>{pair[0].name}</span>
                </div>
                <svg viewBox="0 0 60 20" aria-hidden>
                  <path d="M2 10h50M44 4l8 6-8 6" fill="none" stroke="currentColor" strokeWidth="1.5" />
                </svg>
                <div>
                  <small>Đến</small>
                  <b>{i2}</b>
                  <span>{pair[1].name}</span>
                </div>
              </div>
              <div className="ticket-info">
                <div>
                  <small>Ngày</small>
                  <b>{date}</b>
                </div>
                <div>
                  <small>Giờ</small>
                  <b>{w.mainTime}</b>
                </div>
                <div>
                  <small>Ghế</small>
                  <b>Mãi mãi</b>
                </div>
              </div>
            </div>
            <div className="ticket-stub">
              <div className="barcode" />
            </div>
          </div>
          <GuestLine />
        </section>
      );

    case 'full':
    default:
      return (
        <section className="hero hero-full">
          <img className="full-img" src={cover} alt="" />
          <div className="full-shade" />
          <div className="full-body">
            <div className="hero-kicker" data-reveal>
              {w.headline}
            </div>
            <Names />
            <div className="hero-date" data-reveal>
              {date}
            </div>
            <GuestLine />
          </div>
        </section>
      );
  }
}
