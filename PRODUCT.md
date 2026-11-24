# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

MathTutor phục vụ **hai nhóm người dùng chính ngang nhau**:

- **Học sinh THPT (tự học độc lập và theo lớp):** Bao gồm học sinh mất gốc cần học lại Toán từ nền tảng (lớp 9–12) đến học sinh luyện thi THPT QG và ôn thi giữa kì theo đề cương trường cụ thể (như Trường THPT Nguyễn Du). Tình huống sử dụng: tự học trên điện thoại hoặc máy tính ở nhà, luyện dạng bài, làm đề thi thử, hỏi Gia sư AI, thảo luận với bạn bè và duy trì động lực qua hệ thống thành tích/thế giới 3D.
- **Giáo viên / Quản trị viên (`adminEmails` đã xác minh email):** Tổ chức luyện tập và thi thử theo ma trận hoặc đề cương, theo dõi danh sách học sinh theo lớp/trường, xem điểm số và dấu hiệu vi phạm khi thi nghiêm túc, xuất báo cáo CSV, cấp và giới hạn mã truy cập Gia sư AI, duyệt đề/câu hỏi và kiểm duyệt diễn đàn/trò chuyện.

## Product Purpose

Cung cấp một nền tảng web học và luyện thi Toán THPT **miễn phí**, kết hợp học lại từ con số 0, luyện đề có kiểm chứng tự động, Gia sư AI có kiểm soát, thi thử nghiêm túc có giám sát trên trình duyệt, cộng đồng học tập và hệ sinh thái game hóa.

Thành công của sản phẩm là:
- Học sinh (kể cả người mất gốc) hiểu được từng bước giải, phát hiện đúng lỗ hổng kiến thức và cải thiện năng lực làm chủ thực chất (Perfect Rate / Mastery).
- Giáo viên quản lý được tiến độ, điểm số và tín hiệu làm bài của lớp/trường một cách minh bạch mà không tốn chi phí hay phải vận hành hạ tầng phức tạp.

## Positioning

MathTutor kết hợp **5 trụ cột** trong một ứng dụng web tĩnh miễn phí, không cần bước build:

1. **Học từ mất gốc & luyện đề có kiểm chứng số:** Bộ sinh câu hỏi tham số hóa tự tính và kiểm chứng đáp án bằng mã, vẽ tự động đồ thị/hình học Oxy–Oxyz, lời giải từng bước, bài học viết lại cho người mất gốc (v2), kho công thức có gắn trạng thái xác minh và kho đề cương nguyên bản 210 câu Trường THPT Nguyễn Du.
2. **Hệ sinh thái học tập kết hợp game hóa:** Ba hệ thống tách bạch — Perfect Rate (PR, mẫu số cố định trên 34 kỹ năng), Mastery Challenge (2 vòng × 5 câu mới, yêu cầu 5/5 mỗi vòng), Perfect Points (PP, chỉ kiếm từ hành vi học hợp lệ và không mua được lợi thế học thuật), Đấu trường xếp hạng (`#/arena`) và **MathTutor World** (`#/world`, đảo voxel 3D WebGL tự viết với cốt truyện *THE LOST EQUATION* kiếm World Materials).
3. **Gia sư AI có kiểm soát:** Tích hợp Google Gemini qua Vercel Function (`/api/ai`) với mã truy cập do quản trị cấp và hạn mức lượt/ngày; hỗ trợ gợi ý từng bước, giải thích khái niệm, đọc đề từ ảnh, chấm tự luận và tự rà soát lại 1 lần khi phép thử số phát hiện AI tính sai.
4. **Thi nghiêm túc giám sát trên trình duyệt:** Quy chế xác nhận trước thi, toàn màn hình, nhật ký sự kiện nối chuỗi băm, camera nhận diện tư thế chạy ngay trên máy (MediaPipe, tùy chọn, không ghi hình/không gửi ảnh khi thi) kèm công cụ **Phát hiện gian lận** riêng (`#/cheat`, phân tích camera trực tiếp hoặc video quay sẵn) để giáo viên xem lại dấu hiệu.
5. **Cộng đồng học tập tích hợp:** Diễn đàn dạng bảng tin (ảnh, thích, bình luận lồng 1 cấp, công thức `$...$`), trò chuyện phòng chung + tin nhắn riêng 1-1, thông báo và trang cá nhân (`#/u/:id`).

## Operating Context

