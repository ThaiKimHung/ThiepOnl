# Invio cá nhân — Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Có đủ 41 mẫu khác biệt thực, công cụ chọn/soạn và các luồng gửi thiệp đầy đủ.

**Architecture:** Thêm `TemplateHost` và registry component/CSS riêng theo mẫu; giữ `CardProps`, context/dịch vụ tương tác và theme cũ. Module chỉ dùng dữ liệu và asset từ Foundation.

**Tech Stack:** React/TypeScript/CSS, registry F1, revision/PATCH F2, Playwright Test.

**Spec:** [Đặc tả](../specs/2026-12-02-invio-personal-parity-design.md). **Dependency:** Foundation F1/F2.

## Global Constraints

- Giao diện và thông báo bằng tiếng Việt; hiển thị đúng tên tiếng Việt có dấu.
- Giữ dữ liệu trong `data/`, route cũ và 19 theme cũ; migration có version và bản sao lưu, không sửa dữ liệu thật khi chạy test.
- Không có lỗi 404 trong trải nghiệm cuối. Bốn `templates/*/gate.webp` không tồn tại trên nguồn phải có bản thay thế có ghi nguồn gốc/thay thế rõ ràng; không gọi đó là file đã tải được.

## Review Focus

Tên dài/thiếu ảnh/nhiều sự kiện và đổi mẫu giữ dữ liệu được kiểm trong C2/C3. QR đúng hai bên và API quản lý nằm trong C3/I1. Chụp đúng baseline độc lập là điều kiện bắt buộc của C2.

### Task C1: Registry, thư viện và xem trước nhiều thiết bị

**Files:** Create `src/templates/types.ts`, `src/templates/registry.ts`, `src/templates/TemplateHost.tsx`, `src/templates/legacy.ts`, `tests/unit/template-registry.spec.ts`, `tests/e2e/template-gallery.spec.ts`; Modify `src/pages/{Home,Gallery,TemplatePreview}.tsx`, `src/card/Card.tsx`, `src/components/{CreateDialog,Device}.tsx`, `src/styles/app.css`. Primary ghép route trong `src/App.tsx`.

**Interfaces:** `getReferenceTemplate(id: string): TemplateDefinition | undefined`, `templateKey(id): 'invio:<id>'`; `TemplateHost(props: TemplateRenderProps)`; Card chỉ gọi host cho tiền tố `invio:`. Route mới `/mau/invio/:id`, route cũ `/mau/:id` giữ nghĩa cũ.

- [ ] Viết registry test: đủ đúng tập 41 ID, không trùng, mỗi mẫu có render/cover/section; cả 19 theme cũ vẫn resolve; `sen-hong` cũ và `invio:sen-hong` không nhầm renderer. Chạy test mới để xác nhận chưa đạt.
- [ ] Sinh metadata từ nguồn, dựng Home/Gallery với ảnh bìa thật, tìm kiếm bỏ dấu, lọc category/tone/feature và sort. Các filter gói được bỏ ở bản cá nhân, không thay bằng điều kiện khóa mẫu. Không tính lượt dùng/lượt xem của dịch vụ gốc thành thống kê của người dùng.
- [ ] Dựng preview phone/tablet/laptop/large, xoay khi thiết bị hỗ trợ, mẫu trước/sau/phím mũi tên, link toàn màn hình và dùng mẫu. Dùng `demoWedding` từ asset/demo tham chiếu thay placeholder cho nhóm mới; khi tạo thật không mang tên/khách mẫu vào dữ liệu người dùng ngoài các giá trị mẫu được nhìn thấy rõ.
- [ ] Viết/chạy E2E: tìm “hong phan” ra Hồng Phấn; thay filter không mất ô tìm; từ preview chọn mẫu tạo bản thử có đúng key; thiết bị mobile 360px không tràn ngang; link cũ mở theme cũ.
- [ ] Chạy `npx playwright test tests/unit/template-registry.spec.ts --project=contracts`, `npx playwright test tests/e2e/template-gallery.spec.ts --project=chromium`, typecheck/build. Commit phạm vi task nếu có Git.

### Task C2: Port 41 mẫu theo từng lô có kiểm chứng

**Files:** Create `src/templates/<id>/Template.tsx`, `src/templates/<id>/template.css`, `src/templates/shared/`, `tests/visual/templates.spec.ts`, `tests/visual/baselines/`, `docs/reference/template-acceptance.md`; Modify `src/templates/registry.ts`, `src/card/{Openers,Fx,Interactive,Sections}.tsx` khi cần widget dùng chung.

**Interfaces:** Mỗi component mặc định nhận `TemplateRenderProps`; phụ thuộc service `CardCtx` qua adapter tương thích `ThemeDef` hoặc shared widgets chỉ nhận props. Không sửa giao thức RSVP/wish theo từng mẫu. CSS scope `[data-reference-template='<id>']`.

