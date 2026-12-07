# Bằng chứng nghiệm thu release

`npm run build` ghi `dist/build-provenance.json`, gắn bản build với mã `src/`, `public/`, backend `server/`, cấu hình và máy chủ kiểm thử. Thay mã hoặc asset mà chưa build lại sẽ làm bằng chứng cũ hết hiệu lực. `check-release` tiếp tục chặn khi thiếu bằng chứng hay duyệt mắt; không cấp duyệt tự động.

## Luồng kiểm tra

1. `npm run build` và `npm test`.
2. `npm run test:e2e`: kiểm tra từng mẫu ở cả ba viewport trong `reference-acceptance.spec.ts`, mở thiệp và cuộn các trạng thái có baseline, tạo thiệp thật qua API và kiểm tên/ảnh người dùng. Các test riêng kiểm hành vi đổi ảnh, thanh tương tác, trình soạn, lưu dữ liệu, trình chiếu, LED và xuất video.
3. `npm run test:visual`: đối chiếu thiệp, 84 ảnh slideshow tĩnh, 117 checkpoint slideshow chuyển động, 144 mốc hoạt ảnh mở thiệp, 48 khung LED. Baseline nguồn giữ nguyên; threshold 0,2 và sai khác tối đa 1%, không che ảnh.
4. `npm run check:release`: tổng hợp kết quả hiện hành vào `tests/visual/parity-manifest.json`.

Có thể đặt `TEST_PORT` riêng cho các lượt kiểm tra chạy đồng thời. Reporter chỉ nhận máy chủ test production của repository, không dùng `TEST_BASE_URL` bên ngoài hoặc server tái sử dụng. E2E có scope rõ theo tên test/tệp; chạy một mẫu không cấp bằng chứng cho mẫu hay viewport khác. Thay manifest checkpoint hoặc E2E/helper cũng làm report cũ hết hiệu lực. Kết quả failed/skipped/expected-failure không được ghi thành đạt.

## Dấu vết kiểm chứng

- `test-results/release-e2e/results.json`: trạng thái thực tế, tên test, project Chromium, fingerprint build và spec/input của bộ E2E.
- `test-results/reference-rotation/results.json`: đủ 17 ca bắt buộc cho hành vi đổi ảnh của `nhung-hy`/`o-liu`.
- `test-results/template-parity/`: PNG local nguyên vẹn và JSON từng mẫu/viewport/state.
- `test-results/slideshow-parity/`, `slideshow-motion-parity/`, `led-parity/`: PNG/JSON từng baseline và `results-manifest.json` tổng hợp theo khóa tên baseline.

Test module inject bundle của renderer để gọi thời gian tường minh; vì vậy chỉ fingerprint `dist` là chưa đủ. Cổng nghiệm thu còn đối chiếu hash renderer/schema/config được bundle cùng tùy chọn và nguồn build hiện hành. Ảnh thiếu hoặc sai hash, renderer cũ, build thay giữa lúc chụp đều bị coi là chưa chạy.

`Google Fonts CSS` trong metadata `sourceUrl` không phải request tải font. Bộ kiểm tra tĩnh chỉ bỏ qua đúng trường provenance của asset khớp `id`, `localUrl`, `sha256` và URL trong catalog tin cậy; vẫn chặn URL font dùng bởi fetch/import/link, analytics và runtime Next.js. Các test mạng vẫn chặn và ghi mọi request ngoài trong trải nghiệm thực tế.

## Công cụ duyệt

