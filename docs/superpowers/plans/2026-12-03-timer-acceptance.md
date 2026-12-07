# Nghiệm thu ảnh tự đổi

Yêu cầu đã được người dùng xác định: giữ đúng hành vi nguồn, không che ảnh hoặc chụp lại baseline để đạt pixel; tách dòng phụ thuộc bộ hẹn giờ và nghiệm thu bằng E2E hành vi cộng duyệt mắt.

- [x] Đối chiếu port/E2E với chunk nguồn D và Z; sửa lỗi được xác nhận bằng test tái hiện.
- [x] Tách đúng 9 dòng: nhung-hy scroll-1 ở cả ba viewport (review ảnh gốc xác nhận 1440 cũng hiện quạt); scroll-3 của nhung-hy và o-liu ở cả ba viewport. Giữ so sánh và ảnh nguyên vẹn để tham khảo, không cộng chúng vào pixel passed/failed.
- [x] Gắn bằng chứng E2E rotation với bản build và nội dung spec thực tế. Kết quả thiếu/cũ/thất bại và duyệt mắt còn chờ phải tiếp tục chặn bàn giao.
- [x] Kiểm contract, build, E2E và visual hồi quy của nhung-hy/o-liu/moc-thu/vang-do/hong-phan; chạy check-release và ghi rõ các điều kiện còn thiếu.

Files: scripts/lib/parity-evidence.mjs, scripts/check-release.mjs, scripts/rotation-evidence-reporter.mjs, playwright.config.ts, tests/unit/parity-evidence.spec.ts, tests/visual/templates.spec.ts, docs/reference/template-acceptance.md. Worker riêng sở hữu rotation.tsx và reference-rotation.spec.ts.

Kiểm lỗi: không miễn trừ mẫu/trạng thái khác; pixel đạt ở dòng động không được biến thành nghiệm thu đạt; review cũ không dùng cho ảnh/build mới; E2E chạy một phần không chứng minh cả bộ hành vi.

Kết quả: build/typecheck đạt; contract/API 67/67; E2E 63/63 (17 test rotation); 75 dòng của 5 mẫu gồm 66 pixel đạt và 9 timer chờ mắt. Visual song song có 2 nhóm moc-thu flaky; chạy riêng một worker không retry đạt 3/3. Baseline giữ nguyên. check-release còn chặn các bằng chứng/duyệt mắt của toàn dự án; cảnh báo Google Fonts CSS hiện khớp URL nguồn trong metadata asset (E2E runtime vẫn kiểm không gọi tài nguyên ngoài).

Review độc lập đã tìm và sửa hai lỗi: o-liu dừng sai khi có 2–5 ảnh (E2E RED→GREEN); reporter suy ra localBuild chỉ từ biến môi trường (test cấu hình RED→GREEN, kiểm baseURL và server thực tế).
