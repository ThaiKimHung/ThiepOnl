import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Header } from '../components/Layout';
import { REFERENCE_TEMPLATES } from '../templates/registry';
import { THEMES } from '../themes';

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();
export default function Gallery() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [tone, setTone] = useState('');
  const [feature, setFeature] = useState('');
  const [sort, setSort] = useState('source');
  const list = useMemo(() => {
    const found = REFERENCE_TEMPLATES.filter(t => fold(`${t.name} ${t.description}`).includes(fold(query)) && (!category || t.category === category) && (!tone || t.tone === tone) && (!feature || ('dayPlan' in t && t.dayPlan)));
    return sort === 'name' ? [...found].sort((a, b) => a.name.localeCompare(b.name, 'vi')) : found;
  }, [query, category, tone, feature, sort]);
  return <div className="app"><Header /><main className="wrap"><section className="page-head"><span className="eyebrow">Thư viện · {REFERENCE_TEMPLATES.length} mẫu tham chiếu</span><h1>Chọn mẫu thiệp <em>hợp với hai bạn</em></h1><p>Ảnh bìa từ bộ tham chiếu. Phần dựng nội dung từng mẫu đang được hoàn thiện.</p>
    <div className="gallery-filters"><label>Tìm mẫu<input value={query} onChange={e => setQuery(e.target.value)} placeholder="Tên mẫu" /></label><label>Phong cách<select value={category} onChange={e => setCategory(e.target.value)}><option value="">Tất cả</option><option value="trad">Truyền thống</option><option value="floral">Hoa & lãng mạn</option><option value="modern">Hiện đại</option></select></label><label>Tông nền<select value={tone} onChange={e => setTone(e.target.value)}><option value="">Tất cả</option><option value="light">Sáng</option><option value="dark">Tối</option></select></label><label>Tính năng<select value={feature} onChange={e => setFeature(e.target.value)}><option value="">Tất cả</option><option value="dayPlan">Lịch trình</option></select></label><label>Sắp xếp<select value={sort} onChange={e => setSort(e.target.value)}><option value="source">Theo thứ tự nguồn</option><option value="name">Tên A–Z</option></select></label></div></section>
    <div className="tpl-grid">{list.map(t => <Link to={`/mau/invio/${t.id}`} className="tpl-card" key={t.id}><div className="reference-cover">{t.coverUrl && <img src={t.coverUrl} alt={`Bìa ${t.name}`} />}</div><div className="tpl-meta"><span className="tpl-cat">{t.categoryLabel}</span><h3>{t.name}</h3><p>{t.description}</p></div></Link>)}</div>
    <section className="block"><h2>Mẫu có sẵn</h2><div className="pills">{THEMES.map(t => <Link key={t.id} to={`/mau/${t.id}`}>{t.name}</Link>)}</div></section></main></div>;
}