1. Hoàn tất luồng kiểm tra ở trên (build → test → test:e2e → test:visual → check:release) rồi mới duyệt.
2. `npm run review` và mở `http://127.0.0.1:44300` (đổi cổng bằng `REVIEW_PORT`; máy chủ chỉ nghe trên 127.0.0.1, không gọi ra ngoài). `REVIEW_MANIFEST=<đường dẫn>` để làm việc trên bản sao của bảng nghiệm thu.
3. Nhập tên người duyệt (bắt buộc, trình duyệt ghi nhớ, không có tên mặc định). Chọn nhóm bên trái và bộ lọc: chờ duyệt / đã duyệt / từ chối / không đạt / dòng bộ hẹn giờ.
4. Mỗi dòng hiện ảnh nguồn, ảnh local và ảnh diff (nếu Playwright còn giữ diff khớp đúng cặp ảnh) ở kích thước thật, cuộn đồng bộ. Phím: ←/→ chuyển dòng, A duyệt, R từ chối (kèm ghi chú nếu muốn), F lật ảnh nguồn↔local, Z thu vừa khung.
5. Nút A/R chỉ có hiệu lực sau khi ảnh nguồn và local đã hiển thị. Máy chủ từ chối ghi nếu phiên xem chưa tải cả hai ảnh, hoặc hash trên đĩa/bảng/màn hình không còn khớp (`409 ảnh đã đổi, tải lại`). “Duyệt cả mẫu” chỉ mở khi đã xem mọi dòng của mẫu trong phiên (tải lại trang là xem lại từ đầu); dòng đã từ chối và dòng không đạt pixel được giữ nguyên.
6. Dòng `không đạt` pixel chỉ có thể từ chối. Dòng bộ hẹn giờ: kết quả pixel chỉ tham khảo, cần xem ảnh và trạng thái E2E.
7. Chạy lại `npm run check:release`: lượt duyệt và từ chối (kèm `reviewer`, `reviewedAt`, `reviewComment`) được giữ khi hash không đổi; dòng bị từ chối tiếp tục chặn bàn giao.

Công cụ chỉ ghi các cột duyệt vào `tests/visual/parity-manifest.json`. Sửa mã, cấu hình (kể cả `package.json`) hoặc build lại sẽ làm bằng chứng cũ hết hiệu lực; `check:release` khi đó **xóa lượt duyệt** của các dòng không còn khớp. Commit hoặc sao lưu bảng nghiệm thu sau mỗi đợt duyệt, và không chạy `check:release` lúc trang duyệt đang cảnh báo bản build cũ. Không chạy `check:release`/`test:visual` song song với phiên duyệt.

Màn mở rời đi theo timeline chép từ nguồn (`src/templates/gate/timelines.ts`, bộ chạy `tween.ts`, không tải GSAP) và được gỡ khi timeline kết thúc. `leaveMs` trong `openers.json` (đo bằng cùng đồng hồ giả, `scripts/extract-opener-states.mjs`) chỉ còn là mức dự phòng; thay đổi lớp bìa có `early` được áp ngay khi màn mở bắt đầu rời đi.

## Duyệt ảnh và giới hạn

Chỉ duyệt khi đã xem đúng ảnh nguồn và ảnh local được ghi trong dòng. Ghi `review: "đã duyệt"` cùng `reviewer` vào đúng dòng của bảng nghiệm thu. Review chỉ được giữ nếu hash baseline/build/ảnh local còn khớp. Các dòng phụ thuộc bộ hẹn giờ giữ ghi chú và kết quả pixel tham khảo; E2E đạt không tự biến chúng thành đạt pixel.

Hoạt ảnh mở thiệp có baseline nguồn riêng ở mốc đầu/giữa/cuối (`tests/visual/template-motion-baselines/`, 24 mẫu, 390×844 và 1440×900; chụp bằng `npm run capture:template-motion`, kiểm tái lập bằng thêm `--verify`). Hai phía dùng chung `scripts/lib/motion-clock.mjs`: đồng hồ trang đứng yên và chạy theo bước, hoạt ảnh CSS được đặt `currentTime` theo cùng thời gian ảo; không che vùng nào. Kết quả ở `test-results/template-motion-parity/`. Video đối chiếu hoạt ảnh vẫn chưa có. Snapshot bìa mở hoặc sau cuộn không thay thế tiêu chí này. Dòng `vintage-1`, 1440×900, `open`: baseline cũ bị chụp lệch khoảng 14px (đầu thẻ tại 34px thay vì 48px như CSS và lần chạy nguồn). Ngày 2026-12-04, theo cho phép của người dùng, baseline này được chụp lại từ nguồn lưu trữ bằng `capture-reference-baselines.mjs`; hai lần chụp nguồn trùng khớp tuyệt đối, chỉ thay đúng dòng 1440 (dòng 390/768 giữ ảnh và hash cũ vì nguồn ở 768 dao động giữa các lần chụp). Không đổi margin/timer của app; dòng này đạt pixel với baseline mới.
