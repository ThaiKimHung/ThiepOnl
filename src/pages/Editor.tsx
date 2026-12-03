import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Card } from '../card/Card';
import { MediaLibrary } from '../components/MediaLibrary';
import { CropCover } from '../components/media/CropCover';
import { Device, DEVICES, type DeviceKind } from '../components/Device';
import { AdminGate, Logo, Toast, useToast } from '../components/Layout';
import { Field, GalleryField, ImageField, ListEditor, Text, Toggle, useUploader } from '../components/Fields';
import { api } from '../lib/api';
import { DEFAULT_ORDER, SECTION_LABELS, slugify, uid } from '../lib/defaults';
import { forgetWeddingDraft, useWeddingDraft } from '../lib/useWeddingDraft';
import { REFERENCE_TEMPLATES, templateKey } from '../templates/registry';

import { lunarText } from '../lib/lunar';
import { MUSIC_LIBRARY } from '../lib/music';
import type { Person, SectionKey, WeddingData } from '../lib/types';
import { CATEGORIES, FONT_CHOICES, getTheme, THEMES, type FxKind, type OpenerKind } from '../themes';

const TABS = [
  ['mau', 'Mẫu & hiệu ứng'],
  ['doi', 'Cô dâu chú rể'],
  ['le', 'Lễ cưới'],
  ['anh', 'Ảnh & nhạc'],
  ['noidung', 'Nội dung'],
  ['muc', 'Các mục'],
  ['font', 'Font & màu'],
  ['mung', 'Mừng cưới'],
  ['chiase', 'Chia sẻ'],
] as const;
type Tab = (typeof TABS)[number][0];

const OPENERS: [OpenerKind | '', string][] = [
  ['', 'Theo mẫu'],
  ['envelope', 'Phong bì niêm sáp'],
  ['doors', 'Cửa đôi mở ra'],
  ['veil', 'Vén khăn voan'],
  ['curtain', 'Rèm nhung kéo mở'],
  ['flash', 'Máy ảnh chớp đèn'],
  ['film', 'Đếm ngược cuộn phim'],
  ['bloom', 'Bông hoa nở'],
  ['postcard', 'Bưu thiếp bay'],
  ['simple', 'Đơn giản'],
  ['none', 'Không có'],
];
const FXS: [FxKind | '', string][] = [
  ['', 'Theo mẫu'],
  ['petals', 'Cánh hoa rơi'],
  ['sakura', 'Hoa đào rơi'],
  ['leaves', 'Lá bay'],
  ['lavender', 'Hoa tím li ti'],
  ['hearts', 'Trái tim bay lên'],
  ['confetti', 'Pháo giấy'],
  ['snow', 'Tuyết rơi'],
  ['bubbles', 'Bong bóng'],
  ['gold', 'Ánh kim lấp lánh'],
  ['stars', 'Sao trời & sao băng'],
  ['none', 'Không có'],
];

export default function Editor() {
  return (
    <AdminGate>
      <EditorIn />
    </AdminGate>
  );
}

