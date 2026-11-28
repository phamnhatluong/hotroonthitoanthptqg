# MathTutor

MathTutor là ứng dụng web hỗ trợ học và luyện thi Toán THPT (từ lớp 9 đến lớp 12, trọng tâm theo cấu trúc đề thi tốt nghiệp THPT 2025). Nền tảng kết hợp học lại kiến thức từ mất gốc, luyện đề theo ma trận, khắc phục lỗ hổng kiến thức theo cơ chế lặp 10 câu, chia sẻ đề thi cộng đồng, Gia sư AI và thế giới voxel 3D trên trình duyệt.

Ứng dụng chạy bằng HTML, CSS, JavaScript thuần kết hợp KaTeX, sql.js (WASM), Three.js và MediaPipe. Khi triển khai miễn phí trên Vercel cùng Firebase (Auth, Firestore, Storage), toàn bộ bài học, đề thi cá nhân, bảng xếp hạng và tiến trình học tập được đồng bộ theo tài khoản.

## Luồng vào hệ thống và phân vai

Người dùng đăng nhập qua Firebase Authentication (Email/Mật khẩu hoặc Google), xác nhận Điều khoản dịch vụ (`#/terms`) và khai báo Họ tên, Lớp, Trường (`#/setup`). Các trường thông tin lớp và trường được chuẩn hóa để phục vụ thống kê và bảng xếp hạng.

Hệ thống chia hai vai trò chính:
- Học sinh tự học theo chương trình, làm đề thi thử, luyện khắc phục lỗi sai, tải đề riêng hoặc tham gia giải đề công khai cùng bạn bè.
- Giáo viên và quản trị viên (xác định qua danh sách email quản trị trong `cloud-config.js` và `firestore.rules`) theo dõi danh sách học sinh theo lớp/trường, xem điểm thi và các dấu hiệu giám sát, xuất báo cáo CSV, cấp mã truy cập AI theo hạn mức ngày và kiểm duyệt cộng đồng.

## Các chức năng chính

### 1. Học từ mất gốc và công cụ hỗ trợ

- **Học theo chương (`#/learn`, `#/lesson/:code`)**: Chia bài giảng theo từng khối lớp từ 9 đến 12, giải thích từng bước từ khái niệm cơ bản kèm ví dụ minh họa và bài tập kiểm tra ngay sau mỗi phần.
- **Luyện tập theo dạng (`#/practice`, `#/practice/:code`)**: Bộ sinh câu hỏi tham số hóa tạo đề mới liên tục cho cùng một dạng bài, tự động kiểm chứng đáp án bằng biểu thức số và vẽ hình/đồ thị Oxy, Oxyz trực tiếp.
- **Kho công thức (`#/formulas`, `#/formula/:id`)**: Tổng hợp 55 công thức Toán trọng tâm, có gắn nhãn trạng thái kiểm chứng (đã kiểm tra số hoặc cần rà soát thêm) để người học tra cứu nhanh.
- **Đánh giá năng lực và lộ trình (`#/assess`, `#/plan`)**: Làm bài kiểm tra đầu vào ngắn để xác định phần kiến thức hổng và gợi ý thứ tự bài cần ôn.
- **Vẽ đồ thị và mô phỏng Casio (`#/graph`, `#/casio`, `#/casio-sim`)**: Vẽ khảo sát hàm số trực quan và hướng dẫn bấm máy tính cầm tay theo từng dạng bài phổ biến.

### 2. Phòng thi chuẩn THPT 2025 và ôn thi theo đề trường

- **Danh sách đề thi (`#/exams`, `#/exams/new`, `#/exam/:id`)**: Cung cấp các mẫu đề thi thử mô phỏng thi thật (12 câu trắc nghiệm nhiều lựa chọn, 4 câu Đúng/Sai nhiều ý, 6 câu trả lời ngắn, thang điểm 10 trong 90 phút) cùng trình tạo đề tùy chọn theo khối lớp, chuyên đề và tỷ lệ 4 mức độ nhận thức (Nhận biết, Thông hiểu, Vận dụng, Vận dụng cao).
- **Luyện thi giữa kì THPT Nguyễn Du (`#/exams/nguyen-du`)**: Tích hợp bộ đề cương 210 câu gốc và đề chuẩn cấu trúc giữa kì 1 Toán 12 THPT Nguyễn Du, cho phép làm bài bấm giờ, xem lời giải từng bước và làm lại không giới hạn.
- **Phòng làm bài tập trung (`#/attempt/:id`) và Trang kết quả (`#/result/:id`)**: Giao diện làm bài có đồng hồ đếm ngược, bảng đánh dấu câu hỏi, phím tắt chuyển câu nhanh. Sau khi nộp bài, hệ thống chấm tự động phần trắc nghiệm, Đúng/Sai (theo quy tắc điểm lũy tiến 0,1 / 0,25 / 0,5 / 1,0 của Bộ GD&ĐT), trả lời ngắn và phân tích tỷ lệ đúng theo từng chuyên đề.

