import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

// Safari trước 16.4 không hiểu lookbehind trong regex: tệp JS lỗi cú pháp khi nạp và thiệp trắng trang.
test('app source uses no regex lookbehind', () => {
  const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []);
  const code = (file: string) => fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  expect(walk('src').filter((file) => /\(\?<[=!]/.test(code(file)))).toEqual([]);
});
