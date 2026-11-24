## ux2 — giao diện toàn trang theo Lucian UX/UI Prompt (2026-11-24)
- `css/ux.css` viết lại: đổi toàn bộ token màu sáng/tối sang bảng màu Lucian (nền giấy ấm `#F4F2EE`, tím `#6653EE` → xanh `#2F8FE0`; tối `#07080D` + tím nhạt `#B7A4FF`). Vì web dùng biến màu nên mọi trang đổi theo.
- Kính mờ cho header, sidebar, thanh dưới, lớp phủ; nút chính gradient; thẻ/ô nhập/tab/thanh tiến độ/vòng tiến độ/hero/đáp án bo tròn mới, bóng đổ phớt tím, nền aurora nhẹ.
- **Thay đổi có chủ đích:** viền xoay quanh nút đổi từ cầu vồng RGB sang gradient tím→xanh→mint cùng bảng màu (cơ chế giữ nguyên; `--rb-idle:running` để xoay mọi nút).
- Màu chữ trạng thái (đúng/sai/cảnh báo) và màu link giữ tỉ lệ tương phản ≥ 4,5:1 (đã tính bằng công thức WCAG), nên hơi đậm hơn màu gốc của Lucian.
- `theme-color` và favicon đổi theo bảng màu mới (`index.html`, `404.html`, `js/core.js`).

## ux1 — nâng cấp UI/UX theo hướng Lucian (2026-11-24)
- **Mới:** `css/ux.css` (lớp nâng cấp, nạp sau `nd.css`) và `js/ux.js` (đếm số chạy lên, header đổ bóng khi cuộn). Gỡ hai thẻ trong `index.html` là về như cũ.
- **Sửa lỗi nút hero:** viền cầu vồng lọt vào nền trong suốt, chữ xanh đè nền xanh. Nút chính = nền trắng chữ xanh. Viền cầu vồng quay chậm hơn và chỉ quay ở nút chính/khi rê chuột/focus (muốn quay mọi nút: `:root{--rb-idle:running}`).
- **Sửa lỗi vòng tiến độ:** `App.h` (`js/core.js`) bỏ qua biến CSS trong `style:{...}` nên vòng `--p` không bao giờ tô màu; nay dùng `setProperty`.
- **Sửa render lặp:** `js/mt-auth.js` chỉ vẽ lại trang khi danh tính (uid/emailVerified) đổi, không vẽ lại mỗi lần Firebase báo trạng thái.
- Thanh dưới mobile: viên thuốc nền ở mục đang chọn; thẻ KPI nảy khi rê chuột; toast kiểu lò xo; tôn trọng `prefers-reduced-motion`.

## nd12 — thanh dưới mobile gọn, chuẩn hóa lớp/trường, ảnh lên Cloudinary (2026-11-22)
- **Thanh điều hướng dưới (mobile):** chỉ còn 4 mục (Trang chủ, Luyện tập, Đề thi, Diễn đàn) + "Thêm"; nút cao ≥58px. Các mục khác (Học, Trò chuyện, Trang cá nhân, Gia sư AI…) nằm trong menu "Thêm"; tin nhắn chưa đọc hiện chấm đỏ ở nút "Thêm". CSS chỉ áp dụng cho màn hình < 900px.
- **Chuẩn hóa lớp/trường (`js/mt-norm.js`):** "12a1 / 12 A1 / Lớp 12-A1" → `12A1`; "Trường THPT Nguyễn Du / thpt nguyen du / T.H.P.T Nguyễn Du / Nguyễn Du" → `THPT Nguyễn Du`. Áp dụng khi lưu hồ sơ (có gợi ý trường đã có và dòng "Sẽ được lưu là…"), tự sửa hồ sơ cũ khi đăng nhập, ghi danh bạ công khai, và gộp dữ liệu cũ ở tab Quản trị (danh sách người dùng, điểm).
- **Ảnh lưu ở Cloudinary, không dùng Firebase Storage:** ảnh đại diện (URL lưu ở `publicUsers/<uid>.avatarUrl`), ảnh diễn đàn, chat, ảnh bìa và ảnh trang cá nhân → `<folder>/<uid>/avatar|social|chat/…`.
- **Sửa lỗi:** `cloud-account.js` có hai hàm cùng tên `uploadImage` (bản Cloudinary cho "Phát hiện gian lận" bị bản Storage ghi đè) → gộp thành một hàm nhận `(blob)` hoặc `(path, blob)`.
- Chưa đổi: báo cáo JSON của công cụ "Phát hiện gian lận" vẫn lưu ở Firebase Storage (không phải ảnh).

