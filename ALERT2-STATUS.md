# ALERT2-STATUS — tích hợp repository alert2.0

Ngày: 2026-10-24. **Trạng thái: ĐÃ tích hợp thẳng vào website (không cần máy chủ Python).**

| Thành phần của alert2.0 | Đã làm gì | Ở đâu |
|---|---|---|
| Luật nhận diện (`pose_engine.analyze_person_pose`) | Port sang JS; kết quả giống hệt hàm Python trên 900 bộ landmark | `js/pose-proctor.js`, `tests/pose-proctor.js` |
| Model `pose_landmarker_lite.task` | Kèm theo, chạy CPU trên trình duyệt | `vendor/mediapipe/` |
| Giám sát trực tiếp bằng camera | Camera học sinh khi thi (tùy chọn, tự đồng ý, không ghi hình/không gửi ảnh) | `js/pose-proctor.js`, `js/v-ext.js` |
| Phân tích video tải lên (`video_analyzer.py`) | Port sang JS; báo cáo giống hệt `analyze_video` Python trên video tổng hợp | `js/video-analysis.js`, tab Quản trị → Phân tích video, `tests/video-analysis.js` |
| Công cụ riêng cho người dùng | Trang Công cụ → "Phát hiện gian lận" (camera trực tiếp + video quay sẵn), không ghi nhật ký thi | `js/v-cheat.js`, `tests/cheat-ui.js` |
| Lưu theo từng tài khoản | Firebase Auth + Storage (báo cáo), Cloudinary (ảnh); chưa có key thật | `README-CLOUD.md`, `cloud-config.js`, `js/cloud-account.js`, `js/v-cloud.js`, `api/cloud-delete.js` |
| Cloudinary mặc định trong `config.py` | Bỏ mặc định (chỉ còn trong `services/alert/`, đã tắt) | `services/alert/config.py` |
| Flask app gốc | Giữ lại để tham chiếu/đối chiếu test, không cần để chạy | `services/alert/` |

Không ghép (có chủ ý): chế độ "quay trực tiếp gửi khung hình lên máy chủ" và lưu ảnh minh chứng trên máy chủ — trái với nguyên tắc không ghi hình/không gửi ảnh của MathTutor.
Chưa làm / chưa kiểm thử: xem TEST-REPORT.md mục 7.
