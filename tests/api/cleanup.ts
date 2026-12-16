import type { ChildProcess } from 'node:child_process';
import fs from 'node:fs';

export async function cleanupServer(child?: ChildProcess, dir?: string) {
  try {
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
      await new Promise<void>((resolve, reject) => {
        const finish = () => {
          clearTimeout(forceKill);
          clearTimeout(deadline);
          child.off('exit', finish);
          resolve();
        };
        const forceKill = setTimeout(() => child.kill('SIGKILL'), 3000);
        const deadline = setTimeout(() => {
          reject(new Error('Test server did not exit within 5 seconds'));
          finish();
        }, 5000);
        child.once('exit', finish);
        child.kill('SIGTERM');
      });
    }
  } finally {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
}
