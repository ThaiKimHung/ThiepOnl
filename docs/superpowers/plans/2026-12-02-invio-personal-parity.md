# Invio cá nhân — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Làm đầy đủ trải nghiệm thiệp, trình chiếu và LED theo Invio cho một người sử dụng, không tài khoản hoặc thanh toán.

**Architecture:** Giữ React/Vite/Express và dữ liệu hiện hữu; mở rộng bằng registry 41 mẫu và các renderer có thời gian tường minh. Media chạy cục bộ; xuất MP4 bằng Chromium riêng và FFmpeg trên máy chủ ứng dụng.

**Tech Stack:** React 18, TypeScript strict, Vite 5, Express 4, JSON/file storage; bổ sung Playwright cho kiểm tra hình ảnh/render và FFmpeg cho MP4. Không cài dependency trong bước viết kế hoạch.

**Spec:** [Đặc tả đầy đủ](../specs/2026-12-02-invio-personal-parity-design.md).

## Global Constraints

- Giao diện và thông báo bằng tiếng Việt; hiển thị đúng tên tiếng Việt có dấu.
- Không tạo tài khoản, thanh toán, credit, watermark thương mại hoặc hạn mức theo gói; khách mở link không cần đăng nhập.
- Giữ dữ liệu trong `data/`, route cũ và 19 theme cũ; migration có version và bản sao lưu, không sửa dữ liệu thật khi chạy test.
- Media/font phục vụ tại máy chủ của công cụ; không hotlink Invio, gọi API Invio, tải analytics, hoặc gửi ảnh/nhạc cá nhân tới Invio.
- Xuất chính thức: MP4 H.264, `yuv420p`, AAC khi có nhạc, 30 fps, `faststart`; 720p/1080p/1440p/2160p theo cạnh ngắn, kích thước chẵn.

Các ràng buộc còn lại trong đặc tả áp dụng cho mọi kế hoạch con.

## Review Focus

1. Hai tab cùng sửa thiệp/trình chiếu/LED phải phát hiện xung đột, giữ dữ liệu mới — Foundation F2.
2. Tên dài có dấu, ảnh ngang/dọc ít hoặc thiếu, nhiều sự kiện không tràn hoặc mất nội dung khi đổi mẫu — Cards C2/C3 và Slideshow S1/S2.
3. Video nền/nhạc lỗi tải, mất mạng hoặc font chưa sẵn sàng phải báo lỗi trước khi xuất — Foundation F1 và Slideshow S3.
4. Đóng tab, hủy job, khởi động lại server hoặc xuất 4K không tạo tệp sai định dạng/thiếu âm thanh — Slideshow S3 và Integration I1.
5. QR mừng cưới và dữ liệu khách giữ đúng nhà trai/nhà gái; khách không truy cập API quản lý khi bật mã — Cards C3 và Integration I1.

## Hiện trạng và nguồn kiểm chứng

Kho tham chiếu: `research/invio-assets/`. Mốc tải đã kiểm tra ngày 02/12/2026: 89/89 seed page, 1.006 tệp theo URL/định danh, không còn tham chiếu tĩnh chưa xử lý; bốn ảnh dự phòng trả 404 được liệt kê trong `coverage.json`. Đây không bao gồm backend hoặc UI tài khoản chưa quan sát.

Mã hiện tại có 19 theme trên một hệ thống `Card`, 7 preset/10 layout/17 transition/4 overlay, 8 cảnh LED tự dựng. Đã có quản lý khách/RSVP/lời chúc/ảnh/QR/gói lưu niệm. Chưa có QR ngân hàng trong `WeddingData`, 41 bố cục tham chiếu, đầy đủ bộ trình chiếu hoặc xuất MP4 ổn định.

`docs/KIEN-TRUC.md` hiện cấm dùng tài nguyên từ web khác. Chỉ thị trực tiếp mới của chủ dự án yêu cầu dùng kho tham chiếu này nên F1 cập nhật nguyên tắc đó; giữ các nguyên tắc còn lại. Không cần xin lại chấp thuận chỉ vì tài liệu cũ đặt phạm vi tự thiết kế.

