# Thiệp Cưới Online — bản dùng cá nhân

Web tạo thiệp cưới dùng cá nhân với 41 mẫu tham chiếu và 19 mẫu cũ, thư viện ảnh/nhạc cục bộ,
xác nhận tham dự, lời chúc, QR mừng cưới, link riêng từng khách, ảnh khách gửi và gói lưu niệm.
Trình chiếu có 28 layout; LED có ba mẫu tham chiếu và tám cảnh cũ. Không có tài khoản hoặc thanh toán.

Phần tương đồng hình ảnh với nguồn đang được kiểm chứng; xem [kế hoạch và tiến độ](docs/superpowers/plans/2026-12-02-invio-personal-parity.md).

## Chạy trên máy

Cần Node.js 20 trở lên. Xuất MP4 cần FFmpeg có `libx264` và Chromium của Playwright:

```bash
brew install ffmpeg              # macOS
npm install
npx playwright install chromium
```

Có thể đặt `FFMPEG_PATH` và `CHROMIUM_PATH` nếu dùng bản cài riêng. Dockerfile đã khai báo Chromium và FFmpeg cho môi trường chạy.

```bash
npm install
npm run dev
```

Mở [localhost:5173](http://localhost:5173)

- Trang chủ → **Tạo thiệp** → chọn mẫu, điền tên → vào **trình soạn** (tự lưu).
- **Gửi thiệp & khách mời** → trang quản lý: xác nhận tham dự, lời chúc, danh sách khách (link riêng),
  ảnh khách gửi, link/QR gửi thiệp, tải gói lưu niệm.
- Dữ liệu lưu trong thư mục `data/` (`db.json` + ảnh/nhạc tải lên ở `data/uploads`).
  **Sao lưu thư mục này** là giữ được toàn bộ.

## Các đường dẫn

| Đường dẫn | Dùng cho |
|---|---|
| `/t/<ten-thiep>` | Link thiệp gửi khách |
| `/t/<ten-thiep>?g=<ma>` | Link riêng từng khách (lấy trong trang quản lý → Khách mời) |
| `/t/<ten-thiep>?ben=nha-trai` / `?ben=nha-gai` | Link riêng cho khách mỗi bên |
| `/t/<ten-thiep>?ten=Anh%20Nam` | Link có tên khách gõ tay, không cần danh sách |
| `/anh/<ten-thiep>` | Khách gửi ảnh (in QR đặt bàn) |
| `/tuong-anh/<ten-thiep>` | Tường ảnh chiếu tại tiệc |
| `/led/<ten-thiep>` · `/led/<ten-thiep>/chieu` | Soạn / chiếu màn hình LED |
| `/trinh-chieu/<ten-thiep>` | Trình chiếu ảnh & xuất video |
| `/soan/<ten-thiep>` · `/quan-ly/<ten-thiep>` | Trình soạn · quản lý |

## Đưa lên mạng để gửi cho khách

Khi chạy ở `localhost`, chỉ máy bạn mở được. Để khách mở được link cần đưa web lên mạng.
**Nên đặt mã quản lý** để khách có link không vào được trang soạn/quản lý:

```bash
npm run build
ADMIN_KEY=ma-bi-mat-cua-ban npm start      # chạy ở cổng 3000
```

Lần đầu mở trang soạn sẽ hỏi mã này (nhập một lần trên mỗi máy).

**Cách 1 — nhanh nhất, chạy từ máy nhà (máy phải luôn bật):**

```bash
brew install cloudflared
cloudflared tunnel --url http://localhost:3000
```

Lệnh in ra một link `https://….trycloudflare.com` — đó là địa chỉ web của bạn.
(Link tạm đổi mỗi lần chạy; muốn link cố định thì tạo Cloudflare Tunnel có tên miền riêng.)

**Cách 2 — thuê máy chủ (VPS) hoặc dịch vụ có ổ đĩa lưu trữ** (Railway, Fly.io, VPS bất kỳ…):

```bash
docker build -t thiep .
docker run -d -p 80:3000 -e ADMIN_KEY=ma-bi-mat -v $(pwd)/data:/app/data --restart unless-stopped thiep
```

Quan trọng: thư mục `data` phải được giữ lại giữa các lần khởi động (volume/ổ đĩa), nếu không sẽ mất dữ liệu.

Ảnh hiện trong khung chat khi gửi link Zalo/Facebook chỉ hoạt động ở bản `npm start` (đã build).

## Nhạc

Thư viện nhạc có sẵn là các bản cổ điển hết bản quyền — xem `public/music/CREDITS.md`
(bản Canon in D của Kevin MacLeod dùng giấy phép CC BY, cần ghi nguồn nếu đăng công khai).
Bạn có thể tải nhạc riêng trong trình soạn.

## Cấu trúc code

Xem `docs/KIEN-TRUC.md`.

## Lưu và xuất video

Trình soạn lưu từng phần kèm revision. Hai tab sửa cùng phần sẽ hiện xung đột để chọn dữ liệu;
thay đổi ở các phần khác nhau được ghép lại. Lần đầu lưu dữ liệu cũ tạo bản sao lưu migration.
Có thể chạy migration tường minh bằng `npm run migrate`; hãy giữ bản sao thư mục `data/`.

Xuất video chạy ở máy chủ bằng snapshot của lần lưu đã chọn. Định dạng là MP4 H.264,
`yuv420p`, 30 fps, có AAC khi bật nhạc; độ phân giải 720p đến 4K theo cạnh ngắn.
Đóng tab không hủy job; có thể xem tiến độ, hủy và thử lại trong trang soạn.
Tám cảnh LED cũ vẫn xem trực tiếp được; xuất LED hiện dùng ba mẫu tham chiếu.

## Kiểm tra triển khai

```bash
npm run typecheck
npm run build
npm test
npm run test:e2e
npm run test:visual
npm run check:release
```

Các test API/E2E dùng thư mục dữ liệu tạm. Baseline visual được chụp riêng từ kho nguồn,
không tạo lại bằng ảnh của ứng dụng. Cổng nghiệm thu yêu cầu kết quả khớp hash baseline
và toàn bộ tệp bản dựng hiện tại, cùng duyệt hình ảnh; chưa đủ bằng chứng sẽ trả exit 1.
