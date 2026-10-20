# AUDIT-REPORT — MathTutor (kiểm tra source trước khi nâng cấp)

Ngày: 2026-10-17. Nguồn: `mathtutor-site-redesign.zip` (sao lưu nguyên bản tại `backups/site-before-masterprompt.zip`). Không đụng tới website đang chạy.

## 1. Kiến trúc thực tế
- **Frontend**: SPA thuần HTML/CSS/JS, router theo hash, không build, không framework.
- **"Backend"**: `js/static-backend.js` chạy **SQLite (sql.js/WASM) ngay trong trình duyệt**; `static-boot.js` lưu CSDL vào **IndexedDB** của từng trình duyệt và chặn `fetch('/api/...')`.
- **Cloudflare Worker `_worker.js`**: chỉ là cổng proxy AI (`/ai`) có giới hạn tốc độ; khóa OpenAI đặt ở biến môi trường/secret, không nằm trong frontend.
- **Hệ quả quan trọng**: không có CSDL dùng chung giữa nhiều người. "Tài khoản", "đề công khai", "quản trị", "nhật ký thi" đều chỉ tồn tại **trong một trình duyệt**. Đây là giới hạn của nền tảng tĩnh, không phải lỗi mã. Xem `DEPLOY.md` §Lưu trữ dùng chung.

## 2. Dữ liệu (`seed.db`, 32 bảng gốc, `user_version`=0)
- 696 câu hỏi do bộ sinh tham số tạo (đều `origin=generator`, `verified`, `approved`); 26 bài học; 12 hướng dẫn Casio (`calculator_guides`).
- Trước nâng cấp: chưa có cơ chế migration; chưa có bảng công thức, hồ sơ năng lực, giám sát thi, đề chia sẻ, nhật ký quản trị.
- Chất lượng ngân hàng (đo bằng `/api/admin/quality`): 23 nhóm câu có nội dung trùng (stem hash), 0 câu thiếu đáp án, 0 thiếu lời giải, 0 thiếu bài học. Các câu trùng **chưa được xóa** (cần người quyết định); chỉ được báo cáo.
- `seed.db` **không bị sửa** (md5 trước/sau trùng nhau). Mọi migration chạy trên bản sao trong bộ nhớ/IndexedDB.

## 3. Phân loại chức năng (trước nâng cấp)
| Nhóm | Tình trạng |
|---|---|
| Học bài, luyện tập sinh câu hỏi, chấm, lời giải 7 bước | Hoạt động |
| Tạo đề, làm bài, chấm, lưu, đồng hồ | Hoạt động |
| Gia sư AI | Hoạt động qua proxy/khóa người dùng; có chế độ **mock** (được gắn nhãn). Không kiểm thử với AI thật |
| Lộ trình `/api/plan` | Một phần: quy tắc 7 ngày, không dùng thời gian rảnh/mục tiêu |
| Casio (12 hướng dẫn + mô phỏng) | Một phần: không có ký hiệu phím, không có mức xác minh rõ |
| Đăng nhập tĩnh | Chỉ cục bộ; người dùng đầu tiên là admin |
| Đề công khai, giám sát thi, kho công thức, đánh giá năng lực, nhật ký quản trị | **Chưa có** |
| Mã giả lập | AI mock (đã gắn nhãn); không có dữ liệu mẫu giả trình bày như thật |

## 4. Rủi ro/Lỗi tìm thấy
1. Không có migration → thêm khung `schema_version` chạy lặp an toàn (đã làm).
2. Phân quyền ở bản tĩnh chỉ là logic phía trình duyệt, người dùng có thể tự sửa IndexedDB (nêu rõ trong DEPLOY.md; đã xử lý ở mức logic + nhật ký chuỗi băm phát hiện sửa).
3. Hướng dẫn Casio dán nhãn tài liệu nhưng không có bằng chứng thử máy → thêm nhãn trung thực.
4. 23 nhóm câu trùng nội dung trong ngân hàng (báo cáo, chưa xóa).
5. Lỗi giao diện/font/tràn ngang đã sửa ở giai đoạn trước (xem README-UI.md).
