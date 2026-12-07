# Bảng nghiệm thu 41 mẫu Invio

Nguồn: `research/invio-assets/reference-data.json` và `template-asset-index.json`, chụp nguồn ngày 02/12/2026. Asset đã kiểm kê. Cả 41 mẫu có bìa dựng từ cấu trúc nguồn; phần nội dung, hiệu ứng và baseline độc lập chưa được nghiệm thu.

Kết quả từng dòng (bìa đóng/mở và các mốc cuộn, 3 thiết bị) được sinh tự động vào `tests/visual/parity-manifest.json` bởi `node scripts/check-release.mjs`; cột Port/baseline bên dưới chỉ là trạng thái ban đầu.

## Ảnh tự đổi theo bộ hẹn giờ

Các dòng sau là **“nguồn bất định do bộ hẹn giờ — nghiệm thu bằng E2E hành vi và duyệt bằng mắt”**. Không tính là đạt hay không đạt pixel, kể cả khi tình cờ chụp trúng ảnh nguồn. Giữ ảnh đối chiếu nguyên vẹn và kết quả pixel tham khảo (`pixelComparison`); không che vùng ảnh và không chụp lại baseline để đạt test.

| Mẫu | Trạng thái | Viewport | Cơ chế nguồn |
|---|---|---|---|
| `nhung-hy` | `scroll-1` | 390×844, 768×1024, 1440×900 | Cụm ảnh xòe: nhịp 2.600 ms, từng ô theo thứ tự, chọn ảnh chưa hiện |
| `nhung-hy` | `scroll-3` | 390×844, 768×1024, 1440×900 | Album: nhịp 3.400 ms, từng ô theo thứ tự |
| `o-liu` | `scroll-3` | 390×844, 768×1024, 1440×900 | Mỗi ô: nhịp 5.200 ms, trễ đầu 1.400/3.200/2.300/4.100/5.900 ms, bước +5 ảnh |

Tổng cộng **9 dòng**: 6 dòng cuộn 3 và 3 dòng cuộn 1 của `nhung-hy`. Ở 1440×900, cuộn 1 cũng chứa cả cụm ảnh xòe nên vẫn phụ thuộc thời điểm chụp. Các dòng khác giữ ngưỡng sai khác ≤1% pixel với threshold 0,2.

E2E kiểm nháy tại nhịp đổi, đổi ảnh sau 280 ms, tắt nháy sau 560 ms, thứ tự, điều kiện hiển thị, reduced motion và album ít ảnh; chạy cho cả xem mẫu và thiệp có ảnh người dùng. `o-liu` vẫn nháy với album 5 ảnh (bước +5 trở lại cùng ảnh), chỉ dừng khi có dưới 2 ảnh. Timer vẫn giữ nhịp lúc ngoài khung nhìn; nhịp đó bị bỏ qua, không đổi bù khi cuộn tới.

Chạy `npm run build`, `npm run test:e2e` (hoặc riêng toàn bộ `reference-rotation.spec.ts` với project Chromium), visual tương ứng rồi `npm run check:release`. Reporter ghi kết quả hành vi tại `test-results/reference-rotation/results.json`, gắn với hash build và hash spec. Bộ test chạy thiếu, thất bại, dùng build cũ hoặc URL ngoài máy chủ test không được công nhận. Bảng nghiệm thu vẫn để `review: "chờ duyệt"` cho đến khi có người duyệt ảnh; E2E đạt không tự cấp duyệt mắt hoặc mở cổng bàn giao.

Kiểm chứng mục 1 ngày 03/12/2026: build/typecheck đạt; contract/API 67/67; E2E Chromium 63/63, gồm 17 ca đổi ảnh. Năm mẫu `nhung-hy`, `o-liu`, `moc-thu`, `vang-do`, `hong-phan` có 75 dòng: 66 đạt pixel và 9 dòng phụ thuộc bộ hẹn giờ; cả 9 dòng còn chờ duyệt mắt. Lượt visual chạy song song có hai nhóm `moc-thu` (768/1440) phải retry; giữ ghi nhận flaky này, không đổi baseline hoặc tăng ngưỡng. Chạy lại riêng `moc-thu` với một worker và không retry đạt 3/3 viewport. Kết quả này chỉ xác minh mục 1, chưa phải nghiệm thu toàn bộ dự án.

Hướng chạy, hash ràng buộc và giới hạn nghiệm thu cập nhật được ghi ở [release-evidence.md](release-evidence.md). Báo cáo mục 1 ở trên là kết quả tại thời điểm hoàn thành phần đổi ảnh; bảng JSON sinh từ lượt `check-release` mới nhất mới là trạng thái hiện hành.

## Danh sách mẫu ban đầu

Mỗi mẫu cần baseline độc lập ba thiết bị, bìa đóng/mở, nội dung sau cuộn, album/form/QR và các mốc hoạt ảnh. Không đánh dấu hoàn thành chỉ vì hiện được trong danh sách.

