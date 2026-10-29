# TEST-REPORT — kết quả chạy thực tế (2026-10-17)

Môi trường: Node v22 + sql.js nạp `seed.db` thật (bản sao); Chromium (Playwright) với `python3 -m http.server`. **Không có AI thật, không có máy Casio thật, không có thiết bị iOS/Android thật.**

## 1. Kiểm thử logic phía dữ liệu (Node) — `node tests/features.js`
**79 PASS / 0 FAIL.** Bao gồm: migration chạy lặp không áp dụng lại và không mất 696 câu; nạp lại CSDL đã xuất; hồ sơ năng lực "chưa đủ dữ liệu" khi trống; đánh giá thích ứng; lộ trình tôn trọng ngày học/thời gian rảnh, có dự phòng, cảnh báo khi thiếu thời gian, từ chối mục tiêu quá khứ; giám sát thi (cần đồng ý quy chế, chuỗi sự kiện liên tục, phát hiện sửa nhật ký, không ghi sau khi kết thúc, báo cáo không kết luận gian lận); đề chia sẻ (nháp không công khai, duyệt, sửa → về nháp + phiên bản, danh sách công khai không lộ đáp án, báo cáo nội dung); phân quyền (student bị chặn API quản trị, người lạ không sửa/xem nháp/động vào phiên thi, chưa đăng nhập → 401).
`node tests/formula-check.js`: 55 công thức, **45 phép thử số đạt, 0 lỗi, 0 lỗi cấu trúc** (10 công thức chưa có phép thử → `review_required`).
Lưu ý: phép thử số chỉ kiểm chứng công thức bằng số ngẫu nhiên, **không thay cho giáo viên rà soát**.

## 2. Kiểm thử trình duyệt (Playwright/Chromium)
- Màn mới ở 390 và 1280 px: kho công thức (tìm "viete", chi tiết có KaTeX), bài chẩn đoán làm hết, lộ trình tạo + tick nhiệm vụ, Casio (chip + nhãn "chưa thử máy thật"), 6 tab quản trị, thư viện đề: **23/23 đạt ×2, 0 lỗi JS, 0 tràn ngang**.
- Luồng thi cũ (tạo đề → làm → giữ đáp án khi chuyển câu/đổi cỡ → nộp → kết quả) ở 390 px: đạt, 0 lỗi JS.
- Thi nghiêm túc: màn quy chế → xác nhận → vào bài; sự kiện nhận được: `consent, session_start, tab_visible, tab_hidden` (tab_hidden được giả lập bằng cách ghi đè `document.hidden`).
- Tất cả 55 trang công thức ở 320 và 390 px: không lỗi KaTeX, không tràn ngang (sau khi sửa 1 lỗi tràn 13px ở bảng ký hiệu/nhãn dài).

## 3. Chưa kiểm thử / giới hạn
- AI thật (chỉ chạy mock và kiểm tra ngữ cảnh được dựng); chưa đo chi phí/timeout thật.
- **Fullscreen thật** (thoát bằng phím Esc, F11), chuyển ứng dụng thật trên điện thoại: chưa thử trên thiết bị; chỉ giả lập sự kiện.
- Mô phỏng Casio và mọi hướng dẫn Casio: **chưa thử trên máy Casio thật**; fx-880BTG chưa đối chiếu tài liệu chính thức (trang không tải được).
- Phân quyền/nhật ký thi **không chống được người tự sửa dữ liệu trình duyệt của chính họ** (kiến trúc tĩnh); cần máy chủ có lưu trữ (DEPLOY.md).
- Chưa kiểm thử đa người dùng thực sự (không có CSDL dùng chung).
- Chưa chạy trên Safari/Firefox.


## 4. Đợt 3 (2026-10-18) — bài học v2
- Chạy lại sau thay đổi: `features` 79 PASS/0 FAIL; `formula-check` 55 công thức, 45 phép thử số đạt, 0 lỗi; `smoke` chạy hết.
- `node tests/lessons-v2-check.js`: 849 PASS / 0 FAIL (6 bài, đủ mục, mọi ví dụ có "vì sao", mọi biểu thức KaTeX render được).
- `tests/lessons-v2-browser.js` (Chromium, `python3 -m http.server`): 12 PASS / 0 FAIL (6 bài × 390 và 1280 px; 0 lỗi JS; 0 lỗi KaTeX; 0 tràn ngang). Lỗi 404 của `/ai` khi chạy bằng http.server là bình thường (cổng AI chỉ có trên Cloudflare Pages).
- **Chưa kiểm thử:** nội dung bởi giáo viên thật; học sinh thật dùng thử; Safari/Firefox.

