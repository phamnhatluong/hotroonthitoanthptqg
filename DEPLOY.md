# DEPLOY — chạy và triển khai

## Chạy thử
`cd site && python3 -m http.server 8123` rồi mở http://localhost:8123 (cần HTTP, không mở file:// vì WASM/fetch).
Kiểm thử: `node tests/features.js`, `node tests/formula-check.js`, `node tests/smoke.js` (Node ≥ 18; `vendor/sqljs` đã kèm sẵn).

## Triển khai tĩnh (GitHub Pages / Cloudflare Pages / bất kỳ host tĩnh)
Tải cả thư mục `site/`. Không cần build. Dữ liệu người dùng nằm trong IndexedDB của trình duyệt.
- Cloudflare Pages: `_worker.js` là cổng AI `/ai` dùng **Google Gemini**. Cấu hình một lần (Pages → project → Settings):
  1. **Variables and Secrets** → thêm Secret `ADMIN_TOKEN` = chuỗi ngẫu nhiên dài ≥ 20 ký tự do bạn tự đặt (đây là "chìa khóa quản trị", KHÔNG phải khóa Gemini).
  2. **Bindings** → KV namespace, đặt tên biến `MT_KV` (tạo ở Workers & Pages → KV). Deploy lại.
  3. Vào web → **Quản trị → AI** → nhập `ADMIN_TOKEN` → **dán khóa Gemini** (lưu ở KV, không hiển thị lại) → **tạo mã truy cập** cho từng người được dùng (có hạn mức lượt/ngày, thu hồi được). Mã chỉ hiện MỘT lần; gửi cho người dùng qua kênh riêng. Người dùng mở **Gia sư AI** → nhập mã một lần.
  - Người dùng KHÔNG còn ô nhập khóa/nhà cung cấp nào. Khóa cũ từng lưu trong trình duyệt (`mt_ai`) được xóa tự động.
  - Tùy chọn: Secret `GEMINI_API_KEY` thay cho việc dán khóa trên web; biến `GEMINI_MODEL`, `AI_OPEN=1` (bỏ yêu cầu mã — chỉ để thử), `DEFAULT_CODE_DAILY_LIMIT`.
  - Giới hạn đã biết: hạn mức theo mã ghi bằng KV không nguyên tử (gửi song song có thể vượt vài lượt); bộ đếm theo IP nằm trong bộ nhớ từng instance. Hãy đặt thêm hạn mức chi tiêu ở Google Cloud. Vai trò "admin" của web tĩnh chỉ là cục bộ trong trình duyệt — bảo mật thật nằm ở `ADMIN_TOKEN` trên máy chủ.
  - Thử cục bộ bằng `python3 -m http.server`: không có cổng `/ai` (404 là bình thường), nên AI báo "chưa bật".
- GitHub Pages: dùng một Worker riêng, điền địa chỉ vào `config.js` (`aiProxyUrl`). Không đưa khóa vào repo.
- Không có khóa → gia sư AI báo "chưa kết nối" (vẫn xem được lời giải có sẵn); chế độ mock chỉ dùng để kiểm thử (có nhãn) hoặc khóa riêng của người dùng nhập trong Cài đặt (lưu trong trình duyệt của họ).

## Lưu trữ dùng chung — việc CẦN làm thủ công nếu muốn nhiều người dùng
Bản này **không có CSDL máy chủ**. Vì vậy: tài khoản, đề công khai, duyệt đề, vai trò, nhật ký thi chỉ có tác dụng trong một trình duyệt. Muốn dùng thật cho nhiều người:
1. Dùng Cloudflare Pages Functions/Worker + **D1** (SQLite tương thích với schema hiện tại). `js/ext-backend.js` được viết độc lập trình duyệt, chỉ cần bộ điều hợp `get/all/run/tx` nên có thể chạy trong Worker.
2. Băm mật khẩu và phiên (cookie HttpOnly) ở máy chủ; kiểm tra quyền ở máy chủ; ghi nhật ký thi ở máy chủ.
3. Việc này **chưa được thực hiện hay kiểm thử** trong bản này.

## An toàn
Không có khóa API, mật khẩu hay tài khoản quản trị cố định trong mã. Tài khoản cục bộ đầu tiên là quản trị cục bộ của trình duyệt đó.