## nd1 — Đăng nhập bắt buộc, quản trị riêng, ảnh đại diện, Luyện thi giữa kì 1 Nguyễn Du
Xem README-ND.md.

# CHANGELOG

## Đợt 7 — ghép dự án alert2.0 (giám sát tư thế) vào MathTutor (2026-10-24)
Dự án chính là MathTutor (hotroonthitoanthptqg); alert2.0 (Flask + MediaPipe, phát hiện liếc bài/cúi/quay ra sau) được ghép **thẳng vào website**, không cần máy chủ Python:
- **Camera khi thi (chạy ngay trên trình duyệt, tùy chọn):** `js/pose-proctor.js` port nguyên luật `analyze_person_pose` của `pose_engine.py` (cùng ngưỡng 0,12 / 0,12 / 0,10 và cùng nhãn). Model `pose_landmarker_lite.task` đặt ở `vendor/mediapipe/`; thư viện MediaPipe tasks-vision nạp từ `vendor/mediapipe/` hoặc CDN jsDelivr (phiên bản ghim 0.10.21, đổi bằng `MT_CONFIG.poseVersion`). Chạy CPU, ~4 khung/giây, tối đa 2 người trong khung.
  - Học sinh phải **tự tích đồng ý** ở màn quy chế (mặc định tắt); có khung xem trước nhỏ + nút Tắt (việc tắt được ghi `camera_stop`); rời bài thi → camera tự tắt; bị từ chối quyền/không có camera/lỗi model → bài thi vẫn tiếp tục và ghi `camera_denied` / `camera_error`.
  - **Không ghi hình, không chụp ảnh minh chứng, không gửi khung hình đi đâu**; chỉ ghi tên sự kiện + thời lượng vào nhật ký thi hiện có (cùng chuỗi băm, cùng giới hạn tốc độ). Lấy hình, không lấy âm thanh.
  - Khác bản Python (có chủ ý): chỉ báo khi tình trạng **kéo dài ≥ 1,5 s** (bản gốc báo từng khung), cooldown 8 s mỗi loại (như `ALERT_COOLDOWN_SECONDS`); sự kiện ở mức `notice` nên **không tính vào số cảnh báo** của quy chế.
  - Loại sự kiện mới (`ext-backend.js`): `camera_start`, `camera_stop`, `camera_denied`, `camera_error`, `pose_glance`, `pose_bow`, `pose_turn_back`; nhãn tiếng Việt ở `v-ext.js`; `POLICY.camera` ghi rõ tùy chọn/không ghi hình/không gửi ảnh.
