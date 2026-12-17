// Trang "Trình chiếu ảnh cưới" — route /trinh-chieu/:slug
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AdminGate, Logo, Toast, useToast } from '../components/Layout';
import { api } from '../lib/api';
import { uid } from '../lib/defaults';
import { useWeddingDraft } from '../lib/useWeddingDraft';
import { ExportPanel } from './components/ExportPanel';
import { migrateSlideshow, mergeLegacyConfig, toLegacyConfig, setSceneLayout, type SlideshowConfigV2, type SlideSceneV2 } from './schema';
import { History } from './history';
import { LAYOUT_CATALOG, EFFECT_PACK_CATALOG, BACKGROUND_CATALOG, TRANSITION_CATALOG, PRESET_CATALOG, FONT_CATALOG, MUSIC_CATALOG } from './catalog.generated';
import { compressImage } from '../lib/image';
import { MUSIC_LIBRARY } from '../lib/music';
import { listAssets } from '../assets/registry';
import { SYNTH_SONGS } from './synth';
import type { WeddingData } from '../lib/types';
import {
  LAYOUTS,
  MOTIONS,
  OVERLAYS,
  PRESETS,
  TRANSITIONS,
  aspectRatio,
  buildScenes,
  dateLine,
  layoutMeta,
  namesLine,
  outputSize,
  presetOf,
  readSS,
  resolveSrc,
  weddingPhotos,
  type Aspect,
  type LayoutId,
  type PresetId,
  type Resolution,
  type Scene,
  type SlideshowConfig,
} from './types';
import { ensureFonts, loadImages, renderScene, sceneIndexAt, timeline, totalDuration } from './engine';
import { Player } from './player';
import './slideshow.css';

export default function SlideshowEditor() {
  return (
    <AdminGate>
      <Inner />
    </AdminGate>
  );
}

type Tab = 'mau' | 'canh' | 'nhac' | 'xuat';
type Status = 'loading' | 'saved' | 'dirty' | 'saving' | 'error' | 'conflict';

