// Tạo bản nhẹ cho vài ảnh nền rất nặng của mẫu tham chiếu. Tệp gốc giữ nguyên (provenance theo mã băm); chỉ CSS sinh ra dùng bản nhẹ.
// Chạy khi đổi danh sách dưới đây, rồi chạy lại npm run import:templates. Cần FFmpeg có libwebp.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const LOSSLESS = ['-c:v', 'libwebp', '-lossless', '1', '-compression_level', '6'];
const IMAGES = [
  { file: '4dccf07008613169c698c0ffd573af03a0829f2d150284563296b762c1fce46d.png', note: 'WebP không mất dữ liệu', args: LOSSLESS },
  { file: 'd60024fdbe5810a6b9f31209786ad6876445a0d96069207404c19d9892d5da37.png', note: 'WebP không mất dữ liệu', args: LOSSLESS },
  // Giấy nền nằm dưới lớp phủ 88% nên không cần tới 4795px.
  { file: '9129661028c696190b4a48ddad5b8d82641f5141b5a1c41f83a479ba4ae109a1.webp', note: 'thu nhỏ còn 2400px, WebP chất lượng 80', args: ['-vf', 'scale=2400:-2:flags=lanczos', '-c:v', 'libwebp', '-quality', '80', '-compression_level', '6'] },
];
const dir = 'public/reference/optimized';
fs.mkdirSync(dir, { recursive: true });
const index = {};
for (const { file, note, args } of IMAGES) {
  const from = `public/reference/files/${file}`, name = `${file.split('.')[0].slice(0, 16)}.webp`;
  execFileSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-v', 'error', '-y', '-i', from, '-frames:v', '1', ...args, `${dir}/${name}`]);
  index[`/reference/files/${file}`] = { localUrl: `/reference/optimized/${name}`, note };
  console.log(name, fs.statSync(from).size, '→', fs.statSync(`${dir}/${name}`).size);
}
fs.writeFileSync('public/reference/optimized.json', JSON.stringify(index, null, 2) + '\n');
