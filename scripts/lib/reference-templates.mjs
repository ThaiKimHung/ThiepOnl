// Đọc/ghi dữ liệu 41 mẫu tham chiếu: mỗi mẫu một cặp <id>.json + <id>.css để khách chỉ tải mẫu của thiệp đang mở.
// _base.css: font, lớp nền và keyframes tên chung (không băm), nạp cùng ứng dụng.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

export const TEMPLATE_DIR = 'src/templates/generated/templates';

export function readReferenceTemplates(root = '.') {
  const dir = path.join(root, TEMPLATE_DIR);
  return Object.fromEntries(fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))]));
}

/** Chia CSS đã sinh: luật mang [data-reference-template="id"] về đúng mẫu, còn lại vào phần chung. */
export function splitTemplateCss(css, data) {
  const postcss = require('postcss');
  const rules = Object.fromEntries(Object.keys(data).map(id => [id, []]));
  const base = [], frames = new Map();
  const shared = new Set();
  for (const node of postcss.parse(css).nodes) {
    const text = node.toString();
    // Tên keyframes có băm (style_x__AbC) là duy nhất toàn bộ mẫu. Tên chung (rise, spin…) có thể trùng card.css/themes.css
    // nên giữ nguyên chỗ đứng trước các tệp đó, không để mẫu nạp sau ghi đè.
    if (node.type === 'atrule' && /keyframes$/.test(node.name) && /__/.test(node.params)) {
      if (!frames.has(node.params)) frames.set(node.params, new Set());
      frames.get(node.params).add(text);
      continue;
    }
    if (node.type === 'atrule' && /keyframes$/.test(node.name)) { // nguồn lặp lại cùng khối ở mọi mẫu
      if (!shared.has(text)) base.push(text);
      shared.add(text);
      continue;
    }
    const ids = new Set([...text.matchAll(/\[data-reference-template="([^"]+)"\]/g)].map(m => m[1]));
    if (ids.size > 1) throw new Error(`Luật CSS dùng chung nhiều mẫu: ${[...ids].join(', ')}`);
    const [id] = ids;
    if (id) rules[id].push(text); else base.push(text);
  }
  const files = {};
  const placed = new Set();
  for (const [id, list] of Object.entries(rules)) {
    const text = list.join('\n');
    const words = new Set((text + JSON.stringify(data[id])).match(/[\w-]+/g));
    const own = [...frames].filter(([name]) => words.has(name));
    own.forEach(([name]) => placed.add(name));
    files[id] = [text, ...own.flatMap(([, defs]) => [...defs])].join('\n') + '\n';
  }
  for (const [name, defs] of frames) if (!placed.has(name)) base.push(...defs);
  return { base: base.join('\n') + '\n', files };
}

export function writeReferenceTemplates(data, css, root = '.') {
  const dir = path.join(root, TEMPLATE_DIR);
  const { base, files } = splitTemplateCss(css, data);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '_base.css'), base);
  for (const [id, item] of Object.entries(data)) {
    fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(item));
    fs.writeFileSync(path.join(dir, `${id}.css`), files[id]);
  }
}