- **Phân tích video quay sẵn — cũng chạy thẳng trong website:** `js/video-analysis.js` + Quản trị → tab **"Phân tích video"**. Chọn tệp MP4/WebM → trình duyệt tua qua video (~6 khung/giây, tối đa 8 người/khung), dùng đúng bộ luật tư thế ở trên, cooldown 3 s cho cùng một người theo giờ TRONG video, tối đa 60 ảnh minh chứng — các tham số của `video_analyzer.py` gốc. Kết quả: thẻ thống kê, bảng mốc thời gian + ảnh, nút Dừng, tải CSV/JSON (không kèm ảnh; CSV chống tiêm công thức Excel). **Video không được tải lên đâu cả**; ảnh chỉ nằm trong bộ nhớ trang. Không cần máy chủ Python.
- **`services/alert/` (Flask gốc của alert2.0) giữ lại chỉ để tham chiếu/đối chiếu test, KHÔNG cần để chạy website.** Muốn dùng thì chạy riêng; điền `alertUrl` trong `config.js` sẽ hiện thêm một đường dẫn ở tab video (dành cho AVI/MKV hoặc tệp rất lớn mà trình duyệt không đọc được). Xóa thư mục này được; chỉ các script `tools/gen_*_fixtures.py` cần đến nó.
- **Công cụ riêng "Phát hiện gian lận thi cử"** (mục **Công cụ** ở thanh bên, trang `#/cheat`, `js/v-cheat.js`) — ai cũng dùng được, không cần đăng nhập quản trị, không ghi vào nhật ký thi:
  - **Camera trực tiếp:** tích đồng ý → bật camera → hiện trạng thái tức thời (Bình thường / Cúi thấp khỏi bàn / Quay/liếc sang bên / Quay ra sau / Không thấy người trong khung), đếm và liệt kê các mốc (chỉ ghi khi tư thế kéo dài ≥ 1,5 s), tải CSV/JSON. Không ghi hình, không chụp ảnh, không gửi gì đi; rời trang là camera tự tắt.
  - **Video quay sẵn:** cùng bộ phân tích video ở trên. Tab Quản trị → Phân tích video nay dùng chung giao diện này (một nguồn duy nhất).
  - Chức năng giám sát khi làm bài thi **giữ nguyên** (cổng quy chế, đồng ý riêng, ghi vào nhật ký thi). `pose-proctor.js` chỉ thêm callback `onFrame` (không đổi hành vi cũ).
  - Mục hiển thị trên thanh bên là "Phát hiện gian lận" (ngắn cho vừa chiều ngang); tiêu đề trang là "Phát hiện gian lận thi cử". Thêm vào trang Trạng thái chức năng với nhãn "chưa thử" (MediaPipe thật chưa chạy).
  - Test: `tests/cheat-ui.js` (18 PASS, Chromium + camera giả + bộ nhận diện giả + WebM thật).
- **Tài khoản đám mây + lưu theo từng tài khoản (Firebase Auth/Storage + Cloudinary) cho công cụ Phát hiện gian lận** — **đọc `README-CLOUD.md` để biết chỗ thay key**:
  - Đăng nhập/đăng ký email-mật khẩu, Google, quên mật khẩu (Firebase Auth) ngay trong công cụ và trang Tài khoản (`js/cloud-account.js`, `js/v-cloud.js`). Tài khoản này độc lập với tài khoản cục bộ của MathTutor.
  - **Báo cáo** (JSON) lưu ở Firebase Storage `users/<uid>/cheat-reports/…`, chỉ chủ tài khoản đọc/ghi (`storage.rules`). **Ảnh minh chứng** tải lên **Cloudinary** `mathtutor/<uid>/cheat/…` qua hàng đợi nền (tối đa 2 ảnh song song) nên không làm giật khi đang nhận diện; xem lại bằng bản thu nhỏ `w_240,q_auto,f_auto`.
  - Camera trực tiếp: ô mới "Lưu ảnh minh chứng vào tài khoản của tôi" (mặc định tắt; tắt thì không chụp, không tải gì). Video quay sẵn: nút "Lưu báo cáo + N ảnh vào tài khoản". Tab mới **Đã lưu của tôi** (xem, mở ảnh, xóa).
  - Xóa báo cáo có ảnh → gọi hàm máy chủ mới `api/cloud-delete.js` (qua `/cloud-delete`): xác thực Firebase idToken, chỉ xóa được ảnh trong `<folder>/<uid>/cheat/` của chính mình, tối đa 100 ảnh/lần, Cloudinary Admin API. Không đặt biến môi trường → chỉ xóa được báo cáo (có hỏi lại).
  - Chưa thay key (`YOUR_…`) → tính năng lưu tự tắt, hiện "Chưa cấu hình Firebase"; website và công cụ vẫn chạy.
  - **Học sinh làm bài thi vẫn KHÔNG bị chụp/lưu ảnh**; giám sát khi thi giữ nguyên.
  - Đã sửa trong lúc làm (test phát hiện): (1) đường dẫn xóa ảnh phải KHÔNG bắt đầu bằng `/api/` vì `static-boot.js` chặn mọi `fetch('/api/…')` → dùng `/cloud-delete` + rewrite; (2) `public_id` rỗng sau thư mục (`…/cheat/`) từng được chấp nhận ở hàm xóa → siết chỉ nhận đúng 1 đoạn tên hợp lệ.
  - Test mới: `tests/cloud-core.js` (23), `tests/cloud-delete-api.js` (24), `tests/cloud-config-check.js` (22), `tests/cloud-ui.js` (30; Firebase/Cloudinary GIẢ).
