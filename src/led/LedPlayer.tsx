import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { normalize } from '../lib/defaults';
import type { WeddingData } from '../lib/types';
import LedStage from './LedStage';
import { isRatio, ledChannel, readLed } from './types';
import './led.css';
import { migrateLedConfig } from './reference/config';
import { renderSynthWav } from '../slideshow/synth';

/** Trang chiếu công khai: /led/:slug/chieu  (?ratio=9:16 để ghi đè tỉ lệ) */
export default function LedPlayer() {
  const { slug = '' } = useParams();
  const [sp] = useSearchParams();
  const [w, setW] = useState<WeddingData | null>(null);
  const [err, setErr] = useState('');
  const [idle, setIdle] = useState(false);
  const [fs, setFs] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [showTools, setShowTools] = useState(true);
  const [replay, setReplay] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const audio = useMemo(()=>migrateLedConfig(w?.led).audio,[w?.led]);
  const [audioSrc,setAudioSrc]=useState('');
  const [audioError,setAudioError]=useState('');
  useEffect(()=>{
    let active=true,blob='';setAudioSrc('');setAudioError('');
    if(audio.enabled&&audio.source!=='none'){
      const src=audio.source==='wedding'?w?.music.src:audio.src;
      if(audio.source==='synth'||src?.startsWith('synth:')){
        renderSynthWav(audio.trackId||src?.replace(/^synth:/,'')||'').then(wav=>{if(active){blob=URL.createObjectURL(wav);setAudioSrc(blob);}}).catch(e=>{if(active)setAudioError((e as Error).message);});
      }else if(src)setAudioSrc(src);
      else setAudioError('Bạn chưa chọn tệp nhạc LED.');
    }
    return()=>{active=false;if(blob)URL.revokeObjectURL(blob);};
  },[audio.enabled,audio.source,audio.src,audio.trackId,w?.music.src]);
  useEffect(() => {const element=audioRef.current;if(!element)return;element.volume=audio.volume;if(playing)void element.play().catch(()=>{});else element.pause();},[playing,audioSrc,audio.volume]);

  const load = useCallback(
    () =>
      api
        .get(slug)
        .then((d) => {
          const next = normalize(d);
          setW(previous => !previous || next.revision > previous.revision ? next : previous);
          setErr('');
        })
        .catch((e) => setErr(e.message || 'Không tải được thiệp')),
    [slug],
  );

  useEffect(() => {
    load();
    // tự cập nhật nếu cô dâu chú rể sửa nội dung trong lúc đang chiếu
    const iv = window.setInterval(() => {
      if (!document.hidden) load();
    }, 3_000);
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(ledChannel(slug));
      bc.onmessage = () => load();
    }
    return () => {
      window.clearInterval(iv);
      bc?.close();
    };
  }, [slug, load]);

  // ẩn nút + con trỏ sau 3 giây không di chuột
  useEffect(() => {
    let t = 0;
    const wake = () => {
      setIdle(false);
      window.clearTimeout(t);
      t = window.setTimeout(() => setIdle(true), 3000);
    };
    wake();
    window.addEventListener('mousemove', wake);
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('mousemove', wake);
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);

  const toggleFs = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else (root.current || document.documentElement).requestFullscreen?.().catch(() => {});
  }, []);

  useEffect(() => {
    const onFs = () => setFs(!!document.fullscreenElement);
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && (e.target.matches('input, textarea, select') || e.target.isContentEditable)) return;
      if (e.code === 'Space') { e.preventDefault(); setPlaying(p => !p); }
      if (e.key.toLowerCase() === 'h') setShowTools(p => !p);
      if (e.key === 'f' || e.key === 'F') toggleFs();
      if (e.key === 'r' || e.key === 'R') setReplay((n) => n + 1);
    };
    document.addEventListener('fullscreenchange', onFs);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('keydown', onKey);
    };
  }, [toggleFs]);

  // giữ màn hình không tắt (nếu trình duyệt hỗ trợ)
  useEffect(() => {
    type Lock = { release: () => Promise<void> };
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Lock> } };
    let lock: Lock | null = null;
    const req = () => {
      if (!document.hidden) nav.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {});
    };
    req();
    document.addEventListener('visibilitychange', req);
    return () => {
      document.removeEventListener('visibilitychange', req);
      lock?.release().catch(() => {});
    };
  }, []);

  const cfg = useMemo(() => {
    if (!w) return null;
    const c = readLed(w);
    const r = sp.get('ratio');
    if (isRatio(r)) c.ratio = r;
    return c;
  }, [w, sp]);

  useEffect(() => {
    if (w) document.title = `${readLed(w).name1} & ${readLed(w).name2} — Màn hình LED`;
  }, [w]);

  if (err && !w) return <div className="led-player-msg">{err}</div>;
  if (!w || !cfg) return <div className="led-player led-player-msg">Đang tải…</div>;

  return (
    <div className={`led-player ${idle ? 'idle' : ''}`} ref={root} onDoubleClick={toggleFs}>
      <LedStage config={cfg} w={w} replay={replay} playing={playing} />
      {audioSrc && <audio ref={audioRef} src={audioSrc} controls loop style={{position:"absolute",bottom:0,left:0,zIndex:3}} onError={()=>setAudioError('Không tải được nhạc LED. Hãy kiểm tra tệp đã chọn.')} onLoadedMetadata={e=>{e.currentTarget.volume=audio.volume}} />}
      {audioError && <div role="alert" style={{position:"absolute",bottom:50,left:12,color:"white",background:"#800",zIndex:4}}>{audioError}</div>}
      {err && <div role="status" style={{position:"absolute",top:0,left:0,color:"white",background:"#800",zIndex:4}}>Mất kết nối, đang giữ nội dung gần nhất.</div>}
      {showTools && <div className="led-player-tools">
        <button type="button" onClick={() => setReplay((n) => n + 1)} title="Phím R">
          ↺ Phát lại
        </button>
        <button type="button" onClick={toggleFs} title="Phím F hoặc nhấp đúp">
          {fs ? 'Thoát toàn màn hình' : '⛶ Toàn màn hình'}
        </button>
      </div>}
    </div>
  );
}
