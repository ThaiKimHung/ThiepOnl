import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Card } from '../card/Card';
import { Device, DEVICES, type DeviceKind } from '../components/Device';
import { Logo } from '../components/Layout';
import { CreateDialog } from '../components/CreateDialog';
import { demoWedding } from '../lib/defaults';
import { getTheme, THEMES } from '../themes';
import { getReferenceTemplate, REFERENCE_TEMPLATES, templateKey } from '../templates/registry';
import { referenceDemo } from '../templates/demo';
import { useReferenceTemplate } from '../templates/store';
import { ReferenceShell, referenceShellNames } from '../templates/shared/ReferenceShell';

export default function TemplatePreview() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const location = useLocation();
  if (location.pathname.startsWith('/mau/invio/')) return <ReferencePreview id={id} />;
  return <LegacyPreview id={id} nav={nav} />;
}

function LegacyPreview({ id, nav }: { id: string; nav: ReturnType<typeof useNavigate> }) {
  const t = getTheme(id);
  const idx = THEMES.indexOf(t);
  const [device, setDevice] = useState<DeviceKind>('phone');
  const [replay, setReplay] = useState(0);
  const [create, setCreate] = useState(false);
  const data = useMemo(() => demoWedding(t.id), [t.id]);
  const go = (d: number) => nav(`/mau/${THEMES[(idx + d + THEMES.length) % THEMES.length].id}`);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select,dialog')) return;
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  return (
    <div className="tp">
      <aside className="tp-side">
        <Logo />
        <Link to="/mau" className="back">
          ← Tất cả mẫu
        </Link>
        <div className="tp-info">
          <span className="eyebrow">
            Mẫu {idx + 1} / {THEMES.length} · {t.category}
          </span>
          <h1>{t.name}</h1>
          <p>{t.desc}</p>
          <div className="tags">
            {t.tags.map((x) => (
              <span key={x}>{x}</span>
            ))}
            {t.dark && <span>Nền tối</span>}
          </div>
        </div>
        <div className="seg-ui">
          {(Object.keys(DEVICES) as DeviceKind[]).map((k) => (
            <button key={k} className={device === k ? 'on' : ''} onClick={() => setDevice(k)}>
              {DEVICES[k].label}
            </button>
          ))}
        </div>
        <div className="tp-actions">
          <button className="ui-btn primary big" onClick={() => setCreate(true)}>
            Dùng mẫu này
          </button>
          <button className="ui-btn" onClick={() => setReplay((r) => r + 1)}>
            ↺ Xem lại hiệu ứng mở thiệp
          </button>
        </div>
        <div className="tp-nav">
          <button className="ui-btn" onClick={() => go(-1)}>
            ← Mẫu trước
          </button>
          <button className="ui-btn" onClick={() => go(1)}>
            Mẫu sau →
          </button>
        </div>
        <p className="hint">Mẹo: dùng phím ← → để lướt nhanh các mẫu.</p>
      </aside>
      <main className="tp-stage">
        <Device kind={device} key={device + t.id}>
          <Card data={data} mode="preview" replay={replay} />
        </Device>
        <div className="tp-dim">
          {DEVICES[device].label} · {DEVICES[device].w} × {DEVICES[device].h}
        </div>
      </main>
      <CreateDialog open={create} template={t.id} onClose={() => setCreate(false)} />
    </div>
  );
}

function ReferencePreview({ id }: { id: string }) {
  const nav = useNavigate();
  const t = getReferenceTemplate(id);
  const state = useReferenceTemplate(t?.id || '');
  const demo = useMemo(() => (t && state === 'ready' ? referenceDemo(t.id) : null), [t?.id, state]);
  const [device, setDevice] = useState<DeviceKind>('phone');
  const [create, setCreate] = useState(false);
  const [replay, setReplay] = useState(0);
  const [rotated, setRotated] = useState(false);
  const fullscreen = new URLSearchParams(useLocation().search).has('fullscreen');
  const idx = REFERENCE_TEMPLATES.findIndex(x => x.id === id);
  const go = (step: number) => nav(`/mau/invio/${REFERENCE_TEMPLATES[(idx + step + REFERENCE_TEMPLATES.length) % REFERENCE_TEMPLATES.length].id}`);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest('input,textarea,select,dialog')) return; if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [id]);
  if (!t) return <div className="page-loading">Không tìm thấy mẫu. <Link to="/mau">Về thư viện</Link></div>;
  const waiting = state === 'error' ? <div className="page-loading">Không tải được mẫu, tải lại trang nhé.</div> : <div className="page-loading heart-loading">♥</div>;
  if (fullscreen) { if (!demo) return waiting; return <ReferenceShell id={t.id} w={demo} names={referenceShellNames(t.id)}><Card data={demo} mode="preview" autoplay guest={{ name: 'Anh Minh', side: '' }} /></ReferenceShell>; }
  return <div className="tp"><aside className="tp-side"><Logo /><Link to="/mau" className="back">← Tất cả mẫu</Link><div className="tp-info"><span className="eyebrow">Mẫu {idx + 1} / {REFERENCE_TEMPLATES.length} · {t.categoryLabel}</span><h1>{t.name}</h1><p>{t.description}</p><p className="hint">Bản dựng đang được hoàn thiện và chưa được đối chiếu với baseline độc lập.</p></div>
    <div className="seg-ui">{(Object.keys(DEVICES) as DeviceKind[]).map(k => <button key={k} className={device === k ? 'on' : ''} onClick={() => setDevice(k)}>{DEVICES[k].label}</button>)}</div>
    {(device === 'phone' || device === 'tablet') && <button className="ui-btn" onClick={() => setRotated(!rotated)}>↻ Xoay thiết bị</button>}
    <div className="tp-actions"><button className="ui-btn primary big" onClick={() => setCreate(true)}>Dùng mẫu này</button><button className="ui-btn" onClick={() => setReplay(r => r + 1)}>↺ Xem lại hiệu ứng mở thiệp</button><a className="ui-btn" href={`/mau/invio/${t.id}?fullscreen=1`} target="_blank" rel="noreferrer">Xem toàn màn hình ↗</a></div><div className="tp-nav"><button className="ui-btn" onClick={() => go(-1)}>← Mẫu trước</button><button className="ui-btn" onClick={() => go(1)}>Mẫu sau →</button></div></aside>
    <main className="tp-stage"><Device kind={device} rotated={rotated && (device === 'phone' || device === 'tablet')}>{demo ? <Card data={demo} mode="preview" guest={{ name: 'Anh Minh', side: '' }} replay={replay} skipOpener={replay === 0} /> : waiting}</Device></main><CreateDialog open={create} template={templateKey(t.id)} onClose={() => setCreate(false)} /></div>;
}
