import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { assessEvidence, reviewFields } from '../../scripts/lib/parity-evidence.mjs';
import { createReviewServer } from '../../scripts/review-server.mjs';

const sha = (data: string) => crypto.createHash('sha256').update(data).digest('hex');

test('a rejection survives the next release check only while the evidence is unchanged', () => {
  const source = { baselineSha256: 'source' };
  const result = { baselineSha256: 'source', buildFingerprint: 'build', localSha256: 'image', passed: true };
  const previous = { ...result, visual: 'đạt', review: 'từ chối', reviewer: 'Lan', reviewedAt: '2026-12-04T00:00:00Z', reviewComment: 'lệch chữ' };
  expect(assessEvidence(source, result, previous, 'build')).toEqual({ visual: 'đạt', review: 'từ chối' });
  expect(assessEvidence(source, { ...result, passed: false }, { ...previous, visual: 'không đạt' }, 'build').review).toBe('từ chối');
  expect(assessEvidence(source, { ...result, localSha256: 'new' }, previous, 'build').review).toBe('chờ duyệt');
  expect(assessEvidence(source, result, { ...previous, reviewer: ' ' }, 'build').review).toBe('chờ duyệt');
  expect(reviewFields('từ chối', previous)).toEqual({ review: 'từ chối', reviewer: 'Lan', reviewedAt: previous.reviewedAt, reviewComment: 'lệch chữ' });
  expect(reviewFields('chờ duyệt', previous)).toEqual({ review: 'chờ duyệt', reviewer: null });
});

test('review server only writes decisions for images it served to that viewer and that are still current', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'review-tool-'));
  const manifestPath = path.join(root, 'manifest.json');
  const put = (file: string, data: string) => { const full = path.join(root, file); fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, data); };
  const row = (state: string, visual = 'đạt') => {
    put(`tests/visual/baselines/mau/${state}.png`, `source ${state}`);
    put(`test-results/images/${state}.png`, `local ${state}`);
    return { id: 'mau', viewport: '390x844', state, baseline: `mau/${state}.png`, baselineSha256: sha(`source ${state}`),
      localImage: `test-results/images/${state}.png`, localSha256: sha(`local ${state}`), buildFingerprint: 'build', visual, review: 'chờ duyệt', reviewer: null };
  };
  const rows = [row('closed'), row('open'), row('scroll-1', 'không đạt')];
  fs.writeFileSync(manifestPath, JSON.stringify({ rows, modules: {} }, null, 2) + '\n');
  const original = fs.readFileSync(manifestPath, 'utf8');
  const server = createReviewServer({ root, manifestPath });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const key = (r: { state: string }) => `templates:mau@390x844@${r.state}`;
  const hashes = (r: typeof rows[number]) => ({ baselineSha256: r.baselineSha256, localSha256: r.localSha256, buildFingerprint: r.buildFingerprint });
  const see = async (r: typeof rows[number], roles = ['baseline', 'local']) => {
    for (const role of roles) {
      const response = await fetch(`${base}/img?${new URLSearchParams({ key: key(r), role, client: 'me', sha: role === 'baseline' ? r.baselineSha256 : r.localSha256 })}`);
      expect(response.status).toBe(200);
      await response.arrayBuffer();
    }
  };
  const post = async (url: string, body: object, headers: Record<string, string> = {}) => {
    const response = await fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
    return response.status;
  };
  const decide = (r: typeof rows[number], decision = 'approve', extra: object = {}) =>
    post('/api/review', { client: 'me', key: key(r), decision, reviewer: 'Người thử', hashes: hashes(r), ...extra });
  const bulk = () => post('/api/review-template', { client: 'me', id: 'mau', reviewer: 'Người thử', rows: rows.map(r => ({ key: key(r), hashes: hashes(r) })) });
  try {
    expect(await decide(rows[0])).toBe(403);
    await see(rows[0], ['baseline']);
    expect(await decide(rows[0])).toBe(403);
    await see(rows[0]);
    expect(await decide(rows[0], 'approve', { client: 'other' })).toBe(403);
    expect(await decide(rows[0], 'approve', { reviewer: '  ' })).toBe(400);
    expect(await decide(rows[0], 'approve', { hashes: { ...hashes(rows[0]), localSha256: 'stale' } })).toBe(409);
    expect(await post('/api/review', {}, { Origin: 'http://evil.example' })).toBe(403);
    put(rows[0].localImage, 'changed on disk');
    expect(await decide(rows[0])).toBe(409);
    put(rows[0].localImage, 'local closed');
    await see(rows[2]);
    expect(await decide(rows[2])).toBe(422);
    expect(await bulk()).toBe(403); // còn dòng chưa xem
    expect(fs.readFileSync(manifestPath, 'utf8')).toBe(original);

    expect(await decide(rows[2], 'reject', { comment: 'lệch' })).toBe(200);
    await see(rows[1]);
    expect(await bulk()).toBe(200);
    const saved = JSON.parse(fs.readFileSync(manifestPath, 'utf8')).rows;
    expect(saved.map((r: any) => r.review)).toEqual(['đã duyệt', 'đã duyệt', 'từ chối']);
    expect(saved[2]).toMatchObject({ reviewer: 'Người thử', reviewComment: 'lệch' });
    expect(Date.parse(saved[0].reviewedAt)).toBeGreaterThan(0);
    expect(fs.readdirSync(root).filter(f => f.endsWith('.tmp'))).toEqual([]);
  } finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(root, { recursive: true, force: true });
  }
});
