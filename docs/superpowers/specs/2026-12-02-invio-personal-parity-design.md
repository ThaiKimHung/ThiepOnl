# Công cụ thiệp cưới cá nhân theo Invio — đặc tả

Ngày tham chiếu: 02/12/2026. Yêu cầu của chủ dự án: có nhiều mẫu để tự chọn cho đám cưới của mình, đầy đủ thiệp, nhạc/ảnh/video, trình chiếu và LED như website tham chiếu; không tài khoản, gói dịch vụ hoặc thanh toán.

## Mục tiêu và mức tương đồng

Phục dựng giao diện, bố cục, chuyển động và chức năng được quan sát công khai trên [Invio](https://invio.click/), gắn với dữ liệu riêng của người sử dụng. Không coi việc thêm 41 tên vào cùng một bố cục là hoàn thành. Mỗi mẫu phải được đối chiếu riêng về bìa, thứ tự/nét trình bày các phần, font, màu, ảnh trang trí, hiệu ứng mở và responsive.

Phạm vi đã xác minh nằm trong `research/invio-assets/`: `manifest.json`, `coverage.json`, `verification.json`, `reference-data.json` và HTML/CSS/JS/media nguyên bản tại `files/`. Các file JavaScript biên dịch chỉ là tài liệu tham chiếu, không được nạp nguyên runtime Next.js vào ứng dụng Vite. Chưa quan sát trực tiếp giao diện tài khoản của Invio; không tuyên bố các màn quản trị đó đã được đối chiếu từng pixel.

## Mốc tham chiếu phải đủ

| Nhóm | Mốc nghiệm thu |
|---|---|
| Thiệp | 41 ID mẫu trong `reference-data.json → templates.items`, mỗi mẫu có adapter, asset và kiểm tra ảnh riêng |
| Trình chiếu | 10 preset, 28 layout, 8 effect pack, 21 transition theo ID tham chiếu |
| Nền video | 11 lựa chọn chính; 3 MP4 `*-sm` là bản nhẹ của ba nền LED, không tính thành mẫu mới |
| Chữ trình chiếu | 19 mục chọn của nguồn; phân biệt họ font, biến thể và mục ký hiệu Hỷ |
| Nhạc | 5 bản nhạc file của Invio; 5 bản tổng hợp trong mã nguồn; thư viện 6 bản cũ được giữ riêng |
| LED | 3 mẫu gốc: `sao-roi-3`/Mặt hồ sao, `sao-roi-2`/Sảnh sao, `sao-roi-1`/Sao băng |
| Dữ liệu | Đổi mẫu không làm mất nội dung, ảnh, khách mời, RSVP, lời chúc, cấu hình trình chiếu/LED |

Nguồn dữ liệu tổng hợp có thể bỏ qua biểu thức động. Hai melody tổng hợp chưa có nốt đầy đủ trong JSON trích xuất; mã gốc đã được lưu. Khi triển khai phải chuyển đầy đủ melody/chord từ mã tham chiếu và kiểm tra, không thay bằng bài gần giống. Chuyển động có 5 giá trị tường minh; trạng thái tự chọn là một tùy chọn cấu hình riêng, không tự gán thành ID nguồn thứ sáu khi chưa kiểm chứng.

## Ràng buộc toàn dự án

- Giao diện và thông báo bằng tiếng Việt; hiển thị đúng tên tiếng Việt có dấu.
- Không tạo tài khoản, thanh toán, credit, watermark thương mại hoặc hạn mức theo gói; khách mở link không cần đăng nhập.
- Chỉnh sửa trên máy cá nhân không hỏi mật khẩu khi `ADMIN_KEY` rỗng; giữ cơ chế mã quản lý đã có cho bản người dùng tự chọn đưa lên mạng.
- Giữ dữ liệu trong `data/`, route cũ và 19 theme cũ; migration có version và bản sao lưu, không sửa dữ liệu thật khi chạy test.
- Media/font phục vụ tại máy chủ của công cụ; không hotlink Invio, gọi API Invio, tải analytics, hoặc gửi ảnh/nhạc cá nhân tới Invio.
- Chỉ nhập các asset được chọn vào `public/reference/`; HTML/JS tham chiếu và file kiểm kê ở `research/`, không đưa toàn bộ vào bản public.
- Không có lỗi 404 trong trải nghiệm cuối. Bốn `templates/*/gate.webp` không tồn tại trên nguồn phải có bản thay thế có ghi nguồn gốc/thay thế rõ ràng; không gọi đó là file đã tải được.
- Bản nhạc có sẵn và bản nhạc lấy từ nguồn được lưu phân biệt; giữ credit/metadata, không ghi lại giấy phép chưa xác minh thành đã xác minh.
- Tiếp tục React 18, TypeScript strict, Vite 5, Express 4 và lưu file JSON. Chỉ bổ sung dependency có nhiệm vụ cụ thể.
- Xuất chính thức: MP4 H.264, `yuv420p`, AAC khi có nhạc, 30 fps, `faststart`; 720p/1080p/1440p/2160p theo cạnh ngắn, kích thước chẵn.

## Kiến trúc được đề xuất cho lần triển khai

Đây là quyết định kỹ thuật của kế hoạch, chưa phải mã đã triển khai. Giữ ứng dụng hiện tại và mở rộng theo registry mẫu. Một `WeddingData` dùng chung cho thiệp, trình chiếu và LED. Mỗi mẫu mới có component/CSS riêng nhưng dùng lại dịch vụ RSVP, lời chúc, album, bản đồ và nhạc. Lớp quản lý asset ánh xạ ID sang file cục bộ.

Xuất MP4 dùng bộ dựng frame có thời gian tường minh, chạy trong Chromium riêng trên máy chủ ứng dụng rồi mã hóa bằng FFmpeg. Trình chiếu trực tiếp dùng cùng renderer. MediaRecorder hiện tại giữ làm chức năng ghi nhanh có tên định dạng thật, không phải đường xuất MP4 duy nhất. Cách này được chọn vì WebCodecs không bảo đảm codec nào cũng có trên mọi máy; tham khảo [đặc tả WebCodecs](https://www.w3.org/TR/webcodecs/), [FFmpeg](https://ffmpeg.org/ffmpeg.html), [Node spawn](https://nodejs.org/api/child_process.html), [Playwright screenshots](https://playwright.dev/docs/screenshots).

Các cách đã cân nhắc: (1) chỉ thêm màu/theme lên `Card` hiện tại — không đáp ứng bố cục riêng; (2) nhúng nguyên website/Next.js đã tải — phụ thuộc runtime/API gốc và không phù hợp Vite; (3) port thành module cục bộ — chọn cách này để chỉnh bằng dữ liệu riêng và chạy độc lập.

## Hợp đồng dữ liệu dùng chung

- `WeddingData.schemaVersion = 2`, `revision: number`; cấu hình cũ được nâng cấp qua `normalize` mà không xóa trường cũ.
- Thêm `gift: { groom: GiftAccount; bride: GiftAccount }`, `GiftAccount = { bankCode: string; accountNumber: string; accountName: string; qrImage: string }`; thêm section `gift` và UI bật/tắt tương ứng. Mã QR do người dùng tải lên hoặc sinh theo chuẩn được kiểm tra; không tích hợp thu tiền.
- `WeddingPatch = Partial<Omit<WeddingData, 'slug' | 'revision' | 'createdAt' | 'schemaVersion' | 'views'>>`.
- `patchWedding(slug, { baseRevision, changes }): Promise<WeddingData>` gọi `PATCH /api/weddings/:slug`; so sánh revision nguyên tử. Xung đột trả 409 kèm revision hiện tại. Giao diện không báo “Đã lưu” trước khi lưu bền vững thành công.
- Mỗi module chỉ patch nhánh mình sửa. Hàng đợi lưu theo thiệp giữ lần sửa mới nhất; lỗi và xung đột có trạng thái hiển thị. Không GET rồi PUT toàn bộ snapshot cũ như cách hiện tại.
- `AssetRecord = { id, sourceUrl, localUrl, kind, sha256, width?, height?, duration?, role, replacementFor? }`; `resolveAsset(id): string`; `listAssets(filter): AssetRecord[]`. ID ổn định, không dựa vào vị trí mảng.
- `TemplateRenderProps = { data: WeddingData; mode: CardMode; guest: GuestInfo | null; replay: number; skipOpener: boolean }`.
- `TemplateDefinition = { id, name, category, tone, description, coverAssetId, sections, render }`; registry có đủ 41 ID nguồn. Dữ liệu thiệp mới lưu `template = "invio:<id>"` để không đụng ID của 19 theme cũ. `Card` giữ API hiện tại và chuyển sang `TemplateHost` khi có tiền tố `invio:`; theme cũ vẫn mở được. Trang xem mới là `/mau/invio/:id`, giữ `/mau/:id` cho link cũ.
- `FrameRenderer = { prepare(): Promise<void>; prepareFrame(tMs: number): Promise<void>; draw(tMs: number): void; dispose(): void }`. Renderer dùng seed ổn định và thời gian tường minh; không phụ thuộc lúc tab nhận `requestAnimationFrame`.

## Thiệp và công cụ soạn

Trang chủ, thư viện và xem mẫu bám hình thức nguồn, thay nhận diện thương mại bằng tên công cụ cá nhân. Có tìm tên, lọc phong cách/tông nền/tính năng, sắp xếp, ảnh bìa thật, đổi thiết bị, xoay phù hợp, mẫu trước/sau. Loại bỏ lọc gói nếu không có ý nghĩa trong bản cá nhân.

Trình soạn có chọn mẫu, thông tin hai bên gia đình, đổi thứ tự tên, ngày dương/âm, nhiều sự kiện, địa điểm, thư mời/tên khách, câu chuyện, album và sắp xếp ảnh, lịch trình, dress code, bản đồ, nhạc, font/màu, mở thiệp/hiệu ứng, RSVP/lời chúc, QR mừng, thứ tự và bật/tắt phần, ảnh/tiêu đề mô tả chia sẻ. Đổi mẫu giữ nguyên nội dung và cấu hình module khác. Có nhân bản bản thử để so sánh và phát lại mở thiệp.

Giữ và hoàn thiện quản lý khách, tên khách trên link, nhà trai/nhà gái, lượt mở, nhập bảng, xuất CSV đúng tên định dạng, QR, RSVP, duyệt/ghim lời chúc, ảnh khách gửi, duyệt ảnh, tường ảnh, in QR A4 và gói lưu niệm. Mở rộng dữ liệu ngân hàng/QR đang thiếu. Phần nhập file XLSX không được tự gọi là đã có chỉ vì hiện có dán từ Excel hoặc tải CSV.

## Trình chiếu

Port đúng metadata/chuỗi bố cục của 10 preset, không chỉ đổi nhãn preset cũ. Đủ 28 layout và số slot/chữ trong JSON nguồn; text chuyển từ ba trường cố định sang danh sách layer có ID, vị trí chuẩn hóa, font, cỡ, màu và căn lề. Có đổi ảnh trực tiếp, hoán đổi slot, crop/focal point, kéo/sắp xếp/nhân đôi/ẩn/xóa/thêm cảnh, chuyển động và transition riêng, thời lượng theo bước 0,5 giây, timeline/tua, phim toàn màn hình, thêm chữ/sticker, undo/redo, nhạc/âm lượng, ba tỉ lệ.

Preset, effect pack và nền video là ba cấu hình độc lập. Video lặp liên tục theo đồng hồ toàn cục, không khởi động lại ở mỗi cảnh. Hệ thống preload/font báo lỗi, không âm thầm bỏ nhạc. Chữ dài có kiểm tra tràn khung. Đường xuất frame và playback dùng cùng cấu hình, font và vị trí crop.

## LED

Ba mẫu gốc có adapter riêng từ HTML/JS đã lưu, cục bộ hóa font và bỏ analytics/API/tài khoản gốc. Giữ 8 cảnh tự thiết kế trước đây trong nhóm khác để tránh mất cấu hình cũ.

Đủ màn 16:9, 4:3, cột 9:16 và mô phỏng ba màn; giữ 21:9 là bổ sung. Chỉnh tên, tiêu đề, ngày/âm lịch, monogram, lời nhắn, gia đình hai bên, font riêng từng dòng, tông bầu trời, cỡ và độ cao khối chữ, mật độ/tốc độ sao, mưa sao/sao băng, sóng và đèn sân khấu khi mẫu hỗ trợ. Hai chế độ chữ: toàn bộ và luân phiên tên → ngày → gia đình → lời nhắn. Phím H, Space, F, R; restart đúng hiệu ứng mở đầu.

Chế độ luân phiên theo nguồn có chu kỳ 6.500 ms và pha mờ 750 ms; frame xuất phải dùng cùng mốc thời gian. Có link chiếu giữ nguyên khi sửa, cập nhật có phiên bản, xuất MP4 bằng cùng hàng đợi xuất video. Ba màn có frame đầu/seed đồng bộ và vùng chữ an toàn để sân khấu không che tên.

Monogram có bật/tắt, tự sinh hoặc nhập riêng; phải giữ giá trị của cấu hình LED cũ. Nhạc LED có cấu hình riêng gồm nguồn, bật/tắt và âm lượng; mặc định tắt. Lấy nhạc của thiệp chỉ khi người dùng chọn nguồn wedding, và export chụp cả lựa chọn nhạc/monogram trong snapshot cùng revision với phần hình.

## Chuẩn kiểm tra tương đồng

Mốc desktop 1440×900, tablet 768×1024, mobile 390×844 và mobile hẹp 360×800. Mỗi mẫu có bìa đóng, bìa mở và nội dung sau khi cuộn hết; album/QR/form được kiểm riêng. Baseline phải được chụp độc lập từ nguồn đã quan sát, lưu ngày/build/hash và nội dung demo tương ứng. Không tự chụp bản local rồi coi đó là baseline của Invio.

Đối với ảnh tĩnh trong cùng Chromium/OS/font, sai khác pixel không quá 1% với threshold 0,2 sau khi chỉ che vùng bất định đã ghi danh sách (đếm ngược, watermark của nguồn, dữ liệu khách, hạt ngẫu nhiên). Không che bố cục/chữ/ảnh để làm kiểm tra đạt. Mẫu không đạt phải có ghi chú và duyệt bằng mắt trước khi đánh dấu hoàn thành. Hiệu ứng chuyển động có mốc mở/giữa/kết và video so sánh riêng; snapshot tĩnh không chứng minh hoạt ảnh đúng.

Nghiệm thu chức năng: reload không mất dữ liệu; hai tab sửa hai module không ghi đè; mất mạng không hiện lưu giả; link khách không mở được API quản trị khi bật mã; ảnh/nhạc lỗi có thông báo; xuất video chuyển tab vẫn đủ frame, âm thanh và thời lượng; bản build không gọi domain Invio/CDN analytics. Các ngoại lệ ngoài miền gồm link bản đồ/chia sẻ do người dùng chủ động mở.

## Điểm chưa thể khẳng định từ nguồn công khai

Không có backend/database/tài khoản khách hàng gốc. Nội dung giao diện soạn thiệp sau đăng nhập, thao tác AI hoặc dịch vụ chỉ xuất hiện trong tài khoản chưa được quan sát trực tiếp. Kế hoạch phải ghi “thiết kế theo chức năng đã xác minh” cho các phần đó; việc nghiệm thu giống từng pixel chỉ áp dụng cho các màn có baseline thực. Bốn file 404 là hỏng/thiếu từ nguồn, không phải lỗi tải chưa thử xong.

## Điều kiện hoàn thành

Đủ các ID trong mốc tham chiếu, đầy đủ đường sử dụng từ tạo thiệp đến gửi khách/xuất video/chiếu LED, không mất dữ liệu cũ, các kiểm tra chức năng và hình ảnh đạt. “Đã tải đủ asset có thể tải” và “đã làm xong ứng dụng” là hai trạng thái riêng. Tài liệu/kho tham chiếu được bàn giao trước; mã ứng dụng được thực hiện theo các kế hoạch mô-đun tiếp theo.
