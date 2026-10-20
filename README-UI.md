# MathTutor – nâng cấp UI/UX (mobile-first)

## Chạy thử
Không có bước build (SPA JS thuần). Từ thư mục chứa `site/`:

    python3 -m http.server 8123 -d site     # rồi mở http://localhost:8123
Triển khai: kéo cả thư mục `site/` lên Cloudflare Pages (như `DOC-TOI-DAY.txt`).

## File chính đã thay đổi
- `css/app.css` – viết lại: design tokens sáng/tối, shell, component, motion, reduced-motion.
- `index.html`, `404.html` – shell mới (sidebar, header, bottom nav), viewport-fit, theme-color, skip-link.
- `js/core.js` – router + chuyển trang, sidebar thu gọn, bottom nav + menu "Thêm", modal/sheet/toast, icon, skeleton, tab trượt.
- `js/v-home.js` (dashboard), `v-learn.js` (tìm/lọc/sắp xếp, bài học, luyện tập), `v-exam.js` (làm bài/kết quả),
  `v-tutor.js` (chat), `v-misc.js` (đăng nhập, thống kê…), `question.js` (câu hỏi + lời giải), `static-boot.js` (bỏ nút ⚙ cũ).
- `js/render.js` – sửa lỗi phông chữ tiếng Việt trong công thức (`\text{…}`).
- `js/figure.js` + `js/static-backend.js` – hình vẽ hình học Oxy/Oxyz tự động cho câu hỏi tọa độ.

## Không đổi
API, hợp đồng dữ liệu, chấm điểm, lưu bài, tính giờ, xác thực, khóa AI (`_worker.js`) giữ nguyên.

## Khóa API (AI gia sư)
Tự tạo khóa tại platform.openai.com → API keys (đặt hạn mức chi tiêu ở Billing > Limits).
Đặt vào biến bí mật `OPENAI_API_KEY` trong Cloudflare Pages (Settings > Environment variables > Secret),
hoặc điền vào `_worker.js` rồi KHÔNG đăng lên GitHub. Không bao giờ để khóa trong `config.js` hay mã frontend.
