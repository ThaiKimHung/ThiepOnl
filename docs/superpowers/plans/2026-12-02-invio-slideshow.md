# Invio cá nhân — Slideshow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Có trình biên tập tương đương bộ trình chiếu tham chiếu và xuất MP4 ổn định, dùng chung cơ chế xuất cho LED.

**Architecture:** Metadata và renderer tách khỏi editor. Một scene graph có tọa độ chuẩn hóa dùng cho preview/playback/export; export chạy job cục bộ trong Chromium riêng + FFmpeg, không ghi màn hình tab đang xem.

**Tech Stack:** Canvas 2D/WebGL khi hiệu ứng nguồn cần, React/TypeScript, Playwright/Chromium, FFmpeg/ffprobe; Foundation F1/F2.

**Spec:** [Đặc tả](../specs/2026-12-02-invio-personal-parity-design.md).

## Global Constraints

- Giao diện và thông báo bằng tiếng Việt; hiển thị đúng tên tiếng Việt có dấu.
- Media/font phục vụ tại máy chủ của công cụ; không hotlink Invio, gọi API Invio, tải analytics, hoặc gửi ảnh/nhạc cá nhân tới Invio.
- Xuất chính thức: MP4 H.264, `yuv420p`, AAC khi có nhạc, 30 fps, `faststart`; 720p/1080p/1440p/2160p theo cạnh ngắn, kích thước chẵn.

## Review Focus

S1 kiểm đổi layout/tỉ lệ không mất chữ, slot thiếu và ký tự Việt; S2 kiểm nhạc/ảnh/video lỗi và dữ liệu cũ; S3 kiểm chuyển tab, hủy/restart job và đầu ra thực. Không chấp nhận silent audio failure như exporter hiện tại.

### Task S1: Scene graph v2, 28 layout và renderer theo thời gian

**Files:** Create `src/slideshow/schema.ts`, `src/slideshow/catalog.generated.ts`, `src/slideshow/layers.ts`, `src/slideshow/media.ts`, `src/slideshow/renderers/`, `tests/unit/slideshow-schema.spec.ts`, `tests/visual/slideshow-layouts.spec.ts`; Modify `src/slideshow/{types,engine,player}.ts`.

**Interfaces:** `SlideshowConfigV2 = {schemaVersion: 2; presetId; effectPackId; backgroundId: string|null; scenes: SlideSceneV2[]; music; aspect; resolution; seed; uploads}`. `SlideSceneV2 = {id; layoutId; photos: PhotoSlot[]; textLayers: TextLayer[]; stickers: StickerLayer[]; duration; transition: {id; params}; motion: 'auto'|ReferenceMotionId; hidden}`. `PhotoSlot = {id; src; focal: {x;y}; zoom; rotation}`; `TextLayer = {id; key; text; x;y;width;height;fontId;fontSize;color;align;rotation;opacity}`; `StickerLayer` có cùng transform và `assetId`. Tọa độ x/y/w/h thuộc [0,1], cỡ font theo chiều cao chuẩn 1080, không nhân lặp theo DPR.

`readSS(w: WeddingData): SlideshowConfigV2` migrate cấu hình cũ; `createSlideshowRenderer(canvas, config, wedding): FrameRenderer` dùng hợp đồng đặc tả. Giữ hàm `totalDuration` trả ms; scene ẩn không đóng góp thời lượng, transition diễn ra trong khoảng của scene đích để tổng bằng tổng duration các scene hiển thị.

