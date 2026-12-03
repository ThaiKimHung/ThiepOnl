# Invio cá nhân — Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Có asset cục bộ, catalog chính xác và lưu dữ liệu an toàn để ba mô-đun dùng chung.

**Architecture:** Sinh catalog từ snapshot tham chiếu; tách kho nghiên cứu khỏi tài nguyên public. Bổ sung schema v2 và revision/PATCH vào Express hiện tại.

**Tech Stack:** TypeScript, React/Vite, Express/file JSON; Playwright Test dùng cho test hợp đồng và E2E, không thêm một test runner khác.

**Spec:** [Đặc tả](../specs/2026-12-02-invio-personal-parity-design.md). **Parent:** [Kế hoạch tổng](2026-12-02-invio-personal-parity.md).

## Global Constraints

- Giữ dữ liệu trong `data/`, route cũ và 19 theme cũ; migration có version và bản sao lưu, không sửa dữ liệu thật khi chạy test.
- Media/font phục vụ tại máy chủ của công cụ; không hotlink Invio, gọi API Invio, tải analytics, hoặc gửi ảnh/nhạc cá nhân tới Invio.
- Chỉ nhập các asset được chọn vào `public/reference/`; HTML/JS tham chiếu và file kiểm kê ở `research/`, không đưa toàn bộ vào bản public.

## Review Focus

F1 kiểm tra font/nhạc lỗi và dependency ngoài miền; F2 kiểm tra sửa đồng thời, mất mạng và dữ liệu cũ không có trường mới. Các rủi ro khác theo Review Focus của kế hoạch tổng.

### Task F1: Nhập asset, registry nguồn và bộ kiểm tra

**Files:** Create `scripts/import-reference-assets.mjs`, `src/assets/types.ts`, `src/assets/registry.ts`, `src/assets/reference.generated.json`, `public/reference/`, `tests/unit/assets.spec.ts`, `playwright.config.ts`, `tests/fixtures/wedding.ts`; Modify `package.json`, `docs/KIEN-TRUC.md`.

**Interfaces:** Consumes `research/invio-assets/{manifest,reference-data,coverage}.json`; Produces `resolveAsset(id: string): string`, `listAssets(filter: {kind?: AssetRecord['kind']; role?: string}): AssetRecord[]` và `AssetRecord` như đặc tả.

- [ ] Viết `assets_are_closed_local_and_stable`: 41 template ID duy nhất; 11 nền chính/3 bản nhẹ/5 nhạc file; mọi `localUrl` tồn tại, hash đúng, không chứa `invio.click`; hai lần import cho cùng ID/hash; 4 fallback 404 được liệt kê thay thế, không im lặng bỏ qua.
- [ ] Thêm `@playwright/test` ở devDependencies và `playwright` ở dependencies cho renderer, cùng phiên bản tương thích Node của máy triển khai, khóa bằng lockfile. Cấu hình projects `contracts`, `chromium`, `webkit`, `mobile-chromium`, `visual`; `contracts` không khởi động browser nếu test không cần. Script `npm test = playwright test --project=contracts`, `test:e2e = playwright test tests/e2e`, `test:visual = playwright test tests/visual --project=visual`. Chạy test mới và xác nhận thất bại do registry chưa có.
- [ ] Viết importer không thực thi JS nguồn. Chọn ảnh/video/audio/font cần dùng, giữ mapping URL→ID→file; dedupe theo hash nhưng giữ alias; CSS `url()`/font được đổi sang đường dẫn local. Giữ credit/metadata của nhạc nguồn và nhạc cũ riêng. Các marker `inline-svg:` là SVG trích từ DOM, không phải URL tải ngoài.
- [ ] Sinh danh mục template/preset/layout/pack/transition/font/music từ `reference-data.json`, giữ nguyên ID nguồn. Với biểu thức động bị lược, port tĩnh từ chunk ghi trong metadata; tests phải xác nhận đủ melody/chord cho 5 synth track trước khi đánh dấu xong. Không dùng `eval`, `new Function` hay chạy bundle gốc để trích dữ liệu.
- [ ] Lập `public/reference/replacements.json`: bốn gate thiếu được dựng bằng CSS/SVG tương ứng khung/màu/biểu tượng của từng mẫu tham chiếu, có `replacementFor` và ảnh so sánh; không ghi chúng là bản gốc đã tải. Không dùng ảnh đôi khác cho khung trang trí.
- [ ] Cập nhật nguyên tắc dùng tài nguyên trong `docs/KIEN-TRUC.md` theo chỉ thị mới; giữ các nguyên tắc tiếng Việt/TypeScript/phạm vi file. Không chép analytics, HTML hay runtime Next vào public bundle.
- [ ] Chạy `npx playwright test tests/unit/assets.spec.ts --project=contracts`, `npm run typecheck`, `npm run build`; kiểm tra build graph không có `research/` và dữ liệu cá nhân. Commit phạm vi task nếu có Git.