### 3. Tự tải đề cương, đề thi, ma trận và AI tạo đề mới

Tại mục **Tải đề & Đề cương của tôi (`#/materials`)**, người dùng tự đưa tài liệu học tập của riêng mình lên hệ thống:

- **Tải Đề cương kèm Ma trận**: Hỗ trợ tải tệp `.pdf`, `.docx`, `.txt`, `.json`, ảnh chụp đề (trích xuất chữ qua AI OCR) hoặc dán trực tiếp văn bản có công thức LaTeX. Người dùng có thể tự cài ma trận đặc tả trực quan hoặc dán bảng ma trận có sẵn để hệ thống tự ghép thành đề thi hoàn chỉnh.
- **Tải Đề thi hoàn chỉnh**: Tự động nhận diện 3 phần của đề THPT 2025, tách đáp án từ ký hiệu `*A.` hoặc mục `BẢNG ĐÁP ÁN` ở cuối tệp, trích xuất lời giải chi tiết.
- **Kiểm tra KaTeX và chỉnh sửa trước khi lưu**: Hiển thị bản xem trước công thức Toán theo thời gian thực, cảnh báo lỗi thiếu dấu `$` hoặc ngoặc nhọn `{}` bị lẻ trước khi lưu lên Firestore. Các bộ câu hỏi lớn vượt ngưỡng dung lượng của Firestore được tự động tách thành các `chunks` an toàn.
- **AI tạo đề đẳng cấu**: Từ một đề cương, đề thi đã tải hoặc ma trận bất kỳ, Gia sư AI biên soạn một đề mới hoàn toàn (đổi hàm số, số liệu, ngữ cảnh) nhưng giữ nguyên cấu trúc ma trận và tự rà soát lại định dạng JSON/KaTeX trước khi lưu.

### 4. Chia sẻ đề Công khai / Riêng tư và Phòng giải đề chung

Khi đăng tải đề cương, đề thi hoặc tạo đề bằng AI, người dùng chọn một trong hai chế độ hiển thị:

- **Riêng tư (Private)**: Chỉ tài khoản đăng tải nhìn thấy và làm bài được. Quy tắc bảo mật Firestore chặn mọi tài khoản khác đọc tài liệu hoặc bảng điểm của đề này.
- **Công khai (Public)**: Đề tự động xuất hiện trong tab **Đề cộng đồng** (`#/materials?tab=community`) và mục đề cộng đồng ở trang **Danh sách đề thi**. Người đăng có thể bật hoặc tắt chế độ công khai bất cứ lúc nào chỉ với một lần bấm.
- **Phòng giải đề chung (`#/shared-exam/:id`)**: Mỗi đề công khai có một đường dẫn riêng để gửi cho bạn bè hoặc lớp học cùng vào làm bài bấm giờ. Trang này hiển thị thông tin người đăng, số lượt tham gia và **Bảng xếp hạng người cùng giải** xếp theo điểm cao nhất (thang 10), ưu tiên thời gian hoàn thành nhanh hơn nếu bằng điểm.

### 5. Tỷ lệ hoàn hảo, Khắc phục 10x và Lộ trình 6 bậc

Hệ thống gắn kết quả học tập thực chất với tiến trình mở khóa đặc quyền qua 3 cơ chế:

