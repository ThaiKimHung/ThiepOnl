import { useState } from 'react';
import { useCard } from './ctx';
import { Corner, Hy, Ornament } from './Ornaments';
import { dotDate, icsHref, mapsEmbed, mapsLink, monthGrid, parts, viTime } from '../lib/date';
import { lunarText } from '../lib/lunar';
import type { EventItem } from '../lib/types';

export function SectionTitle({ kicker, title }: { kicker: string; title: string }) {
  const { t } = useCard();
  return (
    <header className="sec-head" data-reveal>
      <div className="sec-kicker">{kicker}</div>
      <h2 className="sec-title">{title}</h2>
      <Ornament kind={t.ornament} className="sec-orn" />
    </header>
  );
}

export function Quote() {
  const { w, t } = useCard();
  if (!w.quote) return null;
  return (
    <section className="sec sec-quote">
      <div className="quote-mark" aria-hidden>
        “
      </div>
      <blockquote data-reveal>{w.quote}</blockquote>
      {w.quoteAuthor && (
        <cite data-reveal>— {w.quoteAuthor}</cite>
      )}
      <Ornament kind={t.ornament} className="sec-orn" />
    </section>
  );
}

export function Invite() {
  const { w, t, pair, pairSide, guest, lunar } = useCard();
  const p = parts(w.mainDate);
  const fam = (i: 0 | 1) => {
    const per = pair[i];
    return (
      <div className="fam" data-reveal>
        <div className="fam-label">{pairSide[i] === 'groom' ? 'Nhà trai' : 'Nhà gái'}</div>
        {per.father && <div className="fam-name">{per.father}</div>}
        {per.mother && <div className="fam-name">{per.mother}</div>}
        {per.address && <div className="fam-addr">{per.address}</div>}
      </div>
    );
  };
  return (
    <section className="sec sec-invite">
      <div className="paper invite-paper">
        {t.emblem === 'hy' && <Hy className="invite-hy" />}
        <div className="fams">
          {fam(0)}
          <div className="fam-sep" aria-hidden />
          {fam(1)}
        </div>
        <p className="invite-title" data-reveal>
          {w.inviteTitle}
        </p>
        <div className="invite-couple" data-reveal>
          <div>
            {pair[0].role && <small>{pair[0].role}</small>}
            <b>{pair[0].fullName || pair[0].name}</b>
          </div>
          <em>&</em>
          <div>
            {pair[1].role && <small>{pair[1].role}</small>}
            <b>{pair[1].fullName || pair[1].name}</b>
          </div>
        </div>
        {guest?.name && (
          <div className="invite-guest" data-reveal>
            <small>{w.guestGreeting || 'Trân trọng kính mời'}</small>
            <b>{guest.name}</b>
            <small>tới dự bữa tiệc chung vui cùng gia đình chúng tôi</small>
          </div>
        )}
        <div className="bigdate" data-reveal>
          <div className="bd-side">
            <span>{viTime(w.mainTime)}</span>
          </div>
          <div className="bd-mid">
            <small>{p.wd}</small>
            <b>{p.d}</b>
            <small>Tháng {p.m}</small>
          </div>
          <div className="bd-side">
            <span>Năm {p.y}</span>
          </div>
        </div>
        {w.showLunar && lunar && (
          <div className="invite-lunar" data-reveal>
            ({lunar})
          </div>
        )}
        {w.inviteText && (
          <p className="invite-text" data-reveal>
            {w.inviteText}
          </p>
        )}
        <Corner kind={t.ornament} className="pcor tl" />
        <Corner kind={t.ornament} className="pcor tr" />
        <Corner kind={t.ornament} className="pcor bl" />
        <Corner kind={t.ornament} className="pcor br" />
      </div>
    </section>
  );
}

export function Couple() {
  const { pair, pairSide, img, mode } = useCard();
  return (
    <section className="sec sec-couple">
      <SectionTitle kicker="Bride & Groom" title="Cô dâu & Chú rể" />
      <div className="couple">
        {pair.map((per, i) => (
          <div className={`person p${i}`} key={i} data-reveal>
            {(per.photo || mode !== 'live') && (
              <div className="person-photo">
                <img src={img(per.photo, 10 + i, pairSide[i] === 'groom' ? 'Chú rể' : 'Cô dâu')} alt="" />
              </div>
            )}
            <div className="person-role">{pairSide[i] === 'groom' ? 'Chú rể' : 'Cô dâu'}</div>
            <div className="person-name">{per.fullName || per.name}</div>
            {per.bio && <p className="person-bio">{per.bio}</p>}
          </div>
        ))}
        <div className="couple-amp" aria-hidden>
          &
        </div>
      </div>
    </section>
  );
}

function EventCard({ e, i }: { e: EventItem; i: number }) {
  const { w, mode } = useCard();
  const p = parts(e.date);
  const lunar = w.showLunar ? lunarText(e.date) : '';
  const loc = [e.venue, e.hall, e.address].filter(Boolean).join(', ');
  const live = mode !== 'thumb';
  const A = (live ? 'a' : 'span') as 'a';
  return (
    <article className="event" data-reveal style={{ transitionDelay: `${i * 80}ms` }}>
      <div className="event-title">{e.title}</div>
      <div className="event-time">
        <b>{e.time}</b>
        <span>
          {p.wd}, {dotDate(e.date, '/')}
        </span>
      </div>
      {lunar && <div className="event-lunar">{lunar}</div>}
      <div className="event-venue">{e.venue}</div>
      {e.hall && <div className="event-hall">{e.hall}</div>}
      {e.address && <div className="event-addr">{e.address}</div>}
      <div className="event-actions">
        {(e.mapQuery || e.address) && (
          <A className="btn btn-sm" href={live ? mapsLink(e.mapQuery || e.address) : undefined} target="_blank" rel="noreferrer">
            Chỉ đường
          </A>
        )}
        <A className="btn btn-sm btn-ghost" href={live ? icsHref(`${e.title} — ${w.groom.name} & ${w.bride.name}`, e.date, e.time, loc) : undefined} download="thiep-cuoi.ics">
          Thêm vào lịch
        </A>
      </div>
    </article>
  );
}

