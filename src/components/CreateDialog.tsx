import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { demoWedding, slugDraft, slugify } from '../lib/defaults';
import { forgetWeddingDraft } from '../lib/useWeddingDraft';
import { getTheme, THEMES } from '../themes';
import { getReferenceTemplate, REFERENCE_TEMPLATES, templateKey } from '../templates/registry';

export function CreateDialog({ open, template, onClose }: { open: boolean; template?: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const nav = useNavigate();
  const [groom, setGroom] = useState('');
  const [bride, setBride] = useState('');
  const [date, setDate] = useState('');
  const [slug, setSlug] = useState('');
  const [touched, setTouched] = useState(false);
  const [tpl, setTpl] = useState(template || THEMES[0].id);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) ref.current?.showModal();
    else ref.current?.close();
  }, [open]);
  useEffect(() => {
    if (template) setTpl(template);
  }, [template]);
  useEffect(() => {
    if (!touched) setSlug(slugify([groom.split(' ').pop(), bride.split(' ').pop()].filter(Boolean).join(' ')));
  }, [groom, bride, touched]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!groom.trim() || !bride.trim()) return setErr('Nhập tên chú rể và cô dâu nhé');
    const link = slugify(slug);
    if (!link) return setErr('Chọn đường link cho thiệp');
    if (!date) return setErr('Chọn ngày cưới nhé, sau này vẫn sửa được');
    const w = demoWedding(tpl);
    w.slug = link;
    // Thiệp thật không mang thông tin của cặp đôi mẫu (vai vế, chuyện tình, địa điểm…).
    w.groom = { ...w.groom, name: groom.trim(), fullName: '', role: '', father: '', mother: '', address: '', bio: '' };
    w.bride = { ...w.bride, name: bride.trim(), fullName: '', role: '', father: '', mother: '', address: '', bio: '' };
    w.story = []; w.schedule = [];
    w.events = w.events.map(event => ({ ...event, venue: '', hall: '', address: '', mapQuery: '' }));
    if (tpl.startsWith('invio:')) w.gallery = [];
    if (date) {
      w.mainDate = date;
      w.events = w.events.map((x) => ({ ...x, date }));
      const d = new Date(date);
      d.setDate(d.getDate() - 10);
      w.rsvp = { ...w.rsvp, deadline: d.toISOString().slice(0, 10) };
    }
    setBusy(true);
    try {
      await api.create(w);
      forgetWeddingDraft(link);
      nav(`/soan/${link}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <form onSubmit={submit} className="dialog-in">
        <h2>Tạo thiệp mới</h2>
        <p className="muted">Điền vài thông tin cơ bản — mọi thứ khác sửa sau trong trình soạn.</p>
        <div className="grid2">
          <label className="field">
            <span>Tên chú rể</span>
            <input value={groom} onChange={(e) => setGroom(e.target.value)} placeholder="Minh Hoàng" autoFocus />
          </label>
          <label className="field">
            <span>Tên cô dâu</span>
            <input value={bride} onChange={(e) => setBride(e.target.value)} placeholder="Ngọc Lan" />
          </label>
        </div>
        <label className="field">
          <span>Ngày cưới</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field">
          <span>Mẫu thiệp</span>
          <select value={tpl} onChange={(e) => setTpl(e.target.value)}>
            {REFERENCE_TEMPLATES.map(t => <option key={t.id} value={templateKey(t.id)}>{t.name} — {t.categoryLabel}</option>)}
            {THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} — {t.category}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Đường link thiệp</span>
          <div className="slug-input">
            <small>{location.host}/t/</small>
            <input
              value={slug}
              onChange={(e) => {
                setTouched(true);
                setSlug(slugDraft(e.target.value));
              }}
              placeholder="hoang-lan"
            />
          </div>
        </label>
        {err && <div className="err" role="alert">{err}</div>}
        <div className="dialog-actions">
          <button type="button" className="ui-btn" onClick={onClose}>
            Huỷ
          </button>
          <button className="ui-btn primary" disabled={busy}>
            {busy ? 'Đang tạo…' : `Tạo với mẫu ${(tpl.startsWith('invio:') ? getReferenceTemplate(tpl)?.name : undefined) || getTheme(tpl).name}`}
          </button>
        </div>
      </form>
    </dialog>
  );
}
