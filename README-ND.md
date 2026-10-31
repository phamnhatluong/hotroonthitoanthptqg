# Nâng cấp: đăng nhập bắt buộc · quản trị · ảnh đại diện · Luyện thi giữa kì 1 Nguyễn Du

## 1. Việc BẮT BUỘC làm một lần (nếu không, không ai là quản trị)
1. Mở `cloud-config.js`, điền email tài khoản quản trị: `adminEmails: ['email-cua-ban@...']` (viết thường).
2. Firebase Console → Authentication → bật **Email/Password** (và **Google** nếu muốn nút Google) → Settings → Authorized domains: thêm tên miền website.
3. Tạo tài khoản quản trị: đăng ký trên web bằng email đó (hoặc Firebase Console → Users → Add user, hoặc đăng nhập Google). Mục Quản trị chỉ mở khi email **đã xác minh** — web có nút "Gửi email xác minh".
4. (Tùy chọn, để ảnh đại diện đồng bộ giữa các máy) dán lại `storage.rules` vào Firebase Console → Storage → Rules.

## 2. Những gì đã thay đổi
- **Đăng nhập mới vào được web**: chưa đăng nhập chỉ thấy form đăng nhập/đăng ký/quên mật khẩu (Firebase Auth). Mỗi tài khoản có dữ liệu học riêng trong trình duyệt (tài khoản đầu tiên đăng nhập trên một máy sẽ nhận lại dữ liệu cũ của máy đó).
- **Tài khoản quản trị riêng**: chỉ email trong `adminEmails` + đã xác minh mới thấy mục Quản trị và gọi được API quản trị; tài khoản thường không thấy, vào thẳng `#/admin` bị chặn.
- **Ảnh đại diện**: Tài khoản → "Ảnh đại diện": tải ảnh (tự cắt vuông, thu 192 px) hoặc chọn biểu tượng.
- **Đề thi → "LUYỆN THI GIỮA KÌ 1 TRƯỜNG THPT NGUYỄN DU"** (`#/exams/nguyen-du`): tạo đề đúng ma trận trong file PDF (12 TN + 2 Đ/S + 4 TLN + 3 tự luận = 10 điểm, 90 phút). Mỗi lần bấm là đề mới; có BBT/đồ thị vẽ tự động; mọi đáp án qua kiểm chứng số.
- **Tải đề cương + ma trận**: `.docx/.pdf/.txt/.json` (hoặc dán chữ). Web đọc "Phần I–IV, Câu 1…", đoán dạng toán + mức độ, bạn rà lại rồi tạo đề; lưu được nhiều ma trận.
- **20 bộ sinh câu hỏi mới** (`js/gen-nguyendu.js`): đọc BBT/đồ thị, bảng xét dấu f'(x), tiệm cận, nhận dạng hàm bậc ba, tâm đối xứng, vận tốc, Đ/S theo BBT & đồ thị, hệ số tiệm cận xiên, bài toán chuyển động, tự luận cực trị phân thức và 4 mẫu tối ưu hoá thực tế (hộp, rào vườn, bể chứa, lợi nhuận).
- **AI tạo bài toán thực tế** (chỉ quản trị, ngay trong mục Nguyễn Du): AI sinh bài có lời văn theo chủ đề + đề cương đã tải, kèm phép thử số; câu ở trạng thái chờ duyệt, sau khi duyệt (Quản trị → Ngân hàng) được tự chèn vào câu "thực tế" của đề (P.I câu 12, P.III câu 4). Cần AI đã được kết nối.
- **Viền cầu vồng RGB xoay quanh mọi nút** (`css/nd.css`); tự tắt chuyển động nếu thiết bị bật "giảm chuyển động".

## 3. Giới hạn cần biết (nói thẳng)
- Đây là website tĩnh: "máy chủ" và dữ liệu chạy ngay trong trình duyệt. Việc ẩn/chặn quản trị ngăn người dùng bình thường, **không** ngăn được người rành kỹ thuật can thiệp vào trình duyệt của chính họ. Muốn quản trị thật sự an toàn và dữ liệu dùng chung nhiều người cần máy chủ có CSDL (xem DEPLOY.md).
- Đọc PDF trong trình duyệt cần mạng (nạp pdf.js từ cdnjs); PDF dạng ảnh scan không đọc được chữ. Mức độ Biết/Hiểu/Vận dụng không đọc được từ PDF nên chỉ là gợi ý — hãy rà lại ở bảng xem trước.
- Phần tải PDF và AI thực tế chưa thử với dịch vụ thật trong môi trường làm việc này (không có mạng/khóa AI); phần còn lại đã chạy thử bằng Chromium với Firebase giả lập.
