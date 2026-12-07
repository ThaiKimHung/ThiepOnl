# Hoàn thiện bằng chứng release

Tiếp tục theo yêu cầu kiểm tra và sửa các lỗi còn lại. Giữ nguyên baseline đã có, ngưỡng 1%, không che ảnh; không tự cấp duyệt mắt.

- [ ] Sửa kiểm tra build nhầm URL metadata thành tải Google Fonts; test vẫn chặn request/import ngoài và analytics/runtime nguồn.
- [ ] Lưu PNG+hash thực tế cho slideshow/LED, đối chiếu checkpoint slideshow chuyển động đã có; tổng hợp theo khóa baseline, không dựa vào thứ tự mảng.
- [ ] Gắn mọi kết quả visual (thiệp, slideshow, LED, chuyển động) với bằng chứng chạy, theo mục **Độ tươi của bằng chứng** bên dưới. Unit test RED→GREEN cho từng trường hợp vô hiệu hóa trước khi sửa reporter/check-release.
- [ ] Tạo ma trận nghiệm thu bắt buộc độc lập với `parity-manifest.json`, theo mục **Ma trận bắt buộc**. E2E và check-release đọc ma trận này; manifest chỉ là kết quả, không phải nguồn của danh sách dòng.
- [ ] Bổ sung E2E từng mẫu/viewport/state có thao tác mở, cuộn và dữ liệu cá nhân; chỉ ghi đạt đúng dòng đã được kiểm và đúng build/spec. Assertion theo mục **Tiêu chí E2E từng trạng thái**.
- [ ] Tạo và nghiệm thu video chuyển động theo mục **Video đối chiếu chuyển động**; check-release chặn khi thiếu.
- [ ] Chạy visual đủ 41 mẫu; phân tích lỗi thật, sửa nguyên nhân với test tái hiện rồi chạy lại phạm vi bị ảnh hưởng.
- [ ] Chạy kiểm tra cuối và cập nhật bảng nghiệm thu. Nêu rõ các baseline chuyển động/duyệt mắt còn thiếu.

Worker module sở hữu test slideshow/LED/motion; worker build sở hữu helper audit và unit test. Điều phối viên sở hữu reporter, check-release, ma trận bắt buộc, E2E nghiệm thu, config và tích hợp. Không thay đổi dist khi đang chạy so sánh.

## Độ tươi của bằng chứng

- Mỗi kết quả visual lưu `specFingerprint` = sha256 nội dung spec visual tương ứng cộng các helper/fixture nó import (danh sách file khai báo tường minh trong reporter, không suy từ glob), cùng `buildFingerprint`, `runId` và `checkedAt`.
- Khi bắt đầu một lượt chạy, reporter ghi `runId` mới và chuyển mọi dòng thuộc phạm vi chạy sang `chưa kiểm` **trước** khi chụp; JSON slideshow/LED/motion cũ bị xóa hoặc đánh dấu hết hiệu lực. Lượt chạy lỗi trước khi chụp để lại trạng thái thiếu, không để lại đạt cũ.
- check-release coi là chưa đạt nếu `specFingerprint` hoặc `buildFingerprint` khác hiện tại, hoặc `runId` của dòng không phải lượt chạy hoàn tất gần nhất cho phạm vi đó.
- Duyệt mắt gắn với hash ảnh local + `specFingerprint` + `buildFingerprint`; bất kỳ giá trị nào đổi thì duyệt cũ hết hiệu lực, giống quy tắc rotation hiện có.
- Unit test tối thiểu: sửa spec visual → mất đạt và mất duyệt; sửa helper được import → mất đạt; lượt chạy slideshow/LED lỗi trước chụp → không còn JSON đạt cũ; lượt chạy chỉ một phần → dòng ngoài phạm vi không được làm mới.

## Ma trận bắt buộc

- File `tests/visual/required-matrix.json` (điều phối viên sở hữu), liệt kê tường minh: 41 mẫu × 4 viewport của đặc tả (1440×900, 768×1024, 390×844, 360×800) × trạng thái (`closed`, `open` nếu mẫu có cổng mở, `scroll-*` tới hết nội dung) cùng các dòng album/QR/form kiểm riêng.
- Mẫu không có trạng thái `open` phải ghi lý do lấy từ HTML nguồn (không có gate), không suy từ việc manifest thiếu dòng.
- Hiện manifest có 564 dòng, thiếu toàn bộ 360×800. Mặc định theo đặc tả: 360×800 cần baseline nguồn độc lập như ba viewport còn lại. Nếu chủ dự án chọn chỉ kiểm tràn ngang ở 360, phải sửa đặc tả (mục Chuẩn kiểm tra tương đồng) trước, rồi ghi rõ chế độ `overflow-only` trong ma trận; không tự thu hẹp trong plan.
- check-release so ma trận với manifest theo khóa `id|viewport|state`: dòng bắt buộc vắng mặt trong manifest = chặn; dòng manifest ngoài ma trận = cảnh báo. Unit test: xóa một dòng khỏi manifest phải làm check-release exit 1.

## Tiêu chí E2E từng trạng thái

- Trước thao tác mở: assert gate/bìa đóng đang hiển thị. Nếu dòng yêu cầu `open` mà gate không xuất hiện thì test **thất bại**, không bỏ qua thao tác.
- Sau thao tác mở: assert gate đã biến mất/chuyển trạng thái và phần tử nội dung đầu tiên của mẫu hiển thị trong viewport.
- Mỗi bước cuộn: ghi `scrollY` trước/sau; độ dời phải > 0 (trừ bước cuối đã chạm đáy, phải assert đã chạm đáy) và section mục tiêu của bước đó phải nằm trong viewport.
- Dữ liệu cá nhân: assert tên hai bên, ngày và tên khách của fixture xuất hiện ở đúng trạng thái; không chấp nhận text demo của nguồn.
- Unit/E2E âm: mẫu giả không có gate với dòng `open` bắt buộc → fail; trang không cuộn được → fail.

## Video đối chiếu chuyển động

- Với mỗi hiệu ứng mở thiệp, preset slideshow chuyển động và 3 LED: quay video nguồn (từ HTML đã lưu trong `research/invio-assets/`) và video local cùng viewport, thời lượng, fps, seed/mốc thời gian.
- Lưu ngoài `dist`, kèm sha256, ngày quay, build fingerprint và nguồn; bảng nghiệm thu dẫn tới cả hai file.
- Mốc mở/giữa/kết tĩnh vẫn giữ, nhưng không thay cho video. Dòng chuyển động chỉ đạt khi có đủ hai video, hash khớp file thực tế và người duyệt mắt ghi kết quả gắn với hai hash đó.
- check-release chặn khi thiếu video, hash lệch, hoặc duyệt chuyển động thiếu/cũ.