- **Vòng lặp khắc phục 10x (`#/remedial`, `#/remedial/:id`)**: Mỗi câu làm sai trong đề thi chuẩn sẽ tạo ra một Điểm yếu chờ xử lý gắn với đúng dạng bài đó. Học sinh phải giải đúng 10 câu mới thuộc đúng dạng bài sai để xóa lỗi và khôi phục Tỷ lệ hoàn hảo của đề thi đó về 100%.
- **Tỷ lệ hoàn hảo tài khoản (Account Perfection Rate) và Điểm hoàn hảo (Perfection Score)**: Tính tổng hợp từ các bài thi đạt chuẩn và số điểm yếu đã khắc phục.
- **Lộ trình 6 bậc (`#/roadmap`)**: Chia làm 6 mốc cách nhau 20% Tỷ lệ hoàn hảo (Bậc 0 từ 0% đến 19%, tăng dần đến Bậc 5 ở mức 100%). Mỗi bậc mở khóa thêm quyền hạn trong Cõi Tri Thức 3D như chế độ bay/sáng tạo, mở rộng kích thước đảo cá nhân, mở khóa gói khối mới, quyền chia sẻ bản đồ công khai (từ 60%) và ghi danh lên Đài Danh Vọng (ở mức 100%).

### 6. Bảng xếp hạng và Hệ thống thưởng

- **Bảng xếp hạng 3 góc nhìn (`#/leaderboards`, `#/arena`)**: So sánh thành tích theo Tỷ lệ & Điểm hoàn hảo, Tổng số đề & Lượt khắc phục 10x đã hoàn thành, và Điểm cao theo từng đề thi cụ thể.
- **Trung tâm thưởng (`#/rewards`)**: Học sinh nhận Perfect Points (PP) từ các cột mốc học tập hợp lệ và World Materials (WM) từ hoạt động khám phá 3D để đổi khung ảnh, danh hiệu, skin hoặc bản thiết kế trang trí tại cửa hàng (`#/rewards/shop`). Điểm thưởng chỉ dùng cho vật phẩm hiển thị, không mua được điểm thi hay thứ hạng học tập.

### 7. Cõi Tri Thức 3D (MathTutor World)

Truy cập tại `#/world` (hoặc `world.html`, danh sách bản đồ tại `#/worlds` và thăm đảo người khác qua `#/world/:uid`):

- Sử dụng Three.js dựng thế giới voxel theo từng chunk, tải bộ texture khối từ resource pack và hỗ trợ xây dựng, phá khối ở mọi chương.
- Tích hợp cốt truyện 4 chương gắn với chương trình Toán lớp 9 đến lớp 12, các NPC giao nhiệm vụ giải Toán, cổng dịch chuyển giữa Overworld, Nether, End và trận đấu Ender Dragon.
- Tự động nhận diện thiết bị cảm ứng để bật bộ điều khiển chuẩn Minecraft Bedrock PE (joystick ảo, nút nhảy/bay, thao tác chạm đặt và phá khối), đồng thời giữ nguyên điều khiển chuột (Pointer Lock) và bàn phím WASD trên máy tính. Toàn bộ trạng thái nhân vật, chương đã mở và các khối đã chỉnh sửa được lưu đồng bộ lên Firestore.

### 8. Gia sư AI có kiểm soát

Tại `#/tutor` hoặc nút hỏi nhanh ở từng câu sai sau khi nộp bài, Gia sư AI kết nối tới Google Gemini thông qua serverless function `/api/ai` (rewrite `/ai`):

- Gợi ý hướng giải từng bước thay vì chỉ đưa đáp số, giải thích khái niệm và đọc đề Toán từ ảnh tải lên.
- Tự động kiểm tra lại phép tính số học bằng bộ đánh giá biểu thức và yêu cầu AI tự rà soát lại nếu phát hiện sai lệch.
- Hoạt động theo mã truy cập và hạn mức lượt dùng mỗi ngày do quản trị viên cấp, không lưu khóa API ở trình duyệt người dùng.

### 9. Thi nghiêm túc, Giám sát và Quản trị giáo viên

- **Chế độ thi nghiêm túc**: Yêu cầu xác nhận quy chế trước khi vào thi, bật toàn màn hình, ghi nhận các sự kiện chuyển tab, thoát toàn màn hình hoặc sao chép vào nhật ký nối chuỗi băm. Học sinh có thể bật tùy chọn camera nhận diện tư thế chạy hoàn toàn cục bộ trên trình duyệt bằng MediaPipe (không quay phim và không gửi ảnh lên máy chủ).
- **Phát hiện gian lận (`#/cheat`) và Bảng quản trị (`#/admin`)**: Giáo viên có thể kiểm tra tư thế qua camera trực tiếp hoặc nạp tệp video MP4/WebM ngay trên máy để rà soát dấu hiệu bất thường. Khu quản trị cho phép xem bảng điểm tổng hợp, xuất dữ liệu CSV, tạo/thu hồi mã truy cập AI và duyệt nội dung cộng đồng.