function EditorIn() {
  const { slug = '' } = useParams();
  const nav = useNavigate();
  const { data: w, edit: update, flush, status, error, reload } = useWeddingDraft(slug);
  const [tab, setTab] = useState<Tab>('mau');
  const [device, setDevice] = useState<DeviceKind>('phone');
  const [replay, setReplay] = useState(0);
  const [toast] = useToast();

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (status === 'dirty' || status === 'saving') e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [status]);

  if (!w && error) return <div className="page-loading">{String(error)} · <Link to="/">Về trang chủ</Link></div>;
  if (!w) return <div className="page-loading">Đang tải thiệp…</div>;

  const set = <K extends keyof WeddingData>(k: K, v: WeddingData[K]) => update((d) => ({ ...d, [k]: v }));
  const setPerson = (who: 'groom' | 'bride', patch: Partial<Person>) => update((d) => ({ ...d, [who]: { ...d[who], ...patch } }));

  return (
    <div className="editor">
      <header className="ed-top">
        <Logo />
        <div className="ed-title">
          <b>
            {w.groom.name} & {w.bride.name}
          </b>
          <span className={`save-state ${status}`}>
            {status === 'saved' ? '✓ Đã lưu' : status === 'saving' ? 'Đang lưu…' : status === 'conflict' ? 'Xung đột dữ liệu' : status === 'error' ? 'Lưu lỗi' : 'Chưa lưu'}
          </span>
        </div>
        {(status === 'error' || status === 'conflict') && <div className="row">{status === 'error' && <button className="ui-btn sm" onClick={() => void flush().catch(() => {})}>Thử lưu lại</button>}<button className="ui-btn sm" onClick={() => { if (window.confirm('Tải lại sẽ bỏ thay đổi chưa lưu. Tiếp tục?')) void reload(); }}>Tải lại bản đã lưu</button></div>}
        <div className="seg-ui small">
          {(['phone', 'tablet', 'laptop'] as DeviceKind[]).map((k) => (
            <button key={k} className={device === k ? 'on' : ''} onClick={() => setDevice(k)}>
              {DEVICES[k].label}
            </button>
          ))}
        </div>
        <div className="row">
          <button className="ui-btn sm" onClick={() => setReplay((r) => r + 1)} title="Xem lại hiệu ứng mở thiệp">
            ↺ Mở lại
          </button>
          <Link className="ui-btn sm" to={`/trinh-chieu/${w.slug}`}>
            🎞 Trình chiếu
          </Link>
          <Link className="ui-btn sm" to={`/led/${w.slug}`}>
            ✨ Màn LED
          </Link>
          <a className="ui-btn sm" href={`/t/${w.slug}`} target="_blank" rel="noreferrer">
            Xem thiệp ↗
          </a>
          <Link className="ui-btn sm primary" to={`/quan-ly/${w.slug}`}>
            Gửi thiệp & khách mời
          </Link>
        </div>
      </header>

      <div className="ed-body">
        <aside className="ed-panel">
          <nav className="ed-tabs">
            {TABS.map(([k, l], i) => (
              <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                <i>{i + 1}</i>
                {l}
              </button>
            ))}
          </nav>
          <div className="ed-form">
            {tab === 'mau' && <TabTemplate w={w} update={update} />}
            {tab === 'doi' && (
              <>
                <Toggle label="Hiển thị tên cô dâu trước" checked={w.brideFirst} onChange={(v) => set('brideFirst', v)} hint="Thường dùng khi nhà gái gửi thiệp" />
                {(['groom', 'bride'] as const).map((who) => {
                  const p = w[who];
                  const label = who === 'groom' ? 'Chú rể' : 'Cô dâu';
                  return (
                    <fieldset className="box" key={who}>
                      <legend>{label}</legend>
                      <div className="grid2">
                        <Text label="Tên hiển thị lớn" value={p.name} onChange={(v) => setPerson(who, { name: v })} placeholder={who === 'groom' ? 'Minh Hoàng' : 'Ngọc Lan'} />
                        <Text label="Họ tên đầy đủ" value={p.fullName} onChange={(v) => setPerson(who, { fullName: v })} />
                      </div>
                      <Text label="Thứ bậc trong nhà" value={p.role} onChange={(v) => setPerson(who, { role: v })} placeholder={who === 'groom' ? 'Trưởng nam / Thứ nam / Út nam' : 'Trưởng nữ / Thứ nữ / Út nữ'} />
                      <div className="grid2">
                        <Text label="Bố" value={p.father} onChange={(v) => setPerson(who, { father: v })} placeholder="Ông …" />
                        <Text label="Mẹ" value={p.mother} onChange={(v) => setPerson(who, { mother: v })} placeholder="Bà …" />
                      </div>
                      <Text label="Địa chỉ gia đình" value={p.address} onChange={(v) => setPerson(who, { address: v })} />
                      <ImageField label={`Ảnh ${label.toLowerCase()}`} value={p.photo} onChange={(v) => setPerson(who, { photo: v })} aspect="3 / 4" />
                      <Text label="Vài dòng giới thiệu" value={p.bio} onChange={(v) => setPerson(who, { bio: v })} multiline rows={2} />
                    </fieldset>
                  );
                })}
              </>
            )}
            {tab === 'le' && (
              <>
                <div className="grid2">
                  <Text label="Ngày cưới (chính)" type="date" value={w.mainDate} onChange={(v) => set('mainDate', v)} />
                  <Text label="Giờ" type="time" value={w.mainTime} onChange={(v) => set('mainTime', v)} />
                </div>
                <Toggle label="Hiện ngày âm lịch" checked={w.showLunar} onChange={(v) => set('showLunar', v)} hint={lunarText(w.mainDate)} />
                <Text label="Dòng nhỏ trên bìa" value={w.headline} onChange={(v) => set('headline', v)} placeholder="Save the date / Chúng mình cưới!" />
                <Text label="Tiêu đề lời mời" value={w.inviteTitle} onChange={(v) => set('inviteTitle', v)} />
                <Text label="Lời mời" value={w.inviteText} onChange={(v) => set('inviteText', v)} multiline />
                <Text label="Câu mời khách (khi có tên khách)" value={w.guestGreeting} onChange={(v) => set('guestGreeting', v)} placeholder="Trân trọng kính mời" />
                <h3 className="ed-h">Các buổi lễ / tiệc</h3>
                <ListEditor
                  items={w.events}
                  onChange={(v) => set('events', v)}
                  title={(e) => `${e.title || 'Sự kiện'} · ${e.time} ${e.date.split('-').reverse().join('/')}`}
                  addLabel="Thêm buổi lễ"
                  make={() => ({ id: uid(), title: 'Tiệc cưới', side: 'both' as const, date: w.mainDate, time: '11:00', venue: '', hall: '', address: '', mapQuery: '' })}
                  render={(e, s) => (
                    <>
                      <div className="grid2">
                        <Field label="Tên buổi lễ">
                          <input list="event-names" value={e.title} onChange={(x) => s({ title: x.target.value })} />
                        </Field>
                        <Field label="Của bên">
                          <select value={e.side} onChange={(x) => s({ side: x.target.value as never })}>
                            <option value="both">Cả hai</option>
                            <option value="groom">Nhà trai</option>
                            <option value="bride">Nhà gái</option>
                          </select>
                        </Field>
                      </div>
                      <div className="grid2">
                        <Text label="Ngày" type="date" value={e.date} onChange={(v) => s({ date: v })} />
                        <Text label="Giờ" type="time" value={e.time} onChange={(v) => s({ time: v })} />
                      </div>
                      <Text label="Địa điểm" value={e.venue} onChange={(v) => s({ venue: v })} placeholder="Trung tâm tiệc cưới …" />
                      <Text label="Sảnh / tầng" value={e.hall} onChange={(v) => s({ hall: v })} />
                      <Text label="Địa chỉ" value={e.address} onChange={(v) => s({ address: v })} />
                      <Text
                        label="Vị trí trên bản đồ"
                        value={e.mapQuery}
                        onChange={(v) => s({ mapQuery: v })}
                        hint="Dán link Google Maps hoặc gõ địa chỉ/tên địa điểm. Để trống sẽ dùng địa chỉ ở trên."
                      />
                    </>
                  )}
                />
                <datalist id="event-names">
                  {['Lễ ăn hỏi', 'Lễ dạm ngõ', 'Lễ vu quy', 'Lễ thành hôn', 'Lễ tân hôn', 'Tiệc cưới', 'Tiệc nhà trai', 'Tiệc nhà gái', 'Lễ cưới nhà thờ'].map((x) => (
                    <option key={x} value={x} />
                  ))}
                </datalist>
              </>
            )}
            {tab === 'anh' && <TabMedia w={w} set={set} update={update} />}
            {tab === 'noidung' && (
              <>
                <Text label="Câu trích dẫn" value={w.quote} onChange={(v) => set('quote', v)} multiline rows={2} />
                <Text label="Tác giả câu trích dẫn" value={w.quoteAuthor} onChange={(v) => set('quoteAuthor', v)} />
                <h3 className="ed-h">Chuyện tình yêu</h3>
                <ListEditor
                  items={w.story}
                  onChange={(v) => set('story', v)}
                  title={(s) => `${s.date} · ${s.title}`}
                  addLabel="Thêm cột mốc"
                  make={() => ({ id: uid(), date: '', title: '', text: '', photo: '' })}
                  render={(s, u) => (
                    <>
                      <div className="grid2">
                        <Text label="Thời gian" value={s.date} onChange={(v) => u({ date: v })} placeholder="Thu 2019" />
                        <Text label="Tiêu đề" value={s.title} onChange={(v) => u({ title: v })} />
                      </div>
                      <Text label="Câu chuyện" value={s.text} onChange={(v) => u({ text: v })} multiline />
                      <ImageField label="Ảnh" value={s.photo} onChange={(v) => u({ photo: v })} />
                    </>
                  )}
                />
                <h3 className="ed-h">Lịch trình ngày cưới</h3>
                <ListEditor
                  items={w.schedule}
                  onChange={(v) => set('schedule', v)}
                  title={(s) => `${s.time} · ${s.title}`}
                  addLabel="Thêm hoạt động"
                  make={() => ({ id: uid(), time: '', title: '', desc: '' })}
                  render={(s, u) => (
                    <>
                      <div className="grid2">
                        <Text label="Giờ" value={s.time} onChange={(v) => u({ time: v })} placeholder="11:00" />
                        <Text label="Hoạt động" value={s.title} onChange={(v) => u({ title: v })} />
                      </div>
                      <Text label="Mô tả" value={s.desc} onChange={(v) => u({ desc: v })} />
                    </>
                  )}
                />
                <h3 className="ed-h">Dress code</h3>
                <Text label="Gợi ý trang phục" value={w.dressCode.text} onChange={(v) => set('dressCode', { ...w.dressCode, text: v })} />
                <div className="field">
                  <span>Bảng màu</span>
                  <div className="row wrap">
                    {w.dressCode.colors.map((c, i) => (
                      <span className="color-chip" key={i}>
                        <input
                          type="color"
                          value={c}
                          onChange={(e) => set('dressCode', { ...w.dressCode, colors: w.dressCode.colors.map((x, j) => (j === i ? e.target.value : x)) })}
                        />
                        <button type="button" onClick={() => set('dressCode', { ...w.dressCode, colors: w.dressCode.colors.filter((_, j) => j !== i) })}>
                          ✕
                        </button>
                      </span>
                    ))}
                    <button type="button" className="ui-btn sm dashed" onClick={() => set('dressCode', { ...w.dressCode, colors: [...w.dressCode.colors, '#cccccc'] })}>
                      + Màu
                    </button>
                  </div>
                </div>
                <h3 className="ed-h">Lời cảm ơn</h3>
                <Text label="Lời cảm ơn cuối thiệp" value={w.thanks} onChange={(v) => set('thanks', v)} multiline />
              </>
            )}
            {tab === 'muc' && <TabSections w={w} set={set} />}
            {tab === 'font' && <TabFonts w={w} set={set} />}
            {tab === 'mung' && <TabGift w={w} update={update} />}
            {tab === 'chiase' && <TabShare w={w} set={set} flush={flush} onRenamed={(s) => nav(`/soan/${s}`, { replace: true })} />}
          </div>
        </aside>
        <main className="ed-preview">
          <Device kind={device} key={device}>
            <Card data={w} mode="preview" replay={replay} skipOpener={replay === 0} />
          </Device>
        </main>
      </div>
      <Toast msg={toast} />
    </div>
  );
}

