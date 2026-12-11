import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { compressImage } from '../lib/image';

/** Xoá xong còn lấy lại được: trang soạn hiện thanh "Hoàn tác". */
export const UndoContext = createContext<(message: string, restore: () => void) => void>(() => {});
/** Thay đổi danh sách tính trên bản mới nhất (người dùng vẫn sửa trong lúc ảnh đang tải lên). */
export type ListChange<T> = (update: (current: T[]) => T[]) => void;
const insertAt = <T,>(list: T[], index: number, item: T) => [...list.slice(0, index), item, ...list.slice(index)];

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="hint">{hint}</small>}
    </label>
  );
}

export function Text({ label, value, onChange, placeholder, hint, multiline, rows = 3, type = 'text' }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: ReactNode;
  multiline?: boolean;
  rows?: number;
  type?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      {multiline ? (
        <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={rows} />
      ) : (
        <input type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      )}
    </Field>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <i />
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
    </label>
  );
}

async function uploadFile(file: File, kind: 'image' | 'audio' | 'font' | 'video'): Promise<string> {
  if (kind === 'image') {
    const blob = await compressImage(file);
    return (await api.upload(blob, blob.type || file.type)).url;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return (await api.upload(file, file.type || 'application/octet-stream', ext)).url;
}

export function useUploader(kind: 'image' | 'audio' | 'font' | 'video') {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async (files: FileList | File[] | null): Promise<string[]> => {
    if (!files || !files.length) return [];
    setBusy(true);
    setErr('');
    const out: string[] = [];
    const list = Array.from(files);
    const failed: string[] = [];
    // Một file hỏng không làm mất các file còn lại.
    for (const f of list) {
      try {
        out.push(await uploadFile(f, kind));
      } catch (e) {
        failed.push(list.length > 1 ? `${f.name}: ${(e as Error).message}` : (e as Error).message);
      }
    }
    if (failed.length) setErr(list.length > 1 ? `${failed.length}/${list.length} file chưa tải được. ${failed[0]}` : failed[0]);
    setBusy(false);
    return out;
  };
  return { busy, err, run };
}

export function ImageField({ label, value, onChange, hint, aspect = '4 / 5' }: { label: string; value: string; onChange: (v: string) => void; hint?: string; aspect?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const up = useUploader('image');
  const offerUndo = useContext(UndoContext);
  return (
    <div className="field">
      <span>{label}</span>
      <div className="img-field">
        <button type="button" className="img-thumb" aria-label={value ? `Đổi ${label.toLowerCase()}` : `Chọn ${label.toLowerCase()}`} style={{ aspectRatio: aspect }} onClick={() => input.current?.click()}>
          {value ? <img src={value} alt="" /> : <span>{up.busy ? 'Đang tải…' : '+ Chọn ảnh'}</span>}
        </button>
        <div className="img-actions">
          <button type="button" className="ui-btn sm" onClick={() => input.current?.click()} disabled={up.busy}>
            {up.busy ? 'Đang tải…' : value ? 'Đổi ảnh' : 'Tải ảnh lên'}
          </button>
          {value && (
            <button type="button" className="ui-btn sm ghost" onClick={() => { onChange(''); offerUndo(`Đã xoá ${label.toLowerCase()}`, () => onChange(value)); }}>
              Xoá
            </button>
          )}
          {hint && <small className="hint">{hint}</small>}
          {up.err && <small className="err">{up.err}</small>}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const [url] = await up.run(e.target.files);
          if (url) onChange(url);
          e.target.value = '';
        }}
      />
    </div>
  );
}

