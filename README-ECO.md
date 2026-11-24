# MathTutor — Hệ sinh thái Perfect Progression + Rewards + World

Tài liệu cho đợt "Complete Ecosystem Transformation" (bản `e1`). Mọi con số cấu hình nằm ở **một nơi**: `js/mt-eco-core.js`.

## Thành phần
| File | Vai trò |
|---|---|
| `js/mt-eco-core.js` | Luật thuần (không DOM/Firebase): 34 kỹ năng, PR, 6 cấp bậc, bảng thưởng PP/WM, 39 vật phẩm, nâng cấp, bài thi hợp lệ. Test Node. |
| `js/mt-econ.js` | Lớp Firestore: ví, sổ cái (ledger), mua hàng, nâng cấp, mastery, bảng xếp hạng. Mọi thay đổi ví dùng **transaction** + khóa idempotency. |
| `js/v-rewards.js` | Trung tâm thưởng (`#/rewards`, `/how-to-earn`, `/wallet`, `/shop`, `/inventory`, `/history`), Mastery Challenge (`#/rewards/mastery`), Rank Arena (`#/arena`), thẻ ở trang kết quả thi và hồ sơ. |
| `js/mt-world-data.js` | Dữ liệu thế giới thuần: 28 khối, địa hình sinh theo công thức, mã hóa chunk, blueprint, cốt truyện. Test Node. |
| `js/mt-voxel.js` | Bộ máy voxel WebGL tự viết (không thư viện). **Chỉ tải khi vào `#/world`.** |
| `js/v-world.js` | Giao diện World: `#/world`, `#/world/:uid`, `#/worlds` (Community Hub). |
| `tools/gen-eco-rules.js` → `firestore.eco.rules` | Sinh luật Firestore từ cùng cấu hình (số tiền/giá/hạn mức khớp 100%). |

## Việc BẮT BUỘC sau khi nhận bản này
1. **Dán `firestore.eco.rules`** vào `firestore.rules`, bên trong `match /databases/{database}/documents { … }`, **trước** dòng deny-all cuối; cần có sẵn hàm `signedIn()` và `isAdmin()` của file gốc. Rồi *Publish* trong Firebase Console. Không có bước này mọi thao tác ví/shop/thế giới sẽ bị từ chối (đó là hành vi an toàn mặc định).
2. Tạo chỉ mục nếu Console báo (truy vấn Community Hub chỉ dùng `where(mode==public)` + `limit`, không cần chỉ mục tổ hợp).
3. Đổi số liệu → sửa `mt-eco-core.js`, chạy `node tools/gen-eco-rules.js`, chạy `node tests/eco-rules-sync.js`, publish lại rules.

## Ba hệ thống độc lập
- **Perfect Rate (PR)** = Σ wᵢ·Mᵢ / Σ wᵢ × 100, mẫu số cố định trên cả 34 kỹ năng (làm ít không thể đạt PR cao). Mᵢ ∈ {0, 0,5 (qua vòng 1), 1 (làm chủ)}; đã "làm chủ" thì không bị hạ. Có **Exam PR** (theo từng bài thi) tách khỏi **Global PR**.
- **Perfect Points (PP)** — tiền học tập: chỉ kiếm bằng hành vi học hợp lệ (bài thi hợp lệ, làm chủ kỹ năng, Mastery, mục tiêu tuần, chuỗi 7 ngày, cải thiện điểm…). Mua vật phẩm hồ sơ/skin/gói xây. Không mua được lợi thế học thuật.
- **World Materials (WM)** — tiền thế giới: chỉ kiếm trong World (khám phá, nhiệm vụ, vật phẩm ẩn, khôi phục, daily/weekly). Dùng nâng cấp đảo/kho xây dựng.
- Tham quan thế giới người khác **không** nhận PP. Weekly Community chỉ thưởng WM.

## Mastery Challenge
Mỗi kỹ năng = (bài học, dạng toán) của bộ sinh đề. 2 vòng × 5 câu **mới** (sinh tham số hóa, đáp án tính bằng code → tự kiểm chứng), cần 5/5 mỗi vòng; trượt vòng nào chỉ làm lại kỹ năng đó; không lặp đề (loại trùng đề bài trong cùng kỹ năng).

## Bảo mật — nói thẳng giới hạn
- **Làm được:** luật Firestore ép số tiền, hạn mức ngày/tuần, idempotency (id sổ cái = `nguồn:khóa`), ví chỉ đổi khi có bút toán mới khớp, kho đồ chỉ tạo cùng bút toán mua, chủ sở hữu, giới hạn cấp bậc cho công khai/cộng tác, `blocks ≤ hạn mức`, phiên bản chunk tăng đúng 1.
- **Không làm được (kiến trúc hiện tại là site tĩnh, chấm bài ở trình duyệt):** *chứng minh* học sinh thật sự làm bài — bằng chứng học (kết quả thi, Mastery) do trình duyệt báo lên. Người am hiểu có thể tự ghi dữ liệu hợp lệ về hình thức. Khắc phục thật sự cần hàm serverless có Firebase Admin để chấm lại; chưa làm vì không có quyền/không kiểm thử được ở đây.
- Chưa có chat tự do trong World (chưa có kiểm duyệt). Có báo cáo (`worldReports`, chỉ admin đọc) và chặn người xem.

## World — những gì có / không
Có: đảo cá nhân (mặc định riêng tư, 3 cấp 32/48/64), nhân vật góc nhìn thứ ba, camera, phím + chuột + cảm ứng (cần điều khiển, nút nhảy), đặt/phá/hoàn tác/làm lại/thanh khối/kho/lấp đầy (cấp 4)/blueprint (nhà, tháp, cầu — cần mua), 28 loại khối (gói mua mở thêm), tự động lưu 5 giây + lưu tay + tải lại, lưu theo chunk có phiên bản + hợp nhất xung đột, 3–5 ô sao lưu, chủ đề đảo, skin/thú cưng/hiệu ứng đã mua, cốt truyện THE LOST EQUATION (5 chương, 3 phụ, 4 NPC, 5 mảnh, câu hỏi từ bộ sinh đề đã kiểm chứng), Daily/Weekly, Community Hub, công khai/riêng tư/"chỉ người được mời", cộng tác viên xây theo vùng, thích/đánh giá/báo cáo/chặn, ảnh chụp màn hình.
Không có / hạn chế: **không** đồng bộ thời gian thực nhiều người (chỉ tải lại để thấy thay đổi); NPC đứng yên (hội thoại theo kịch bản, không AI); "Hall of Fame"/sự kiện (cấp 5–6) mới có cờ mở khóa, chưa có màn hình riêng; khối chưa có kết cấu (màu phẳng + đổ bóng mặt); chưa có âm thanh.

## Kiểm thử đã chạy (trong môi trường này)
Node: `node tests/eco-core.js` (62), `node tests/eco-rules-sync.js` (82). Chromium + Firestore giả có "rules-oracle" tối thiểu: `tests/eco_ui_test.py` (20), `tests/eco_mc_test.py` (10), `tests/world_test.py` (26), `tests/world_visit_test.py` (10), `tests/ui_smoke.py` (10). Chạy bằng `python3 tests/<file>` (cần Chrome + playwright; đường dẫn trong file).
**Chưa kiểm thử:** luật Firestore trên emulator thật (không có emulator/mạng); Firebase thật; deploy Vercel; Safari/iOS; thiết bị cảm ứng thật; nhiều người dùng đồng thời; hiệu năng máy yếu (đo được ~32 fps với SwiftShader phần mềm, 3,4k tam giác).