- **Ngôn ngữ & chương trình:** Hoàn toàn bằng tiếng Việt (`lang="vi"`), theo cấu trúc Toán phổ thông Việt Nam (4 mức Nhận biết / Thông hiểu / Vận dụng / Vận dụng cao; 4 dạng Trắc nghiệm / Đúng-Sai / Trả lời ngắn / Tự luận; ma trận đề 90 phút thang điểm 10).
- **Thiết bị & môi trường sử dụng:** Dùng thường xuyên trên điện thoại màn hình nhỏ, cấu hình thấp của học sinh (học nhanh, luyện bài, diễn đàn, chat, MathTutor World hỗ trợ cảm ứng) và trên máy tính (làm bài thi nghiêm túc, phân tích video, bảng quản trị giáo viên).
- **Luồng vào ứng dụng bắt buộc:** Người dùng phải đăng nhập (Firebase Auth: email/mật khẩu hoặc Google), chấp nhận Điều khoản dịch vụ (`#/terms`) và khai báo Họ tên, Lớp, Trường (`#/setup`, tự chuẩn hóa bởi `js/mt-norm.js`) trước khi sử dụng; tài khoản quản trị được miễn bước nhập lớp/trường.

## Capabilities and Constraints

- **Kiến trúc tĩnh không cần bước build (ràng buộc bắt buộc):** SPA HTML/CSS/JS thuần, KaTeX, sql.js/WASM, WebGL tự viết (`js/mt-voxel.js`, chỉ tải khi vào `#/world`) và MediaPipe chạy trên trình duyệt; triển khai miễn phí trên Vercel (`api/ai.js`, `api/cloud-delete.js`, `vercel.json`) kết hợp Firebase (Auth, Firestore, Storage) và Cloudinary (lưu ảnh). Không đặt khóa bí mật (`GEMINI_API_KEY`, `CLOUDINARY_API_SECRET`, `ADMIN_TOKEN`) trong mã frontend; các endpoint máy chủ mới không dùng tiền tố `/api/` vì `static-boot.js` chặn `fetch('/api/…')` cho backend trong trình duyệt.
- **Lưu trữ & ranh giới bảo mật:** Tiến độ học cục bộ lưu trong trình duyệt (sql.js); hồ sơ, điểm thi, vi phạm, diễn đàn, chat, ví thưởng và World lưu trên Firestore theo `firestore.rules` và `firestore.eco.rules`. Vì chấm bài và giám sát chạy phía trình duyệt, hệ thống không ngăn được tuyệt đối người am hiểu kỹ thuật tự sửa dữ liệu phía client; mọi sự kiện giám sát chỉ là **dấu hiệu** để giáo viên tham khảo, không phải kết luận gian lận. Tin nhắn riêng 1-1 hiện chỉ hai người trong cuộc đọc được (quản trị viên không đọc được).
- **Kho đề cương & kiểm chứng bắt buộc giữ nguyên:** Giữ nguyên kho 210 câu đề cương nguyên bản Trường THPT Nguyễn Du (`img/dc/`, `js/dc-data.js`) cùng bộ sinh đề tham số hóa có kiểm chứng số tự động.
- **Thuật ngữ chuẩn trong sản phẩm:** Học theo chương, Luyện tập, Đề thi, Luyện thi giữa kì 1 Trường THPT Nguyễn Du, Kho công thức, Đánh giá năng lực, Lộ trình, Gia sư AI, Mô phỏng Casio, Phát hiện gian lận, Diễn đàn, Trò chuyện, Trung tâm thưởng, Đấu trường xếp hạng, MathTutor World, Perfect Rate (PR), Perfect Points (PP), World Materials (WM), Mastery Challenge.
- **Phần chưa hoàn thiện / giới hạn mở (không tự giả định đã xong):**
  - 20/26 bài học vẫn dùng nội dung cũ (mới viết lại 6 bài theo chuẩn v2 cho người mất gốc).
  - Kho công thức có 45/55 mục `numeric_checked`, 10 mục `review_required`, chưa có mục nào `teacher_reviewed`.
  - Hướng dẫn Casio chưa kiểm chứng trên máy tính cầm tay thật.
  - Đáp án 180 câu đề cương Nguyễn Du được đối chiếu thủ công và cần giáo viên duyệt lại; Phần IV tự luận không có đáp án sẵn (chấm bằng AI từ ảnh đề).
  - Hệ sinh thái e1 (`firestore.eco.rules`) và luồng Firebase/Cloudinary thật mới chạy test với dịch vụ giả lập; World chưa có đồng bộ đa người chơi thời gian thực, chưa có âm thanh, và màn hình Hall of Fame/sự kiện (cấp 5–6) mới có cờ mở khóa.

