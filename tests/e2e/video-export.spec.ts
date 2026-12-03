import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import net from 'node:net';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { demoWedding } from '../../src/lib/defaults';

// export_survives_background_cancel_restart: server riêng (DATA_DIR tạm, cổng ngẫu nhiên) vì cần kill/khởi động lại.
test.describe.configure({ mode: 'serial', timeout: 150_000 });

type Job = { id: string; status: 'queued'|'running'|'done'|'cancelled'|'error'; progress: number; error?: string; fileName?: string };
type Probe = { streams: Array<Record<string, any>>; format: Record<string, any> };
let dir = '', base = '', port = 0, server: ChildProcess | null = null, serverLog = '';
const FRAME = 1 / 30;

async function freePort() { const s = net.createServer(); await new Promise<void>(r => s.listen(0, '127.0.0.1', r)); const p = (s.address() as net.AddressInfo).port; await new Promise<void>(r => s.close(() => r())); return p; }
async function startServer() {
  serverLog = '';
  const child = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, DATA_DIR: dir, PORT: String(port), NODE_ENV: 'production', ADMIN_KEY: '' }, stdio: ['ignore', 'ignore', 'pipe'] });
  child.stderr!.on('data', d => { serverLog = (serverLog + d).slice(-4000); });
  server = child;
  await expect.poll(() => fetch(base + '/api/auth').then(r => r.status).catch(() => 0), { timeout: 20_000, message: 'server không khởi động: ' + serverLog }).toBe(200);
}
async function stopServer(signal: NodeJS.Signals) {
  const child = server; server = null;
  if (!child || child.exitCode !== null || child.signalCode) return;
  const exited = new Promise(r => child.once('exit', r)); child.kill(signal); await exited;
}
const api = (url: string, body?: unknown, method = body === undefined ? 'GET' : 'POST') => fetch(base + url, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
const getJob = async (id: string): Promise<Job> => (await api(`/api/exports/${id}`)).json();
async function waitStatus(id: string, status: Job['status'], timeout = 120_000) {
  let job!: Job;
  await expect.poll(async () => { job = await getJob(id); return job.status; }, { timeout, intervals: [200, 500, 1000], message: `job ${id} phải về ${status}` }).toBe(status);
  return job;
}
/** Chờ job đang chạy thật: FFmpeg đã nhận frame (tiến độ > 0 và có file .part). */
async function waitEncoding(id: string) {
  await expect.poll(async () => { const j = await getJob(id); return j.status === 'running' && j.progress > 0 && fs.existsSync(path.join(dir, 'exports', id, 'output.part.mp4')); }, { timeout: 60_000, intervals: [100] }).toBe(true);
}
const jobFiles = (id: string) => fs.existsSync(path.join(dir, 'exports', id)) ? fs.readdirSync(path.join(dir, 'exports', id)).sort() : [];
/** Tiến trình con (FFmpeg) còn sống có đường dẫn job trong tham số. */
function processesFor(id: string) { try { return execFileSync('pgrep', ['-f', path.join(dir, 'exports', id)], { encoding: 'utf8' }).trim().split('\n').filter(Boolean); } catch { return []; } }
async function expectCleaned(id: string) {
  await expect.poll(() => jobFiles(id), { timeout: 15_000, message: 'chỉ còn job.json, không file tạm/snapshot/mp4 dở' }).toEqual(['job.json']);
  await expect.poll(() => processesFor(id), { timeout: 15_000, message: 'FFmpeg của job phải dừng' }).toEqual([]);
}
async function downloadApi(id: string, name: string) {
  const res = await api(`/api/exports/${id}/file`); expect(res.status).toBe(200);
  const file = path.join(dir, name); fs.writeFileSync(file, Buffer.from(await res.arrayBuffer())); return file;
}
function probe(file: string): Probe {
  // Không chấp nhận WebM/Matroska đội đuôi .mp4: kiểm cả magic bytes lẫn ffprobe.
  const head = fs.readFileSync(file).subarray(0, 12);
  expect(head.readUInt32BE(0), 'không phải EBML/WebM').not.toBe(0x1a45dfa3);
  expect(head.subarray(4, 8).toString('latin1')).toBe('ftyp');
  const result = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', file], { encoding: 'utf8' })) as Probe;
  expect(result.format.format_name).toMatch(/mp4|mov/);
  expect(result.format.format_name).not.toMatch(/webm|matroska/);
  return result;
}
function expectVideo(p: Probe, width: number, height: number, seconds: number) {
  const video = p.streams.find(s => s.codec_type === 'video');
  expect(video).toMatchObject({ codec_name: 'h264', pix_fmt: 'yuv420p', width, height, r_frame_rate: '30/1' });
  expect(Number(video!.nb_read_frames)).toBe(Math.ceil(seconds * 30));
  expect(Math.abs(Number(video!.duration) - seconds)).toBeLessThanOrEqual(FRAME + 1e-3);
  expect(Math.abs(Number(p.format.duration) - seconds)).toBeLessThanOrEqual(FRAME + 0.01);
}

const slideshow = (duration: number, music: boolean, resolution: string) => ({
  preset: 'album', aspect: '16:9', resolution, uploads: [], bg: '#222233', accent: '#ffccaa', overlays: [],
  scenes: [{ id: 's1', layout: 'intro', text: { kicker: 'Thiệp cưới', title: 'Nguyễn Ánh & Trần Nguyệt', body: '12.12.2026' }, photos: [], duration, transition: 'fade', motion: 'still' }],
  music: music ? { src: '/music/pachelbel-canon.m4a', title: 'Canon', volume: 1 } : { src: '', title: '', volume: 1 },
});
const editor = async (page: Page, slug: string) => {
  await page.goto(`${base}/trinh-chieu/${slug}`);
  await page.getByRole('button', { name: 'Xuất', exact: true }).click();
  return page.locator('.ss-side');
};
const uiJobId = (page: Page, slug: string) => page.evaluate(k => localStorage.getItem(k), `thiep-export-slideshow-${slug}`);
const revision = async (slug: string) => ((await (await api(`/api/weddings/${slug}`)).json()).revision || 0) as number;

test.beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thiep-video-export-')); port = await freePort(); base = `http://127.0.0.1:${port}`;
  await startServer();
  for (const [slug, show] of [['nhac', slideshow(1, true, '1080p')], ['khong-nhac', slideshow(1, false, '4k')], ['huy', slideshow(3, false, '720p')]] as const)
    expect((await api('/api/weddings', { ...demoWedding(), slug, slideshow: show })).ok).toBeTruthy();
});
test.afterAll(async () => { await stopServer('SIGTERM'); fs.rmSync(dir, { recursive: true, force: true }); });