### 10. Cộng đồng và Tài khoản

- **Diễn đàn và Trò chuyện (`#/forum`, `#/chat`)**: Đăng bài hỏi bài kèm ảnh và công thức Toán `$...$`, bình luận thảo luận, nhắn tin phòng chung hoặc nhắn riêng 1-1 theo thời gian thực qua Firestore.
- **Hồ sơ và Trạng thái hệ thống (`#/u/:id`, `#/account`, `#/settings`, `#/status`)**: Xem hồ sơ học tập, chuyển giao diện Sáng/Tối, tùy chỉnh điều khiển 3D (độ nhạy, đảo trục Y, bật/tắt chế độ cảm ứng) và kiểm tra công khai trạng thái hoạt động của từng phân hệ.

## Cấu trúc thư mục chính

- `index.html`, `world.html`, `config.js`, `cloud-config.js`: Trang vào ứng dụng và cấu hình chung.
- `js/`: Các module giao diện (`v-*.js`), lõi miền (`mt-study-core.js`, `mt-custom-materials.js`, `mt-persistence.js`, `mt-curriculum.js`, `mt-eco-core.js`, `mt-world-data.js`), điều khiển cảm ứng (`mobileControls.js`), đồng bộ tiến trình Firebase (`firebaseProgressService.js`), bộ sinh đề và backend cục bộ (`static-backend.js`, `static-boot.js`).
- `css/`: Giao diện hệ thống (`app.css`, `ui-upgrade.css`, `lucian.css`, `materials.css`, `world-hud.css`, `mobile.css`).
- `api/` và `lib/`: Serverless functions trên Vercel (`/api/ai`, `/api/cloud-delete`) cùng lõi gọi Gemini và bộ đếm hạn mức Redis.
- `assets/resourcepack/` và `img/dc/`: Tài nguyên khối 3D và 210 ảnh câu hỏi đề cương gốc Trường THPT Nguyễn Du.
- `firestore.rules`, `firestore.eco.rules`, `storage.rules`: Quy tắc bảo mật dữ liệu trên Firebase.
- `tests/` và `scripts/`: Bộ kiểm thử đơn vị Node.js, kịch bản build `dist/` và kiểm thử E2E bằng Playwright.

## Chạy cục bộ, Build và Kiểm thử

Yêu cầu Node.js phiên bản từ 20 trở lên (để chạy build và kiểm thử) và một máy chủ HTTP tĩnh (không mở trực tiếp qua `file://` vì WASM và `fetch` cần HTTP).

### Chạy thử cục bộ

```bash
# Chạy web tĩnh (không bao gồm serverless function /ai)
python3 -m http.server 8123

# Hoặc chạy kèm /ai proxy cục bộ qua Vercel CLI
npx vercel dev
```

Mở trình duyệt tại `http://localhost:8123`.

### Build gói tĩnh và đồng bộ Firestore Rules

```bash
# Build bundle Three.js và thư mục dist/
npm run build

# Sinh lại firestore.eco.rules khi thay đổi danh sách kỹ năng/vật phẩm
node tools/gen-eco-rules.js
```

### Chạy bộ kiểm thử tự động

```bash
node tests/custom-materials-and-ai.test.mjs
node tests/study-core.test.mjs
node tests/curriculum-and-platform.test.mjs
node tests/mobile-and-firebase-progress.test.mjs
node tests/eco-core.js
node tests/eco-rules-sync.js
node scripts/qa-materials.mjs
```

## Triển khai thực tế

- **Vercel**: Triển khai trực tiếp thư mục gốc chứa `index.html`, `api/` và `vercel.json`. Thiết lập các biến môi trường `ADMIN_TOKEN`, `GEMINI_API_KEY` và kết nối Upstash Redis (`KV_REST_API_URL`, `KV_REST_API_TOKEN`) hoặc `ACCESS_CODES` theo hướng dẫn chi tiết trong `DEPLOY.md`.
- **Firebase**: Điền cấu hình dự án vào `cloud-config.js`, sau đó dán toàn bộ nội dung tệp `firestore.rules` vào mục Firestore Database Rules trên Firebase Console và nhấn Publish (xem thêm `README-CLOUD.md` và `README-ECO.md`).
