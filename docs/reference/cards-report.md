# Báo cáo thiệp C1–C3

## Đã triển khai

- Thư viện đọc 41 metadata và ảnh bìa cục bộ; tìm kiếm bỏ dấu, lọc phong cách/tông/tính năng, sắp xếp, xem theo thiết bị và xoay thiết bị. Link theme cũ được giữ riêng.
- Cả 41 ID có bìa dựng từ cấu trúc SSR đã lưu, CSS được giới hạn vào từng mẫu và tài nguyên được ánh xạ cục bộ. Màn mở lấy từ nguồn khi có; dữ liệu tên, khách, ngày và ảnh được thay bằng dữ liệu thiệp. Font nguồn được ánh xạ sang tệp cục bộ; demo xem mẫu dùng dữ liệu trích từ nguồn và không dùng để tạo thiệp. Các section dùng widget React hiện có, bọc trong lớp section tương ứng từ nguồn; vẫn tuân theo thứ tự và cài đặt ẩn/hiện của người dùng. Đây là bản dựng từng phần, chưa phải port đầy đủ từng section hoặc hoạt ảnh.
- Có script tái tạo `scripts/import-reference-templates.mjs`; chỉ mã cấu trúc và CSS đã lọc được đưa vào ứng dụng, không nạp runtime hay HTML gốc.
- Trình soạn và cấu hình tường ảnh dùng hàng đợi `useWeddingDraft`, hiển thị lỗi/xung đột và thao tác tải lại có xác nhận. Đổi mẫu giữ các nhánh dữ liệu khác; đổi slug và nhân bản chờ lưu xong. QR mừng cưới hai bên tách biệt QR mở thiệp. Nhãn xuất CSV được sửa đúng định dạng.

## Chưa hoàn thành

- **Chưa nghiệm thu tương đồng 41 mẫu.** Nội dung phía sau bìa dùng widget chung trong lớp section nguồn; chưa chuyển đầy đủ cấu trúc, kiểu chữ và hiệu ứng riêng của từng section. Chưa có baseline độc lập ba thiết bị, kiểm ảnh/hoạt ảnh, kiểm QR/form riêng từng mẫu. Bảng `template-acceptance.md` ghi chờ cho từng mẫu.
- Chưa hoàn thành media library, crop/focal point, import CSV, kiểm WebKit/mobile, kiểm production Open Graph hoặc toàn bộ các tiêu chí C1–C3.
- Chromium: đã kiểm tra 41 trang preview không phát sinh lỗi runtime hoặc request tới Invio; kiểm tra tìm kiếm/lọc, QR hai bên, không chèn ảnh mẫu khi thiếu ảnh, thứ tự tên, ngày và mở thiệp. Kiểm tra registry contracts đạt; 312 URL CSS được ánh xạ cục bộ và đều tồn tại. Kiểm tra này không chứng minh tương đồng hình ảnh hay toàn bộ thao tác. `npm run build` và `npm run typecheck` đã đạt; build có cảnh báo bundle lớn.
