import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../components/Icons';
import { api } from '../../lib/api';
import { dotDate } from '../../lib/date';
import type { WeddingSummary } from '../../lib/types';
import { getReferenceTemplate } from '../../templates/registry';
import { getTheme } from '../../themes';

export function useMyWeddings() {
  const [list, setList] = useState<WeddingSummary[] | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => {
    setErr('');
    api
      .list()
      .then(setList)
      .catch(() => setErr('Không kết nối được server. Bạn đã chạy "npm run dev" chưa?'));
  }, []);
  useEffect(load, [load]);
  return { list, err, load };
}

export function MyWeddings({ list, err, onRetry, onCreate }: { list: WeddingSummary[] | null; err: string; onRetry: () => void; onCreate: () => void }) {
  return (
    <section className="home-sec home-mine" id="thiep-cua-toi" aria-labelledby="home-mine-title">
      <div className="wrap">
        <div className="home-head left">
          <span className="eyebrow">Đang soạn và đã gửi</span>
          <h2 id="home-mine-title">Thiệp của tôi</h2>
        </div>
        {err && (
          <div className="notice home-error" role="alert">
            <span>{err}</span>
            <button className="ui-btn sm" onClick={onRetry}>
              Thử lại
            </button>
          </div>
        )}
        {!list && !err && (
          <div className="home-loading" role="status">
            Đang tải thiệp của bạn…
          </div>
        )}
        {list && list.length === 0 && (
          <div className="home-empty">
            <span className="home-empty-icon">
              <Icon name="envelope" size={30} />
            </span>
            <p>Chưa có thiệp nào. Bắt đầu bằng việc chọn một mẫu bạn thích nhé!</p>
            <button className="ui-btn primary" onClick={onCreate}>
              <Icon name="plus" size={16} /> Tạo thiệp đầu tiên
            </button>
          </div>
        )}
        {!!list?.length && (
          <div className="home-cards">
            {list.map((w) => (
              <WeddingCard w={w} key={w.slug} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/** Chữ cái đầu của tên gọi (từ cuối), dùng khi thiệp chưa có ảnh bìa */
const initial = (name = '') => name.trim().split(/\s+/).pop()?.charAt(0).toUpperCase() || '';

function WeddingCard({ w }: { w: WeddingSummary }) {
  const theme = getTheme(w.template);
  const reference = w.template.startsWith('invio:') ? getReferenceTemplate(w.template) : undefined;
  const templateName = reference?.name || theme.name;
  // Chưa tải ảnh bìa (hoặc còn ảnh giữ chỗ) thì dùng bìa của mẫu cho dễ nhận ra.
  const cover = w.cover && !w.cover.startsWith('data:image/svg') ? w.cover : reference?.coverUrl;
  return (
    <article className="home-card">
      <div className="home-card-cover">
        {cover ? (
          <img src={cover} alt="" width={600} height={900} loading="lazy" />
        ) : (
          <span aria-hidden="true">
            {initial(w.groom)} & {initial(w.bride)}
          </span>
        )}
      </div>
      <div className="home-card-body">
        <h3>
          {w.groom} & {w.bride}
        </h3>
        <div className="muted small">
          {dotDate(w.mainDate, '.')} · Mẫu {templateName}
        </div>
        <ul className="home-card-stats">
          <li>
            <Icon name="eye" size={15} /> {w.views} lượt xem
          </li>
          <li>
            <Icon name="userCheck" size={15} /> {w.rsvps} phản hồi
          </li>
          <li>
            <Icon name="message" size={15} /> {w.wishes} lời chúc
          </li>
        </ul>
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
            Xem <Icon name="external" size={14} />
          </a>
        </div>
      </div>
    </article>
  );
}
