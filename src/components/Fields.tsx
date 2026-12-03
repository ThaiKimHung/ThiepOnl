import { useRef, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { compressImage } from '../lib/image';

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
    try {
      for (const f of Array.from(files)) out.push(await uploadFile(f, kind));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
    return out;
  };
  return { busy, err, run };
}

export function ImageField({ label, value, onChange, hint, aspect = '4 / 5' }: { label: string; value: string; onChange: (v: string) => void; hint?: string; aspect?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const up = useUploader('image');
  return (
    <div className="field">
      <span>{label}</span>
      <div className="img-field">
        <button type="button" className="img-thumb" style={{ aspectRatio: aspect }} onClick={() => input.current?.click()}>
          {value ? <img src={value} alt="" /> : <span>{up.busy ? 'Đang tải…' : '+ Chọn ảnh'}</span>}
        </button>
        <div className="img-actions">
          <button type="button" className="ui-btn sm" onClick={() => input.current?.click()} disabled={up.busy}>
            {up.busy ? 'Đang tải…' : value ? 'Đổi ảnh' : 'Tải ảnh lên'}
          </button>
          {value && (
            <button type="button" className="ui-btn sm ghost" onClick={() => onChange('')}>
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

export function GalleryField({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const up = useUploader('image');
  const [drag, setDrag] = useState<number | null>(null);
  const move = (from: number, to: number) => {
    const next = [...value];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    onChange(next);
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
            {src ? <img src={src} alt="" /> : <span className="ph">Ảnh {i + 1}</span>}
            <div className="gal-cell-actions">
              {i > 0 && (
                <button type="button" onClick={() => move(i, i - 1)} title="Lên trước">
                  ←
                </button>
              )}
              <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} title="Xoá">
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
          // thay các ô ảnh tạm trống trước, rồi thêm vào cuối
          const next = [...value];
          for (const u of urls) {
            const empty = next.indexOf('');
            if (empty >= 0) next[empty] = u;
            else next.push(u);
          }
          onChange(next);
          e.target.value = '';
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
  onChange: (v: T[]) => void;
  render: (item: T, set: (patch: Partial<T>) => void, i: number) => ReactNode;
  make: () => T;
  addLabel: string;
  title: (item: T, i: number) => string;
}) {
  const [open, setOpen] = useState<string | null>(items[0]?.id || null);
  const set = (i: number, patch: Partial<T>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div className="list-editor">
      {items.map((it, i) => (
        <div className={`le-item ${open === it.id ? 'open' : ''}`} key={it.id}>
          <div className="le-head" onClick={() => setOpen(open === it.id ? null : it.id)}>
            <b>{title(it, i) || `Mục ${i + 1}`}</b>
            <div className="le-tools" onClick={(e) => e.stopPropagation()}>
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} title="Lên">
                ↑
              </button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} title="Xuống">
                ↓
              </button>
              <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} title="Xoá">
                ✕
              </button>
            </div>
          </div>
          {open === it.id && <div className="le-body">{render(it, (p) => set(i, p), i)}</div>}
        </div>
      ))}
      <button
        type="button"
        className="ui-btn sm dashed"
        onClick={() => {
          const n = make();
          onChange([...items, n]);
          setOpen(n.id);
        }}
      >
        + {addLabel}
      </button>
    </div>
  );
}