- [ ] Viết `legacy_slides_migrate_without_loss`: 7 preset/10 layout/17 transition cũ có alias sang ID mới hoặc adapter giữ hình cũ; text kicker/title/body và photos giữ thứ tự, cấu hình cũ không reset. Viết `timeline_is_deterministic`: frame 0, sát ranh giới cảnh, đầu/cuối transition và frame cuối chọn đúng scene, thời lượng không đếm chồng hai lần.
- [ ] Viết `all_reference_slots_and_layers_survive`: đúng 28 layout ID trong JSON; ảnh 0/1/2/3/4/5 theo metadata; đổi layout giữ text có cùng key và giữ text tự thêm; ảnh dư không bị xóa khỏi thư viện. Chạy các test mới trước để xác nhận mã hiện tại chưa đạt.
- [ ] Port đủ layout: `single`, `framed`, `easel`, `gallery3d`, `duo`, `trio`, `grid4`, `scrapbook`, `polaroid`, `polaroid3`, `filmstrip`, `film5`, `heart`, `arch`, `magazine`, `story`, `quote`, `intro`, `outro`, `textcard`, `cinema`, `albumCover`, `notebook`, `magCover`, `envelope`, `polaroidCam`, `candles`, `minimal`. Mỗi renderer riêng theo cấu trúc, ánh sáng/khung/chữ nguồn; không fallback tất cả về khung đơn.
- [ ] Port đúng 10 preset và 8 effect pack từ `reference-data.json` gồm chuỗi body, special opening/transition, backdrop, màu và nhịp; port 21 transition đúng ID/casing và params của nguồn. Giữ adapter cho `cut` cũ, không tính nó thành transition thứ 22 của nhóm nguồn.
- [ ] Triển khai 11 video nền + 3 bản nhẹ: clock toàn cục, loop theo duration clip; `prepareFrame(tMs)` seek đúng frame và chờ decoded frame/font/ảnh trước `draw`, timeout trả lỗi rõ. Hiệu ứng/hạt dùng seeded PRNG, không lấy `Date.now`/Math.random mỗi lần dựng frame. Crop/focal đúng cả ba tỉ lệ.
- [ ] Dựng và kiểm các text/font/style (19 mục nguồn, mục Hỷ là ký hiệu đặc biệt); 5 motion tường minh và chế độ auto tách riêng. Tránh khẳng định số họ font bằng số file font/subset.
- [ ] Chạy `npx playwright test tests/unit/slideshow-schema.spec.ts --project=contracts`, visual 28 layout × 3 aspect với ảnh demo cùng nguồn, tên dài tiếng Việt, ảnh thiếu/lỗi; typecheck/build. Commit phạm vi task nếu có Git.

### Task S2: Editor, thư viện, kéo thả và nhạc

**Files:** Create `src/slideshow/{history,commands}.ts`, `src/slideshow/components/`, `tests/e2e/slideshow-editor.spec.ts`, `tests/unit/slideshow-commands.spec.ts`; Modify `src/slideshow/SlideshowEditor.tsx`, `slideshow.css`, `src/lib/music.ts` (primary tích hợp).

**Interfaces:** `applySlideCommand(config, command): SlideshowConfigV2`; command bao gồm `set-layout`, `swap-photo`, `reorder-scene`, `duplicate-scene`, `hide-scene`, `remove-scene`, `add-scene`, `update-layer`. `History` giữ 100 thao tác gần nhất của một phiên; undo/redo không tự ghi revision cũ mà gửi config mới qua F2.

- [ ] Viết command tests: ID scene/layer duy nhất sau duplicate; reorder không đổi duration/nội dung; xóa scene đang chọn chuyển lựa chọn hợp lệ; undo/redo khôi phục đúng; chọn preset không tự xóa chữ/ảnh đã chỉnh khi người dùng chỉ đổi hiệu ứng.
- [ ] Viết E2E trước triển khai: chọn mẫu → thêm ảnh → bấm ảnh đổi/crop → kéo hoán đổi slot → sửa/kéo chữ → thêm sticker → nhân đôi/ẩn/sắp xếp cảnh → chỉnh thời lượng bước 0,5 giây → đổi transition/motion → tua → reload. Assert dữ liệu đã lưu và playhead hợp lệ.
- [ ] Dựng sidebar Mẫu/Ảnh/Chữ/Thêm/Hiệu ứng/Nhạc/Xuất theo nguồn; bố cục desktop có sân khấu và dải scene, mobile có panel gọn không che khung chỉnh. Dùng media thumbnail thật và picker local; thư viện giữ ảnh của thiệp và ảnh thêm riêng.
- [ ] Triển khai autoplay loop, phím ←/→/Space khi không gõ text, toàn màn hình, volume/mute, nhịp nhanh/vừa/chậm và đổi aspect. Lưu transform theo tọa độ chuẩn hóa; font/tràn text có trạng thái cảnh báo và thao tác sửa.
- [ ] Hoàn thiện 5 file nhạc nguồn, 5 synth track (melody/chords và âm sắc từ chunk tham chiếu) và tải nhạc riêng; synth dùng offline audio render cho export, không phụ thuộc đang có AudioContext phát trực tiếp. Nhạc phát hết bài rồi loop, không reset theo vòng ảnh; volume và fade cuối áp đúng một lần.
- [ ] Chạy `npx playwright test tests/unit/slideshow-commands.spec.ts --project=contracts`, `npx playwright test tests/e2e/slideshow-editor.spec.ts --project=chromium`; kiểm thêm touch/keyboard/WebKit; typecheck/build. Commit phạm vi task nếu có Git.

### Task S3: Xuất MP4 theo frame và job API dùng chung

**Files:** Create `server/exports/{jobs,worker,ffmpeg,routes}.mjs`, `src/export/types.ts`, `src/export/client.ts`, `src/export/RenderSurface.tsx`, `src/export/renderer.ts`, `src/export/outputSize.ts`, `tests/api/export-jobs.spec.ts`, `tests/e2e/video-export.spec.ts`, `tests/fixtures/export/`; Modify `src/slideshow/exporter.ts`, `SlideshowEditor.tsx`, `server/index.mjs`, `src/App.tsx`, `Dockerfile` (primary sở hữu tích hợp).