## 5. Đợt 4 (2026-10-20) — Gemini
- `node tests/ai-gemini.js`: **24 PASS / 0 FAIL** với `fetch` GIẢ LẬP: đúng URL/header/định dạng yêu cầu theo tài liệu generateContent, khóa không lọt vào URL hay phản hồi, ảnh, chặn an toàn, 429, giới hạn tốc độ, origin lạ, hỏi gia sư, tự sửa (sai → sửa → đạt; vẫn sai → dừng sau 1 lần).
- `node tests/video-analysis.js`: **9 PASS / 0 FAIL** — báo cáo video của JS (mốc, khung, người, dấu hiệu, thống kê, mốc/phút) **giống hệt** `video_analyzer.analyze_video` gốc chạy thật trên video AVI tổng hợp 60 s với kịch bản nhận diện ngẫu nhiên cố định (37 mốc/375 khung); cooldown theo từng người; giới hạn ảnh; CSV chống tiêm công thức; JSON không chứa ảnh.
- `tests/video-ui.js` (Chromium, **WebM thật** 8 s, bộ nhận diện GIẢ): **15 PASS / 0 FAIL** — chọn tệp, tiến độ, đúng 2 mốc lúc 00:02 và 00:05, ảnh minh chứng, ~6 khung/giây, 8 người/CPU, tải CSV, không có POST ra ngoài, tệp hỏng báo lỗi, nút Dừng.
- `tests/cheat-ui.js` (Chromium, camera giả + bộ nhận diện giả + WebM thật): **18 PASS / 0 FAIL** — công cụ "Phát hiện gian lận thi cử" nằm trong thanh bên; chưa tích đồng ý thì không gọi `getUserMedia`; chỉ lấy hình; trạng thái tức thời (bình thường/cúi/quay ra sau/không thấy người); ghi đúng mốc, đếm đúng; CSV không chứa ảnh; Dừng và rời trang đều tắt camera; tab video cho đúng 2 mốc; tab Quản trị vẫn chạy; 0 POST ra ngoài; 0 lỗi JS.
- **Tài khoản đám mây (Đợt 7b):** `tests/cloud-core.js` **23/23** (URL ảnh, public_id, dựng/làm sạch báo cáo với dữ liệu độc hại, hàng đợi); `tests/cloud-delete-api.js` **24/24** (Firebase + Cloudinary giả: chỉ xóa ảnh của chính mình, `..`/rỗng/thư mục lạ/ký tự lạ → 403, token sai → 401, Origin lạ → 403, thiếu env → 503, không lộ secret, qua lớp Vercel); `tests/cloud-config-check.js` **22/22** (README khớp cloud-config.js và biến môi trường, còn placeholder, không có chỗ đặt secret, rewrite/rules/ignore/thứ tự script); `tests/cloud-ui.js` **30/30** trên Chromium với **Firebase giả** (mô phỏng Security Rules theo uid) và **Cloudinary giả**: chưa cấu hình thì tắt và không gọi mạng; đăng ký/đăng nhập/Google/quên mật khẩu/lỗi tiếng Việt; ảnh lên đúng thư mục + tag + preset; báo cáo chỉ chứa link; xem lại bằng ảnh thu nhỏ; video → 2 ảnh + báo cáo; **tài khoản thứ hai không thấy/không đọc được dữ liệu của tài khoản đầu**; xóa gọi hàm xóa đúng idToken/public_id; xóa ảnh lỗi + không đồng ý → giữ báo cáo; không tích lưu ảnh → không chụp/tải gì; chỉ liên lạc gstatic và Cloudinary.
- **Chưa kiểm thử với dịch vụ THẬT (rất quan trọng):** Firebase Auth/Storage thật (mọi thứ trên là bản giả viết theo tài liệu SDK — tên hàm, mã lỗi, hành vi `listAll`/`getBytes`/CORS có thể khác chút), `storage.rules` chưa chạy trên emulator/Console (cú pháp `file.matches(...)` cần xác nhận khi Publish), phiên bản SDK `10.14.1` trên gstatic chưa xác nhận tồn tại, Cloudinary thật (preset unsigned có nhận `public_id` có dấu `/` và `tags`; chế độ dynamic folders; header CORS tải lên), hàm xóa với Admin API thật (định dạng `public_ids[]` trong query), quota/giá. Làm checklist ở `README-CLOUD.md` mục 8 một lần trước khi dùng thật.
- Hồi quy: features 79/79, formula-check 0 lỗi, lessons-v2 849/849 + 12/12 trình duyệt, tutor-ui 4/4.
- **CHƯA kiểm thử với Gemini thật** (chưa có khóa): chưa biết model có trả khối `check` đúng định dạng không, chất lượng lời giải, độ trễ, chi phí, và việc đọc ảnh đề. Cần thử sau khi bạn điền khóa (xem hướng dẫn trong phản hồi).

