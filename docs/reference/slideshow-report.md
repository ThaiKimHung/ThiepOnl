# Báo cáo trình chiếu — cập nhật 03/12/2026

Metadata tham chiếu được lưu cục bộ: 28 bố cục, 10 preset, 8 gói hiệu ứng, 21 ID chuyển cảnh và 19 mục kiểu chữ. Schema V2 giữ lớp chữ, sticker, crop và cấu hình cũ; editor lưu qua draft có revision. Xem trước và xuất dùng cùng renderer theo timestamp; lỗi ảnh/video/font/nhạc được báo thay vì âm thầm bỏ qua.

Bộ đối chiếu nguồn hiện gồm:

- 84 ảnh tĩnh: 28 layout × ba tỷ lệ, với preset `co-dien`, gói `hien-dai` và nội dung demo đã ghi trong manifest.
- 159 mốc chuyển động: 21 chuyển cảnh × năm mốc (0, 0,25, 0,5, 0,75, 1); tám gói hiệu ứng × ba mốc; năm lựa chọn chuyển động/tự chọn × hai loại cảnh × ba mốc.

Baseline được lấy độc lập từ runtime nguồn lưu trữ, không chụp renderer local làm chuẩn. Các test giữ nguyên threshold 0,2 và mức khác tối đa 1%, không che vùng ảnh. Sau sửa phần bằng chứng, PNG được lưu là đúng ảnh đem so sánh, cùng hash ảnh/renderer/schema và fingerprint build trước/sau. File tổng hợp ở `test-results/slideshow-parity/`, `test-results/slideshow-motion-parity/` và `tests/visual/parity-manifest.json`.

Bộ E2E còn kiểm 28 layout × ba tỷ lệ, 21 shader phải biên dịch/vẽ thật, tua ngược trả cùng frame, lưu/reload cấu hình nâng cao, xuất mặc định sau khi lưu và lỗi tải font. Luồng dữ liệu chung kiểm trình chiếu không mất cấu hình khi sửa module khác.

Đây là bằng chứng cho nội dung và mốc đã ghi, không tự chứng minh mọi chuỗi của 10 preset hoặc mọi tổ hợp text/sticker/crop/thiết bị. Các ảnh và mốc chuyển động vẫn cần người duyệt; không tự gắn nhãn hoàn tất S1/S2 chỉ từ tổng số test. Xem [release-evidence.md](release-evidence.md) để chạy lại và kiểm hiệu lực bằng chứng.
