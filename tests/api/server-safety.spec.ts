import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn, execFileSync } from 'node:child_process';
import { demoWedding } from '../../src/lib/defaults';

let child: ReturnType<typeof spawn>, dir: string, base: string;
test.describe.configure({ mode: 'serial' });
test.beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thiep-safety-'));
  const s = net.createServer();
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  const port = (s.address() as net.AddressInfo).port;
  await new Promise<void>((r) => s.close(() => r()));
  base = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, DATA_DIR: dir, PORT: String(port), ADMIN_KEY: 'test-key' }, stdio: 'pipe' });
  await expect.poll(async () => fetch(base + '/api/auth').then((r) => r.status).catch(() => 0)).toBe(200);
  expect((await call('/api/weddings', { ...demoWedding(), slug: 'safe' })).status).toBe(200);
});
test.afterAll(async () => {
  child?.kill('SIGTERM');
  await new Promise((r) => child?.once('exit', r));
  fs.rmSync(dir, { recursive: true, force: true });
});
const call = (url: string, body?: unknown, method = 'POST') => fetch(base + url, { method, headers: { 'content-type': 'application/json', 'x-admin-key': 'test-key' }, body: body === undefined ? undefined : JSON.stringify(body) });

test('anonymous_visitor_cannot_read_guest_list_or_replies', async () => {
  await call('/api/weddings/safe/guests', [{ name: 'Khách Riêng', phone: '0999888777', code: 'rieng' }], 'PUT');
  await call('/api/public/safe/rsvp', { name: 'Người đáp', phone: '0911222333' });
  for (const url of ['/api/weddings', '/api/weddings/safe/guests', '/api/weddings/safe/rsvps', '/api/weddings/safe/souvenir.zip', '/api/media']) expect((await fetch(base + url)).status, url).toBe(401);
  for (const url of ['/api/weddings/safe', '/api/public/safe/wishes?all=1', '/api/public/safe/photos?all=1']) {
    const text = await (await fetch(base + url)).text();
    expect(text, url).not.toMatch(/Khách Riêng|0999888777|0911222333|rieng/);
  }
});

test('names_of_object_prototype_are_not_invitations', async () => {
  for (const slug of ['constructor', '__proto__', 'toString']) expect((await fetch(`${base}/api/weddings/${slug}`)).status, slug).toBe(404);
});

test('oversized_or_broken_requests_say_what_is_wrong', async () => {
  const big = await fetch(base + '/api/public/safe/photos', { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: Buffer.alloc(16 * 1024 * 1024) });
  expect(big.status).toBe(413);
  expect((await big.json()).error).toContain('quá lớn (tối đa 15MB)');
  const broken = await fetch(base + '/api/public/safe/wishes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{hỏng' });
  expect(broken.status).toBe(400);
});

test('guest_uploads_are_served_without_content_sniffing', async () => {
  const up = await fetch(base + '/api/public/safe/photos', { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: '<script>alert(1)</script>' });
  const file = await fetch(base + (await up.json()).url);
  expect(file.headers.get('content-type')).toBe('image/jpeg');
  expect(file.headers.get('x-content-type-options')).toBe('nosniff');
});

test('souvenir_csv_neutralises_formulas', async () => {
  await call('/api/public/safe/wishes', { name: '=HYPERLINK("http://x","y")', message: '@SUM(1+1)' });
  const res = await fetch(base + '/api/weddings/safe/souvenir.zip', { headers: { 'x-admin-key': 'test-key' } });
  const file = path.join(dir, 'souvenir.zip');
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  const csv = execFileSync('unzip', ['-p', file, 'du-lieu/loi-chuc.csv'], { encoding: 'utf8' });
  expect(csv).toContain(`"'=HYPERLINK(""http://x"",""y"")","'@SUM(1+1)"`);
});

test('bank_details_are_hidden_from_guests_while_the_gift_section_is_off', async () => {
  const gift = { groom: { bankCode: 'VCB', accountNumber: '123456789', accountName: 'CHU RE', qrImage: '' }, bride: { bankCode: '', accountNumber: '', accountName: '', qrImage: '' } };
  for (const on of [false, true]) {
    const slug = `gift-${on ? 'on' : 'off'}`, w = demoWedding();
    expect((await call('/api/weddings', { ...w, slug, gift, sections: { ...w.sections, gift: on } })).status).toBe(200);
    const guest = await (await fetch(`${base}/api/weddings/${slug}`)).text();
    if (on) expect(guest).toContain('123456789'); else expect(guest).not.toContain('123456789');
    const owner = await (await fetch(`${base}/api/weddings/${slug}`, { headers: { 'x-admin-key': 'test-key' } })).text();
    expect(owner).toContain('123456789');
  }
});