- **Đã sửa khi ghép:** `services/alert/config.py` bản gốc có sẵn `cloud_name`/`upload_preset` Cloudinary làm mặc định → ảnh minh chứng sẽ tự đẩy lên tài khoản đó; đã đổi mặc định thành rỗng (tắt). `.vercelignore` thêm `services`.
- Không đổi: CSDL/seed.db, schema, các luồng làm bài/AI/Quản trị khác. `camera_stream.py` / `live_monitor.py` (camera gắn vào máy chủ) không còn được `app.py` của alert2.0 dùng nên không ghép; vẫn nằm nguyên trong `services/alert/`.
- Test mới: `tests/pose-proctor.js` (26 PASS: JS = Python trên 900 bộ landmark, bộ lọc thời gian, backend), `tests/pose-ui.js` (20 PASS, Chromium + camera giả + bộ nhận diện giả). `tools/gen_pose_fixtures.py` sinh dữ liệu đối chiếu bằng chính hàm Python gốc. `tools/vendor-mediapipe.sh` tải thư viện MediaPipe về `vendor/`.

## Đợt 6 — chuyển cổng AI sang Vercel (2026-10-20)
- Bỏ `_worker.js` (chỉ chạy trên Cloudflare). Lõi chuyển thành `lib/ai-core.mjs`; thêm `api/ai.js` (Vercel Function), `lib/redis-kv.mjs` (Upstash Redis qua REST, không cần thư viện), `vercel.json` (rewrite `/ai`, `/ai/admin/*`, maxDuration 60s), `.vercelignore`.
- Hạn mức theo mã dùng Redis `INCR` (nguyên tử) thay vì đọc-rồi-ghi. IP lấy từ `x-forwarded-for`. Giới hạn thân yêu cầu hạ xuống 4,4MB (Vercel cho 4,5MB); ảnh đính kèm tối đa 2,5MB.
- `lib/redis-kv.mjs` hỗ trợ thêm `REDIS_URL` (Redis TCP/TLS, tự cài RESP bằng node:net/tls — không cần gói npm) khi không có `KV_REST_API_*`. Test: `tests/redis-tcp.js` (6 PASS, redis-server thật).
- Gemini 500/503: thử lại 1 lần rồi dùng model dự phòng (`GEMINI_FALLBACK_MODEL`, mặc định `gemini-3.5-flash-lite`); lỗi hiện kèm lý do của Google; model dự phòng 404 không che lỗi gốc. Mới: `GET /ai/admin/models` + nút "Xem model dùng được" ở Quản trị → AI (tên model thay đổi theo thời gian; `gemini-2.5-flash` là model cũ, khóa mới có thể bị 404).
- Chế độ nhanh không cần Redis: `GEMINI_API_KEY` + `ACCESS_CODES`.
- Sửa thông báo lỗi/hướng dẫn trong giao diện (Cloudflare → Vercel). Test: `ai-gemini.js` 60 PASS, `vercel-api.js` 15 PASS.

