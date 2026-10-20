# CHANGELOG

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
