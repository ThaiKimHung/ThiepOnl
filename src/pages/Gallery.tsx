import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigationType } from 'react-router-dom';
import { CreateDialog } from '../components/CreateDialog';
import { Icon } from '../components/Icons';
import { Header, SiteFooter } from '../components/Layout';
import { PhoneCover } from '../components/PhoneCover';
import { REFERENCE_TEMPLATES, templateKey } from '../templates/registry';
import { THEMES } from '../themes';

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase();

export default function Gallery() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [tone, setTone] = useState('');
  const [feature, setFeature] = useState('');
  const [sort, setSort] = useState('source');
  /** null = hộp thoại đóng; template rỗng = mở từ nút trên đầu trang */
  const [create, setCreate] = useState<{ template?: string } | null>(null);
  const navType = useNavigationType();
  useEffect(() => {
    if (navType === 'PUSH') window.scrollTo(0, 0);
  }, []);

  const list = useMemo(() => {
    const found = REFERENCE_TEMPLATES.filter(t => fold(`${t.name} ${t.description}`).includes(fold(query)) && (!category || t.category === category) && (!tone || t.tone === tone) && (!feature || ('dayPlan' in t && t.dayPlan)));
    return sort === 'name' ? [...found].sort((a, b) => a.name.localeCompare(b.name, 'vi')) : found;
  }, [query, category, tone, feature, sort]);
  const reset = () => { setQuery(''); setCategory(''); setTone(''); setFeature(''); };

  return (
    <div className="app tplg">
      <Header right={<button className="ui-btn primary" onClick={() => setCreate({})}>Tạo thiệp</button>} />
      <main>
        <section className="tplg-hero">
          <div className="wrap">
            <span className="home-pill">Thư viện {REFERENCE_TEMPLATES.length} mẫu thiệp cưới</span>
            <h1>Chọn mẫu thiệp <em>hợp với hai bạn</em></h1>
            <p>Sắc đỏ ngày lễ, nét hoa mềm mại hay kiểu tạp chí gọn gàng. Bấm vào một mẫu để xem thử cả tấm thiệp trước khi dùng.</p>
          </div>
        </section>

        <div className="tplg-wrap">
          <div className="tplg-filters" role="search">
            <label className="tplg-search">
              <span className="sr-only">Tìm mẫu</span>
              <Icon name="search" size={16} />
              <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm theo tên, mô tả…" />
            </label>
            <div className="tplg-selects">
              <label><span>Sắp xếp</span><select value={sort} onChange={e => setSort(e.target.value)}><option value="source">Mặc định</option><option value="name">Tên A–Z</option></select></label>
              <label><span>Phong cách</span><select value={category} onChange={e => setCategory(e.target.value)}><option value="">Tất cả</option><option value="trad">Truyền thống</option><option value="floral">Hoa & lãng mạn</option><option value="modern">Hiện đại</option></select></label>
              <label><span>Tông nền</span><select value={tone} onChange={e => setTone(e.target.value)}><option value="">Tất cả</option><option value="light">Sáng</option><option value="dark">Tối</option></select></label>
              <label><span>Tính năng</span><select value={feature} onChange={e => setFeature(e.target.value)}><option value="">Tất cả</option><option value="dayPlan">Lịch trình</option></select></label>
            </div>
          </div>
          <p className="sr-only" role="status">Có {list.length} mẫu phù hợp</p>

          {list.length === 0 && (
            <div className="tplg-none">
              <p>Chưa có mẫu nào khớp với lựa chọn này.</p>
              <button className="ui-btn" onClick={reset}>Xoá bộ lọc</button>
            </div>
          )}
          <div className="tplg-grid">
            {list.map(t => (
              <article className="tplg-card" key={t.id}>
                <PhoneCover src={t.coverUrl} name={t.name} />
                <span className="tplg-chip">{t.categoryLabel}</span>
                <h3>{t.name}</h3>
                <p>{t.description}</p>
                <div className="tplg-actions">
                  {/* Liên kết phủ cả thẻ nên bấm vào ảnh bìa cũng mở bản xem */}
                  <Link to={`/mau/invio/${t.id}`} className="ui-btn sm tplg-view" aria-label={`Xem demo mẫu ${t.name}`}>Xem demo</Link>
                  <button className="ui-btn sm primary tplg-use" onClick={() => setCreate({ template: templateKey(t.id) })} aria-label={`Dùng mẫu ${t.name}`}>Dùng mẫu</button>
                </div>
              </article>
            ))}
          </div>

          <section className="tplg-more">
            <h2>Mẫu có sẵn</h2>
            <p className="muted">Nhóm mẫu cơ bản, đổi được font và màu nhấn.</p>
            <div className="tplg-pills">{THEMES.map(t => <Link key={t.id} to={`/mau/${t.id}`}>{t.name}</Link>)}</div>
          </section>
        </div>
      </main>
      <SiteFooter />
      <CreateDialog open={!!create} template={create?.template} onClose={() => setCreate(null)} />
    </div>
  );
}
