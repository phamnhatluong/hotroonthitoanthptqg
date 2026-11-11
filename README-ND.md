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

## 4. Gửi điểm về Firestore + xem điểm người dùng (nd3)
- Sau mỗi bài thi, trang kết quả tự gửi **tên, email, tên đề, điểm, thang 10, số câu đạt điểm tối đa, thời gian làm, chế độ** lên Firestore (bộ sưu tập `examScores`). Một lượt làm bài luôn là một tài liệu; khi AI chấm xong tự luận và điểm đổi, tài liệu được cập nhật chứ không nhân đôi. Trang kết quả có dòng "✔ đã gửi điểm" hoặc nút "Gửi lại" kèm lý do nếu lỗi.
- Quản trị xem tại **Quản trị → Điểm người dùng**: thống kê, tìm theo tên/email, lọc theo đề, xếp hạng, xuất CSV (mở được bằng Excel), xóa bản ghi.
- **Việc cần làm một lần**: Firebase Console → Build → Firestore Database → *Create database* → tab Rules → dán `firestore.rules` (thay `THAY-BANG-EMAIL-QUAN-TRI@example.com` bằng email quản trị, trùng `adminEmails` trong `cloud-config.js`) → Publish.
- Quy tắc bảo vệ: học sinh chỉ ghi/đọc điểm của chính mình, điểm phải trong thang (0 ≤ điểm ≤ điểm tối đa ≤ 100), chỉ quản trị đọc tất cả và xóa.
- **Giới hạn**: điểm được tính trong trình duyệt của học sinh nên người rành kỹ thuật có thể làm giả điểm gửi lên; rules chỉ chặn dữ liệu sai dạng. Muốn điểm không thể làm giả cần máy chủ chấm bài.

## 5. Đồ thị trong đề (nd3)
Ngoài bậc ba, đề có thêm câu **có hình đồ thị**: hàm trùng phương (đọc đơn điệu, cực trị, số nghiệm f(x)=k, nhận dạng công thức, tìm hệ số), phân thức bậc nhất (tiệm cận, nhận dạng), phân thức có tiệm cận xiên hoặc hai tiệm cận đứng (đếm tiệm cận, cực trị), và Đúng/Sai dựa trên các đồ thị đó. Các câu này đã được gắn vào ma trận Nguyễn Du (câu 1, 2, 3, 4, 11 Phần I; câu 2 Phần II; câu 3 Phần III) và nằm trong danh sách "Dạng toán sẽ sinh" khi bạn tải ma trận riêng.

## 6. Hồ sơ học sinh (lớp, trường) + quản trị xem người dùng, lượt thi, vi phạm (nd5)
- **Tài khoản mới phải nhập Họ tên, Lớp, Trường** rồi mới vào được web (trang `#/setup`; chưa điền thì mọi trang khác đều bị chuyển về đây). Tài khoản cũ chưa có lớp/trường cũng được hỏi một lần. Quản trị viên được miễn. Học sinh sửa lại ở Tài khoản → "Hồ sơ học sinh".
- Hồ sơ lưu ở Firestore `userProfiles/{uid}` (kèm ngày tham gia, lần đăng nhập gần nhất) và có bản sao trên máy. Nếu lúc lưu mà Firestore lỗi, học sinh vẫn vào được và hệ thống tự thử đồng bộ lại ở lần đăng nhập sau.
- **Quản trị → "Học sinh (lớp, trường, vi phạm)"**: danh sách mọi người dùng với trường, lớp, số lượt thi, điểm TB, điểm cao nhất, số cảnh báo vi phạm; lọc theo trường/lớp, tìm kiếm, sắp xếp (điểm, vi phạm, số lượt thi, gần nhất); bấm một dòng để xem từng lần thi (đề, điểm, chế độ, vi phạm chi tiết, thời gian, nộp lúc); tải CSV. Tab "Điểm người dùng" cũng có thêm lớp, trường, vi phạm.
- **Số lần vi phạm** lấy từ hệ thống giám sát khi thi nghiêm túc: *cảnh báo* = thoát toàn màn hình / rời tab / tải lại trang; *dấu hiệu camera* = liếc, cúi, quay ra sau (nếu học sinh bật camera); *sao chép*. Đây là DẤU HIỆU để thầy cô xem lại, không phải kết luận gian lận. Bài luyện tập không có giám sát nên vi phạm bằng 0.
- **Việc cần làm**: dán lại `firestore.rules` mới (có thêm `userProfiles` và các trường lớp/trường/vi phạm trong `examScores`) rồi Publish; nhớ thay email quản trị trong file.
- Giới hạn: hồ sơ và số liệu vi phạm do trình duyệt học sinh gửi lên nên người rành kỹ thuật có thể sửa; rules chỉ chặn dữ liệu sai dạng.