export function GalleryField({ value, onChange }: { value: string[]; onChange: ListChange<string> }) {
  const input = useRef<HTMLInputElement>(null);
  const up = useUploader('image');
  const offerUndo = useContext(UndoContext);
  const [drag, setDrag] = useState<number | null>(null);
  const move = (from: number, to: number) => onChange((current) => {
    const next = [...current];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    return next;
  });
  const remove = (index: number) => {
    const src = value[index];
    onChange((current) => current.filter((_, j) => j !== index));
    offerUndo(`Đã xoá ảnh ${index + 1} khỏi album`, () => onChange((current) => insertAt(current, index, src)));
  };
  return (
    <div className="field">
      <span>Album ảnh ({value.filter(Boolean).length} ảnh)</span>
      <div className="gal-field">
        {value.map((src, i) => (
          <div
            key={i}
            className={`gal-cell ${drag === i ? 'drag' : ''}`}
            draggable
            onDragStart={() => setDrag(i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (drag !== null && drag !== i) move(drag, i);
              setDrag(null);
            }}
          >
            {src ? <img src={src} alt={`Ảnh ${i + 1}`} /> : <span className="ph">Ảnh {i + 1}</span>}
            <div className="gal-cell-actions">
              {i > 0 && (
                <button type="button" onClick={() => move(i, i - 1)} title="Lên trước" aria-label={`Đưa ảnh ${i + 1} lên trước`}>
                  ←
                </button>
              )}
              {i < value.length - 1 && (
                <button type="button" onClick={() => move(i, i + 1)} title="Ra sau" aria-label={`Đưa ảnh ${i + 1} ra sau`}>
                  →
                </button>
              )}
              <button type="button" onClick={() => remove(i)} title="Xoá" aria-label={`Xoá ảnh ${i + 1}`}>
                ✕
              </button>
            </div>
          </div>
        ))}
        <button type="button" className="gal-add" onClick={() => input.current?.click()} disabled={up.busy}>
          {up.busy ? 'Đang tải…' : '+ Thêm ảnh'}
        </button>
      </div>
      <small className="hint">Chọn nhiều ảnh cùng lúc được. Ảnh tự nén cho khách mở nhanh. Kéo thả để đổi thứ tự.</small>
      {up.err && <small className="err">{up.err}</small>}
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={async (e) => {
          const urls = await up.run(e.target.files);
          e.target.value = '';
          // thay các ô ảnh tạm trống trước, rồi thêm vào cuối
          if (urls.length) onChange((current) => {
            const next = [...current];
            for (const u of urls) {
              const empty = next.indexOf('');
              if (empty >= 0) next[empty] = u;
              else next.push(u);
            }
            return next;
          });
        }}
      />
    </div>
  );
}

/** Danh sách có thể thêm/xoá/đổi thứ tự */
export function ListEditor<T extends { id: string }>({
  items,
  onChange,
  render,
  make,
  addLabel,
  title,
}: {
  items: T[];
  onChange: ListChange<T>;
  render: (item: T, set: (patch: Partial<T>) => void, i: number) => ReactNode;
  make: () => T;
  addLabel: string;
  title: (item: T, i: number) => string;
}) {
  const [open, setOpen] = useState<string | null>(items[0]?.id || null);
  const offerUndo = useContext(UndoContext);
  // Theo id: ảnh tải xong sau khi đã đổi thứ tự vẫn vào đúng mục.
  const set = (id: string, patch: Partial<T>) => onChange((current) => current.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    onChange((current) => {
      const next = [...current];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  };
  const remove = (item: T, i: number) => {
    onChange((current) => current.filter((x) => x.id !== item.id));
    offerUndo(`Đã xoá “${title(item, i).trim() || `Mục ${i + 1}`}”`, () => onChange((current) => (current.some((x) => x.id === item.id) ? current : insertAt(current, i, item))));
  };
  const toggle = (id: string) => setOpen(open === id ? null : id);
  return (
    <div className="list-editor">
      {items.map((it, i) => (
        <div className={`le-item ${open === it.id ? 'open' : ''}`} key={it.id}>
          <div className="le-head" onClick={() => toggle(it.id)}>
            <b role="button" tabIndex={0} aria-expanded={open === it.id} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(it.id); } }}>{title(it, i) || `Mục ${i + 1}`}</b>
            <div className="le-tools" onClick={(e) => e.stopPropagation()}>
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} title="Lên" aria-label="Chuyển mục lên">
                ↑
              </button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} title="Xuống" aria-label="Chuyển mục xuống">
                ↓
              </button>
              <button type="button" onClick={() => remove(it, i)} title="Xoá" aria-label="Xoá mục">
                ✕
              </button>
            </div>
          </div>
          {open === it.id && <div className="le-body">{render(it, (p) => set(it.id, p), i)}</div>}
        </div>
      ))}
      <button
        type="button"
        className="ui-btn sm dashed"
        onClick={() => {
          const n = make();
          onChange((current) => [...current, n]);
          setOpen(n.id);
        }}
      >
        + {addLabel}
      </button>
    </div>
  );
}