## Đợt 5 — AI do admin cấp quyền (2026-10-20)
- **Bỏ** mục "Gia sư AI / khóa API / nhà cung cấp" ở trang Cài đặt và mọi luồng người dùng tự nhập khóa. Khóa cũ trong trình duyệt bị xóa tự động.
- `_worker.js`: khóa Gemini lưu ở KV (`MT_KV`), admin xác thực bằng Secret `ADMIN_TOKEN` (so sánh băm, khóa tạm khi dò sai); API `/ai/admin/*`: status, dán/xóa khóa, tạo/thu hồi/xóa mã, đặt hạn mức. Mã truy cập chỉ lưu dạng băm SHA-256. Người dùng không có mã hợp lệ → 403.
- Giao diện: ô "Nhập mã truy cập AI" ở trang Gia sư; Quản trị → AI có form ADMIN_TOKEN, dán khóa (không hiển thị lại), cấp mã (hiện một lần), thu hồi/xóa, lượt dùng hôm nay.
- Test: `ai-gemini.js` 55 PASS (thêm 31 ca về quyền), `ai-access-ui.js` 15 PASS (Chromium, cổng /ai giả lập).


## Đợt 4 — chuyển AI sang Gemini và nâng cấp gia sư (2026-10-20)
- `_worker.js`: cổng `/ai` gọi **Gemini generateContent** (khóa ở header `x-goog-api-key`, không ở URL). Biến: `GEMINI_API_KEY`, `GEMINI_MODEL` (mặc định `gemini-2.5-flash`). Xử lý ảnh (inline_data), bỏ phần "thought", báo `AI_BLOCKED` khi bị chặn an toàn, giữ giới hạn tốc độ/IP/ngày. Đã **bỏ** OpenAI khỏi worker.
- `provider.js` (trong `static-backend.js`): thêm nhà cung cấp `gemini` (khóa người dùng/máy chủ Node); OpenAI/Anthropic giữ lại làm lựa chọn phụ. Cài đặt có mục "Google Gemini".
- Gia sư: thêm 3 chế độ — **Gợi ý từng bước** (không lộ đáp án), **Giải thích khái niệm**, **Đọc đề từ ảnh** (chỉ chép đề để học sinh xác nhận, không giải).
- **Tự sửa có kiểm chứng:** nếu máy tính lại các phép thử và thấy AI sai, hệ thống gửi kết quả tính lại cho AI và yêu cầu rà soát đúng 1 lần (tính thêm 1 lượt quota); vẫn sai thì giữ nhãn "không đạt".
- Test mới: `tests/ai-gemini.js` (24 PASS, dùng fetch giả lập), `tests/tutor-ui.js`.


## Đợt 3 — viết lại bài học cho người mất gốc (2026-10-18)
- Thêm `js/data-lessons-v2.js` (SINH TỰ ĐỘNG từ `tools/build_lessons_v2.py`) cho 6 bài: phân số, PT bậc nhất, hằng đẳng thức, căn bậc hai (lớp 9), PT bậc hai, hàm bậc hai (lớp 10). Mỗi bài: kiến thức tiên quyết, giải thích khái niệm từ đầu, ý nghĩa ký hiệu, dạng bài + dấu hiệu + phương pháp, ví dụ có "vì sao" cho từng bước và cách kiểm tra, Casio (nếu phù hợp, có giới hạn), lỗi sai, bài tập 3 tầng có đáp án, câu tự đánh giá.
- `js/v-learn.js`: hiển thị các mục mới khi có dữ liệu v2; 20 bài còn lại vẫn dùng nội dung cũ (chưa viết lại). `seed.db` không đổi.
- Đáp án số được tính lại bằng Python (Fraction/math) khi sinh tệp; lệch là script dừng. **Chưa có giáo viên rà soát.**
- Thêm `tests/lessons-v2-check.js` (cấu trúc + 849 biểu thức KaTeX) và `tests/lessons-v2-browser.js` (Chromium, 390/1280 px).