| # | ID | Mẫu | Phong cách / tông | Asset khai báo đã lưu | Port / baseline / E2E |
|---|---|---|---|---|---|
| 1 | `huong-cang` | [Hương Cảng Hỷ Sự](https://invio.click/mau/huong-cang/xem) | trad / dark | 24/24 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 2 | `hoai-niem` | [Hoài Niệm](https://invio.click/mau/hoai-niem/xem) | modern / light | 19/19 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 3 | `moc-thu` | [Mộc Thư](https://invio.click/mau/moc-thu/xem) | modern / light | 23/23 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 4 | `hy-su-vintage` | [Hỷ Sự Vintage](https://invio.click/mau/hy-su-vintage/xem) | floral / light | 15/15 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 5 | `vintage-1` | [Vintage 1 · Hỷ Sự Xưa](https://invio.click/mau/vintage-1/xem) | trad / light | 10/10 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 6 | `do-son` | [Đỏ Son](https://invio.click/mau/do-son/xem) | trad / light | 11/11 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 7 | `kem-sua` | [Kem Sữa](https://invio.click/mau/kem-sua/xem) | modern / light | 10/10 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 8 | `luc-bao` | [Lục Bảo](https://invio.click/mau/luc-bao/xem) | trad / dark | 10/10 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 9 | `bien-hen` | [Biển Hẹn](https://invio.click/mau/bien-hen/xem) | modern / light | 10/10 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 10 | `thuoc-phim` | [Thước Phim](https://invio.click/mau/thuoc-phim/xem) | modern / dark | 10/10 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 11 | `ngoc-trai` | [Ngọc Trai](https://invio.click/mau/ngoc-trai/xem) | modern / light | 1/1 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 12 | `song-hy-kim` | [Song Hỷ Kim](https://invio.click/mau/song-hy-kim/xem) | trad / dark | 1/1 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 13 | `keo-ngot` | [Kẹo Ngọt](https://invio.click/mau/keo-ngot/xem) | modern / light | 1/1 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 14 | `hoang-gia` | [Hoàng Gia](https://invio.click/mau/hoang-gia/xem) | modern / dark | 10/10 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 15 | `sao-bang` | [Sao Băng](https://invio.click/mau/sao-bang/xem) | modern / dark | 10/10 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 16 | `thien-ha` | [Thiên Hà](https://invio.click/mau/thien-ha/xem) | modern / dark | 10/10 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 17 | `tap-chi` | [Tạp Chí](https://invio.click/mau/tap-chi/xem) | modern / light | 10/10 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 18 | `tap-chi-2` | [Tạp Chí 2](https://invio.click/mau/tap-chi-2/xem) | modern / light | 10/10 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 19 | `dong-co` | [Đồng Cỏ](https://invio.click/mau/dong-co/xem) | modern / light | 15/15 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 20 | `nhung-do` | [Nhung Đỏ](https://invio.click/mau/nhung-do/xem) | floral / dark | 11/11 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 21 | `nhung-hy` | [Nhung Hỷ](https://invio.click/mau/nhung-hy/xem) | trad / dark | 22/22 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 22 | `o-liu` | [Ô Liu](https://invio.click/mau/o-liu/xem) | modern / light | 15/15 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 23 | `hong-phan` | [Hồng Phấn](https://invio.click/mau/hong-phan/xem) | floral / light | 14/14 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 24 | `sen-hac` | [Sen Hạc](https://invio.click/mau/sen-hac/xem) | trad / light | 29/29 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 25 | `vang-do` | [Vang Đỏ](https://invio.click/mau/vang-do/xem) | floral / dark | 23/23 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 26 | `ky-vat` | [Kỷ Vật](https://invio.click/mau/ky-vat/xem) | floral / light | 1/1 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 27 | `tinh-khoi` | [Tinh Khôi](https://invio.click/mau/tinh-khoi/xem) | floral / light | 10/10 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 28 | `hy-do` | [Hỷ Đỏ](https://invio.click/mau/hy-do/xem) | trad / dark | 2/2 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 29 | `sen-hong` | [Sen Hồng](https://invio.click/mau/sen-hong/xem) | floral / light | 1/1 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 30 | `toi-gian` | [Tối Giản](https://invio.click/mau/toi-gian/xem) | modern / light | 1/1 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 31 | `vuon-xuan` | [Vườn Xuân](https://invio.click/mau/vuon-xuan/xem) | floral / light | 1/1 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 32 | `dem-sao` | [Đêm Sao](https://invio.click/mau/dem-sao/xem) | modern / dark | 1/1 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 33 | `giay-xua` | [Giấy Xưa](https://invio.click/mau/giay-xua/xem) | trad / light | 1/1 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 34 | `anh-dao` | [Anh Đào](https://invio.click/mau/anh-dao/xem) | floral / light | 1/1 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 35 | `ngoc-bich` | [Ngọc Bích](https://invio.click/mau/ngoc-bich/xem) | trad / dark | 1/1 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 36 | `vom-dat` | [Vòm Đất](https://invio.click/mau/vom-dat/xem) | modern / light | 1/1 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 37 | `nang-ha` | [Nắng Hạ](https://invio.click/mau/nang-ha/xem) | floral / light | 1/1 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 38 | `bien-ngoc` | [Biển Ngọc](https://invio.click/mau/bien-ngoc/xem) | modern / light | 1/1 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 39 | `mau-don` | [Mẫu Đơn](https://invio.click/mau/mau-don/xem) | floral / light | 1/1 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 40 | `tu-dang` | [Tử Đằng](https://invio.click/mau/tu-dang/xem) | floral / light | 1/1 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
| 41 | `macaron` | [Macaron](https://invio.click/mau/macaron/xem) | modern / light | 1/1 | Bìa nguồn / chưa chụp baseline / chưa nghiệm thu |
