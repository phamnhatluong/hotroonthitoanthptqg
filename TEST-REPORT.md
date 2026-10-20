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
- Hồi quy: features 79/79, formula-check 0 lỗi, lessons-v2 849/849 + 12/12 trình duyệt, tutor-ui 4/4.
- **CHƯA kiểm thử với Gemini thật** (chưa có khóa): chưa biết model có trả khối `check` đúng định dạng không, chất lượng lời giải, độ trễ, chi phí, và việc đọc ảnh đề. Cần thử sau khi bạn điền khóa (xem hướng dẫn trong phản hồi).

## 6. Đợt 5 (2026-10-20) — AI theo mã truy cập
- `node tests/ai-gemini.js`: **55 PASS / 0 FAIL** (KV giả lập, fetch giả lập): sai/thiếu ADMIN_TOKEN, thiếu KV, khóa không lộ ở phản hồi/status, mã chỉ lưu băm, mã sai/thu hồi/xóa → 403, hạn mức lượt/ngày → 429, khóa lấy từ KV để gọi Google, Secret cũng được nhận, origin lạ → 403.
- `tests/ai-access-ui.js` (Chromium 390px, `/ai` giả lập bằng page.route): **15 PASS / 0 FAIL**: Cài đặt không còn ô khóa; nhập mã sai/đúng; header `x-access-code` được gửi; trang Quản trị AI (sai/đúng token, dán khóa không hiện lại, tạo mã); không tràn ngang; không lỗi JS.
- Hồi quy: features 79/79; formula-check 0 lỗi; lessons-v2 849/849 + 12/12; tutor-ui 4/4.
- **Chưa kiểm thử trên Cloudflare thật** (KV thật, Secret thật, độ trễ KV) và **chưa gọi Gemini thật**. Hạn mức theo mã không nguyên tử.