test('ui_1080p_with_music_finishes_while_tab_is_in_background', async ({ page, context }) => {
  const side = await editor(page, 'nhac');
  await expect(side.getByLabel('Độ phân giải')).toHaveValue('1080p');
  await side.getByRole('button', { name: 'Xuất video', exact: true }).click();
  await expect(side.getByText(/Đang xuất/)).toBeVisible();
  const id = (await uiJobId(page, 'nhac'))!; expect(id).toMatch(/^[a-f0-9]{32}$/);
  // Đưa tab soạn ra nền: ẩn trang và mở tab khác lên trước.
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  const other = await context.newPage(); await other.goto(base + '/'); await other.bringToFront();
  const job = await waitStatus(id, 'done');
  expect(job.fileName).toBe('slideshow-nhac.mp4');
  await other.close(); await page.bringToFront();
  const downloading = page.waitForEvent('download');
  await side.getByRole('button', { name: 'Tải video MP4' }).click();
  const download = await downloading; expect(download.suggestedFilename()).toBe('slideshow-nhac.mp4');
  const file = path.join(dir, 'ui-download.mp4'); await download.saveAs(file);
  expect(fs.readFileSync(file).equals(fs.readFileSync(path.join(dir, 'exports', id, 'output.mp4')))).toBe(true);
  const p = probe(file); expectVideo(p, 1920, 1080, 1);
  const audio = p.streams.find(s => s.codec_type === 'audio');
  expect(audio).toMatchObject({ codec_name: 'aac', sample_rate: '48000' });
  expect(jobFiles(id)).toEqual(['job.json', 'output.mp4']);
});

test('api_short_4k_has_no_fake_audio_stream', async () => {
  const res = await api('/api/weddings/khong-nhac/exports', { kind: 'slideshow', baseRevision: await revision('khong-nhac'), resolution: '4k', aspect: '16:9', durationSeconds: 0.2 });
  expect(res.status).toBe(202); const { id } = await res.json();
  await waitStatus(id, 'done');
  const p = probe(await downloadApi(id, '4k.mp4')); expectVideo(p, 3840, 2160, 0.2);
  expect(p.streams.filter(s => s.codec_type === 'audio')).toEqual([]);
});

