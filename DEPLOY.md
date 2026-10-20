# DEPLOY — chạy và triển khai

## Chạy thử
`cd site && python3 -m http.server 8123` rồi mở http://localhost:8123 (cần HTTP, không mở file:// vì WASM/fetch).
Kiểm thử: `node tests/features.js`, `node tests/formula-check.js`, `node tests/smoke.js`, `node tests/ai-gemini.js`, `node tests/vercel-api.js` (Node ≥ 18; `vendor/sqljs` đã kèm sẵn).

## Triển khai trên Vercel (khuyên dùng)
Cấu trúc: trang tĩnh ở gốc + `api/ai.js` (Vercel Function) + `lib/` (lõi Gemini, bộ điều hợp Redis) + `vercel.json` (rewrite `/ai` và `/ai/admin/*` → `/api/ai`). Không cần build.

**Bước 1 — đưa mã lên Vercel.** Thư mục gốc project = thư mục chứa `index.html`, `api/`, `vercel.json` (KHÔNG phải thư mục cha). Cách dễ: đẩy lên GitHub rồi *Add New → Project → Import*; Framework Preset = **Other**, Build Command và Output Directory để trống. Hoặc `npx vercel --prod` ngay trong thư mục này. Nếu import từ repo có thư mục con `site_work/`, đặt **Root Directory = site_work**.

**Bước 2 — biến môi trường** (Project → Settings → Environment Variables, chọn cả Production/Preview):
- `ADMIN_TOKEN` = chuỗi ngẫu nhiên ≥ 20 ký tự do bạn tự đặt (chìa khóa quản trị, KHÔNG phải khóa Gemini).
- `GEMINI_API_KEY` = khóa Gemini (lấy ở aistudio.google.com/apikey). Có thể bỏ qua và dán ở trang Quản trị (cần Bước 3).

**Bước 3 — nơi lưu mã truy cập (khuyên dùng):** Project → **Storage → Create → Upstash Redis** (Marketplace, gói free) → Connect to Project. Vercel tự thêm `KV_REST_API_URL` + `KV_REST_API_TOKEN` (Upstash) hoặc `REDIS_URL` (Redis thường); code dùng được cả hai. Sau đó **Redeploy** (biến môi trường chỉ có hiệu lực ở lần deploy sau).
- Có Redis: vào web → **Quản trị → AI** → nhập `ADMIN_TOKEN` → dán khóa Gemini (lưu ở Redis, không hiện lại) → tạo mã cho từng người (hạn mức lượt/ngày, thu hồi được, đếm lượt nguyên tử). Mã chỉ hiện MỘT lần.
- **Cách nhanh, không cần Redis:** đặt `GEMINI_API_KEY` và `ACCESS_CODES` = `LOP12A-2026,MINH-ABC123` (các mã tự đặt, cách nhau dấu phẩy, mỗi mã ≥ 6 ký tự), Redeploy. Người dùng mở **Gia sư AI** → nhập mã. Không có trang quản trị/hạn mức theo mã trong chế độ này.
- Tùy chọn: `GEMINI_MODEL`, `AI_OPEN=1` (bỏ yêu cầu mã — chỉ để thử), `DEFAULT_CODE_DAILY_LIMIT`, `ALLOWED_ORIGINS`.

**Bước 4 — domain:** Project → Settings → Domains → thêm domain, trỏ DNS theo hướng dẫn của Vercel.

**Kiểm tra nhanh sau deploy:** mở `https://<domain>/ai` → phải thấy JSON `{"ok":true,"ready":true,"requireCode":true}`. `ready:false` = chưa có khóa Gemini; 404 = thư mục gốc sai (không thấy `api/`/`vercel.json`); 500 = xem Project → Logs.

**Giới hạn đã biết:** Vercel giới hạn thân yêu cầu 4,5MB nên ảnh đính kèm tối đa 2,5MB. Bộ đếm theo IP nằm trong bộ nhớ từng instance (best-effort); hạn mức theo mã dùng Redis INCR nên chính xác. Hãy đặt thêm hạn mức chi tiêu ở Google Cloud. Vai trò "admin" của web tĩnh chỉ là cục bộ trong trình duyệt — bảo mật thật nằm ở `ADMIN_TOKEN` trên máy chủ.
- Người dùng KHÔNG có ô nhập khóa/nhà cung cấp nào. Khóa cũ trong trình duyệt (`mt_ai`) được xóa tự động.
- Chạy cục bộ chỉ trang tĩnh bằng `python3 -m http.server` thì không có `/ai` (AI báo "chưa bật"). Để thử cả `/ai`: `npx vercel dev`.
- Không có khóa → gia sư AI báo "chưa kết nối" (vẫn xem được lời giải có sẵn).

## Lưu trữ dùng chung — việc CẦN làm thủ công nếu muốn nhiều người dùng
Bản này **không có CSDL máy chủ**. Vì vậy: tài khoản, đề công khai, duyệt đề, vai trò, nhật ký thi chỉ có tác dụng trong một trình duyệt. Muốn dùng thật cho nhiều người:
1. Dùng Vercel Functions + CSDL (Vercel Postgres/Neon hoặc Turso) (SQLite tương thích với schema hiện tại). `js/ext-backend.js` được viết độc lập trình duyệt, chỉ cần bộ điều hợp `get/all/run/tx` nên có thể chạy trong Function.
2. Băm mật khẩu và phiên (cookie HttpOnly) ở máy chủ; kiểm tra quyền ở máy chủ; ghi nhật ký thi ở máy chủ.
3. Việc này **chưa được thực hiện hay kiểm thử** trong bản này.

## An toàn
Không có khóa API, mật khẩu hay tài khoản quản trị cố định trong mã. Tài khoản cục bộ đầu tiên là quản trị cục bộ của trình duyệt đó.
