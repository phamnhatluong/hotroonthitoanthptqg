# ALERT2-STATUS — tích hợp repository alert2.0

Ngày: 2026-10-18. **Trạng thái: CHƯA ĐỌC ĐƯỢC repository, nên CHƯA tích hợp gì.**

- `git clone https://github.com/phamnhatluong/alert2.0.git` -> `fatal: could not read Username` (cần xác thực: repo riêng tư hoặc không công khai).
- Kết nối GitHub của phiên: `link your GitHub account to let Claude access repositories` (tài khoản GitHub chưa liên kết).
- Đọc trang web công khai bằng công cụ fetch: lỗi.

Vì vậy chưa biết repo có nhận diện tư thế/phát hiện rời màn hình hay không, dùng model nào, license gì. MathTutor hiện có giám sát thi ở mức trình duyệt (Fullscreen API, ẩn tab, offline..., không camera) — xem CHANGELOG đợt 2.

## Cần từ bạn (chọn một)
1. Liên kết tài khoản GitHub với Claude rồi chạy lại; hoặc đặt repo công khai.
2. Hoặc gửi tối thiểu: README, file khai báo dependencies (requirements.txt / package.json), module chính (xử lý ảnh/pose), tên + kích thước model. Không cần `pose_project2.zip` đầy đủ.

## Nguyên tắc khi tích hợp (đã chốt, chưa thực hiện)
Module chạy tách khỏi luồng nộp bài; có đồng ý rõ ràng trước khi bật camera; không ghi hình; cảnh báo kỹ thuật không phải bằng chứng gian lận; giáo viên xem lại; không bắt buộc GPU.
