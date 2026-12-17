# Kiến trúc dự án Thiệp Cưới Online (dùng cá nhân)

Đọc kỹ file này trước khi sửa code.

## Nguyên tắc
- Tài nguyên tham chiếu được chọn phục vụ cục bộ tại `public/reference/`, quản lý qua registry và giữ provenance/quyền sử dụng theo nguồn. Không hotlink Invio, tải analytics hay chép HTML/runtime Next vào ứng dụng. Nhạc cũ tại `public/music` và nhạc người dùng tải lên được giữ riêng; trạng thái quyền tái sử dụng tài nguyên tham chiếu chưa được xác minh.
- Không đăng nhập. Trang quản trị có thể được bảo vệ bằng `ADMIN_KEY` (header `x-admin-key`, xem `src/lib/api.ts`) — mọi API ghi dữ liệu dùng `api.*` nên tự gửi kèm.
- Giao diện, chữ hiển thị: **tiếng Việt**. Comment code: tiếng Việt ngắn gọn.
- Không thêm thư viện npm mới nếu không thật cần. Đã có: react 18, react-router-dom 6, express 4, qrcode, @fontsource/*.
- TypeScript strict. Trước khi báo xong phải chạy `npx tsc -p tsconfig.json` sạch lỗi.
- Không sửa file ngoài phạm vi được giao. Nếu cần thêm route/menu: báo lại, người điều phối sẽ ghép.

## Chạy
- `npm run dev` → web: http://localhost:5173, API: http://localhost:3001 (Vite proxy `/api`, `/uploads`). Server dev có thể đang chạy sẵn — đừng chạy thêm bản thứ hai.
- `npm run build && npm start` → bản thật ở cổng 3000.

## Thư mục
- `server/index.mjs` — Express API, lưu JSON ở `data/db.json`, file tải lên ở `data/uploads` (phục vụ tại `/uploads/...`).
- `src/lib/types.ts` — kiểu dữ liệu `WeddingData` (thiệp). Trường `led?` và `slideshow?` là `Record<string, unknown>` dành cho module LED / trình chiếu tự định nghĩa kiểu riêng và ép kiểu khi đọc.
- `src/lib/api.ts` — `api.get(slug)`, `api.save(w)` (lưu cả thiệp), `api.upload(blob, type, ext)` → `{url}`.
- `src/lib/defaults.ts` — `normalize(w)` (luôn gọi sau `api.get`), `demoWedding(template)`.
- `src/lib/date.ts` — `parts(iso)`, `dotDate(iso)`, `viTime`, ...; `src/lib/lunar.ts` — `lunarText(iso)` → "Ngày 04 tháng 11 năm Bính Ngọ".
- `src/lib/music.ts` — `MUSIC_LIBRARY` (src, title).
- `src/lib/placeholder.ts` — `placeholder(seed, w, h, label)` → ảnh SVG tạm khi chưa có ảnh.
- `src/lib/image.ts` — `compressImage(file)`.
- `src/components/Layout.tsx` — `Header`, `Logo`, `AdminGate` (bọc trang quản trị), `Toast/useToast`.
- `src/components/Fields.tsx` — `Field`, `Text`, `Toggle`, `ImageField`, `GalleryField`, `ListEditor`, `useUploader`.
- `src/components/Device.tsx` — khung thiết bị thu nhỏ.
- `src/card/*` — bộ máy dựng thiệp; `src/themes/index.ts` — 19 mẫu (biến màu/font), `themes.css` nét riêng.
- `src/templates/generated/templates/` — 41 mẫu tham chiếu, mỗi mẫu một cặp `<id>.json` + `<id>.css` do `npm run import:templates` sinh (không sửa tay). Nạp riêng theo thiệp qua `src/templates/store.ts`: component dựng mẫu phải chờ `useReferenceTemplate(id)` / `loadReferenceTemplate(id)` rồi mới đọc `templates[id]`. CSS mẫu được chèn **trước** CSS của app (nhiều luật app cùng độ ưu tiên cố ý đè lên mẫu); đừng `import()` thẳng tệp CSS của mẫu.
- `src/templates/lazyPhotos.ts` — ảnh cưới trong phần nội dung chỉ tải khi khách cuộn gần tới.
- `server/assets.mjs` — gửi JS/CSS nén sẵn (`scripts/compress-build.mjs` tạo `.br`/`.gz` khi build) và thẻ preload cho mẫu của thiệp. `server/thumbs.mjs` — ảnh nhỏ của ảnh khách gửi (`data/uploads/thumbs`, cần FFmpeg; thiếu thì dùng ảnh gốc).
- `public/reference/optimized/` — bản nhẹ của vài ảnh nền nặng (`scripts/optimize-reference-images.mjs`); tệp gốc trong `files/` giữ nguyên.
- `src/styles/app.css` — CSS giao diện ứng dụng. Biến: `--ivory --petal --rose --rose-2 --plum --mute --line --serif --sans`. Class nút: `.ui-btn` (+ `.primary .sm .big .ghost .dashed`), `.seg-ui` (nhóm nút chọn, nút đang chọn `.on`), `.box`, `.grid2`, `.field`, `.toggle`, `.muted`, `.hint`, `.row`.
- Module mới để trong thư mục riêng (`src/led/`, `src/slideshow/`, …) kèm file CSS riêng, tiền tố class riêng (vd `.led-…`, `.ss-…`) để không đụng CSS khác.

## Mẫu trang quản trị
```tsx
export default function MyPage() {
  return <AdminGate><Inner /></AdminGate>;
}
function Inner() {
  const { slug = '' } = useParams();
  const [w, setW] = useState<WeddingData | null>(null);
  useEffect(() => { api.get(slug).then((d) => setW(normalize(d))); }, [slug]);
  // sửa → setW(...) rồi debounce api.save(next)
}
```
Trang công khai (khách / màn hình tại tiệc) không bọc `AdminGate`, chỉ dùng `api.get(slug)`.