- [ ] Lập bảng 41 dòng theo `templates.items` nguồn; mỗi dòng có category/tone, opener, section order, asset ID, font/palette, ảnh baseline và status. Đây là checklist phạm vi, không thay bằng “đã có 41 options”.
- [ ] Chọn lô mở đường `moc-thu`, `huong-cang`, `tinh-khoi`: ba mẫu khác cấu trúc/hiệu ứng. Tạo test hình ảnh nguồn độc lập trước; xác nhận renderer cũ không đạt. Port hoàn chỉnh bìa đóng/mở, cuộn/reveal, hero, section, album và nút nhạc ở cả ba cỡ thiết bị.
- [ ] Port lô truyền thống: `vintage-1`, `do-son`, `luc-bao`, `song-hy-kim`, `nhung-hy`, `sen-hac`, `hy-do`, `sen-hong`, `ngoc-bich`, `hoang-gia`; dùng category nguồn để hiệu chỉnh nhóm kiểm tra, không suy rằng cùng nhóm có cùng bố cục.
- [ ] Port lô hoa/lãng mạn: `hy-su-vintage`, `hong-phan`, `nhung-do`, `vang-do`, `ky-vat`, `vuon-xuan`, `anh-dao`, `mau-don`, `tu-dang`, `macaron`.
- [ ] Port lô còn lại: `hoai-niem`, `kem-sua`, `bien-hen`, `thuoc-phim`, `ngoc-trai`, `keo-ngot`, `sao-bang`, `thien-ha`, `tap-chi`, `tap-chi-2`, `dong-co`, `o-liu`, `toi-gian`, `dem-sao`, `giay-xua`, `vom-dat`, `nang-ha`, `bien-ngoc`. Đối chiếu tổng 3+10+10+18 = 41 và unique ID trước khi nghiệm thu.
- [ ] Sau từng lô chạy visual test ở 390×844/768×1024/1440×900 và kiểm tra 360×800; dùng tên hai bên dài có dấu, thiếu ảnh và ba sự kiện. Mỗi mẫu kiểm bìa/album/bản đồ/QR/form, không cắt bớt phần vì bố cục khó.
- [ ] Chạy `npx playwright test tests/visual/templates.spec.ts --project=visual`, E2E tương tác các biến thể album/opener/form, typecheck/build; ghi ảnh khác biệt và xử lý đến chuẩn đặc tả trước khi đánh dấu dòng tương ứng. Commit sau mỗi lô đạt nếu có Git.

### Task C3: Công cụ soạn, QR mừng và quản lý đám cưới

**Files:** Create `src/card/Gift.tsx`, `src/components/MediaLibrary.tsx`, `src/templates/demo.ts`, `tests/e2e/card-editor.spec.ts`, `tests/e2e/guest-management.spec.ts`; Modify `src/pages/{Editor,Manage,GuestView}.tsx`, `src/pages/photos/*`, `src/card/Interactive.tsx`, `server/souvenir.mjs`. Các thay đổi API/shared types do primary tích hợp sau F2.

**Interfaces:** Consumes `WeddingData.gift`, `useWeddingDraft`, `resolveAsset`; QR mừng và QR mở thiệp là hai loại riêng. Giữ các endpoint/kiểu Guest/Rsvp/Wish/GuestPhoto, thêm API nhân bản thiệp do primary triển khai.

- [ ] Viết `switch_template_preserves_wedding`: đổi giữa ba mẫu rất khác vẫn giữ tên, ảnh, nhiều sự kiện, thứ tự/bật tắt section, guest list, RSVP, slideshow và LED; nhân bản bản thử có slug/ID mới nhưng không tự sao chép lời chúc/RSVP của bản gốc.
- [ ] Viết `gift_bank_and_qr_match_selected_side`: tải QR nhà trai/nhà gái, đổi tab đúng tài khoản và ảnh, sao chép đúng số tài khoản, bỏ trống không hiện thông tin giả; QR mở thiệp vẫn là link thiệp. Tên dài/ảnh QR dọc không bị crop.
- [ ] Chạy test mới để thấy phần thiếu; hoàn thiện các trường trong đặc tả, media library có ảnh/nhạc/video tham chiếu và tải riêng, crop/focal point, replay opener, preview trực tiếp và trạng thái tự lưu F2.
- [ ] Hoàn thiện quản lý trên nền đang có: paste bảng khách, import CSV (UTF-8/BOM, dấu phẩy trong tên, số điện thoại giữ số 0), export CSV mang đúng đuôi/tên, link khách/nhà trai/gái, RSVP, lời chúc duyệt/ghim/xóa, ảnh khách gửi/duyệt/tường ảnh, in QR A4 và chia sẻ. XLSX thật chỉ hiển thị nút khi có bộ đọc/ghi thật và test round-trip; không gắn nhãn Excel cho CSV.
- [ ] Mở rộng gói lưu niệm chứa asset/font/nhạc/QR mới và dữ liệu đúng; offline viewer đọc được khi tắt mạng; không lẫn API key hoặc mã quản lý vào ZIP. Kiểm tra Open Graph của bản production bằng HTML response, không chỉ DOM sau khi React chạy.
- [ ] Chạy `npx playwright test tests/e2e/card-editor.spec.ts tests/e2e/guest-management.spec.ts --project=chromium`, kiểm nhạc sau chạm trên WebKit/mobile, typecheck/build. Commit phạm vi task nếu có Git.
