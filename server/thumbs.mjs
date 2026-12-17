// Ảnh nhỏ cho ảnh khách gửi (tường ảnh, lưới ảnh gần đây). Tạo nền bằng FFmpeg, lần lượt từng ảnh.
// Không có FFmpeg hoặc ảnh không đọc được thì thôi: nơi hiển thị tự dùng ảnh gốc.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// Ép đúng bộ đọc theo đuôi file và chỉ cho giao thức pipe: tệp khách gửi không thể bắt FFmpeg mở tệp hay địa chỉ khác.
const READERS = { webp: 'webp_pipe', jpg: 'jpeg_pipe', png: 'png_pipe' };
const SIZE = 480, TIMEOUT = 15_000;

function resize(input, output, reader) {
  return new Promise((resolve) => {
    const args = ['-hide_banner', '-loglevel', 'error', '-y', '-protocol_whitelist', 'pipe', '-f', reader, '-i', 'pipe:0',
      '-vf', `scale=w='min(${SIZE},iw)':h='min(${SIZE},ih)':force_original_aspect_ratio=increase`, '-frames:v', '1', '-q:v', '4', '-f', 'mjpeg', 'pipe:1'];
    const proc = spawn(process.env.FFMPEG_PATH || 'ffmpeg', args, { stdio: ['pipe', 'pipe', 'ignore'] });
    const chunks = [];
    const timer = setTimeout(() => proc.kill('SIGKILL'), TIMEOUT);
    proc.stdout.on('data', (c) => chunks.push(c));
    proc.stdin.on('error', () => {});
    proc.on('error', () => { clearTimeout(timer); resolve(false); });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0 || !chunks.length) return resolve(false);
      try { fs.writeFileSync(output, Buffer.concat(chunks)); resolve(true); } catch { resolve(false); }
    });
    const source = fs.createReadStream(input);
    source.on('error', () => proc.kill('SIGKILL'));
    source.pipe(proc.stdin);
  });
}

export function createThumbs(uploads) {
  const dir = path.join(uploads, 'thumbs'); // thư mục con: không lẫn vào thư viện ảnh của /api/media
  fs.mkdirSync(dir, { recursive: true });
  let queue = Promise.resolve();
  return {
    /** Gọi done(url) khi có ảnh nhỏ. */
    make(name, done) {
      const reader = READERS[path.extname(name).slice(1)];
      if (!reader) return;
      const thumb = `${path.parse(name).name}.jpg`;
      queue = queue.then(() => resize(path.join(uploads, name), path.join(dir, thumb), reader)).then((ok) => { if (ok) done(`/uploads/thumbs/${thumb}`); })
        .catch((e) => console.error('[thumb]', e.message));
    },
    remove(url) { if (url) fs.rm(path.join(dir, path.basename(url)), () => {}); },
  };
}
