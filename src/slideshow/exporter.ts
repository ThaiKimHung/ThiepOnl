// Xuất video: vẽ từng khung lên canvas ẩn + MediaRecorder, ghép nhạc bằng WebAudio.
import type { WeddingData } from '../lib/types';
import type { SlideshowConfig } from './types';
import { outputSize } from './types';
import { ensureFonts, renderFrame, totalDuration } from './engine';

const MIME_CANDIDATES = [
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4;codecs=avc1',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp8',
  'video/webm',
];

export function canExport(): boolean {
  return typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;
}

/** Định dạng tốt nhất trình duyệt hỗ trợ (ưu tiên MP4) */
export function pickMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  return MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m)) || '';
}
export const extOf = (mime: string) => (mime.startsWith('video/mp4') ? 'mp4' : 'webm');

const BITRATE = { '720p': 6e6, '1080p': 12e6, '2k': 20e6, '4k': 40e6 } as const;

export interface ExportJob {
  cancel: () => void;
  done: Promise<{ blob: Blob; ext: string } | null>;
}

export function exportVideo(
  cfg: SlideshowConfig,
  images: Map<string, HTMLImageElement>,
  w: WeddingData,
  onProgress: (p: number) => void,
): ExportJob {
  let cancelled = false;
  let raf = 0;
  let recorder: MediaRecorder | null = null;
  let actx: AudioContext | null = null;
  let stream: MediaStream | null = null;

  const cleanup = () => {
    cancelAnimationFrame(raf);
    stream?.getTracks().forEach((t) => t.stop());
    actx?.close().catch(() => undefined);
    actx = null;
  };

  const done = (async () => {
    await ensureFonts();
    const { w: W, h: H } = outputSize(cfg.resolution, cfg.aspect);
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d', { alpha: false })!;
    renderFrame(ctx, cfg, 0, images, w);

    const total = totalDuration(cfg);
    const mime = pickMime();
    if (!mime) throw new Error('Trình duyệt không hỗ trợ ghi video (MediaRecorder).');

    const vstream = canvas.captureStream(30);
    const tracks: MediaStreamTrack[] = [...vstream.getVideoTracks()];

    // Nhạc: giải mã cả file → BufferSource (bắt đầu chính xác, lặp nếu ngắn) → gain (fade-out 2s) → stream
    let source: AudioBufferSourceNode | null = null;
    let gain: GainNode | null = null;
    if (cfg.music.src) {
      try {
        const buf = await fetch(cfg.music.src).then((r) => {
          if (!r.ok) throw new Error('nhạc');
          return r.arrayBuffer();
        });
        actx = new AudioContext();
        const audio = await actx.decodeAudioData(buf);
        source = actx.createBufferSource();
        source.buffer = audio;
        source.loop = true;
        gain = actx.createGain();
        const dest = actx.createMediaStreamDestination();
        source.connect(gain).connect(dest);
        tracks.push(...dest.stream.getAudioTracks());
      } catch {
        source = null; // không có nhạc vẫn xuất được
      }
    }
    if (cancelled) {
      vstream.getTracks().forEach((t) => t.stop());
      return null;
    }
    stream = new MediaStream(tracks);
    const hasAudio = stream.getAudioTracks().length > 0;
    let useMime = mime;
    if (!hasAudio) useMime = mime.replace(/,(mp4a\.40\.2|opus)/, '');
    if (!MediaRecorder.isTypeSupported(useMime)) useMime = mime;
    recorder = new MediaRecorder(stream, {
      mimeType: useMime,
      videoBitsPerSecond: BITRATE[cfg.resolution],
      audioBitsPerSecond: 192000,
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size) chunks.push(e.data);
    };
    const stopped = new Promise<void>((resolve, reject) => {
      recorder!.onstop = () => resolve();
      recorder!.onerror = (e) => reject((e as unknown as { error?: Error }).error || new Error('Lỗi khi ghi video'));
    });

    if (actx && actx.state === 'suspended') await actx.resume().catch(() => undefined);
    recorder.start(1000);
    const t0 = performance.now();
    if (actx && source && gain) {
      const now = actx.currentTime;
      const end = now + total / 1000;
      gain.gain.setValueAtTime(1, now);
      gain.gain.setValueAtTime(1, Math.max(now, end - 2));
      gain.gain.linearRampToValueAtTime(0, end);
      source.start(now);
      source.stop(end + 0.3);
    }

    // vẽ theo thời gian thực
    await new Promise<void>((resolve) => {
      const step = () => {
        if (cancelled) return resolve();
        const t = performance.now() - t0;
        renderFrame(ctx, cfg, Math.min(t, total), images, w);
        onProgress(Math.min(1, t / total));
        if (t >= total + 300) return resolve();
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    });

    if (recorder.state !== 'inactive') recorder.stop();
    await stopped.catch((e) => {
      if (!cancelled) throw e;
    });
    cleanup();
    if (cancelled) return null;
    onProgress(1);
    return { blob: new Blob(chunks, { type: useMime.split(';')[0] }), ext: extOf(useMime) };
  })().catch((e) => {
    cleanup();
    throw e;
  });

  return {
    cancel: () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      cleanup();
    },
    done,
  };
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