**Interfaces:** `ExportAspect = '16:9'|'9:16'|'1:1'|'4:3'|'21:9'|'stage3'`; `ExportRequest = {kind: 'slideshow'|'led'; weddingSlug: string; baseRevision: number; resolution: '720p'|'1080p'|'2k'|'4k'; aspect: ExportAspect; durationSeconds?: number}`; server chụp snapshot immutable từ dữ liệu đã lưu, không tin đường dẫn/command client. Slideshow chỉ nhận ba tỉ lệ đầu, LED nhận các tỉ lệ của `LedRatio`; `stage3` xuất một MP4 toàn sân khấu. `exportSize(resolution, aspect): {width: number; height: number}` dùng cạnh ngắn theo đặc tả, aspect stage3 theo `ratioValue` trong `src/led/types.ts`, làm tròn cả hai cạnh thành số chẵn. `ExportJob = {id; kind; status: 'queued'|'running'|'done'|'cancelled'|'error'; progress; fileName?; error?}`.

`POST /api/weddings/:slug/exports` → 202 job; `GET /api/exports/:id` → trạng thái; `POST /api/exports/:id/cancel`; `GET /api/exports/:id/file` → artifact đã hoàn thành. Cả bốn dùng admin middleware hiện có; client fetch download có header rồi tạo Blob URL. `createExport(request): Promise<ExportJob>` và `pollExport(id)` trong `src/export/client.ts`. Queue concurrency = 1, job/manifest lưu ở `data/exports/<id>`; không nằm trong static uploads công khai.

- [ ] Viết API tests trước: revision sai trả 409; input path/URL lạ bị từ chối; job thứ hai ở queued; cancel queued/running dọn process/file tạm; restart chuyển running thành interrupted/error có thể thử lại; file chưa done không tải; không có admin key thì 401 khi bản triển khai bật mã.
- [ ] Tạo `RenderSurface` nội bộ với API `prepare/prepareFrame/draw/dispose`. Worker Chromium tải ứng dụng cục bộ bằng token job tạm trong header, không nhét ADMIN_KEY vào URL/HTML. Chỉ job đúng đọc được snapshot; route nội bộ không phơi dữ liệu quản trị cho khách.
- [ ] Worker dựng N = ceil(durationSeconds × 30) frame, t = frameIndex × 1000/30, PNG stream vào FFmpeg với backpressure, chỉ giữ một frame chờ tại một thời điểm. Chờ font/ảnh/video frame sẵn sàng; thiếu tài nguyên làm job error với tên asset, không xuất video thiếu lớp/nhạc.
- [ ] Gọi FFmpeg bằng `spawn(binary, args, {shell:false})`, không ghép lệnh shell từ dữ liệu người dùng. `image2pipe`/30fps → `libx264`, `yuv420p`, CRF18, preset medium, `+faststart`; AAC 48kHz/192k nếu có nhạc. Nguồn audio từ slideshow.music hoặc LED.audio theo kind; LED disabled/source none không fetch/mix, source wedding resolve từ snapshot cùng revision. Loop audio và trim đúng duration; fade-out min(2s,duration). File không nhạc không có audio stream giả. FFmpeg chỉ nhận file local đã resolve trong thư mục cho phép.
- [ ] UI poll mỗi 1 giây khi job hoạt động, có hủy/thử lại/lỗi và tải MP4. Xác minh FFmpeg/Chromium khi khởi động; thiếu dependency có hướng dẫn cài đúng, không fallback âm thầm sang WebM đuôi MP4. MediaRecorder cũ chỉ giữ dưới nút ghi nhanh với định dạng thực.
- [ ] Viết/chạy export fixtures 5s 1080p có chữ/ảnh/video nền + nhạc, 5s 4K, 3 tỉ lệ, track synth, không nhạc, audio lỗi, hủy giữa chừng, đổi tab và restart server. `ffprobe` assert codec/dimension/30fps/duration lệch ≤ 1 frame; audio có năng lượng khác 0 và đồng bộ lệch ≤ 100ms; so ba frame đầu/giữa/cuối với preview cùng timestamp.
- [ ] Chạy `npx playwright test tests/api/export-jobs.spec.ts --project=contracts`, `npx playwright test tests/e2e/video-export.spec.ts --project=chromium`, typecheck/build. Job artifacts có quota/dọn file tạm để xuất 4K không làm đầy ổ đĩa; mặc định job LED dài tối đa 120s/lần và có thông báo trước khi tăng. Commit phạm vi task nếu có Git.