type Upd = (fn: (d: WeddingData) => WeddingData) => void;
type SetFn = <K extends keyof WeddingData>(k: K, v: WeddingData[K]) => void;

function TabGift({ w, update }: { w: WeddingData; update: Upd }) {
  return <><p className="muted">Thông tin mừng cưới do bạn cung cấp; mã QR mở thiệp được quản lý riêng.</p>{(['groom', 'bride'] as const).map(side => {
    const account = w.gift[side];
    const change = (patch: Partial<typeof account>) => update(d => ({ ...d, gift: { ...d.gift, [side]: { ...d.gift[side], ...patch } } }));
    return <div key={side}><h3 className="ed-h">{side === 'groom' ? 'Nhà trai' : 'Nhà gái'}</h3>
      <Text label="Ngân hàng" value={account.bankCode} onChange={bankCode => change({ bankCode })} />
      <Text label="Số tài khoản" value={account.accountNumber} onChange={accountNumber => change({ accountNumber })} />
      <Text label="Tên chủ tài khoản" value={account.accountName} onChange={accountName => change({ accountName })} />
      <ImageField label="Ảnh QR mừng cưới" value={account.qrImage} onChange={qrImage => change({ qrImage })} hint="Ảnh QR do bạn tải lên" />
    </div>;
  })}</>;
}

