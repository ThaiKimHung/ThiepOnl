// Nén sẵn JS/CSS trong dist/assets (.br, .gz) khi build; máy chủ chỉ việc gửi, không tốn CPU cho mỗi khách.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const dir = path.resolve('dist/assets');
let raw = 0, packed = 0;
for (const name of fs.readdirSync(dir).filter(f => /\.(js|css)$/.test(f))) {
  const file = path.join(dir, name), body = fs.readFileSync(file);
  if (body.length < 1024) continue;
  const br = zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: body.length } });
  fs.writeFileSync(`${file}.br`, br);
  fs.writeFileSync(`${file}.gz`, zlib.gzipSync(body, { level: 9 }));
  raw += body.length; packed += br.length;
}
console.log(`Nén JS/CSS: ${(raw / 1e6).toFixed(1)} MB → ${(packed / 1e6).toFixed(1)} MB (brotli)`);