## Đợt 2 — nâng cấp theo MASTER PROMPT (2026-10-17)
Không đổi framework/CSDL. Mọi phần mới nằm ở tệp mới (`ext-backend.js`, `v-ext.js`, `data-formulas.js`, `data-formula-status.js`) hoặc điểm móc nhỏ trong tệp cũ.

**Nền tảng dữ liệu**
- Migration chạy lặp an toàn (`schema_version`): `ext-core`, `ext-indexes`, `exam-snapshots`. Không xóa/đổi bảng cũ. `seed.db` giữ nguyên.
- Bảng mới: `formulas`, `assessments`, `assessment_items`, `plan_prefs`, `proctor_sessions`, `proctor_events`, `shared_exams`, `shared_exam_versions`, `content_reports`, `user_roles`, `audit_log`, `attempt_snapshots`.

**Kho công thức** (`#/formulas`, `#/formula/:id`): 55 công thức, đủ trường theo yêu cầu (điều kiện, ký hiệu, nhận diện, ví dụ, lỗi sai, liên quan, tiên quyết, cách kiểm tra, Casio, nguồn, trạng thái). 45 công thức qua phép thử số tự động (`numeric_checked`), 10 còn `review_required`; **không có mục nào `teacher_reviewed`**. Tìm kiếm không dấu, lọc lớp/chủ đề/mức. Danh sách mục chưa có được liệt kê trong `MT_FORMULA_MISSING`.
**Đánh giá năng lực** (`#/assess`): bài chẩn đoán thích ứng ngắn, câu bổ sung để phân biệt khái niệm/công thức/tính toán, hồ sơ 5 mức tính từ dữ liệu làm bài thật, "chưa đủ dữ liệu đánh giá" khi thiếu, báo cáo + nút tạo lộ trình.
**Lộ trình** (`#/plan`, `/api/plan2`): theo mục tiêu, hạn, ngày học, phút/ngày, tiên quyết, thời gian dự phòng, cảnh báo khi không đủ thời gian; chỉnh sửa/tạo lại; không hứa điểm.
**Gia sư AI**: dùng ngữ cảnh kho công thức có cấu trúc (kèm trạng thái xác minh); các chế độ mất gốc / chuẩn / nhanh / nhiều phương pháp / phân tích lỗi / tự luyện / kiểm tra đáp án.
**Casio**: nhãn xác minh trung thực (đối chiếu tài liệu cấp menu / chưa thử máy thật), chip chuỗi menu cho 3 dạng đã đối chiếu.
**Giám sát thi** (chế độ "nghiêm túc"): quy chế + xác nhận trước khi thi, Fullscreen API, ghi sự kiện (ẩn tab, thoát toàn màn hình, tải lại, offline/online…), chuỗi băm phát hiện sửa nhật ký, giới hạn tốc độ sự kiện, báo cáo không tự kết luận gian lận.
**Đề chia sẻ** (`#/shared`): nháp → kiểm tra → gửi duyệt → duyệt/từ chối → công khai; sửa đề đã duyệt trả về nháp (+phiên bản); báo cáo nội dung; không tự duyệt đề của mình; bản chụp đề khi bắt đầu thi.
**Quản trị**: vai trò (student/contributor/moderator/admin), nhật ký quản trị, báo cáo chất lượng ngân hàng, duyệt đề, nhật ký thi, đổi trạng thái công thức.
**Tài liệu**: AUDIT-REPORT, REFERENCE-AUDIT, TEST-REPORT, DEPLOY, README-UI.

## Đợt 1 — thiết kế lại UI (xem README-UI.md)