function TabTemplate({ w, update }: { w: WeddingData; update: Upd }) {
  const cur = getTheme(w.template);
  return (
    <>
      <p className="muted small">Đổi mẫu giữ nguyên nội dung. Các mẫu tham chiếu đang được hoàn thiện và chưa được nghiệm thu tương đồng.</p>
      <h3 className="ed-h">Mẫu tham chiếu</h3><div className="tpl-pick">{REFERENCE_TEMPLATES.map(t => <button key={t.id} className={`tpl-swatch ${w.template === templateKey(t.id) ? 'on' : ''}`} onClick={() => update(d => ({ ...d, template: templateKey(t.id) }))}><b>{t.name}</b><small>{t.categoryLabel}</small></button>)}</div>
      {CATEGORIES.map((c) => (
        <div key={c}>
          <h3 className="ed-h">{c}</h3>
          <div className="tpl-pick">
            {THEMES.filter((t) => t.category === c).map((t) => (
              <button
                key={t.id}
                className={`tpl-swatch ${t.id === cur.id ? 'on' : ''}`}
                onClick={() => update((d) => ({ ...d, template: t.id }))}
                style={{ background: t.vars.bg, color: t.vars.ink }}
              >
                <span className="sw-dots">
                  <i style={{ background: t.vars.accent }} />
                  <i style={{ background: t.vars.accent2 }} />
                  <i style={{ background: t.vars.bg2 }} />
                </span>
                <b style={{ fontFamily: t.vars.script, color: t.vars.accent }}>{t.name}</b>
                <small>{t.tags.slice(0, 2).join(' · ')}</small>
              </button>
            ))}
          </div>
        </div>
      ))}
      <h3 className="ed-h">Hiệu ứng</h3>
      <div className="grid2">
        <Field label="Mở thiệp">
          <select value={w.effects.opener} onChange={(e) => update((d) => ({ ...d, effects: { ...d.effects, opener: e.target.value } }))}>
            {OPENERS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
                {v === '' ? ` (${OPENERS.find((o) => o[0] === cur.opener)?.[1]})` : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Hiệu ứng rơi">
          <select value={w.effects.fx} onChange={(e) => update((d) => ({ ...d, effects: { ...d.effects, fx: e.target.value } }))}>
            {FXS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
                {v === '' ? ` (${FXS.find((o) => o[0] === cur.fx)?.[1]})` : ''}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <p className="hint">Bấm “↺ Mở lại” ở trên để xem hiệu ứng mở thiệp.</p>
    </>
  );
}

function TabMedia({ w, set }: { w: WeddingData; set: SetFn; update: Upd }) {
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [crop, setCrop] = useState<'cover' | 'cover2' | null>(null);
  const audio = useUploader('audio');
  const input = useRef<HTMLInputElement>(null);
  const isLib = MUSIC_LIBRARY.some((m) => m.src === w.music.src);
  return (
    <>
      <div className="grid2">
        <ImageField label="Ảnh bìa" value={w.cover} onChange={(v) => set('cover', v)} hint="Ảnh dọc đẹp nhất" />
        <ImageField label="Ảnh phụ" value={w.cover2} onChange={(v) => set('cover2', v)} hint="Dùng ở khung thứ hai & lời cảm ơn" />
      </div>
      <div className="media-actions">
        <button type="button" className="ui-btn sm" onClick={() => setLibraryOpen(!libraryOpen)}>Thư viện media</button>
        {w.cover && <button type="button" className="ui-btn sm" onClick={() => setCrop('cover')}>Cắt ảnh bìa</button>}
        {w.cover2 && <button type="button" className="ui-btn sm" onClick={() => setCrop('cover2')}>Cắt ảnh phụ</button>}
      </div>
      {crop && <CropCover key={`${crop}:${w[crop]}`} src={w[crop]} onSave={url => set(crop, url)} onClose={() => setCrop(null)} />}
      {libraryOpen && <MediaLibrary onClose={() => setLibraryOpen(false)} onCover={url => set('cover', url)} onCover2={url => set('cover2', url)} onGallery={url => set('gallery', [...w.gallery, url])} onMusic={(src, title) => set('music', { enabled: true, src, title })} />}
      <GalleryField value={w.gallery} onChange={(v) => set('gallery', v)} />
      <h3 className="ed-h">Nhạc nền</h3>
      <Toggle label="Bật nhạc nền" checked={w.music.enabled} onChange={(v) => set('music', { ...w.music, enabled: v })} hint="Nhạc phát khi khách chạm mở thiệp" />
      <div className="music-list">
        {MUSIC_LIBRARY.map((m) => (
          <label key={m.src} className={`music-item ${w.music.src === m.src ? 'on' : ''}`}>
            <input type="radio" name="music" checked={w.music.src === m.src} onChange={() => set('music', { ...w.music, src: m.src, title: m.title })} />
            <span>{m.title}</span>
            <audio src={m.src} controls preload="none" />
          </label>
        ))}
        {!isLib && w.music.src && (
          <label className="music-item on">
            <input type="radio" checked readOnly />
            <span>{w.music.title || 'Nhạc của bạn'}</span>
            <audio src={w.music.src} controls preload="none" />
          </label>
        )}
      </div>
      <button className="ui-btn sm" onClick={() => input.current?.click()} disabled={audio.busy}>
        {audio.busy ? 'Đang tải nhạc…' : '♫ Tải nhạc của bạn (mp3, m4a)'}
      </button>
      {audio.err && <small className="err">{audio.err}</small>}
      <input
        ref={input}
        type="file"
        accept="audio/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          const [url] = await audio.run(e.target.files);
          if (url) set('music', { enabled: true, src: url, title: f?.name.replace(/\.[^.]+$/, '') || 'Nhạc của bạn' });
          e.target.value = '';
        }}
      />
    </>
  );
}

function TabSections({ w, set }: { w: WeddingData; set: SetFn }) {
  const order = w.order?.length ? w.order : DEFAULT_ORDER;
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    set('order', next);
  };
  return (
    <>
      <p className="muted small">Bật/tắt và sắp xếp thứ tự các mục trên thiệp.</p>
      <div className="sec-list">
        {order.map((k: SectionKey, i) => (
          <div className={`sec-row ${w.sections[k] ? '' : 'off'}`} key={k}>
            <Toggle label={SECTION_LABELS[k]} checked={w.sections[k]} onChange={(v) => set('sections', { ...w.sections, [k]: v })} />
            <div className="le-tools">
              <button onClick={() => move(i, -1)} disabled={i === 0}>
                ↑
              </button>
              <button onClick={() => move(i, 1)} disabled={i === order.length - 1}>
                ↓
              </button>
            </div>
          </div>
        ))}
      </div>
      <h3 className="ed-h">Xác nhận tham dự</h3>
      <Toggle label="Cho khách xác nhận tham dự" checked={w.rsvp.enabled} onChange={(v) => set('rsvp', { ...w.rsvp, enabled: v })} />
      <Text label="Hạn phản hồi" type="date" value={w.rsvp.deadline} onChange={(v) => set('rsvp', { ...w.rsvp, deadline: v })} />
      <Toggle label="Hỏi số người đi cùng" checked={w.rsvp.askCount} onChange={(v) => set('rsvp', { ...w.rsvp, askCount: v })} />
      <Toggle label="Hỏi số điện thoại" checked={w.rsvp.askPhone} onChange={(v) => set('rsvp', { ...w.rsvp, askPhone: v })} />
      <h3 className="ed-h">Sổ lời chúc</h3>
      <Toggle label="Cho khách gửi lời chúc" checked={w.wishes.enabled} onChange={(v) => set('wishes', { ...w.wishes, enabled: v })} />
      <Toggle label="Duyệt trước khi hiện" checked={w.wishes.moderate} onChange={(v) => set('wishes', { ...w.wishes, moderate: v })} hint="Lời chúc mới chỉ hiện sau khi bạn duyệt trong trang quản lý" />
    </>
  );
}

