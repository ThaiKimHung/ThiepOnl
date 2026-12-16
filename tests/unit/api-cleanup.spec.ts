import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cleanupServer } from '../api/cleanup';

test('cleanup handles setup failure before server spawn', async () => {
  await cleanupServer();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thiep-cleanup-'));
  await cleanupServer(undefined, dir);
  expect(fs.existsSync(dir)).toBe(false);
});

test('cleanup skips a server that has already exited', async () => {
  const child = spawn(process.execPath, ['-e', 'process.exit(0)']);
  await once(child, 'exit');
  await cleanupServer(child);
  expect(child.killed).toBe(false);
});