### Task F2: Schema v2, bản sao lưu và lưu không ghi đè

**Files:** Create `src/lib/revisions.ts`, `src/lib/useWeddingDraft.ts`, `server/revisions.mjs`, `server/migrate.mjs`, `tests/api/revisions.spec.ts`, `tests/unit/migration.spec.ts`; Modify `src/lib/types.ts`, `src/lib/defaults.ts`, `src/lib/api.ts`, `server/store.mjs`, `server/index.mjs`, `src/pages/Editor.tsx`, `src/slideshow/SlideshowEditor.tsx`, `src/led/LedEditor.tsx`.

**Interfaces:** Produces `WeddingData` v2, `WeddingPatch`, `PatchRequest = {baseRevision: number; changes: WeddingPatch}`, `patchWedding(slug: string, request: PatchRequest): Promise<WeddingData>`; `api.patch` trỏ cùng hàm. Hook `useWeddingDraft(slug)` trả `{data, edit(changes), flush(), status, error, reload()}` với trạng thái `loading|saved|dirty|saving|conflict|error`. Route `PATCH /api/weddings/:slug` kiểm revision và ghi bền vững trước response.

- [ ] Viết `old_wedding_migrates_without_loss`: fixture schema cũ có theme cũ, guest/openCount/lastOpenedAt, slideshow, LED và trường mở rộng; migrate hai lần vẫn giữ nội dung, thêm revision/schemaVersion/gift mặc định đúng; bản sao lưu giữ dữ liệu đầu vào.
- [ ] Viết `stale_patch_returns_409_without_overwrite`: hai client revision n; client A đổi lời mời, B đổi slideshow bằng revision cũ; B nhận 409, A không mất dữ liệu. Hook tải lại baseline, chỉ tự áp patch khi nhánh chưa bị sửa; nhánh cùng sửa hiện conflict cho người dùng chọn, không last-write-wins âm thầm.
- [ ] Viết `saved_means_persisted_and_network_errors_keep_draft`: inject lỗi ghi ổ đĩa/lỗi mạng, không tăng revision hoặc báo saved sai; draft còn để thử lại. Flush trước đổi route và xử lý browser close khi đang dirty.
- [ ] Chạy test để xác nhận cơ chế hiện tại không đạt; triển khai `applyPatch` có whitelist, compare/increment/commit trong một transaction/queue của process. Loại `views/slug/revision` khỏi changes; PUT cũ phải kiểm baseRevision hoặc trả lỗi yêu cầu tải lại sau khi mọi editor đã chuyển sang PATCH.
- [ ] Thêm `schemaVersion = 2`, `revision`, `gift` và `gift` vào `SectionKey/DEFAULT_ORDER/normalize`; triển khai migration có sao lưu trong test/temp và khi người dùng chủ động nâng cấp bản triển khai. Không chạy migration lên `data/db.json` thật trong task phát triển.
- [ ] Chuyển ba editor sang hook chung; mỗi module chỉ gửi nhánh của mình, có debounce và hàng đợi theo thiệp. Sửa `PUT guests` để giữ cả `lastOpenedAt`; test update danh sách khách không làm mất bộ đếm và dữ liệu mới.
- [ ] Chạy `npx playwright test tests/api/revisions.spec.ts tests/unit/migration.spec.ts --project=contracts`, `npm run typecheck`, `npm run build`. Đảm bảo đổi tên/xóa thiệp dọn hàng đợi đúng và route cũ vẫn hoạt động. Commit phạm vi task nếu có Git.