function TabFonts({ w, set }: { w: WeddingData; set: SetFn }) {
  const t = getTheme(w.template);
  const font = useUploader('font');
  const input = useRef<HTMLInputElement>(null);
  const pick = (k: 'display' | 'script' | 'body', label: string, def: string) => (
    <Field label={label}>
      <select value={w.fonts[k]} onChange={(e) => set('fonts', { ...w.fonts, [k]: e.target.value })} style={{ fontFamily: w.fonts[k] || def }}>
        <option value="">Theo mẫu ({def.split(',')[0].replace(/'/g, '')})</option>
        {FONT_CHOICES.map((f) => (
          <option key={f.value} value={f.value} style={{ fontFamily: f.value }}>
            {f.label}
          </option>
        ))}
      </select>
    </Field>
  );
  return (
    <>
      {pick('display', 'Font tiêu đề', t.vars.display)}
      {pick('script', 'Font chữ viết tay (tên, chữ nghiêng)', t.vars.script)}
      {pick('body', 'Font nội dung', t.vars.body)}
      <h3 className="ed-h">Font của bạn</h3>
      <p className="hint">Tải file .ttf / .otf / .woff2 — font sẽ dùng cho tiêu đề. Nhớ chọn font có hỗ trợ tiếng Việt.</p>
      <div className="row">
        <button className="ui-btn sm" onClick={() => input.current?.click()} disabled={font.busy}>
          {font.busy ? 'Đang tải…' : w.fonts.customUrl ? 'Đổi font' : 'Tải font lên'}
        </button>
        {w.fonts.customUrl && (
          <button className="ui-btn sm ghost" onClick={() => set('fonts', { ...w.fonts, customUrl: '', customName: '' })}>
            Bỏ font riêng ({w.fonts.customName})
          </button>
        )}
      </div>
      {font.err && <small className="err">{font.err}</small>}
      <input
        ref={input}
        type="file"
        accept=".ttf,.otf,.woff,.woff2"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          const [url] = await font.run(e.target.files);
          if (url && f) set('fonts', { ...w.fonts, customUrl: url, customName: 'Custom-' + slugify(f.name.replace(/\.[^.]+$/, '')) });
          e.target.value = '';
        }}
      />
      <h3 className="ed-h">Màu nhấn</h3>
      <div className="row">
        <input type="color" value={w.colors.accent || t.vars.accent} onChange={(e) => set('colors', { accent: e.target.value })} />
        <span className="muted small">{w.colors.accent || 'Theo mẫu'}</span>
        {w.colors.accent && (
          <button className="ui-btn sm ghost" onClick={() => set('colors', { accent: '' })}>
            Về màu mẫu
          </button>
        )}
      </div>
    </>
  );
}

function TabShare({ w, set, flush, onRenamed }: { w: WeddingData; set: SetFn; flush: () => Promise<WeddingData>; onRenamed: (s: string) => void }) {
  const [slug, setSlug] = useState(w.slug);
  const [msg, setMsg] = useState('');
  const [cloneSlug, setCloneSlug] = useState('');
  const link = `${location.origin}/t/${w.slug}`;
  return (
    <>
      <Field label="Link thiệp">
        <div className="copy-row">
          <input readOnly value={link} onFocus={(e) => e.target.select()} />
          <button className="ui-btn sm" onClick={() => navigator.clipboard.writeText(link).then(() => setMsg('Đã sao chép link'))}>
            Sao chép
          </button>
        </div>
      </Field>
      <Field label="Đổi đường link" hint="Đổi xong thì link cũ sẽ không mở được nữa.">
        <div className="copy-row">
          <input value={slug} onChange={(e) => setSlug(slugify(e.target.value))} />
          <button
            className="ui-btn sm"
            disabled={slug === w.slug || !slug}
            onClick={async () => {
              try {
                await flush();
                await api.rename(w.slug, slug);
                forgetWeddingDraft(w.slug);
                onRenamed(slug);
              } catch (e) {
                setMsg((e as Error).message);
              }
            }}
          >
            Đổi
          </button>
        </div>
      </Field>
      <Field label="Nhân bản thiệp" hint="Bản sao giữ nội dung và cấu hình, không sao chép phản hồi hay lời chúc.">
        <div className="copy-row"><input value={cloneSlug} onChange={e => setCloneSlug(slugify(e.target.value))} placeholder="duong-link-ban-sao" /><button className="ui-btn sm" disabled={!cloneSlug || cloneSlug === w.slug} onClick={async () => { try { await flush(); await api.clone(w.slug, cloneSlug); onRenamed(cloneSlug); } catch (e) { setMsg((e as Error).message); } }}>Tạo bản sao</button></div>
      </Field>
      {msg && <div className="notice">{msg}</div>}
      <h3 className="ed-h">Khi gửi link qua Zalo / Facebook</h3>
      <Text label="Tiêu đề" value={w.share.title} onChange={(v) => set('share', { ...w.share, title: v })} placeholder={`Thiệp cưới ${w.groom.name} & ${w.bride.name}`} />
      <Text label="Mô tả" value={w.share.description} onChange={(v) => set('share', { ...w.share, description: v })} placeholder="Trân trọng kính mời bạn tới dự lễ cưới của chúng mình 💌" />
      <ImageField label="Ảnh hiện trong khung chat" value={w.share.image} onChange={(v) => set('share', { ...w.share, image: v })} aspect="1.91 / 1" hint="Để trống sẽ dùng ảnh bìa" />
      <div className="og-preview">
        <div className="og-img" style={{ backgroundImage: `url("${w.share.image || w.cover}")` }} />
        <div className="og-text">
          <small>{location.host}</small>
          <b>{w.share.title || `Thiệp cưới ${w.groom.name} & ${w.bride.name}`}</b>
          <span>{w.share.description || 'Trân trọng kính mời bạn tới dự lễ cưới của chúng mình 💌'}</span>
        </div>
      </div>
      <p className="hint">Ảnh xem trước chỉ hiện khi web đã đưa lên mạng (chạy bản build: npm run build && npm start).</p>
    </>
  );
}