## Brand Commitments

- **Tên & định danh hiện hữu:** **MathTutor** — khẩu hiệu *"Học Toán từ con số 0"*, biểu tượng `π`.
- **Giọng điệu & đạo đức sản phẩm bắt buộc:** Tiếng Việt rõ ràng, thân thiện, và **trung thực tuyệt đối về giới hạn kỹ thuật cũng như trạng thái xác minh** (không hứa điểm số, không tự nhận thay thế giáo viên, công khai mục nào đã chạy thật/chưa thử qua `#/status` và `#/terms`).
- **Cam kết vận hành:** Miễn phí cho người học, không bán dữ liệu người dùng, và không cho phép mua lợi thế học thuật bằng PP hay WM.

## Evidence on Hand

- **Dữ liệu học tập & bộ sinh đề trong repo:** `seed.db`, `js/data-lessons-v2.js` (6 bài v2 kiểm chứng đáp án bằng Python), `js/data-formulas.js` và `js/data-formula-status.js` (55 công thức), `js/gen-nguyendu.js`, `js/gen-graph-family.js`, `js/gen-dccuong.js`, `js/mt-eco-core.js` (34 kỹ năng, 39 vật phẩm), `js/mt-world-data.js` (28 khối, cốt truyện 5 chương).
- **Tài sản đề cương nguyên bản:** 210 ảnh câu hỏi Trường THPT Nguyễn Du tại `img/dc/` (`I-01-01.png` đến `IV-03-10.png`) và bảng đáp án đối chiếu tại `js/dc-data.js`.
- **Bộ kiểm thử tự động:** `tests/` (Node + Playwright/Chromium với Firebase/Cloudinary/AI giả lập cho bài học, công thức, AI, giám sát tư thế, tài khoản đám mây, Rewards và World).
- **Những gì KHÔNG có (tuyệt đối không tự tạo ra):** lời chứng thực người dùng (testimonials), số liệu học sinh/điểm thi thực tế, tỷ lệ đỗ đại học, xác nhận duyệt chuyên môn của giáo viên cho toàn bộ ngân hàng, hay bằng chứng kiểm thử trên máy Casio thật / thiết bị iOS thật.

## Product Principles

1. **Trung thực về độ xác minh và giới hạn:** Luôn gắn nhãn rõ trạng thái kiểm chứng của nội dung, AI, hướng dẫn Casio và dấu hiệu giám sát; không hứa điểm số và không thay giáo viên đưa ra kết luận kỷ luật.
2. **Học từ nền tảng, thưởng gắn với làm chủ thật:** Giải thích từng bước cho người mất gốc; mọi điểm thưởng, xếp hạng và tiến độ World đều đi kèm cơ chế học hợp lệ, không mua được lợi thế học thuật.
3. **Phục vụ cân bằng cả học sinh và giáo viên:** Giữ luồng tự học rõ ràng, không gây nhiễu cho học sinh, đồng thời cung cấp đủ dữ liệu lớp/trường, điểm số và dấu hiệu giám sát để giáo viên theo dõi lớp hiệu quả.
4. **Miễn phí, gọn nhẹ, không bước build:** Duy trì kiến trúc web tĩnh thuần và nạp tài nguyên nặng theo nhu cầu (như WebGL World, MediaPipe) để chạy tốt trên máy cấu hình thấp của học sinh và dễ triển khai trên Vercel/Firebase.
5. **Quyền riêng tư theo mặc định:** Camera khi thi không ghi hình hay gửi ảnh đi; công cụ phát hiện gian lận chỉ lưu ảnh khi người dùng tự kích hoạt; thu thập tối thiểu thông tin hồ sơ với điều khoản minh bạch.

## Accessibility & Inclusion

- Tối ưu cho điện thoại màn hình nhỏ và thiết bị cấu hình thấp của học sinh (ưu tiên tiếng Việt, thao tác chạm dễ bấm, tiết kiệm tài nguyên).
- Duy trì các chuẩn trợ năng nền tảng hiện có: `lang="vi"`, liên kết bỏ qua điều hướng (`skip`), nhãn ARIA cho biểu tượng/điều hướng/hộp thoại, quản lý focus trong modal, ẩn thanh điều hướng dưới khi bàn phím ảo mở, và tôn trọng tùy chọn giảm chuyển động (`prefers-reduced-motion`).