const fmt = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function Inner() {
  const { slug = '' } = useParams();
  const draft = useWeddingDraft(slug);
  const w = draft.data;
  const [cfg, setCfg] = useState<SlideshowConfig | null>(null);
  const [fontError,setFontError] = useState('');
  const err = fontError || draft.error?.message || '';
  const [fontsReady, setFontsReady] = useState(false);
  const [images, setImages] = useState<Map<string, HTMLImageElement>>(() => new Map());
  const status = draft.status as Status;
  const [tab, setTab] = useState<Tab>('canh');
  const [sel, setSel] = useState<string>('');
  const [toast, setToast] = useToast();
  const [exporting, setExporting] = useState(false);

  const cfgRef = useRef<SlideshowConfig | null>(null);
  const graphRef = useRef<SlideshowConfigV2 | null>(null);
  const historyRef = useRef<History<SlideshowConfigV2> | null>(null);
  const [player, setPlayer] = useState<Player | null>(null);

  // Player tạo trong effect để StrictMode (mount 2 lần) không dùng nhầm bản đã huỷ
  useEffect(() => {
    const p = new Player();
    setPlayer(p);
    return () => p.destroy();
  }, []);

  useEffect(() => {
    if (!draft.data) return;
    const raw = draft.data.slideshow as Record<string, unknown> | undefined;
    const c = raw?.schemaVersion === 2 ? toLegacyConfig(migrateSlideshow(raw)) : readSS(draft.data);
    graphRef.current = raw?.schemaVersion === 2 ? migrateSlideshow(raw) : migrateSlideshow(c);
    historyRef.current = new History(graphRef.current);
    if (!raw || !Array.isArray(raw.scenes) || !raw.scenes.length) draft.edit({slideshow:graphRef.current as unknown as Record<string,unknown>});
    cfgRef.current = c;
    setCfg(c);
    setSel(c.scenes[0]?.id || '');
  }, [slug, !!draft.data]);

  useEffect(() => { let off = false; ensureFonts().then(() => !off && setFontsReady(true)).catch(error=>{if(!off){setFontError(error.message);}}); return () => { off = true; }; }, []);

  const update = useCallback((fn: (c: SlideshowConfig) => SlideshowConfig) => {
    const prev = cfgRef.current;
    if (!prev) return;
    const next = fn(prev);
    cfgRef.current = next;
    setCfg(next);
    const graph = mergeLegacyConfig(graphRef.current || migrateSlideshow(prev), next);
    graphRef.current = graph;
    historyRef.current?.push(graph);
    draft.edit({ slideshow: graph as unknown as Record<string, unknown> });
  }, [draft.edit]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (status === 'dirty' || status === 'saving' || exporting) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [status, exporting]);

  // Ảnh: nạp mọi ảnh trong cảnh + kho ảnh
  const pool = useMemo(() => {
    if (!w || !cfg) return [] as string[];
    const real = [...new Set([...weddingPhotos(w), ...cfg.uploads, ...cfg.scenes.flatMap((s) => s.photos)])].filter(Boolean);
    const hasReal = real.some((s) => !s.startsWith('ph:'));
    return hasReal ? real : [...new Set([...real, ...Array.from({ length: 9 }, (_, i) => `ph:${i}`)])];
  }, [w, cfg]);
  const poolKey = pool.join('|');
  useEffect(() => {
    let off = false;
    const missing = pool.filter((s) => !images.has(s));
    if (!missing.length) return;
    loadImages(missing).then((m) => {
      if (off || !m.size) return;
      setImages((prev) => {
        const next = new Map(prev);
        m.forEach((v, k) => next.set(k, v));
        return next;
      });
    });
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poolKey]);

  useEffect(() => {
    if (cfg && w && player) player.setData(cfg, images, w, graphRef.current);
  }, [cfg, images, w, player, fontsReady]);

  if (fontError || (err && !w))
    return (
      <div className="page-loading">
        {err} · <Link to="/">Về trang chủ</Link>
      </div>
    );
  if (!w || !cfg || !fontsReady || !player) return <div className="page-loading">Đang tải trình chiếu…</div>;

  const selIdx = Math.max(0, cfg.scenes.findIndex((s) => s.id === sel));
  const scene = cfg.scenes[selIdx];
  const goScene = (i: number) => {
    const s = cfg.scenes[i];
    if (!s) return;
    setSel(s.id);
    const tl = timeline(cfg);
    player.seek(tl[i].start + tl[i].tr + 10);
  };

  return (
    <div className="ss-app">
      <header className="ss-top">
        <Logo />
        <div className="ss-title">
          <b>Trình chiếu · {namesLine(w)}</b>
          <span title={draft.error?.message} className={`ss-save ${status}`}>{status === 'saved' ? '✓ Đã lưu' : status === 'saving' ? 'Đang lưu…' : status === 'conflict' ? 'Xung đột lưu' : status === 'error' ? 'Lưu lỗi' : 'Chưa lưu'}</span>
        </div>
        <div className="ss-top-right">
          <Link className="ui-btn sm ghost" to={`/soan/${slug}`}>
            ← Soạn thiệp
          </Link>
          <button className="ui-btn sm primary" onClick={() => setTab('xuat')}>
            Xuất video
          </button>
        </div>
      </header>

      <div className="ss-main">
        <section className="ss-left">
          <Stage player={player} cfg={cfg} onVolume={volume=>update(c=>({...c,music:{...c.music,volume}}))} onPrev={() => goScene(sceneIndexAt(cfg, player.t) - 1)} onNext={() => goScene(sceneIndexAt(cfg, player.t) + 1)} disabled={exporting} scene={graphRef.current?.scenes.find(s=>s.id===scene?.id)} onSceneChange={next=>{const graph=graphRef.current;if(!graph)return;const updated={...graph,scenes:graph.scenes.map(s=>s.id===next.id?next:s)};graphRef.current=updated;historyRef.current?.push(updated);const projected=toLegacyConfig(updated);cfgRef.current=projected;setCfg(projected);draft.edit({slideshow:updated as unknown as Record<string,unknown>});}} />
          <Timeline
            cfg={cfg}
            w={w}
            images={images}
            player={player}
            sel={scene?.id || ''}
            onSelect={(i) => goScene(i)}
            update={update}
            pool={pool}
            onAdded={(id) => setSel(id)}
          />
        </section>

        <aside className="ss-side">
          <div className="row ss-history"><button className="ui-btn sm" onClick={()=>{const graph=historyRef.current?.undo();if(!graph)return;graphRef.current=graph;const projected=toLegacyConfig(graph);cfgRef.current=projected;setCfg(projected);draft.edit({slideshow:graph as unknown as Record<string,unknown>});}}>Hoàn tác</button><button className="ui-btn sm" onClick={()=>{const graph=historyRef.current?.redo();if(!graph)return;graphRef.current=graph;const projected=toLegacyConfig(graph);cfgRef.current=projected;setCfg(projected);draft.edit({slideshow:graph as unknown as Record<string,unknown>});}}>Làm lại</button></div>
          <div className="seg-ui ss-tabs">
            {(
              [
                ['mau', 'Mẫu'],
                ['canh', 'Cảnh'],
                ['nhac', 'Nhạc'],
                ['xuat', 'Xuất'],
              ] as [Tab, string][]
            ).map(([k, l]) => (
              <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                {l}
              </button>
            ))}
          </div>
          <div className="ss-side-body">
            {tab === 'mau' && <PresetTab cfg={cfg} w={w} update={update} onApplied={(id) => setSel(id)} player={player} />}
            {tab === 'canh' &&
              (scene ? (
                <><SceneTab key={scene.id} scene={scene} index={selIdx} cfg={cfg} w={w} pool={pool} update={update} player={player} setToast={setToast} /><AdvancedScene scene={graphRef.current?.scenes.find(s=>s.id===scene.id)} onChange={next=>{const graph=graphRef.current;if(!graph)return;const updated={...graph,scenes:graph.scenes.map(s=>s.id===next.id?next:s)};graphRef.current=updated;historyRef.current?.push(updated);const projected=toLegacyConfig(updated);cfgRef.current=projected;setCfg(projected);draft.edit({slideshow:updated as unknown as Record<string,unknown>});}} /></>
              ) : (
                <p className="muted">Chưa có cảnh. Bấm “+ Thêm cảnh” ở dưới.</p>
              ))}
            {tab === 'canh' && graphRef.current && <GraphSettings graph={graphRef.current} onChange={updated=>{graphRef.current=updated;historyRef.current?.push(updated);const projected=toLegacyConfig(updated);cfgRef.current=projected;setCfg(projected);draft.edit({slideshow:updated as unknown as Record<string,unknown>});}} />}
            {tab === 'nhac' && <MusicTab cfg={cfg} w={w} update={update} setToast={setToast} />}
            {/* luôn giữ tab Xuất để chuyển tab không huỷ việc xuất đang chạy */}
            <div hidden={tab !== 'xuat'}>
              <div className="ss-stack"><label className="field">Độ phân giải<select value={cfg.resolution} onChange={e => update(c => ({...c, resolution:e.target.value as Resolution}))}>{RES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}</select></label><label className="field">Tỉ lệ khung hình<select value={cfg.aspect} onChange={e => update(c => ({...c, aspect:e.target.value as Aspect}))}>{ASPECTS.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label><ExportPanel slug={slug} kind="slideshow" resolution={cfg.resolution} aspect={cfg.aspect} baseRevision={w.revision} flush={draft.flush} /></div>
            </div>
          </div>
        </aside>
      </div>
      <Toast msg={toast} />
    </div>
  );
}

/* ================= Khung xem trước ================= */
function Stage({ player, cfg, onPrev, onNext, disabled, scene, onSceneChange, onVolume }: { player: Player; cfg: SlideshowConfig; onVolume:(volume:number)=>void; onPrev: () => void; onNext: () => void; disabled: boolean; scene?:SlideSceneV2; onSceneChange:(scene:SlideSceneV2)=>void }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{id:string;x:number;y:number;left:number;top:number}|null>(null);
  const suppressClick = useRef(false);
  const [fs, setFs] = useState(false);
  const [muted, setMuted] = useState(player.muted);
  const [volume, setVolume] = useState(cfg.music.volume ?? 1);
  useEffect(()=>setVolume(cfg.music.volume ?? 1),[cfg.music.volume]);
  const snap = useSyncExternalStore(player.subscribe, player.getSnap);
  const total = totalDuration(cfg);
  const ar = aspectRatio(cfg.aspect);

  useEffect(() => {
    player.setCanvas(canvas.current);
    return () => player.setCanvas(null);
  }, [player]);

  // canvas vừa khung theo tỉ lệ, độ nét theo devicePixelRatio
  useEffect(() => {
    const el = box.current;
    const c = canvas.current;
    if (!el || !c) return;
    const fit = () => {
      const pad = document.fullscreenElement === el ? 0 : 16;
      const bw = el.clientWidth - pad * 2;
      const bh = el.clientHeight - pad * 2;
      if (bw <= 0 || bh <= 0) return;
      let cw = bw;
      let ch = cw / ar;
      if (ch > bh) {
        ch = bh;
        cw = ch * ar;
      }
      c.style.width = `${Math.floor(cw)}px`;
      c.style.height = `${Math.floor(ch)}px`;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const k = Math.min(dpr, 1920 / Math.max(cw, ch));
      const pw = Math.round(cw * k);
      const ph = Math.round(ch * k);
      if (c.width !== pw || c.height !== ph) {
        c.width = pw;
        c.height = ph;
      }
      player.invalidate();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ar, player]);

  // toàn màn hình → lặp lại liên tục
  useEffect(() => {
    const on = () => {
      const f = document.fullscreenElement === box.current;
      setFs(f);
      player.loop = f;
      if (f) player.play();
    };
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, [player]);

  // phím tắt
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const tag = t?.tagName;
      if (tag === 'TEXTAREA' || tag === 'SELECT' || t?.isContentEditable) return;
      if (tag === 'INPUT' && (t as HTMLInputElement).type !== 'range') return;
      if (disabled) return;
      if (e.code === 'Space') {
        e.preventDefault();
        player.toggle();
      } else if (e.key === 'ArrowLeft' && tag !== 'INPUT') {
        e.preventDefault();
        onPrev();
      } else if (e.key === 'ArrowRight' && tag !== 'INPUT') {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [player, onPrev, onNext, disabled]);

  const goFs = () => {
    const el = box.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else el.requestFullscreen?.().catch(() => undefined);
  };

  return (
    <div className="ss-stage-wrap">
      <div className={`ss-stage${fs ? ' fs' : ''}`} ref={box} onDoubleClick={goFs}>
        <canvas ref={canvas} onPointerDown={e=>{if(fs||disabled||!scene)return;const r=e.currentTarget.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;const layer=[...scene.textLayers].reverse().find(l=>x>=l.x&&x<=l.x+l.width&&y>=l.y&&y<=l.y+l.height);if(layer){player.pause();drag.current={id:layer.id,x,y,left:layer.x,top:layer.y};e.currentTarget.setPointerCapture(e.pointerId);}}} onPointerUp={e=>{const d=drag.current;if(!d||!scene)return;const r=e.currentTarget.getBoundingClientRect(),dx=(e.clientX-r.left)/r.width-d.x,dy=(e.clientY-r.top)/r.height-d.y;drag.current=null;if(Math.abs(dx)+Math.abs(dy)>.005){suppressClick.current=true;onSceneChange({...scene,textLayers:scene.textLayers.map(l=>l.id===d.id?{...l,x:Math.max(0,Math.min(1-l.width,d.left+dx)),y:Math.max(0,Math.min(1-l.height,d.top+dy))}:l)});}}} onPointerCancel={()=>{drag.current=null}} onClick={() => {if(suppressClick.current){suppressClick.current=false;return;}if(!fs&&!disabled)player.toggle();}} />{snap.error && <p className="err" role="alert">{snap.error}</p>}
        {fs && <div className="ss-fs-hint">Đang trình chiếu lặp lại · nhấn Esc để thoát</div>}
      </div>
      <div className="ss-transport">
        <button className="ss-play" onClick={() => player.toggle()} disabled={disabled} aria-label={snap.playing ? 'Dừng' : 'Phát'}>
          {snap.playing ? (
            <svg viewBox="0 0 24 24" width="18" height="18">
              <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
              <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="18" height="18">
              <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor" />
            </svg>
          )}
        </button>
        <span className="ss-time">{fmt(snap.t)}</span>
        <input
          className="ss-scrub"
          type="range"
          min={0}
          max={Math.max(1, total)}
          step={10}
          value={Math.min(snap.t, total)}
          disabled={disabled}
          onChange={(e) => player.seek(Number(e.target.value))}
          style={{ ['--pct' as string]: `${(Math.min(snap.t, total) / Math.max(1, total)) * 100}%` }}
        />
        <span className="ss-time">{fmt(total)}</span>
        <button
          className="icon-btn"
          title={muted ? 'Bật tiếng' : 'Tắt tiếng'}
          onClick={() => {
            player.setMuted(!muted);
            setMuted(!muted);
          }}
        >
          {muted ? '🔇' : '🔊'}
        </button>
        <input aria-label="Âm lượng" type="range" min="0" max="1" step="0.05" value={volume} onChange={e=>{const v=Number(e.target.value);setVolume(v);player.setVolume(v);onVolume(v);}} />
        <button className="ui-btn sm" onClick={goFs} disabled={disabled} title="Chiếu trực tiếp tại tiệc, tự lặp lại">
          ⛶ Trình chiếu toàn màn hình
        </button>
      </div>
      <div className="ss-keys muted small">Space: phát/dừng · ←/→: chuyển cảnh · nhấp đúp khung hình: toàn màn hình</div>
    </div>
  );
}

/* ================= Timeline ================= */
function Thumb({ cfg, index, images, w }: { cfg: SlideshowConfig; index: number; images: Map<string, HTMLImageElement>; w: WeddingData }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = cfg.scenes[index];
  const ar = aspectRatio(cfg.aspect);
  const overlaysKey = cfg.overlays.join(',');
  useEffect(() => {
    const c = ref.current;
    if (!c || !scene) return;
    const h = 92;
    const wpx = Math.round(h * ar);
    c.width = wpx * 2;
    c.height = h * 2;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    // dùng cfg rút gọn chỉ có cảnh này (thumbnail không phụ thuộc cảnh khác)
    const one: SlideshowConfig = { ...cfg, scenes: [scene] };
    renderScene(ctx, one, 0, Math.min(scene.duration * 1000 - 200, 2800), images, w);
    // w đổi theo từng phím gõ nhưng hình vẽ của cảnh không dùng tới: không vẽ lại mọi ảnh thu nhỏ vì nó.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, cfg.bg, cfg.accent, cfg.preset, overlaysKey, ar, images]);
  return <canvas ref={ref} className="ss-thumb" style={{ aspectRatio: String(ar) }} />;
}

function Timeline({
  cfg,
  w,
  images,
  player,
  sel,
  onSelect,
  update,
  pool,
  onAdded,
}: {
  cfg: SlideshowConfig;
  w: WeddingData;
  images: Map<string, HTMLImageElement>;
  player: Player;
  sel: string;
  onSelect: (i: number) => void;
  update: (fn: (c: SlideshowConfig) => SlideshowConfig) => void;
  pool: string[];
  onAdded: (id: string) => void;
}) {
  const snap = useSyncExternalStore(player.subscribe, player.getSnap);
  const cur = sceneIndexAt(cfg, snap.t);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const P = presetOf(cfg.preset);
  const row = useRef<HTMLDivElement>(null);

  // đưa thẻ đang chọn vào tầm nhìn
  useEffect(() => {
    const el = row.current?.querySelector<HTMLElement>(`[data-id="${sel}"]`);
    if (!el || !row.current) return;
    const r = row.current.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    if (b.left < r.left || b.right > r.right) row.current.scrollBy({ left: b.left - r.left - r.width / 2 + b.width / 2, behavior: 'smooth' });
  }, [sel]);

  const move = (from: number, to: number) => {
    if (from === to) return;
    update((c) => {
      const s = [...c.scenes];
      const [it] = s.splice(from, 1);
      s.splice(to > from ? to - 1 : to, 0, it);
      return { ...c, scenes: s };
    });
  };

  const add = () => {
    const used = new Set(cfg.scenes.flatMap((s) => s.photos));
    const photo = pool.find((p) => !used.has(p)) || pool[0] || 'ph:0';
    const idx = cfg.scenes.findIndex((s) => s.id === sel);
    const at = idx < 0 ? cfg.scenes.length : idx + 1;
    const s: Scene = {
      id: uid(),
      layout: 'full',
      photos: [photo],
      text: {},
      duration: 4.5,
      transition: P.transitions[at % P.transitions.length],
      motion: 'auto',
    };
    update((c) => {
      const list = [...c.scenes];
      list.splice(at, 0, s);
      return { ...c, scenes: list };
    });
    onAdded(s.id);
  };

  const dup = (i: number) => {
    const s = { ...cfg.scenes[i], id: uid(), photos: [...cfg.scenes[i].photos], text: { ...cfg.scenes[i].text } };
    update((c) => {
      const list = [...c.scenes];
      list.splice(i + 1, 0, s);
      return { ...c, scenes: list };
    });
    onAdded(s.id);
  };
  const del = (i: number) => {
    const next = cfg.scenes[i + 1] || cfg.scenes[i - 1];
    update((c) => ({ ...c, scenes: c.scenes.filter((_, k) => k !== i) }));
    if (next) onAdded(next.id);
  };

  const tl = timeline(cfg);
  return (
    <div className="ss-timeline">
      <div className="ss-tl-head">
        <b>Các cảnh</b>
        <span className="muted small">
          {cfg.scenes.length} cảnh · {fmt(totalDuration(cfg))} · kéo thả để đổi thứ tự
        </span>
      </div>
      <div className="ss-tl-row" ref={row}>
        {cfg.scenes.map((s, i) => (
          <div
            key={s.id}
            data-id={s.id}
            className={`ss-card${s.id === sel ? ' sel' : ''}${i === cur ? ' cur' : ''}${over === i && drag !== null ? ' over' : ''}${drag === i ? ' dragging' : ''}`}
            draggable
            onDragStart={(e) => {
              setDrag(i);
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', String(i));
            }}
            onDragOver={(e) => {
              e.preventDefault();
              const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
              setOver(e.clientX > r.left + r.width / 2 ? i + 1 : i);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (drag !== null && over !== null) move(drag, over);
              setDrag(null);
              setOver(null);
            }}
            onDragEnd={() => {
              setDrag(null);
              setOver(null);
            }}
            onClick={() => onSelect(i)}
          >
            {i > 0 && <span className="ss-tr-badge" title={TRANSITIONS.find((t) => t.id === s.transition)?.label}>⇢</span>}
            <Thumb cfg={cfg} index={i} images={images} w={w} />
            <div className="ss-card-meta">
              <span>
                {i + 1}. {layoutMeta(s.layout).label}
              </span>
              <span className="muted">{s.duration}s</span>
            </div>
            {i === cur && (
              <span className="ss-card-prog" style={{ width: `${Math.min(100, ((snap.t - tl[i].start) / tl[i].dur) * 100)}%` }} />
            )}
            {s.id === sel && (
              <div className="ss-card-act" onClick={(e) => e.stopPropagation()}>
                <button title="Nhân bản" onClick={() => dup(i)}>
                  ⧉
                </button>
                <button title="Xoá cảnh" onClick={() => del(i)}>
                  ✕
                </button>
              </div>
            )}
          </div>
        ))}
        <button
          className={`ss-add${over === cfg.scenes.length && drag !== null ? ' over' : ''}`}
          onClick={add}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(cfg.scenes.length);
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (drag !== null) move(drag, cfg.scenes.length);
            setDrag(null);
            setOver(null);
          }}
        >
          <span>+</span>
          Thêm cảnh
        </button>
      </div>
    </div>
  );
}

/* ================= Tab Mẫu ================= */
function PresetTab({
  cfg,
  w,
  update,
  onApplied,
  player,
}: {
  cfg: SlideshowConfig;
  w: WeddingData;
  update: (fn: (c: SlideshowConfig) => SlideshowConfig) => void;
  onApplied: (id: string) => void;
  player: Player;
}) {
  const apply = (id: PresetId) => {
    if (!confirm('Tạo lại toàn bộ chuỗi cảnh theo mẫu này từ ảnh hiện có? Chữ và thứ tự đã chỉnh sẽ được thay mới.')) return;
    const P = presetOf(id);
    const extra = [...cfg.uploads, ...cfg.scenes.flatMap((s) => s.photos)].filter((s) => !s.startsWith('ph:'));
    const scenes = buildScenes(w, id, extra);
    update((c) => ({ ...c, preset: id, bg: P.bg, accent: P.accent, overlays: [...P.overlays], scenes }));
    onApplied(scenes[0]?.id || '');
    player.seek(0);
  };
  const scale = (k: number) =>
    update((c) => ({ ...c, scenes: c.scenes.map((s) => ({ ...s, duration: Math.min(30, Math.max(1.5, Math.round(s.duration * k * 2) / 2)) })) }));

  return (
    <div className="ss-stack">
      <p className="hint">Chọn một mẫu rồi bấm “Áp dụng mẫu” — chuỗi cảnh sẽ được dựng lại tự động từ ảnh của thiệp.</p>
      <div className="ss-presets">
        {PRESETS.map((p) => (
          <div key={p.id} className={`ss-preset${cfg.preset === p.id ? ' on' : ''}`}>
            <div className="ss-swatch" style={{ background: p.bg, color: p.accent }}>
              <i style={{ borderColor: p.accent }} />
              <em style={{ color: p.accent }}>{p.label.split(' ').slice(-1)[0]}</em>
            </div>
            <div className="ss-preset-in">
              <b>{p.label}</b>
              <span>{p.desc}</span>
              <button className={`ui-btn sm${cfg.preset === p.id ? '' : ' primary'}`} onClick={() => apply(p.id)}>
                {cfg.preset === p.id ? 'Áp dụng lại' : 'Áp dụng mẫu'}
              </button>
            </div>
          </div>
        ))}
      </div>

      <fieldset className="box">
        <legend>Tuỳ chỉnh</legend>
        <div className="ss-colors">
          <label className="field">
            <span>Màu nền</span>
            <input type="color" value={cfg.bg} onChange={(e) => update((c) => ({ ...c, bg: e.target.value }))} />
          </label>
          <label className="field">
            <span>Màu nhấn</span>
            <input type="color" value={cfg.accent} onChange={(e) => update((c) => ({ ...c, accent: e.target.value }))} />
          </label>
        </div>
        <div className="field">
          <span>Hiệu ứng phủ</span>
          <div className="ss-chips">
            {OVERLAYS.map((o) => {
              const on = cfg.overlays.includes(o.id);
              return (
                <button
                  key={o.id}
                  className={on ? 'on' : ''}
                  onClick={() => update((c) => ({ ...c, overlays: on ? c.overlays.filter((x) => x !== o.id) : [...c.overlays, o.id] }))}
                >
                  {on ? '✓ ' : ''}
                  {o.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="field">
          <span>Nhịp độ ({fmt(totalDuration(cfg))})</span>
          <div className="row">
            <button className="ui-btn sm" onClick={() => scale(0.85)}>
              Nhanh hơn
            </button>
            <button className="ui-btn sm" onClick={() => scale(1.15)}>
              Chậm hơn
            </button>
          </div>
        </div>
      </fieldset>
    </div>
  );
}

/* ================= Tab Cảnh ================= */
function LayoutIcon({ id }: { id: LayoutId }) {
  const c = 'currentColor';
  const shapes: Record<LayoutId, ReactNode> = {
    intro: (
      <>
        <rect x="3" y="3" width="34" height="18" rx="1" fill="none" stroke={c} strokeWidth="1" />
        <path d="M12 10c3-3 5 3 8 0s5 3 8 0" fill="none" stroke={c} strokeWidth="1.4" />
        <rect x="14" y="14" width="12" height="1.6" fill={c} />
      </>
    ),
    full: <rect x="2" y="2" width="36" height="20" rx="2" fill={c} opacity=".75" />,
    'single-frame': (
      <>
        <rect x="12" y="3" width="16" height="18" fill="none" stroke={c} strokeWidth="1.4" />
        <rect x="14" y="5" width="12" height="14" fill={c} opacity=".7" />
      </>
    ),
    arch: <path d="M13 21V10a7 7 0 0 1 14 0v11z" fill={c} opacity=".75" />,
    'polaroid-3': (
      <>
        <rect x="6" y="5" width="10" height="13" transform="rotate(-10 11 11)" fill="none" stroke={c} />
        <rect x="15" y="4" width="10" height="13" fill="none" stroke={c} />
        <rect x="24" y="6" width="10" height="13" transform="rotate(8 29 12)" fill="none" stroke={c} />
      </>
    ),
    heart: <path d="M20 21c-1-1-9-6-9-11a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 5-8 10-9 11z" fill={c} opacity=".75" />,
    pair: (
      <>
        <rect x="6" y="4" width="13" height="16" fill={c} opacity=".75" />
        <rect x="21" y="4" width="13" height="16" fill={c} opacity=".75" />
      </>
    ),
    text: (
      <>
        <text x="8" y="14" fontSize="14" fill={c} fontFamily="serif">
          “
        </text>
        <rect x="14" y="8" width="18" height="1.6" fill={c} />
        <rect x="14" y="12" width="14" height="1.6" fill={c} />
        <rect x="14" y="16" width="16" height="1.6" fill={c} />
      </>
    ),
    filmstrip: (
      <>
        <rect x="1" y="5" width="38" height="14" fill={c} opacity=".85" />
        {[5, 16, 27].map((x) => (
          <rect key={x} x={x} y="8" width="9" height="8" fill="#fff" opacity=".8" />
        ))}
      </>
    ),
    outro: (
      <>
        <rect x="3" y="3" width="34" height="18" rx="1" fill="none" stroke={c} strokeWidth="1" />
        <path d="M20 17c-.5-.5-4-3-4-5.5a2 2 0 0 1 4-.5 2 2 0 0 1 4 .5c0 2.5-3.5 5-4 5.5z" fill={c} />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 40 24" width="40" height="24" aria-hidden>
      {shapes[id]}
    </svg>
  );
}

function SceneTab({
  scene,
  index,
  cfg,
  w,
  pool,
  update,
  player,
  setToast,
}: {
  scene: Scene;
  index: number;
  cfg: SlideshowConfig;
  w: WeddingData;
  pool: string[];
  update: (fn: (c: SlideshowConfig) => SlideshowConfig) => void;
  player: Player;
  setToast: (s: string) => void;
}) {
  const [slot, setSlot] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const meta = layoutMeta(scene.layout);

  const patch = (p: Partial<Scene>) => update((c) => ({ ...c, scenes: c.scenes.map((s) => (s.id === scene.id ? { ...s, ...p } : s)) }));
  const setText = (k: 'kicker' | 'title' | 'body', v: string) => patch({ text: { ...scene.text, [k]: v } });

  const setLayout = (id: LayoutId) => {
    const m = layoutMeta(id);
    const photos = [...scene.photos];
    if (!m.optional) {
      const used = new Set(cfg.scenes.flatMap((s) => s.photos));
      const free = pool.filter((p) => !used.has(p));
      while (photos.length < m.slots) photos.push(free.shift() || pool[photos.length % Math.max(1, pool.length)] || 'ph:0');
    }
    let text = scene.text;
    const empty = !text?.title && !text?.body && !text?.kicker;
    if (empty && id === 'intro') text = { kicker: w.headline || 'Save the date', title: namesLine(w), body: dateLine(w) };
    if (empty && id === 'outro') text = { kicker: namesLine(w), title: 'Thank you', body: w.thanks };
    if (empty && id === 'text') text = { kicker: 'Lời yêu thương', body: w.quote, title: w.quoteAuthor };
    patch({ layout: id, photos, text, duration: scene.duration || m.duration });
  };

  const setPhoto = (i: number, src: string) => {
    const photos = [...scene.photos];
    while (photos.length <= i) photos.push('');
    photos[i] = src;
    patch({ photos });
  };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const urls: string[] = [];
    try {
      for (const f of Array.from(files)) {
        if (!f.type.startsWith('image/')) continue;
        const blob = await compressImage(f);
        urls.push((await api.upload(blob, blob.type || f.type)).url);
      }
    } catch (e) {
      setToast('Tải ảnh lỗi: ' + (e as Error).message);
    } finally {
      setBusy(false);
    }
    if (!urls.length) return;
    update((c) => ({ ...c, uploads: [...new Set([...c.uploads, ...urls])] }));
    if (slot !== null) {
      setPhoto(slot, urls[0]);
      setSlot(null);
    }
  };

  const tl = timeline(cfg);
  const preview = () => {
    player.seek(Math.max(0, tl[index].start - 600));
    player.play();
  };

  return (
    <div className="ss-stack">
      <div className="row between">
        <b>Cảnh {index + 1}</b>
        <button className="ui-btn sm" onClick={preview}>
          ▶ Xem cảnh này
        </button>
      </div>

      <div className="field">
        <span>Bố cục</span>
        <div className="ss-layouts">
          {LAYOUTS.map((l) => (
            <button key={l.id} className={scene.layout === l.id ? 'on' : ''} onClick={() => setLayout(l.id)} title={l.label}>
              <LayoutIcon id={l.id} />
              <span>{l.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span>Ảnh {meta.optional ? '(nền mờ, không bắt buộc)' : ''}</span>
        <div className="ss-slots">
          {Array.from({ length: meta.slots }, (_, i) => {
            const src = scene.photos[i];
            return (
              <button key={i} className={`ss-slot${slot === i ? ' on' : ''}`} draggable onDragStart={e=>e.dataTransfer.setData('application/x-slide-slot',String(i))} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const raw=e.dataTransfer.getData('application/x-slide-slot');if(!raw)return;const from=Number(raw);if(!Number.isInteger(from)||from<0||from>=meta.slots)return;const photos=[...scene.photos];while(photos.length<meta.slots)photos.push('');[photos[from],photos[i]]=[photos[i],photos[from]];patch({photos});}} onClick={() => setSlot(slot === i ? null : i)}>
                {src ? <img src={resolveSrc(src)} alt="" /> : <span>+ Chọn ảnh</span>}
                <em>{i + 1}</em>
              </button>
            );
          })}
        </div>
        {slot !== null && (
          <div className="ss-picker">
            <div className="row between">
              <span className="small muted">Chọn ảnh cho ô {slot + 1}</span>
              <div className="row">
                {meta.optional && scene.photos[slot] && (
                  <button className="ui-btn sm ghost" onClick={() => (setPhoto(slot, ''), setSlot(null))}>
                    Bỏ ảnh
                  </button>
                )}
                <button className="ui-btn sm" disabled={busy} onClick={() => file.current?.click()}>
                  {busy ? 'Đang tải…' : '⇪ Tải ảnh lên'}
                </button>
              </div>
            </div>
            <div className="ss-pool">
              {pool.map((p) => (
                <button
                  key={p}
                  className={scene.photos[slot] === p ? 'on' : ''}
                  onClick={() => {
                    setPhoto(slot, p);
                    setSlot(null);
                  }}
                >
                  <img src={resolveSrc(p)} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          </div>
        )}
        <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => (upload(e.target.files), (e.target.value = ''))} />
      </div>

      {Object.keys(meta.fields).length > 0 && (
        <div className="ss-stack tight">
          {(['kicker', 'title', 'body'] as const).map((k) =>
            meta.fields[k] ? (
              <label key={k} className="field">
                <span>{meta.fields[k]}</span>
                {k === 'body' ? (
                  <textarea rows={3} value={scene.text?.[k] || ''} onChange={(e) => setText(k, e.target.value)} />
                ) : (
                  <input value={scene.text?.[k] || ''} onChange={(e) => setText(k, e.target.value)} />
                )}
              </label>
            ) : null,
          )}
        </div>
      )}

      <div className="field">
        <span>Thời lượng</span>
        <div className="ss-dur">
          <button className="ui-btn sm" onClick={() => patch({ duration: Math.max(1.5, scene.duration - 0.5) })}>
            −
          </button>
          <b>{scene.duration.toFixed(1)} giây</b>
          <button className="ui-btn sm" onClick={() => patch({ duration: Math.min(30, scene.duration + 0.5) })}>
            +
          </button>
        </div>
      </div>

      <div className="field">
        <span>Chuyển cảnh vào {index === 0 ? '(mở đầu từ nền)' : ''}</span>
        <div className="ss-chips">
          {TRANSITIONS.map((t) => (
            <button key={t.id} className={scene.transition === t.id ? 'on' : ''} onClick={() => patch({ transition: t.id })}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="row">
          <button className="ui-btn sm" onClick={preview}>
            ▶ Xem thử chuyển cảnh
          </button>
          <button
            className="ui-btn sm ghost"
            onClick={() => update((c) => ({ ...c, scenes: c.scenes.map((s) => ({ ...s, transition: scene.transition })) }))}
          >
            Dùng cho mọi cảnh
          </button>
        </div>
      </div>

      <div className="field">
        <span>Chuyển động ảnh</span>
        <div className="seg-ui small">
          {MOTIONS.map((m) => (
            <button key={m.id} className={scene.motion === m.id ? 'on' : ''} onClick={() => patch({ motion: m.id })}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ================= Tab Nhạc ================= */
function MusicTab({
  cfg,
  w,
  update,
  setToast,
}: {
  cfg: SlideshowConfig;
  w: WeddingData;
  update: (fn: (c: SlideshowConfig) => SlideshowConfig) => void;
  setToast: (s: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const opts = [...MUSIC_LIBRARY, ...MUSIC_CATALOG.flatMap(m=>{const asset=listAssets({kind:'audio'}).find(a=>a.sourceUrl.endsWith(m.file));return asset?[{src:asset.localUrl,title:`${m.title} — ${m.artist}`}]:[];}), ...Object.values(SYNTH_SONGS).map(song=>({src:`synth:${song.id}`,title:`${song.title} — synth`}))];
  if (w.music?.src && !opts.some((m) => m.src === w.music.src)) opts.unshift({ src: w.music.src, title: w.music.title || 'Nhạc của thiệp' });
  if (cfg.music.src && !opts.some((m) => m.src === cfg.music.src)) opts.unshift({ src: cfg.music.src, title: cfg.music.title || 'Nhạc tải lên' });
  const set = (src: string, title: string) => update((c) => ({ ...c, music: { ...c.music, src, title } }));

  const upload = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    try {
      const ext = f.name.split('.').pop()?.toLowerCase() || '';
      const { url } = await api.upload(f, f.type || 'application/octet-stream', ext);
      set(url, f.name.replace(/\.[^.]+$/, ''));
    } catch (e) {
      setToast('Tải nhạc lỗi: ' + (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ss-stack">
      <p className="hint">Nhạc phát kèm khi xem trước và được ghép vào video xuất ra (tự nhỏ dần 2 giây cuối). Bản nhạc ngắn hơn trình chiếu sẽ tự lặp lại.</p>
      <div className="ss-music">
        <button className={!cfg.music.src ? 'on' : ''} onClick={() => set('', '')}>
          <span className="ss-radio" />
          Không dùng nhạc
        </button>
        {opts.map((m) => (
          <button key={m.src} className={cfg.music.src === m.src ? 'on' : ''} onClick={() => set(m.src, m.title)}>
            <span className="ss-radio" />
            {m.title}
          </button>
        ))}
      </div>
      <button className="ui-btn dashed" disabled={busy} onClick={() => file.current?.click()}>
        {busy ? 'Đang tải nhạc…' : '⇪ Tải nhạc của bạn (mp3, m4a…)'}
      </button>
      <input ref={file} type="file" accept="audio/*" hidden onChange={(e) => (upload(e.target.files?.[0]), (e.target.value = ''))} />
      <p className="hint">Chỉ dùng nhạc bạn có quyền sử dụng. Bấm phát ở khung xem trước để nghe thử.</p>
    </div>
  );
}

/* ================= Tab Xuất ================= */
const RES: { id: Resolution; label: string }[] = [
  { id: '720p', label: '720p' },
  { id: '1080p', label: '1080p' },
  { id: '2k', label: '2K' },
  { id: '4k', label: '4K' },
];
const ASPECTS: { id: Aspect; label: string }[] = [
  { id: '16:9', label: '16:9 ngang' },
  { id: '9:16', label: '9:16 dọc' },
  { id: '1:1', label: '1:1 vuông' },
];


function AdvancedScene({scene,onChange}:{scene:SlideSceneV2|undefined;onChange:(s:SlideSceneV2)=>void}) {
 if(!scene)return null;
 return <details className="ss-stack"><summary>Bố cục và lớp nâng cao</summary><label className="field">Bố cục tham chiếu<select value={scene.layoutId} onChange={e=>onChange(setSceneLayout(scene,e.target.value))}>{LAYOUT_CATALOG.map(l=><option key={l.id} value={l.id}>{l.name} ({l.photos} ảnh)</option>)}</select></label><label className="field">Chuyển cảnh<select value={scene.transition.id} onChange={e=>onChange({...scene,transition:{id:e.target.value,params:{}}})}>{TRANSITION_CATALOG.map(t=><option key={t.id} value={t.id}>{t.id}</option>)}<option value="cut">Cắt thẳng</option></select></label><label><input type="checkbox" checked={scene.hidden} onChange={e=>onChange({...scene,hidden:e.target.checked})}/> Ẩn cảnh</label>{scene.photos.map((p,i)=><label className="field" key={p.id}>Ảnh {i+1}: phóng {p.zoom.toFixed(1)}<input type="range" min="1" max="3" step="0.1" value={p.zoom} onChange={e=>onChange({...scene,photos:scene.photos.map((x,j)=>j===i?{...x,zoom:Number(e.target.value)}:x)})}/></label>)}{scene.photos.map((p,i)=><div key={`focal-${p.id}`}><label className="field">Ảnh {i+1}: điểm lấy nét ngang<input type="range" min="0" max="1" step="0.01" value={p.focal.x} onChange={e=>onChange({...scene,photos:scene.photos.map((x,j)=>j===i?{...x,focal:{...x.focal,x:Number(e.target.value)}}:x)})}/></label><label className="field">Điểm lấy nét dọc<input type="range" min="0" max="1" step="0.01" value={p.focal.y} onChange={e=>onChange({...scene,photos:scene.photos.map((x,j)=>j===i?{...x,focal:{...x.focal,y:Number(e.target.value)}}:x)})}/></label></div>)}<button className="ui-btn sm" onClick={()=>onChange({...scene,stickers:[...scene.stickers,{id:uid(),assetId:'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"%3E%3Cpath fill="%23c34b69" d="M50 88C38 77 8 57 8 32 8 6 38 3 50 23 62 3 92 6 92 32c0 25-30 45-42 56z"/%3E%3C/svg%3E',x:.8,y:.1,width:.12,height:.12,rotation:0,opacity:1}]})}>+ Thêm hình trái tim</button>{scene.stickers.map((st,i)=><button className="ui-btn sm" key={st.id} onClick={()=>onChange({...scene,stickers:scene.stickers.filter(x=>x.id!==st.id)})}>Xóa sticker {i+1}</button>)}<button className="ui-btn sm" onClick={()=>onChange({...scene,textLayers:[...scene.textLayers,{id:uid(),key:`custom-${uid()}`,text:'Chữ mới',x:.1,y:.5,width:.8,height:.1,fontId:'cormorant',fontSize:60,color:'#2d2630',align:'center',rotation:0,opacity:1}]})}>+ Thêm chữ</button>{scene.textLayers.map((l,i)=><div key={l.id} className="ss-stack"><label className="field">Kiểu chữ<select value={l.fontId} onChange={e=>onChange({...scene,textLayers:scene.textLayers.map((x,j)=>j===i?{...x,fontId:e.target.value}:x)})}>{FONT_CATALOG.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label><label className="field">Cỡ chữ<input type="number" min="10" max="300" value={l.fontSize} onChange={e=>onChange({...scene,textLayers:scene.textLayers.map((x,j)=>j===i?{...x,fontSize:Number(e.target.value)}:x)})}/></label><label className="field">Màu chữ<input type="color" value={l.color} onChange={e=>onChange({...scene,textLayers:scene.textLayers.map((x,j)=>j===i?{...x,color:e.target.value}:x)})}/></label><label className="field">{l.key}<input value={l.text} onChange={e=>onChange({...scene,textLayers:scene.textLayers.map((x,j)=>j===i?{...x,text:e.target.value}:x)})}/></label><label className="field">Vị trí ngang<input type="range" min="0" max="1" step="0.01" value={l.x} onChange={e=>onChange({...scene,textLayers:scene.textLayers.map((x,j)=>j===i?{...x,x:Number(e.target.value)}:x)})}/></label><label className="field">Vị trí dọc<input type="range" min="0" max="1" step="0.01" value={l.y} onChange={e=>onChange({...scene,textLayers:scene.textLayers.map((x,j)=>j===i?{...x,y:Number(e.target.value)}:x)})}/></label></div>)}</details>;
}

function GraphSettings({graph,onChange}:{graph:SlideshowConfigV2;onChange:(graph:SlideshowConfigV2)=>void}) { return <details className="ss-stack"><summary>Hiệu ứng và nền</summary><label className="field">Mẫu tham chiếu<select value={graph.presetId} onChange={e=>{const preset=PRESET_CATALOG.find(p=>p.id===e.target.value);if(!preset)return;let i=0;onChange({...graph,presetId:preset.id,effectPackId:preset.styleId,scenes:graph.scenes.map((scene,n)=>{if(n===0||n===graph.scenes.length-1)return scene;const layout=preset.body[i++ % preset.body.length];return setSceneLayout(scene,layout);})});}}>{PRESET_CATALOG.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label className="field">Gói hiệu ứng<select value={graph.effectPackId} onChange={e=>onChange({...graph,effectPackId:e.target.value})}>{EFFECT_PACK_CATALOG.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label className="field">Video nền<select value={graph.backgroundId || ''} onChange={e=>onChange({...graph,backgroundId:e.target.value || null})}><option value="">Không dùng</option>{BACKGROUND_CATALOG.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label></details>; }