## 7. Luyện giữa kì 1 Nguyễn Du: hai nút + đề theo đề cương nguyên bản (nd7)
- **1. Luyện theo đề cương**: 210 câu của đề cương (21 dạng × 10 câu mẫu) được đưa nguyên bản vào web dưới dạng ảnh (công thức, bảng biến thiên, đồ thị giữ nguyên, không đổi số). "Đề k" (k = 1…10) = câu mẫu thứ k của từng dạng, xếp đúng ma trận 12 TN + 2 Đ/S + 4 TLN + 3 tự luận = 10 điểm; có thêm "Ngẫu nhiên". Ảnh nằm ở `img/dc/` (phải tải lên cùng website).
- Đáp án 180 câu (TN, Đ/S, trả lời ngắn) do mình giải và đối chiếu thủ công từ ảnh đề, đã kiểm tra bộ chấm nhận đúng mọi đáp án. Đề cương không kèm đáp án nên **thầy cô nên duyệt lại**; sai câu nào, sửa trong `js/dc-data.js` (mã câu → đáp án). Phần IV (tự luận) không có đáp án sẵn: AI nhận chính ảnh đề để chấm.
- **2. AI tạo đề theo đề cương**: cùng form và ma trận nhưng đổi số liệu bằng bộ sinh có kiểm chứng; bài toán thực tế luôn bật (đã bỏ ô tích).
- Vẽ đồ thị: trục có mũi tên, lưới ô vuông tỉ lệ 1:1, số chia cạnh trục, nhãn điểm không đè nhau, nét vẽ trơn; khung nhìn tự vừa quanh cực trị/tiệm cận.

## 8. Diễn đàn + trò chuyện (nd9)
- **Diễn đàn** (`#/forum`): đăng bài theo chuyên mục (Hỏi bài, Thảo luận, Chia sẻ tài liệu, Thông báo – chỉ quản trị), bình luận thời gian thực, tìm kiếm/lọc, báo cáo, nút "✉ Nhắn riêng" tới tác giả. Nội dung hỗ trợ **in đậm** và công thức `$x^2$`; HTML bị chặn. Quản trị ghim/xóa bài; chủ bài xóa bài của mình.
- **Trò chuyện** (`#/chat`): **Phòng chung** cho mọi người + **tin nhắn riêng** 1-1, thời gian thực, chấm xanh tin chưa đọc ở menu, tìm người theo tên/lớp ("＋ Tin nhắn mới"). Dùng được trên điện thoại.
- **Quản trị → "Diễn đàn & chat"**: xử lý báo cáo (xóa nội dung, cấm người đăng, bỏ qua), cấm/gỡ cấm người dùng, xem bài mới.
- **Việc cần làm**: dán lại `firestore.rules` mới (thêm `forumPosts`, `chatGeneral`, `dmThreads`, `publicUsers`, `bans`, `forumReports`) rồi Publish.
- **Quyền riêng tư**: tin nhắn riêng chỉ hai người đọc được — quản trị viên cũng không đọc được (đây là lựa chọn; nếu nhà trường cần giám sát an toàn cho học sinh thì phải đổi luật và nói rõ trong điều khoản). Danh bạ công khai chỉ có họ tên, lớp, trường và chỉ gồm người đã mở Diễn đàn/Trò chuyện.
- **Giới hạn**: giới hạn tốc độ (đăng bài 20 giây/lần, chat 0,8 giây/tin) làm ở trình duyệt nên chỉ ngăn nhầm lẫn; không có bộ lọc từ ngữ tự động; tin nhắn riêng không có chức năng báo cáo; xóa bài không tự xóa bình luận con (không còn hiển thị).

## 9. Nâng cấp mạng xã hội, tích hợp ý tưởng từ dự án Koobekaf (nd10)
Đã đọc dự án Koobekaf (mạng xã hội kiểu Facebook: bảng tin có ảnh, thích, bình luận lồng nhau, chat chung, trang cá nhân) và đưa các chức năng đó vào Diễn đàn/Trò chuyện của web này. **Không** dùng mã gốc vì nó đăng nhập giả bằng localStorage, chèn nội dung bằng innerHTML (lỗ hổng XSS) và gọi khóa Firebase/Cloudinary của chủ repo kia; ở đây dùng đăng nhập Firebase thật, hiển thị an toàn và Storage của chính web.
- **Bảng tin** (`#/forum`): ô "Bạn đang nghĩ gì?", bài có **ảnh**, nút **Thích** (có số lượt), sửa/xóa bài của mình, ghim (quản trị), tìm kiếm/lọc.
- **Bình luận**: có **ảnh**, **trả lời** (lồng 1 cấp), **thích**, báo cáo, xóa.
- **Thông báo** (biểu tượng chuông ở thanh trên): có người bình luận bài của bạn, trả lời bình luận của bạn, thích bài/bình luận của bạn. Bấm để mở đúng bài; có "Đánh dấu đã đọc tất cả".
- **Trang cá nhân** (`#/u/<id>`, menu "Trang cá nhân"): ảnh đại diện, ảnh bìa, giới thiệu, tab Bài viết / Giới thiệu / Ảnh; nút Nhắn tin. Tên trong bài, bình luận, chat đều bấm được để xem trang cá nhân.
- **Chat**: gửi **ảnh** ở Phòng chung và tin nhắn riêng, avatar cạnh tin nhắn, bấm ảnh để phóng to; **hộp chat nổi** (nút tròn góc phải dưới) vào Phòng chung ở mọi trang.
- **Việc cần làm**: dán lại **cả hai** `firestore.rules` và `storage.rules` (thêm `notifications`, ảnh `social/` và `chat/`) rồi Publish. Chưa dán `storage.rules` thì tải ảnh báo lỗi nhưng chữ vẫn dùng được.
- **Giới hạn**: ảnh tự thu nhỏ (bài ≤ 700 KB, chat ≤ 500 KB, đại diện ≤ 150 KB) nhưng Storage vẫn tốn dung lượng — nên theo dõi hạn mức miễn phí; địa chỉ ảnh có thể chia sẻ cho người ngoài nếu ai đó sao chép liên kết; chưa có xóa ảnh cũ khi xóa bài; thông báo do máy người thực hiện tạo nên người rành kỹ thuật có thể gửi thông báo giả (rules chỉ giới hạn khuôn dạng).
