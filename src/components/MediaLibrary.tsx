import { useEffect, useMemo, useState } from 'react';
import { listAssets } from '../assets/registry';
import { api } from '../lib/api';
import '../styles/media-library.css';

type Kind = 'image' | 'audio' | 'video';
type Item = { url: string; name: string; kind: Kind; source: 'reference' | 'personal'; role: string };
const reference: Item[] = listAssets().filter(a => a.kind === 'image' || a.kind === 'audio' || a.kind === 'video').map(a => ({ url: a.localUrl, name: decodeURIComponent(a.sourceUrl.split('/').pop() || a.id), kind: a.kind as Kind, source: 'reference', role: a.role }));
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function MediaLibrary({ onClose, onCover, onCover2, onGallery, onMusic }: { onClose: () => void; onCover: (url: string) => void; onCover2: (url: string) => void; onGallery: (url: string) => void; onMusic: (url: string, title: string) => void }) {
  const [personal, setPersonal] = useState<Item[]>([]); const [uploading, setUploading] = useState(false); const [selectedVideo, setSelectedVideo] = useState('');
  const [source, setSource] = useState('all'); const [kind, setKind] = useState('all'); const [query, setQuery] = useState(''); const [page, setPage] = useState(0); const [error, setError] = useState('');
  const refresh = () => api.media().then(items => setPersonal(items.filter(i => i.type !== 'font').map(i => ({ url: i.url, name: i.name, kind: i.type as Kind, source: 'personal', role: 'Tải lên' })))).catch(e => setError(`Không tải được media cá nhân: ${e.message}`));
  useEffect(() => { void refresh(); }, []);
  async function upload(file: File) { setUploading(true); setError(''); try { await api.upload(file, file.type || 'application/octet-stream', file.name.split('.').pop()?.toLowerCase() || ''); await refresh(); setSource('personal'); setPage(0); } catch (e) { setError((e as Error).message); } finally { setUploading(false); } }
  const items = useMemo(() => [...personal, ...reference].filter(i => (source === 'all' || i.source === source) && (kind === 'all' || i.kind === kind) && fold(`${i.name} ${i.role}`).includes(fold(query))), [personal, source, kind, query]);
  const pages = Math.max(1, Math.ceil(items.length / 12)); const visible = items.slice(page * 12, page * 12 + 12);
  return <section className="media-library" aria-label="Thư viện media">
    <div className="media-heading"><h3>Thư viện media</h3><button type="button" className="ui-btn sm" onClick={onClose}>Đóng thư viện</button></div>
    <p className="hint">Media tham chiếu là nội dung demo; quyền sử dụng chưa được xác minh. Media cá nhân là các tệp bạn đã tải lên.</p>
    <div className="media-filters"><label>Tìm media<input aria-label="Tìm media" value={query} onChange={e => { setQuery(e.target.value); setPage(0); }} /></label><label>Nguồn<select aria-label="Nguồn media" value={source} onChange={e => { setSource(e.target.value); setPage(0); }}><option value="all">Tất cả</option><option value="personal">Cá nhân</option><option value="reference">Tham chiếu</option></select></label><label>Loại<select aria-label="Loại media" value={kind} onChange={e => { setKind(e.target.value); setPage(0); }}><option value="all">Tất cả</option><option value="image">Ảnh</option><option value="audio">Nhạc</option><option value="video">Video</option></select></label></div>
    <label className="media-upload">{uploading ? "Đang tải…" : "Tải ảnh, nhạc hoặc video lên"}<input type="file" accept="image/*,audio/*,video/*" disabled={uploading} onChange={e => { const file = e.target.files?.[0]; if (file) void upload(file); e.target.value = ""; }} /></label>
    {error && <p className="err">{error}</p>}
    <div className="media-grid">{visible.map(i => <article className="media-item" key={`${i.source}:${i.url}`}>
      {i.kind === 'image' ? <img src={i.url} alt={i.name} loading="lazy" /> : i.kind === 'audio' ? <audio controls preload="none" src={i.url} /> : <video controls preload="metadata" src={i.url} />}
      <strong title={i.name}>{i.name}</strong><small>{i.source === 'personal' ? 'Cá nhân' : `Demo tham chiếu · ${i.role} · quyền chưa xác minh`}</small>
      {i.kind === 'image' && <div className="media-actions"><button type="button" onClick={() => onCover(i.url)}>Dùng làm ảnh bìa</button><button type="button" onClick={() => onCover2(i.url)}>Dùng làm ảnh phụ</button><button type="button" onClick={() => onGallery(i.url)}>Thêm vào album</button></div>}
      {i.kind === 'audio' && <button type="button" onClick={() => onMusic(i.url, i.name)}>Chọn nhạc</button>}
      {i.kind === 'video' && <button type="button" aria-pressed={selectedVideo === i.url} onClick={() => setSelectedVideo(i.url)}>{selectedVideo === i.url ? 'Đã chọn video' : 'Chọn video'}</button>}
    </article>)}</div>
    {!items.length && <p>Không tìm thấy media.</p>}
    <div className="media-pagination"><button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Trước</button><span>Trang {page + 1} / {pages}</span><button type="button" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Sau</button></div>
  </section>;
}