export function Events() {
  const { w } = useCard();
  if (!w.events.length) return null;
  return (
    <section className="sec sec-events">
      <SectionTitle kicker="When & Where" title="Thông tin lễ cưới" />
      <div className="events">
        {w.events.map((e, i) => (
          <EventCard key={e.id} e={e} i={i} />
        ))}
      </div>
    </section>
  );
}

export function Calendar() {
  const { w } = useCard();
  const p = parts(w.mainDate);
  if (!p.year) return null;
  const cells = monthGrid(p.year, p.month);
  return (
    <section className="sec sec-calendar">
      <SectionTitle kicker={p.monthEn + ' ' + p.year} title={`Tháng ${p.month} · ${p.year}`} />
      <div className="cal paper" data-reveal>
        <div className="cal-head">
          {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="cal-grid">
          {cells.map((d, i) => (
            <span key={i} className={d === p.day ? 'on' : d ? '' : 'cal-empty'}>
              {d === p.day && (
                <svg viewBox="0 0 24 24" aria-hidden>
                  <path d="M12 21s-8-5.2-8-11.2A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.8C20 15.8 12 21 12 21z" />
                </svg>
              )}
              <i>{d || ''}</i>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Story() {
  const { w, img, mode } = useCard();
  if (!w.story.length) return null;
  return (
    <section className="sec sec-story">
      <SectionTitle kicker="Our love story" title="Chuyện tình yêu" />
      <ol className="story">
        {w.story.map((s, i) => (
          <li key={s.id} className={`story-item ${i % 2 ? 'odd' : ''} ${!s.photo && mode === 'live' ? 'no-photo' : ''}`} data-reveal>
            <div className="story-dot" />
            {(s.photo || mode !== 'live') && (
              <div className="story-photo">
                <img src={img(s.photo, 20 + i, s.date || 'Kỷ niệm')} alt="" loading="lazy" />
              </div>
            )}
            <div className="story-body">
              <div className="story-date">{s.date}</div>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Schedule() {
  const { w } = useCard();
  if (!w.schedule.length) return null;
  return (
    <section className="sec sec-schedule">
      <SectionTitle kicker="Timeline" title="Lịch trình ngày vui" />
      <ul className="sched">
        {w.schedule.map((s, i) => (
          <li key={s.id} data-reveal style={{ transitionDelay: `${i * 60}ms` }}>
            <b>{s.time}</b>
            <div>
              <h4>{s.title}</h4>
              {s.desc && <p>{s.desc}</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DressCode() {
  const { w } = useCard();
  if (!w.dressCode.text && !w.dressCode.colors.length) return null;
  return (
    <section className="sec sec-dress">
      <SectionTitle kicker="Dress code" title="Trang phục gợi ý" />
      <p className="dress-text" data-reveal>
        {w.dressCode.text}
      </p>
      <div className="swatches" data-reveal>
        {w.dressCode.colors.map((c, i) => (
          <span key={i} style={{ background: c }} title={c} />
        ))}
      </div>
    </section>
  );
}

export function MapSection() {
  const { w, mode } = useCard();
  const [showMap, setShowMap] = useState(false);
  const e = w.events.find((x) => x.side === 'both') || w.events[w.events.length - 1];
  if (!e) return null;
  const q = e.mapQuery || e.address;
  const src = mapsEmbed(q);
  const pin = (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" />
      <circle cx="12" cy="10" r="2.6" />
    </svg>
  );
  return (
    <section className="sec sec-map">
      <SectionTitle kicker="Find us" title="Đường tới tiệc cưới" />
      <div className="map paper" data-reveal>
        {mode === 'thumb' || !src ? (
          <div className="map-ph">{pin}</div>
        ) : showMap ? (
          <iframe title="Bản đồ" src={src} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
        ) : (
          // Chỉ tải bản đồ Google khi khách bấm — tránh gọi dịch vụ ngoài lúc mở thiệp
          <button type="button" className="map-ph map-load" onClick={() => setShowMap(true)}>
            {pin}
            <span>Bấm để xem bản đồ</span>
          </button>
        )}
        <div className="map-info">
          <b>{e.venue}</b>
          <span>{e.address}</span>
          {mode === 'thumb' ? (
            <span className="btn">Mở Google Maps</span>
          ) : (
            <a className="btn" href={mapsLink(q)} target="_blank" rel="noreferrer">
              Mở Google Maps
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

export function Thanks() {
  const { w, img, pair, t, mode } = useCard();
  const src = w.cover2 || w.gallery.filter(Boolean)[1] || w.cover;
  return (
    <section className="sec sec-thanks">
      {(src || mode !== 'live') && (
        <div className="thanks-photo" data-reveal>
          <img src={img(src, 3, 'Ảnh cảm ơn')} alt="" loading="lazy" />
        </div>
      )}
      <div className="thanks-title" data-reveal>
        Thank you
      </div>
      <p className="thanks-text" data-reveal>
        {w.thanks}
      </p>
      <Ornament kind={t.ornament} className="sec-orn" />
      <div className="thanks-names" data-reveal>
        {pair[0].name} & {pair[1].name}
      </div>
      <div className="thanks-date">{dotDate(w.mainDate)}</div>
    </section>
  );
}
