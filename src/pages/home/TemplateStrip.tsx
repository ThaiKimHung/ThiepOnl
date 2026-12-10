import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/Icons';
import { PhoneCover } from '../../components/PhoneCover';
import { REFERENCE_TEMPLATES } from '../../templates/registry';

const SHOWN = 12;

export function TemplateStrip() {
  const track = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const total = REFERENCE_TEMPLATES.length;
  const rest = total - SHOWN;

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const update = () => setEdge({ start: el.scrollLeft <= 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  const move = (dir: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: reduce ? 'auto' : 'smooth' });
  };

  return (
    <section className="home-sec" aria-labelledby="home-strip-title">
      <div className="wrap">
        <div className="home-strip-head">
          <div className="home-head left">
            <span className="eyebrow">Thư viện mẫu</span>
            <h2 id="home-strip-title">Chọn một tấm thiệp hợp ý</h2>
            <Link to="/mau" className="link home-more">
              Xem tất cả {total} mẫu <Icon name="arrow" size={15} />
            </Link>
          </div>
          <div className="home-arrows">
            <button type="button" onClick={() => move(-1)} disabled={edge.start} aria-label="Mẫu phía trước">
              <Icon name="back" />
            </button>
            <button type="button" onClick={() => move(1)} disabled={edge.end} aria-label="Mẫu tiếp theo">
              <Icon name="arrow" />
            </button>
          </div>
        </div>
        <ul className="home-strip" ref={track}>
          {REFERENCE_TEMPLATES.slice(0, SHOWN).map((t) => (
            <li key={t.id}>
              <Link to={`/mau/invio/${t.id}`}>
                <PhoneCover src={t.coverUrl} name={t.name} />
                <small>{t.categoryLabel}</small>
                <b>{t.name}</b>
              </Link>
            </li>
          ))}
          {rest > 0 && (
            <li>
              <Link to="/mau" className="home-strip-rest">
                <span>
                  <strong>+{rest}</strong>
                  mẫu khác trong thư viện
                  <Icon name="arrow" />
                </span>
              </Link>
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}
