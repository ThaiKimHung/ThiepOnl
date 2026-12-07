# LED — hiện trạng sau kiểm tra 03/12/2026

Ba mẫu tham chiếu `sao-roi-3`/Mặt hồ sao, `sao-roi-2`/Sảnh sao và `sao-roi-1`/Sao băng dùng renderer hiệu ứng cục bộ theo thời gian và seed tường minh. Màn chiếu không phát MP4 nguồn làm cảnh chính. Video nguồn và bản nhẹ chỉ phục vụ thư viện/xem trước; tám cảnh cũ vẫn giữ nhóm riêng.

Lỗi khởi tạo Mặt hồ sao và Sảnh sao đã được tái hiện bằng 20 khung lệch sau mốc 0 giây. Trang nguồn dựng hạt ban đầu, khởi tạo đèn rồi áp cấu hình mặc định qua `led-config.js`; bước này gọi `rebuild()` thêm một lần. Local đã khôi phục đúng thứ tự và giữ trạng thái PRNG tiếp nối, không reset ngẫu nhiên để làm giống ảnh. Đối chiếu lại nguồn sau sửa khớp cả 48 khung.

Bộ baseline hiện có kiểm **nền** ở 0/3/10/20 giây, ba mẫu × bốn tỷ lệ/mô phỏng sân khấu. `tests/visual/led-reference.spec.ts` lưu chính PNG được so sánh, hash ảnh, hash renderer/config, fingerprint build trước/sau. `check-release` đối chiếu lại mã nguồn của bundle kiểm thử và nguồn của bản build; bảng tổng hợp là `test-results/led-parity/results-manifest.json` và `tests/visual/parity-manifest.json → modules.led`.

E2E riêng kiểm chọn ba mẫu, trường cấu hình, lưu/reload và đồng bộ màn chiếu qua revision, nhạc tổng hợp độc lập, cùng luồng dữ liệu chung. Contract/API kiểm xuất MP4 thực, bao gồm ba mẫu LED ở 16:9/4:3/9:16. Các kiểm tra này không thay thế duyệt ảnh.

Phạm vi pixel của baseline hiện tại không bao gồm typography/nội dung chữ, monogram, fade luân phiên 6.500/750 ms hoặc toàn bộ tổ hợp slider. Không dùng 48 ảnh nền để tuyên bố mọi trạng thái LED đã giống nguồn. Duyệt mắt và các mốc chưa có baseline vẫn phải được ghi riêng; hướng chạy và điều kiện hiệu lực bằng chứng ở [release-evidence.md](release-evidence.md).
