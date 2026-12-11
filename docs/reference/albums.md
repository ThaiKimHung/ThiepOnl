# Album ảnh của 41 mẫu tham chiếu (theo JS nguồn)

Nguồn: `research/invio-assets/files/invio.click/_next/static/chunks/`. Thành phần dùng chung của nguồn:
`lx-al`, `lx-af` (chunk 5250), `tx-gal` và trình chiếu toàn màn hình `Yf` (chunk 7066: tự chạy 4500ms,
thanh tiến độ, nút dừng, ‹ ›, dải ảnh nhỏ, vuốt, ← → / Space / Esc; giảm chuyển động thì không tự chạy).

| Mẫu | Kiểu album ở nguồn | Tương tác ở nguồn | Giới hạn nguồn |
| --- | --- | --- | --- |
| do-son | lưới 3 cột (`lx-al-grid3`, nth-child) | bấm → trình chiếu | không |
| kem-sua | trượt từng ảnh (`lx-al-slides`) | ‹ ›, số "01 / 06" theo cuộn, bấm → trình chiếu | không |
| luc-bao | so le 2 cột (`lx-al-stagger`) | bấm → trình chiếu | không |
| bien-hen | vuốt ngang (`lx-al-swipe`) | bấm → trình chiếu | không |
| thuoc-phim | cuộn phim (`lx-al-film`) | bấm → trình chiếu | không |
| song-hy-kim | lưới `lx-af`: ảnh 0 rộng, mỗi ảnh thứ 3 cao | bấm → trình chiếu | không |
| keo-ngot | lưới `lx-af` xoay nghiêng `t{i%7}`, chú thích lặp 7 | bấm → trình chiếu | không |
| hoang-gia | `lx-af`: gMain, gArch, gWide, 3 gMini, còn lại gHalf; "No. I…" | bấm → trình chiếu | không |
| tinh-khoi | `lx-af` lặp 6 khung `i%6` | bấm → trình chiếu | không |
| tap-chi-2 | `lx-af` `frame0..5`, sau đó `frameMore` | bấm → trình chiếu | không |
| sao-bang | chòm sao 6 vị trí tuyệt đối + đường nối | bấm → trình chiếu | 6 ảnh đầu |
| thien-ha, tap-chi | Swiper lật (flip), 4500ms | vuốt, bấm → trình chiếu | không |
| vintage-1 | Swiper trượt, 5200ms | ‹ ›, số, bấm → trình chiếu | không |
| hy-do, nang-ha, ngoc-bich | `tx-gal-mosaic` | bấm → trình chiếu | không |
| sen-hong, tu-dang | `tx-gal-circles` | bấm → trình chiếu | không |
| toi-gian | `tx-gal-editorial` (số thứ tự) | bấm → trình chiếu | không |
| vuon-xuan, anh-dao, bien-ngoc | `tx-gal-carousel` (vuốt ngang) | bấm → trình chiếu | không |
| dem-sao | `tx-gal-filmstrip` | bấm → trình chiếu | không |
| giay-xua, macaron | `tx-gal-polaroid` | bấm → trình chiếu | không |
| vom-dat, mau-don | `tx-gal-arches` | bấm → trình chiếu | không |
| ngoc-trai | nhật ký `d{w,h,h,t,q,q,w}` + nút "Xem thêm N ảnh" | bấm → trình chiếu toàn bộ | 7 ô + nút |
| huong-cang, moc-thu | băng chuyền 3D (moc-thu thêm 3 ảnh dây phơi) | ‹ ›, vuốt, số, 3000ms, ảnh giữa → trình chiếu | không |
| hoai-niem | cuộn phim tự chạy (2800ms, dừng 6s sau khi chạm) + lưới 5 ảnh đầu | bấm → trình chiếu | không (lưới 5) |
| hy-su-vintage | ảnh lớn + dải ảnh nhỏ, 3600ms, số "01 / 11" | ảnh nhỏ đổi ảnh lớn, ảnh lớn → trình chiếu | không |
| nhung-do | quạt ảnh 3D | ‹ › (khoá ở hai đầu), chấm, số, vuốt, ảnh giữa → trình chiếu | 12 ảnh |
| nhung-hy | 4 ô xoay ảnh (3400ms) | bấm → trình chiếu toàn bộ | 4 ô, xoay hết album |
| o-liu | 5 ô xoay ảnh | bấm → trình chiếu toàn bộ | 5 ô, xoay hết album |
| hong-phan | ghép 5 ô (`album.10..14`) | bấm → trình chiếu | 5 ô |
| vang-do | ghép 5 ô (`album.0..4`) | bấm → trình chiếu | 5 ô |
| sen-hac | ảnh đầu + lưới 6 ô (`album.3..9`) | bấm → trình chiếu | 7 ô |
| ky-vat | dải vuốt 3 ảnh + ghép 8 ô | chỉ vuốt (không có trình chiếu) | 11 ô |
| dong-co | không có album: ảnh trang trí rải trong các phần (`album[n % số ảnh]`) | không | — |

Ô ảnh trang trí ngoài album ở nguồn đều là `album[n % số ảnh]`, không có ảnh thì dùng ảnh bìa.
Phần album chỉ hiện khi `features.album && photos.length > 0`.

## Cách dựng trên thiệp thật (`src/templates/shared/ReferenceAlbum.tsx`)

Bản xem mẫu (`/mau/invio/:id`) giữ nguyên cây nguồn, chỉ gắn tương tác. Thiệp thật dựng đúng số ảnh của người dùng.
Chỗ khác nguồn (cố ý):

- sao-bang, nhung-do, hong-phan, vang-do, sen-hac, ky-vat: bỏ giới hạn số ô, lặp lại cả cụm khung cho đủ ảnh.
- ngoc-trai: giữ như nguồn (7 ô + "Xem thêm N ảnh").
- nhung-hy, o-liu: đủ ảnh thì như nguồn (số ô cố định, xoay ảnh). Album ít ảnh hơn số ô (4 / 5) thì bớt ô, chia lại lưới, mỗi ảnh một lần, không xoay. Quạt ảnh nhung-hy giữ như nguồn.
- dong-co: không có album, ảnh trang trí hiện tối đa 11 ảnh; bấm ảnh nào cũng mở trình chiếu toàn bộ album.
- ky-vat: thêm trình chiếu khi bấm ảnh.
- thien-ha, tap-chi, vintage-1: không dùng Swiper; hiệu ứng lật làm lại bằng CSS.
- Ô ảnh mốc chuyện tình (bien-hen, hy-su-vintage, hoai-niem, hong-phan) ưu tiên `story[i].photo`.
- Ô lẻ cuối hàng được giãn/căn giữa (`[data-ref-live]` trong `ReferenceAlbum.css`).
