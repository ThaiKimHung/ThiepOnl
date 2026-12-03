import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { WeddingData } from '../lib/types';
import { lunarText } from '../lib/lunar';
import { FONTS, monogramText, ratioValue, STAGE3_GAP, type LedConfig, type LedRatio, type SceneId } from './types';
import { hexRgb, LedRenderer, sceneInfo } from './scenes';
import './led.css';
import { isReferenceScene, referenceScenes } from './reference/registry';
import type { ReferenceLedId } from './reference/types';
import { createReferenceLedRenderer, drawReferenceBackground } from './reference/renderer';
import { migrateLedConfig, readLedV2 } from './reference/config';

/* ---------- canvas nền ---------- */
export function LedCanvas({
  scene,
  accent = '',
  speed = 1,
  playing = true,
  quality = 1,
  startAt = 0,
  replay = 0,
  maxDpr = 2,
  className = '',
  density = 1, rain = 1, wave = 1, spot = 1,
}: {
  scene: SceneId | ReferenceLedId;
  accent?: string;
  speed?: number;
  playing?: boolean;
  quality?: number;
  startAt?: number;
  replay?: number;
  maxDpr?: number;
  className?: string;
  density?: number; rain?: number; wave?: number; spot?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const rr = useRef<LedRenderer | null>(null);
  useEffect(() => {
    if (isReferenceScene(scene)) return;
    const r = new LedRenderer(ref.current!, { scene, accent, speed, quality, startAt, maxDpr });
    rr.current = r;
    return () => {
      r.destroy();
      rr.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);
  useEffect(() => {
    if (!isReferenceScene(scene)) rr.current?.update({ scene, accent, speed, quality });
  }, [scene, accent, speed, quality]);
  useEffect(() => {
    rr.current?.setPlaying(playing);
  }, [playing]);
  useEffect(() => {
    if (replay) rr.current?.restart();
  }, [replay]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const bgRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const v=videoRef.current, canvas=bgRef.current; if(!v||!canvas||!isReferenceScene(scene))return;
    const ctx=canvas.getContext('2d'); if(!ctx)return;
    v.playbackRate=Math.max(.1,speed); if(playing && speed>0) void v.play().catch(()=>{}); else v.pause();
    let raf=0; const render=()=>{const dpr=Math.min(devicePixelRatio||1,maxDpr);const w=Math.max(1,Math.round(canvas.clientWidth*dpr)),h=Math.max(1,Math.round(canvas.clientHeight*dpr));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      drawReferenceBackground(ctx,v,v.currentTime*1000,migrateLedConfig({scene,fx:{density,speed,rain,wave,spot},seed:1}));raf=requestAnimationFrame(render);}; render();
    return ()=>cancelAnimationFrame(raf);
  }, [scene,playing,speed,density,rain,wave,spot,maxDpr]);
  useEffect(() => { if(videoRef.current && replay) videoRef.current.currentTime=0; },[replay]);
  if (isReferenceScene(scene)) return <><video ref={videoRef} src={referenceScenes.find(x=>x.id===scene)?.video} muted loop playsInline autoPlay style={{display:'none'}} aria-hidden /><canvas ref={bgRef} className={`led-canvas ${className}`} aria-hidden /></>;
  return <canvas ref={ref} className={`led-canvas ${className}`} aria-hidden />;
}

/* ---------- chữ phủ ---------- */
type Shape = 'wide' | 'tall' | 'box';
const shapeOf = (r: LedRatio): Shape => (r === '9:16' ? 'tall' : r === '4:3' ? 'box' : 'wide');

/** Tự thu nhỏ dòng tên nếu quá rộng so với khung */
function useFit(deps: unknown[]) {
  const box = useRef<HTMLDivElement>(null);
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const b = box.current;
    const e = el.current;
    if (!b || !e) return;
    let fit = 1;
    const measure = () => {
      const avail = b.clientWidth * 0.9;
      const natural = e.scrollWidth / fit;
      if (!avail || !natural) return;
      const next = Math.min(1, avail / natural);
      if (Math.abs(next - fit) > 0.005) {
        fit = next;
        b.style.setProperty('--fit', String(fit));
      }
    };
    b.style.setProperty('--fit', '1');
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(b);
    let alive = true;
    document.fonts?.ready.then(() => alive && measure());
    return () => {
      alive = false;
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { box, el };
}

function Glow({ text, cls }: { text: string; cls: string }) {
  return (
    <span className={`led-glowtext ${cls}`}>
      <span className="led-gt-glow" aria-hidden>
        {text}
      </span>
      <span className="led-gt-fill">{text}</span>
    </span>
  );
}

function Monogram({ c, cls = '' }: { c: LedConfig; cls?: string }) {
  const [a, b] = monogramText(c);
  return (
    <div className={`led-mono ${cls}`}>
      <svg viewBox="0 0 100 100" aria-hidden>
        <circle cx="50" cy="50" r="47" />
        <circle cx="50" cy="50" r="43" className="thin" />
      </svg>
      <span className="led-mono-a">{a}</span>
      <i>&amp;</i>
      <span className="led-mono-b">{b}</span>
    </div>
  );
}

function Divider() {
  return (
    <div className="led-div led-a" style={{ ['--d' as string]: '3.3s' }}>
      <span />
      <b />
      <span />
    </div>
  );
}

function MainText({ c, lunar, shape }: { c: LedConfig; lunar: string; shape: Shape }) {
  const { box, el } = useFit([c.name1, c.name2, c.font, shape, c.textScale]);
  const d = (s: number) => ({ ['--d' as string]: `${s}s` }) as CSSProperties;
  return (
    <div className="led-text" data-shape={shape} ref={box}>
      {c.showMonogram && (
        <div className="led-a led-a-pop" style={d(1.2)}>
          <Monogram c={c} />
        </div>
      )}
      {c.title && (
        <div className="led-title led-a led-a-track" style={d(1.7)}>
          {c.title}
        </div>
      )}
      <div className="led-names" ref={el}>
        <div className="led-a led-a-name" style={d(2.1)}>
          <Glow text={c.name1} cls="led-name" />
        </div>
        <div className="led-amp led-a led-a-pop" style={d(2.5)}>
          &amp;
        </div>
        <div className="led-a led-a-name" style={d(2.8)}>
          <Glow text={c.name2} cls="led-name" />
        </div>
      </div>
      <Divider />
      {c.dateText && (
        <div className="led-date led-a" style={d(3.5)}>
          {c.dateText}
        </div>
      )}
      {lunar && (
        <div className="led-lunar led-a" style={d(3.8)}>
          {lunar}
        </div>
      )}
      {c.message && (
        <div className="led-msg led-a" style={d(4.2)}>
          {c.message}
        </div>
      )}
    </div>
  );
}

function SideText({ c }: { c: LedConfig }) {
  const d = (s: number) => ({ ['--d' as string]: `${s}s` }) as CSSProperties;
  return (
    <div className="led-text led-side" data-shape="side">
      {c.showMonogram && <div className="led-a led-a-pop" style={d(1.4)}>
        <Monogram c={c} cls="big" />
      </div>}
      <div className="led-side-names led-a led-a-name" style={d(2.6)}>
        <span>{c.name1}</span>
        <i>&amp;</i>
        <span>{c.name2}</span>
      </div>
      {c.dateText && (
        <div className="led-date led-a" style={d(3.4)}>
          {c.dateText}
        </div>
      )}
    </div>
  );
}

function ReferenceStage({w,c,playing,replay,className}:{w:WeddingData;c:LedConfig;playing:boolean;replay:number;className:string}) {
 const canvas=useRef<HTMLCanvasElement>(null), renderer=useRef<ReturnType<typeof createReferenceLedRenderer>|null>(null);
 const time=useRef(0), paused=useRef(!playing), last=useRef(0), busy=useRef(false);
 const config=readLedV2(w); const [renderError,setRenderError]=useState('');
 useEffect(()=>{renderer.current?.update(config);},[w]);
 useEffect(()=>{paused.current=!playing;last.current=0;},[playing]);
 useEffect(()=>{if(replay){time.current=0;last.current=0;}},[replay]);
 useEffect(()=>{
  const el=canvas.current;if(!el)return; const r=createReferenceLedRenderer(el,readLedV2(w),{width:640,height:360});renderer.current=r;
  let stopped=false,frame=0;const resize=()=>{const dpr=Math.min(devicePixelRatio||1,2);r.resize(Math.max(1,Math.round(el.clientWidth*dpr)),Math.max(1,Math.round(el.clientHeight*dpr)));};
  const ro=new ResizeObserver(resize);ro.observe(el);resize();
  const tick=(now:number)=>{if(stopped)return;if(!paused.current){if(last.current)time.current+=Math.min(100,now-last.current);last.current=now;}if(!busy.current){busy.current=true;const t=time.current;r.prepareFrame(t).then(()=>{if(!stopped)r.draw(t)}).catch(()=>setRenderError('Không thể dựng khung nền LED.')).finally(()=>{busy.current=false});}frame=requestAnimationFrame(tick);};
  r.prepare().then(()=>{if(!stopped)frame=requestAnimationFrame(tick)}).catch(()=>setRenderError('Không tải được video nền LED.'));
  return ()=>{stopped=true;cancelAnimationFrame(frame);ro.disconnect();r.dispose();renderer.current=null;};
 },[c.scene]);
 return <div className={`led-fit ${className}`}><div className="led-stage" style={{'--ar':ratioValue(c.ratio)} as CSSProperties} data-ratio={c.ratio} data-scene={c.scene}><canvas ref={canvas} className="led-canvas" aria-label="Màn hình LED" />{renderError && <p role="alert" style={{position:"absolute",color:"white",zIndex:2}}>{renderError}</p>}</div></div>;
}

/* ---------- sân khấu ---------- */
export default function LedStage({
  config: c,
  w,
  playing = true,
  replay = 0,
  className = '',
}: {
  config: LedConfig;
  w: WeddingData;
  playing?: boolean;
  /** đổi số này để phát lại mở màn */
  replay?: number;
  className?: string;
}) {
  if (isReferenceScene(c.scene)) return <ReferenceStage w={w} c={c} playing={playing} replay={replay} className={className} />;
  const info = sceneInfo(c.scene);
  const accent = c.accent || info.accent;
  const [r, g, b] = hexRgb(accent);
  const lt = c.showLunar && w.mainDate ? lunarText(w.mainDate) : '';
  const lunar = lt ? `Tức ${lt.replace(/^Ngày/, 'ngày')} âm lịch` : '';
  const ar = ratioValue(c.ratio);
  const style = {
    '--ar': ar,
    '--acc': accent,
    '--acc-rgb': `${r},${g},${b}`,
    '--ink': info.ink,
    '--s': c.textScale,
    '--script': FONTS.find((f) => f.id === c.font)?.family,
    background: info.base,
  } as CSSProperties;
  const side = (9 / 16 / ar) * 100;
  const gap = (STAGE3_GAP / ar) * 100;
  return (
    <div className={`led-fit ${className}`}>
      <div className={`led-stage ${info.dark ? 'dark' : 'light'}`} style={style} data-ratio={c.ratio}>
        <LedCanvas scene={c.scene} accent={c.accent} speed={c.speed} playing={playing} replay={replay} density={c.density} rain={c.rain} wave={c.wave} spot={c.spot} />
        <div className={`led-layer ${playing ? '' : 'paused'}`} key={replay}>
          {c.ratio === 'stage3' ? (
            <div className="led-s3">
              <div className="led-panel" style={{ flexBasis: `${side}%` }}>
                <SideText c={c} />
              </div>
              <div className="led-gap" style={{ flexBasis: `${gap}%` }} />
              <div className="led-panel main">
                <div className="led-scrim" />
                <MainText c={c} lunar={lunar} shape="wide" />
              </div>
              <div className="led-gap" style={{ flexBasis: `${gap}%` }} />
              <div className="led-panel" style={{ flexBasis: `${side}%` }}>
                <SideText c={c} />
              </div>
            </div>
          ) : (
            <div className="led-panel full">
              <div className="led-scrim" />
              <MainText c={c} lunar={lunar} shape={shapeOf(c.ratio)} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