## Thứ tự thực hiện

| Chặng | Kế hoạch | Điều kiện chuyển chặng |
|---|---|---|
| 1 | [Foundation F1–F2](2026-12-02-invio-foundation.md) | Asset cục bộ + schema/revision/PATCH ổn định |
| 2A | [Cards C1–C3](2026-12-02-invio-cards.md) | 41/41 mẫu, công cụ soạn và quản lý đầy đủ |
| 2B | [Slideshow S1–S3](2026-12-02-invio-slideshow.md) | 28 layout, 10 preset, 8 pack, 21 transition, xuất MP4 |
| 2C | [LED L1–L2](2026-12-02-invio-led.md) | 3 mẫu gốc live + chỉnh sửa + xuất |
| 3 | Integration I1 bên dưới | E2E, hình ảnh, media, dữ liệu và build đạt |

2A/2B/2C có thể giao song song sau F2, tối đa ba worker, mỗi worker một thư mục. Primary giữ `src/App.tsx`, `src/lib/*`, `server/*`, dependency, route và bước tích hợp. Không để nhiều worker sửa cùng file. LED live có thể hoàn thành trước S3; LED export chờ hợp đồng xuất video của S3.

## Các hợp đồng giữa mô-đun

F1 cung cấp `resolveAsset/listAssets` và catalog sinh từ `reference-data.json`. F2 cung cấp revision/PATCH và `WeddingData` v2. C1 giữ nguyên `CardProps`, chọn `TemplateHost` cho các ID mới. S1 giữ `renderFrame/totalDuration` dưới adapter `FrameRenderer`; S3 cung cấp export job cho cả slideshow và LED. L1 cung cấp renderer LED có `prepare/prepareFrame/draw/dispose`; L2 tiêu thụ job API của S3. Chi tiết chữ ký và file nằm trong các kế hoạch con.

### Task I1: Tích hợp, so sánh nguồn và bàn giao

**Files:** Modify `src/App.tsx`, `README.md`, `Dockerfile`, `docs/KIEN-TRUC.md`; Create `tests/e2e/personal-workflow.spec.ts`, `tests/e2e/reference-network.spec.ts`, `tests/visual/parity-manifest.json`, `scripts/check-release.mjs`.

**Interfaces:** Consumes các hợp đồng F1/F2/C1/S3/L1; Produces bản build chạy độc lập và bảng nghiệm thu cho từng mẫu/preset/LED.

