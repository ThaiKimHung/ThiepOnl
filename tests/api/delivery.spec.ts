import { cleanupServer } from './cleanup';
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn, execFileSync } from 'node:child_process';
import { demoWedding } from '../../src/lib/defaults';

// Máy chủ gửi bản build đã nén, gợi ý tải sớm mẫu của thiệp và tạo ảnh nhỏ cho ảnh khách gửi. Cần dist/ đã build.
let child: ReturnType<typeof spawn>, dir: string, base: string;
test.describe.configure({ mode: 'serial' });
test.beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thiep-delivery-'));
  const s = net.createServer();
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  const port = (s.address() as net.AddressInfo).port;
  await new Promise<void>((r) => s.close(() => r()));
  base = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, DATA_DIR: dir, PORT: String(port), ADMIN_KEY: '' }, stdio: 'pipe' });
  await expect.poll(async () => fetch(base + '/api/auth').then((r) => r.status).catch(() => 0)).toBe(200);
  for (const [slug, template] of [['moi', 'invio:huong-cang'], ['cu', 'thu-tay'], ['la', 'invio:../../package']]) {
    const res = await fetch(base + '/api/weddings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...demoWedding(template), slug }) });
    expect(res.status).toBe(200);
  }
});
test.afterAll(() => cleanupServer(child, dir));

test('built_scripts_and_styles_are_sent_compressed_and_intact', async () => {
  const html = await (await fetch(base + '/t/moi')).text();
  const files = [...html.matchAll(/\/assets\/[\w.-]+\.(?:js|css)/g)].map((m) => m[0]);
  expect(files.length).toBeGreaterThan(2);
  for (const file of new Set(files)) {
    const original = fs.readFileSync(path.join('dist', file));
    for (const encoding of ['br', 'gzip', 'identity']) {
      const res = await fetch(base + file, { headers: { 'accept-encoding': encoding } });
      expect(res.headers.get('content-encoding'), `${file} ${encoding}`).toBe(encoding === 'identity' ? null : encoding);
      expect(res.headers.get('vary')).toContain('Accept-Encoding');
      expect(res.headers.get('cache-control')).toContain('immutable');
      expect(res.headers.get('content-type')).toContain(file.endsWith('.css') ? 'text/css' : 'javascript');
      expect(Buffer.from(await res.arrayBuffer()).equals(original), `${file} ${encoding}`).toBe(true);
    }
  }
});

test('invitation_page_preloads_only_its_own_template', async () => {
  const links = async (slug: string) => [...(await (await fetch(`${base}/t/${slug}`)).text()).matchAll(/<link rel="(?:modulepreload|preload)"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
  const own = await links('moi');
  expect(own).toHaveLength(2);
  for (const href of own) { expect(href).toContain('huong-cang'); expect((await fetch(base + href)).status).toBe(200); }
  expect(await links('cu')).toEqual([]);
  expect(await links('la')).toEqual([]);
});

test('guest_photos_get_a_small_copy_that_is_removed_with_the_photo', async () => {
  const file = path.join(dir, 'big.jpg');
  execFileSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1600x1000:d=1', '-frames:v', '1', file]);
  const photo = await (await fetch(base + '/api/public/moi/photos', { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: fs.readFileSync(file) })).json();
  const list = async () => (await (await fetch(base + '/api/public/moi/photos')).json()) as { id: string; url: string; thumb?: string }[];
  await expect.poll(async () => (await list())[0].thumb, { timeout: 15_000 }).toBeTruthy();
  const { thumb } = (await list())[0];
  const small = Buffer.from(await (await fetch(base + thumb)).arrayBuffer());
  fs.writeFileSync(path.join(dir, 'small.jpg'), small);
  expect(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', path.join(dir, 'small.jpg')], { encoding: 'utf8' }).trim()).toBe('768,480');
  // Ảnh nhỏ không lẫn vào thư viện của trang soạn.
  expect(((await (await fetch(base + '/api/media')).json()) as { url: string }[]).filter((m) => m.url.includes('thumb'))).toEqual([]);
  await fetch(`${base}/api/photos/${photo.id}`, { method: 'DELETE' });
  await expect.poll(() => fs.readdirSync(path.join(dir, 'uploads/thumbs'))).toEqual([]);
});

test('unreadable_guest_photo_keeps_the_original_only', async () => {
  // Nội dung kiểu danh sách phát: FFmpeg không được đoán định dạng rồi mở địa chỉ bên trong.
  const trap = '#EXTM3U\n#EXT-X-MEDIA-SEQUENCE:0\n#EXTINF:1.0,\nfile:///etc/hosts\n#EXT-X-ENDLIST\n';
  for (const body of [trap, 'không phải ảnh']) await fetch(base + '/api/public/cu/photos', { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body });
  const good = path.join(dir, 'ok.png');
  execFileSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=red:s=50x40:d=1', '-frames:v', '1', good]);
  await fetch(base + '/api/public/cu/photos', { method: 'POST', headers: { 'content-type': 'image/png' }, body: fs.readFileSync(good) });
  const list = async () => (await (await fetch(base + '/api/public/cu/photos')).json()) as { url: string; thumb?: string }[];
  await expect.poll(async () => (await list()).filter((p) => p.thumb).length, { timeout: 15_000 }).toBe(1);
  expect((await list()).filter((p) => !p.thumb)).toHaveLength(2);
});