test('cancel_running_job_cleans_up_then_retry_succeeds', async ({ page }) => {
  const side = await editor(page, 'huy');
  await side.getByRole('button', { name: 'Xuất video', exact: true }).click();
  await expect(side.getByText(/Đang xuất/)).toBeVisible();
  const id = (await uiJobId(page, 'huy'))!;
  await waitEncoding(id);
  expect(processesFor(id).length, 'FFmpeg đang chạy trước khi hủy').toBeGreaterThan(0);
  await side.getByRole('button', { name: 'Huỷ' }).click();
  await expect(side.getByText('Đã huỷ xuất video.')).toBeVisible();
  expect((await getJob(id)).status).toBe('cancelled');
  expect((await api(`/api/exports/${id}/file`)).status).toBe(409);
  await expectCleaned(id);
  // Huỷ là trạng thái cuối: không bị worker ghi đè thành done/error sau đó.
  expect((await getJob(id)).status).toBe('cancelled');

  await side.getByRole('button', { name: 'Xuất lại video' }).click();
  await expect.poll(() => uiJobId(page, 'huy')).not.toBe(id);
  const retry = (await uiJobId(page, 'huy'))!;
  await waitStatus(retry, 'done');
  await expect(side.getByRole('button', { name: 'Tải video MP4' })).toBeVisible();
  expectVideo(probe(await downloadApi(retry, 'retry.mp4')), 1280, 720, 3);
});

test('server_crash_sigkill_marks_running_job_interrupted_and_ui_can_retry', async ({ page }) => {
  const res = await api('/api/weddings/nhac/exports', { kind: 'slideshow', baseRevision: await revision('nhac'), resolution: '1080p', aspect: '16:9', durationSeconds: 3 });
  expect(res.status).toBe(202); const { id } = await res.json();
  await waitEncoding(id);
  await stopServer('SIGKILL');
  // Đĩa vẫn ghi running: chưa ai kịp đánh dấu.
  expect(JSON.parse(fs.readFileSync(path.join(dir, 'exports', id, 'job.json'), 'utf8')).status).toBe('running');
  await startServer();
  const job = await getJob(id);
  expect(job.status).toBe('error'); expect(job.error).toMatch(/gián đoạn/);
  expect(job.fileName).toBeUndefined();
  expect((await api(`/api/exports/${id}/file`)).status).toBe(409);
  await expectCleaned(id);
  expect((await getJob(id)).status).toBe('error');

  // UI nhớ job cũ → hiện lỗi và cho xuất lại.
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), ['thiep-export-slideshow-nhac', id] as [string, string]);
  const side = await editor(page, 'nhac');
  await expect(side.getByText(/gián đoạn/)).toBeVisible();
  await side.getByRole('button', { name: 'Xuất lại video' }).click();
  await expect.poll(() => uiJobId(page, 'nhac')).not.toBe(id);
  const retry = (await uiJobId(page, 'nhac'))!;
  await waitStatus(retry, 'done');
  const p = probe(await downloadApi(retry, 'after-crash.mp4')); expectVideo(p, 1920, 1080, 1);
  expect(p.streams.some(s => s.codec_type === 'audio' && s.codec_name === 'aac')).toBe(true);
});

test('graceful_sigterm_marks_running_job_interrupted_and_api_retry_succeeds', async () => {
  const res = await api('/api/weddings/nhac/exports', { kind: 'slideshow', baseRevision: await revision('nhac'), resolution: '1080p', aspect: '16:9', durationSeconds: 3 });
  expect(res.status).toBe(202); const { id } = await res.json();
  await waitEncoding(id);
  await stopServer('SIGTERM');
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'exports', id, 'job.json'), 'utf8'));
  expect(saved.status).toBe('error'); expect(saved.error).toMatch(/gián đoạn/);
  await startServer();
  const job = await getJob(id);
  expect(job.status).toBe('error'); expect((await api(`/api/exports/${id}/file`)).status).toBe(409);
  await expectCleaned(id);

  const again = await api('/api/weddings/nhac/exports', { kind: 'slideshow', baseRevision: await revision('nhac'), resolution: '1080p', aspect: '16:9', durationSeconds: 0.5 });
  expect(again.status).toBe(202); const retry = (await again.json()).id as string;
  await waitStatus(retry, 'done');
  const p = probe(await downloadApi(retry, 'after-sigterm.mp4')); expectVideo(p, 1920, 1080, 0.5);
  expect(p.streams.some(s => s.codec_type === 'audio' && s.codec_name === 'aac')).toBe(true);
});