## 6. Đợt 5 (2026-10-20) — AI theo mã truy cập
- `node tests/ai-gemini.js`: **55 PASS / 0 FAIL** (KV giả lập, fetch giả lập): sai/thiếu ADMIN_TOKEN, thiếu KV, khóa không lộ ở phản hồi/status, mã chỉ lưu băm, mã sai/thu hồi/xóa → 403, hạn mức lượt/ngày → 429, khóa lấy từ KV để gọi Google, Secret cũng được nhận, origin lạ → 403.
- `tests/ai-access-ui.js` (Chromium 390px, `/ai` giả lập bằng page.route): **15 PASS / 0 FAIL**: Cài đặt không còn ô khóa; nhập mã sai/đúng; header `x-access-code` được gửi; trang Quản trị AI (sai/đúng token, dán khóa không hiện lại, tạo mã); không tràn ngang; không lỗi JS.
- Hồi quy: features 79/79; formula-check 0 lỗi; lessons-v2 849/849 + 12/12; tutor-ui 4/4.
- **Chưa kiểm thử trên Cloudflare thật** (KV thật, Secret thật, độ trễ KV) và **chưa gọi Gemini thật**. Hạn mức theo mã không nguyên tử.

## 7. Đợt 7 (2026-10-24) — ghép alert2.0
- `node tests/pose-proctor.js`: **26 PASS / 0 FAIL** — luật JS cho kết quả **giống hệt** hàm Python gốc trên 900 bộ landmark (537 bình thường, 116 liếc, 96 cúi, 98 quay ra sau, 53 liếc+cúi; fixture sinh bằng `tools/gen_pose_fixtures.py` gọi chính `services/alert/pose_engine.py`); bộ lọc thời gian (1,5 s / cooldown 8 s / đứt quãng); backend nhận 7 loại sự kiện mới ở mức notice, không tăng cảnh báo, chuỗi băm còn nguyên, loại lạ → 400, dồn sự kiện → 429.
- `tests/pose-ui.js` (Chromium, camera giả của Chromium + bộ nhận diện GIẢ thay `vision_bundle.mjs`): **20 PASS / 0 FAIL** — ô đồng ý mặc định tắt; không tích thì không gọi `getUserMedia`; bật → khung xem trước, chỉ lấy hình không lấy tiếng; cúi kéo dài → đúng 1 sự kiện, không chứa ảnh; bấm Tắt/rời bài → tắt camera và ghi nhật ký; bị từ chối quyền → bài thi vẫn mở, ghi `camera_denied`; 0 lỗi JS.
- Hồi quy: features 79/79, formula-check 0 lỗi, ai-gemini 60/60, vercel-api 15/15, lessons-v2 849/849 + 12/12 trình duyệt, ai-access-ui 15/15, tutor-ui qua.
- **Chưa kiểm thử:** (1) **MediaPipe thật** — môi trường ghép không có mạng nên chưa tải/chạy `@mediapipe/tasks-vision@0.10.21` và model trong trình duyệt; test dùng bộ nhận diện giả. Cần thử một lần với camera thật trên Chrome/Android/iPhone (tốc độ, nhiệt, pin). (2) **Độ chính xác ngoài đời** — luật chỉ so vị trí mũi/tai/vai nên dễ nhầm (cúi viết nháp, camera đặt thấp, ánh sáng); chưa đo tỉ lệ báo nhầm với học sinh thật; ngưỡng 1,5 s/8 s là lựa chọn của bản ghép, chưa hiệu chỉnh. (3) `services/alert` (không còn cần cho website): mới chạy thử bằng Flask test client (`/health` 200, trang chủ 200, `/analyze_video` không file → 400, `/live/start` nạp được model); chưa phân tích một video thật, chưa build Docker/deploy Render. (4) **Phân tích video với MediaPipe thật**: chưa chạy (cũng do không có mạng); tốc độ thật trên máy giáo viên, video dài/độ phân giải cao (4K), MP4 H.264 trên Safari/Firefox chưa đo. Cách tua từng mốc (seek) đúng giờ nhưng có thể chậm hơn bản Python với video dài. (5) Safari/iOS, Firefox.
- **Chưa làm:** thanh trượt chỉnh ngưỡng/độ nhạy khi phân tích video; lưu báo cáo video vào hệ thống (hiện chỉ tải về); công tắc giáo viên "bắt buộc camera" theo từng đề (hiện học sinh tự chọn); giáo viên chưa thấy ảnh/khung hình (cố ý — không lưu); phát hiện "không thấy người trong khung" và "nhiều người trong khung" thành sự kiện riêng (bản gốc cũng không có luật riêng); xác thực cho `services/alert`.
- Lưu ý có sẵn từ trước: `404.html` thiếu dòng nạp `js/data-lessons-v2.js` so với `index.html` (không sửa trong đợt này).