- [x] Viết E2E `personal_workflow_preserves_all_modules`: tạo thiệp, thay ảnh, đổi qua hai mẫu khác cấu trúc, sửa slideshow và LED ở hai tab, gửi RSVP/lời chúc bằng trình duyệt khách, tải gói lưu niệm và mở lại sau restart. Assert tên/ảnh/cấu hình không mất; mã khách còn giữ lượt mở và `lastOpenedAt`.
- [x] Viết `public_client_cannot_mutate_admin_data`: khi có `ADMIN_KEY`, POST/PATCH/DELETE quản lý không có mã trả 401, còn mở thiệp và gửi RSVP/lời chúc đúng vẫn hoạt động. Mọi test dùng thư mục tạm `DATA_DIR`.
- [x] Viết `production_uses_local_reference_assets`: chặn request tới Invio, Google Fonts và analytics trong bản build; mở 41 mẫu, 11 nền và 3 LED không phát sinh request bị chặn; link bản đồ/chia sẻ chỉ mở khi khách bấm.
- [x] Viết `export_survives_background_cancel_restart`: kiểm tra 1080p có nhạc, 4K ngắn, chuyển tab trong lúc xuất, hủy rồi xuất lại, server restart khi job đang chạy; `ffprobe` xác nhận codec/dimension/fps/duration/audio, không chấp nhận đuôi MP4 cho nội dung WebM.
- [ ] Chạy các test trên trước tích hợp để xác nhận thiếu hụt hiện tại; ghép route/menu/module, Docker có Chromium/FFmpeg, asset/font cục bộ, trạng thái lưu và tiến độ xuất theo các hợp đồng đã chốt.
- [ ] Tạo baseline nguồn độc lập cho 41 mẫu × 4 viewport của đặc tả (gồm 360×800) × trạng thái, các mốc hoạt ảnh và video đối chiếu chuyển động; chạy so sánh như đặc tả. Danh sách dòng bắt buộc lấy từ ma trận độc lập `tests/visual/required-matrix.json`, không sinh từ manifest kết quả ([release evidence](2026-12-03-release-evidence.md)). Mỗi dòng trong bảng nghiệm thu có baseline hash, ảnh local, kết quả E2E, spec/build fingerprint và người review; không đánh dấu đạt bằng tổng số mẫu.
- [ ] Chạy `npm run typecheck`, `npm run build`, `npm test`, `npm run test:e2e`, `npm run test:visual`, `node scripts/check-release.mjs`. Chỉ bàn giao khi exit 0 và mọi dòng bắt buộc đạt; ghi riêng bốn asset thay thế và màn sau đăng nhập chưa có baseline.
- [ ] Reviewer độc lập GPT-6.1 Sol / High đọc diff tích hợp và bằng chứng kiểm tra; sửa lỗi quan trọng trước khi hoàn thành.

## Tiến độ thực hiện (cập nhật 02/12/2026)

- Đạt: `npm run typecheck`, `npm run build`, `npm test` (35 contract), `npm run test:e2e` (32 test Chromium, gồm quản lý khách/CSV, chặn mạng ngoài, xuất MP4 hủy/đổi tab/restart).
- Baseline nguồn độc lập: 41 mẫu × 3 thiết bị, **chỉ trạng thái bìa đóng** (`tests/visual/baselines/source-manifest.json`). Bìa mở, nội dung sau cuộn, album/QR/form và mốc hoạt ảnh chưa có baseline.
- So sánh hình ảnh (`tests/visual/templates.spec.ts`, ngưỡng 0,2 / ≤1%): **29/123 dòng đạt**; còn lại lệch 2–27%, xem `tests/visual/parity-manifest.json`. Chưa dòng nào được duyệt bằng mắt.
- `node scripts/check-release.mjs` hiện **exit 1** đúng như mong đợi cho tới khi C2 hoàn tất và có người duyệt.
- Sửa lỗi hệ thống trong bộ sinh mẫu: giữ biến CSS inline của `tpl-root`, dựng nút/link nguồn thành phần tử tĩnh thay vì xóa, khung ngoài `InvitationShell` (`ReferenceShell`), cổng mở bị cao 0, mẫu không có cổng không còn chèn phong bì cũ, chữ lồng theo tên gọi, giữ dấu phân cách ngày của nguồn.
- Còn lại: C2 hiệu chỉnh từng mẫu tới ≤1% và trạng thái mở/cuộn; reviewer độc lập; kiểm WebKit/mobile.

## Phạm vi không được tự gọi là đã làm xong

Không có backend/database của Invio và không tải dữ liệu người dùng khác. Các màn tài khoản chưa quan sát không được gán nhãn pixel-perfect. Chức năng AI chỉ được thêm vào phạm vi sau khi có mô tả/đầu vào/đầu ra thực tế; không suy ra một hệ thống AI đầy đủ từ dòng “credit AI” trên bảng giá.

## Tình trạng bàn giao kế hoạch

Kho tham chiếu và kế hoạch là kết quả của nhiệm vụ hiện tại. Các ô triển khai để trống có chủ ý: mã ứng dụng chưa được sửa theo kế hoạch này. Khi bắt đầu triển khai, thực hiện từ F1; các commit chỉ áp dụng nếu workspace đã có Git, hiện không tự tạo repository hoặc commit dữ liệu người dùng.
