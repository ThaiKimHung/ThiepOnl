// Bộ phát xem trước: vòng RAF + nhạc đồng bộ. Không phụ thuộc React.
import type { WeddingData } from '../lib/types';
import type { SlideshowConfig } from './types';
import { createSlideshowRenderer, totalDuration } from './engine';
import { renderSynthWav } from './synth';

export interface PlayerSnap {
  t: number;
  playing: boolean;
  error: string;
}

export class Player {
  private canvas: HTMLCanvasElement | null = null;
  private cfg: SlideshowConfig | null = null;
  private graph: import('./schema').SlideshowConfigV2 | null = null;
  private renderer: ReturnType<typeof createSlideshowRenderer> | null = null;
  private rendererGeneration = 0;
  private framePending = false;
  private images = new Map<string, HTMLImageElement>();
  private w: WeddingData | null = null;
  private raf = 0;
  private last = 0;
  private dirty = true;
  private lastEmit = 0;
  private lastSync = 0;
  private listeners = new Set<() => void>();
  private audio: HTMLAudioElement;
  private musicSrc = '';
  private synthUrl = '';
  private musicGeneration = 0;
  private destroyed = false;
  t = 0;
  playing = false;
  loop = false;
  muted = false;
  error = '';
  volume = 1;
  snap: PlayerSnap = { t: 0, playing: false, error: '' };

  constructor() {
    this.audio = new Audio();
    this.audio.loop = true;
    this.audio.preload = 'auto';
    this.audio.addEventListener('error',()=>{if(this.musicSrc){this.error='Không tải được bản nhạc đã chọn.';this.emit(true);}});
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  getSnap = () => this.snap;

  private emit(force = false) {
    const now = performance.now();
    if (!force && now - this.lastEmit < 90) return;
    this.lastEmit = now;
    this.snap = { t: this.t, playing: this.playing, error: this.error };
    this.listeners.forEach((f) => f());
  }

  get total() {
    return this.graph ? totalDuration(this.graph) : this.cfg ? totalDuration(this.cfg) : 0;
  }

  setCanvas(c: HTMLCanvasElement | null) {
    this.canvas = c;
    this.rebuildRenderer();
    this.invalidate();
  }
  setData(cfg: SlideshowConfig, images: Map<string, HTMLImageElement>, w: WeddingData, graph?: import('./schema').SlideshowConfigV2 | null) {
    this.graph = graph || null;
    this.cfg = cfg;
    this.images = images;
    this.w = w;
    if (this.t > this.total) this.t = this.total;
    this.setVolume(cfg.music.volume ?? 1);
    this.setMusic(cfg.music.src);
    this.rebuildRenderer();
    this.invalidate();
  }
  private rebuildRenderer() {
    const generation=++this.rendererGeneration;
    this.renderer?.dispose(); this.renderer=null; this.error='';
    if(!this.canvas || !this.cfg || !this.w)return;
    const renderer=createSlideshowRenderer(this.canvas,this.graph || this.cfg,this.w);
    renderer.prepare().then(()=>{if(generation!==this.rendererGeneration){renderer.dispose();return;}this.renderer=renderer;this.invalidate();}).catch(error=>{if(generation===this.rendererGeneration){this.error=`Lỗi chuẩn bị xem trước: ${error.message}`;this.emit(true);}});
  }
  setMusic(src: string) {
    if (src === this.musicSrc) return;
    this.musicSrc = src; const generation=++this.musicGeneration;
    this.audio.pause(); this.audio.removeAttribute('src'); this.audio.load();
    if(this.synthUrl){URL.revokeObjectURL(this.synthUrl);this.synthUrl='';}
    if (!src) return;
    if(src.startsWith('synth:')){
      renderSynthWav(src.slice(6)).then(blob=>{if(generation!==this.musicGeneration || this.destroyed)return;this.synthUrl=URL.createObjectURL(blob);this.audio.src=this.synthUrl;if(this.playing)this.syncAudio(true);}).catch(error=>{if(generation===this.musicGeneration){this.error=`Không tạo được nhạc: ${error.message}`;this.emit(true);}});
    }else {this.audio.src = src; if (this.playing) this.syncAudio(true);}
  }
  setVolume(v: number) { this.volume=Math.max(0,Math.min(1,v)); this.audio.volume=this.volume; }
  setMuted(m: boolean) {
    this.muted = m;
    this.audio.muted = m;
  }

  invalidate() {
    this.dirty = true;
    this.kick();
  }

  private kick() {
    if (!this.raf && !this.destroyed) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
    }
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (this.destroyed) return;
    if (this.playing) {
      const dt = Math.min(100, now - this.last);
      this.t += dt;
      const total = this.total;
      if (this.t >= total) {
        if (this.loop && total > 0) {
          this.t = 0;
        } else {
          this.t = total;
          this.pause();
        }
      }
      this.dirty = true;
      if (now - this.lastSync > 500) this.syncAudio(false);
      this.audio.volume = this.volume * (this.loop ? 1 : Math.max(0, Math.min(1, (total - this.t) / 2000)));
    }
    this.last = now;
    if (this.dirty && this.canvas && this.cfg && this.w) {
      const renderer=this.renderer;
      if(renderer && !this.framePending){
        const t=this.t, generation=this.rendererGeneration;
        this.framePending=true; this.dirty=false;
        renderer.prepareFrame(t).then(()=>{if(generation===this.rendererGeneration)renderer.draw(t);}).catch(error=>{if(generation===this.rendererGeneration){this.error=`Lỗi xem trước: ${error.message}`;this.emit(true);}}).finally(()=>{this.framePending=false;if(this.dirty || this.playing)this.kick();});
      }
    }
    this.emit();
    if (this.playing) this.kick();
  };

  /** Đặt vị trí nhạc theo thời gian trình chiếu (nhạc lặp nếu ngắn hơn) */
  private syncAudio(force: boolean) {
    this.lastSync = performance.now();
    if (!this.musicSrc || !this.audio.getAttribute('src')) return;
    if (this.playing && this.audio.paused) this.audio.play().catch((error: Error) => { this.error=`Không phát được nhạc: ${error.message}`; this.emit(true); });
  }

  play() {
    if (this.playing || !this.cfg) return;
    if (this.t >= this.total - 50) this.t = 0;
    this.playing = true;
    this.syncAudio(true);
    this.kick();
    this.emit(true);
  }
  pause() {
    this.playing = false;
    this.audio.pause();
    this.emit(true);
  }
  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }
  seek(ms: number) {
    this.t = Math.max(0, Math.min(this.total, ms));
    if (this.playing) this.syncAudio(true);
    this.invalidate();
    this.emit(true);
  }

  destroy() {
    ++this.rendererGeneration; this.renderer?.dispose(); this.renderer=null;
    ++this.musicGeneration; if(this.synthUrl)URL.revokeObjectURL(this.synthUrl);
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.listeners.clear();
  }
}
