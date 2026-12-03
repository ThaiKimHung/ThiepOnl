import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AdminGate, Header, Toast, useToast } from '../components/Layout';
import { Text, Toggle } from '../components/Fields';
import { useWeddingDraft } from '../lib/useWeddingDraft';
import { lunarText } from '../lib/lunar';
import { isReferenceScene, referenceScenes } from './reference/registry';
import { migrateLedConfig, readLedV2 } from './reference/config';
import LedExportPanel from './LedExportPanel';
import LedStage, { LedCanvas } from './LedStage';
import { SCENES, sceneInfo } from './scenes';
import { FONTS, ledChannel, ledDefaults, RATIOS, ratioValue, readLed, type LedConfig } from './types';
import './led.css';

const PRESETS = ['#f3c969', '#ffd9a0', '#ff8fb8', '#e0a8ff', '#a9c1ff', '#9fe3d6', '#ffffff', '#c94f74'];

export default function LedEditor() {
  return (
    <AdminGate>
      <Inner />
    </AdminGate>
  );
}

function Inner() {
  const { slug = '' } = useParams();
  const { data: w, edit, flush, reload, status: state, error: err } = useWeddingDraft(slug);
  const raw = w?.led || {};
  const [playing, setPlaying] = useState(true);
  const [replay, setReplay] = useState(0);
  const [toast, setToast] = useToast();
  const set = <K extends keyof LedConfig>(k: K, v: LedConfig[K]) => {
    edit((current) => {
      const led={ ...(current.led || {}), [k]:v } as Record<string,unknown>;
      if (led.schemaVersion === 2) {
        const c=readLedV2(current);
        if(k==='scene')c.scene=v as typeof c.scene; if(k==='ratio')c.ratio=v as typeof c.ratio;
        if(k==='showLunar')c.text.lunar=v && current.mainDate ? lunarText(current.mainDate) : '';
        if(k==='name1')c.text.a=String(v); if(k==='name2')c.text.b=String(v); if(k==='title')c.text.title=String(v); if(k==='dateText')c.text.date=String(v); if(k==='message')c.text.message=String(v);
        if(k==='showMonogram')c.monogram.enabled=Boolean(v); if(k==='monogram'){c.monogram.text=String(v);c.monogram.mode=v?'custom':'auto';}
        if(k==='font')c.fonts.names=String(v); if(k==='accent')c.tone=String(v); if(k==='textScale')c.scale=Number(v);
        if(k==='speed'||k==='density'||k==='rain'||k==='wave'||k==='spot')(c.fx as Record<string,number>)[k]=Number(v);
        Object.assign(led,c);
      }
      return { ...current, led };
    });
  };

  useEffect(() => {
    if (state !== 'saved' || !w || typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(ledChannel(slug));
    channel.postMessage({revision:w.revision}); channel.close();
  }, [state, slug, w?.revision]);

  const cfg = useMemo(() => (w ? readLed({ ...w, led: raw }) : null), [w, raw]);

  if (err && !w) return <div className="page-loading">{String(err)}</div>;
  if (!w || !cfg) return <div className="page-loading">Đang tải…</div>;

  const def = ledDefaults(w);
  const v2=readLedV2(w);
  const editV2 = (change:(v:typeof v2)=>void) => edit(current=>{const value=readLedV2(current);change(value);return {...current,led:{...(current.led||{}),...value}};});
  const audio = v2.audio;
  const setAudio = (patch: Partial<typeof audio>) => edit(current => ({...current, led:{...(current.led || {}), audio:{...migrateLedConfig(current.led).audio,...patch}}}));
  const info = sceneInfo(isReferenceScene(cfg.scene) ? 'ho-sao' : cfg.scene);
  const playUrl = `${location.origin}/led/${w.slug}/chieu`;
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setToast('Đã sao chép link');
    } catch {
      window.prompt('Sao chép link:', text);
    }
  };
  const rawStr = (k: string) => (typeof raw[k] === 'string' ? (raw[k] as string) : '');

  return (
    <div className="app">
      <Header
        right={
          <Link className="ui-btn sm" to={`/soan/${w.slug}`}>
            ← Sửa thiệp
          </Link>
        }
      />
      <main className="wrap led-ed">
        <div className="led-ed-form">
          <div>
            <span className="eyebrow">Màn hình LED</span>
            <h2 style={{ margin: '2px 0 0' }}>
              {cfg.name1} &amp; {cfg.name2}
            </h2>
            <p className="hint">Phông nền chuyển động chiếu lên màn LED, TV hoặc máy chiếu tại tiệc. Tự lưu khi chỉnh.</p>
          </div>

          <fieldset className="box">
            <legend>Cảnh nền</legend>
            <div className="led-scenes">
              {referenceScenes.map((s) => <button key={s.id} type="button" className={`led-scene ${cfg.scene === s.id ? 'on' : ''}`} onClick={() => set('scene', s.id)}><div className="led-scene-thumb"><video src={s.preview} muted loop autoPlay playsInline /></div><div className="led-scene-name">{s.name}<small>Mẫu tham chiếu</small></div></button>)}
              {SCENES.map((s) => (
                <button key={s.id} type="button" className={`led-scene ${cfg.scene === s.id ? 'on' : ''}`} onClick={() => set('scene', s.id)} title={s.desc}>
                  <div className="led-scene-thumb" style={{ background: s.base }}>
                    <LedCanvas scene={s.id} accent={cfg.scene === s.id ? cfg.accent : ''} quality={0.45} startAt={4} maxDpr={1.5} />
                  </div>
                  <div className="led-scene-name">
                    {s.name}
                    <small>{s.desc}</small>
                  </div>
                </button>
              ))}
            </div>
          </fieldset>

          {isReferenceScene(cfg.scene) && <fieldset className="box"><legend>Hiệu ứng nền</legend>
            {Object.entries(referenceScenes.find(x => x.id === cfg.scene)!.controls).filter(([key]) => key !== 'speed').map(([key,range]) => {
              const field = key === 'meteors' ? 'rain' : key as 'density'|'rain'|'wave'|'spot';
              return <label className="field" key={key}><span>{({density:'Mật độ', rain:'Mưa sao', wave:'Sóng nước', spot:'Ánh sáng', meteors:'Sao băng'} as Record<string,string>)[key]}</span><input type="range" min={range.min} max={range.max} step={range.step} value={cfg[field]} onChange={e=>set(field,Number(e.target.value))}/><output>{cfg[field]}</output></label>;
            })}
          </fieldset>}
          <LedExportPanel slug={slug} ratio={cfg.ratio} flush={flush} />
          <fieldset className="box">
            <legend>Tỉ lệ màn hình</legend>
            <div className="seg-ui">
              {RATIOS.map((r) => (
                <button key={r.id} type="button" className={cfg.ratio === r.id ? 'on' : ''} onClick={() => set('ratio', r.id)} title={r.hint}>
                  {r.label}
                </button>
              ))}
            </div>
            <small className="hint">
              {RATIOS.find((r) => r.id === cfg.ratio)?.hint}. Cột LED riêng có thể mở link chiếu kèm <code>?ratio=9:16</code>.
            </small>
          </fieldset>

          <fieldset className="box">
            <legend>Nội dung</legend>
            <Text label="Dòng tiêu đề nhỏ" value={cfg.title} onChange={(v) => set('title', v)} placeholder="Để trống = ẩn" />
            <div className="grid2">
              <Text label="Tên thứ nhất" value={rawStr('name1')} onChange={(v) => set('name1', v)} placeholder={def.name1} />
              <Text label="Tên thứ hai" value={rawStr('name2')} onChange={(v) => set('name2', v)} placeholder={def.name2} />
            </div>
            <Text label="Ngày hiển thị" value={rawStr('dateText')} onChange={(v) => set('dateText', v)} placeholder={def.dateText} hint="Để trống = lấy từ thiệp" />
            <Toggle label="Hiện ngày âm lịch" checked={cfg.showLunar} onChange={(v) => set('showLunar', v)} />
            <Text label="Lời nhắn" value={cfg.message} onChange={(v) => set('message', v)} placeholder="Để trống = ẩn" />
            <Toggle label="Hiện monogram (chữ cái đầu)" checked={cfg.showMonogram} onChange={(v) => set('showMonogram', v)} />
            {cfg.showMonogram && (
              <Text
                label="Chữ monogram"
                value={rawStr('monogram')}
                onChange={(v) => set('monogram', v)}
                placeholder={`${cfg.name1.trim().split(/\s+/).pop()?.charAt(0) || ''}${cfg.name2.trim().split(/\s+/).pop()?.charAt(0) || ''}`}
                hint="2 chữ cái, để trống = tự lấy"
              />
            )}
          </fieldset>

          <fieldset className="box"><legend>Chữ nâng cao</legend>
            <Text label="Ký hiệu giữa hai tên" value={v2.text.amp} onChange={v=>editV2(c=>{c.text.amp=v})}/>
            <Text label="Ngày âm lịch" value={v2.text.lunar} onChange={v=>editV2(c=>{c.text.lunar=v})}/>
            <Text label="Gia đình chú rể (phân cách bằng /)" value={v2.family.groom.join(' / ')} onChange={v=>editV2(c=>{c.family.groom=v.split('/').map(x=>x.trim()).filter(Boolean)})}/>
            <Text label="Gia đình cô dâu (phân cách bằng /)" value={v2.family.bride.join(' / ')} onChange={v=>editV2(c=>{c.family.bride=v.split('/').map(x=>x.trim()).filter(Boolean)})}/>
            <label className="field">Cách hiện chữ<select value={v2.mode} onChange={e=>editV2(c=>{c.mode=e.target.value as typeof c.mode})}><option value="all">Cùng lúc</option><option value="cycle">Luân phiên</option></select></label>
            {(['title','date','message'] as const).map(key=><label className="field" key={key}>Font {({title:'tiêu đề',date:'ngày',message:'lời nhắn'} as const)[key]}<select value={v2.fonts[key]} onChange={e=>editV2(c=>{c.fonts[key]=e.target.value})}><option value="serif">Serif</option>{FONTS.map(f=><option key={f.id} value={f.id}>{f.label}</option>)}</select></label>)}
            {(['x','y'] as const).map(key=><label className="field" key={key}>Vị trí {key.toUpperCase()} (%)<input type="range" min="-30" max="30" step="1" value={v2.offset[key]} onChange={e=>editV2(c=>{c.offset[key]=Number(e.target.value)})}/><output>{v2.offset[key]}</output></label>)}
          </fieldset>
          <fieldset className="box"><legend>Nhạc LED</legend>
            <Toggle label="Bật nhạc" checked={audio.enabled} onChange={v=>setAudio({enabled:v})} />
            <label className="field"><span>Nguồn nhạc</span><select value={audio.source} onChange={e=>setAudio({source:e.target.value as typeof audio.source})}><option value="none">Không dùng</option><option value="wedding">Nhạc thiệp</option><option value="asset">Nhạc thư viện</option><option value="upload">Nhạc tải lên</option><option value="synth">Nhạc tổng hợp</option></select></label>
            <Text label="Đường dẫn nhạc" value={audio.src} onChange={v=>setAudio({src:v})} />
            <label className="field"><span>Âm lượng</span><input type="range" min="0" max="1" step="0.05" value={audio.volume} onChange={e=>setAudio({volume:Number(e.target.value)})}/></label>
          </fieldset>
          <fieldset className="box">
            <legend>Kiểu chữ & màu</legend>
            <div className="field">
              <span>Font tên</span>
              <div className="seg-ui">
                {FONTS.map((f) => (
                  <button key={f.id} type="button" className={cfg.font === f.id ? 'on' : ''} style={{ fontFamily: f.family, fontSize: 17 }} onClick={() => set('font', f.id)}>
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <span>Cỡ chữ</span>
              <div className="led-range">
                <input type="range" min={0.6} max={1.5} step={0.05} value={cfg.textScale} onChange={(e) => set('textScale', Number(e.target.value))} />
                <output>{Math.round(cfg.textScale * 100)}%</output>
              </div>
            </div>
            <div className="field">
              <span>Màu nhấn</span>
              <div className="led-color-row">
                <button
                  type="button"
                  className={`led-swatch ${cfg.accent ? '' : 'on'}`}
                  style={{ background: info.accent }}
                  title="Theo cảnh"
                  onClick={() => set('accent', '')}
                />
                {PRESETS.map((c) => (
                  <button key={c} type="button" className={`led-swatch ${cfg.accent === c ? 'on' : ''}`} style={{ background: c }} onClick={() => set('accent', c)} />
                ))}
                <input type="color" value={cfg.accent || info.accent} onChange={(e) => set('accent', e.target.value)} title="Chọn màu khác" />
              </div>
              <small className="hint">Ô đầu tiên = màu mặc định của cảnh.</small>
            </div>
            <div className="field">
              <span>Tốc độ hiệu ứng</span>
              <div className="led-range">
                <input type="range" min={isReferenceScene(cfg.scene) ? referenceScenes.find(x=>x.id===cfg.scene)!.controls.speed.min : 0.5} max={isReferenceScene(cfg.scene) ? 3 : 2} step={0.1} value={cfg.speed} onChange={(e) => set('speed', Number(e.target.value))} />
                <output>{cfg.speed.toFixed(1)}×</output>
              </div>
            </div>
          </fieldset>

          <fieldset className="box">
            <legend>Gửi nhà hàng / kỹ thuật</legend>
            <div className="copy-row">
              <input readOnly value={playUrl} onFocus={(e) => e.target.select()} />
              <button type="button" className="ui-btn sm" onClick={() => copy(playUrl)}>
                Sao chép
              </button>
            </div>
            <div className="copy-row">
              <input readOnly value={`${playUrl}?ratio=9:16`} onFocus={(e) => e.target.select()} />
              <button type="button" className="ui-btn sm" onClick={() => copy(`${playUrl}?ratio=9:16`)}>
                Sao chép
              </button>
            </div>
            <small className="hint">
              Link thứ hai dành cho cột LED dọc riêng. Trên máy chiếu: mở link → bấm "Toàn màn hình" (hoặc phím F). Nên dùng Chrome/Edge, tắt chế độ tiết kiệm pin.
            </small>
          </fieldset>
        </div>

        <div className="led-preview">
          <div className="led-preview-box" style={{ aspectRatio: String(ratioValue(cfg.ratio)), width: `min(100%, calc((100vh - 170px) * ${ratioValue(cfg.ratio)}))` }}>
            <LedStage config={cfg} w={w} playing={playing} replay={replay} />
          </div>
          <div className="led-preview-bar">
            <div className="row">
              <button type="button" className="ui-btn sm" onClick={() => setPlaying((p) => !p)}>
                {playing ? '❚❚ Tạm dừng' : '▶ Chạy'}
              </button>
              <button
                type="button"
                className="ui-btn sm"
                onClick={() => {
                  setPlaying(true);
                  setReplay((n) => n + 1);
                }}
              >
                ↺ Phát lại mở màn
              </button>
              <span className="led-save-state">
                {state === 'saved' ? '✓ Đã lưu' : state === 'saving' ? 'Đang lưu…' : state === 'dirty' ? 'Chưa lưu…' : 'Lỗi lưu — '}
                {(state === 'error' || state === 'conflict') && (<>
                  <button type="button" className="ui-btn ghost sm" onClick={() => void flush().catch(() => {})}>
                    Thử lại
                  </button><button type="button" className="ui-btn ghost sm" onClick={() => { if (window.confirm("Tải lại sẽ bỏ thay đổi chưa lưu. Tiếp tục?")) void reload(); }}>Tải lại</button></>
                )}
              </span>
            </div>
            <div className="row">
              <button type="button" className="ui-btn sm" onClick={() => copy(playUrl)}>
                Sao chép link
              </button>
              <a
                className="ui-btn primary sm"
                href={`/led/${w.slug}/chieu`}
                target="_blank"
                rel="noreferrer"
                onClick={() => {
                  void flush().catch(() => {});
                }}
              >
                Mở trang chiếu ↗
              </a>
            </div>
          </div>
        </div>
      </main>
      <Toast msg={toast} />
    </div>
  );
}
