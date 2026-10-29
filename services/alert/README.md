# Hệ thống Giám sát Tư thế & Phân tích Gian lận

## Cách chạy (phát triển cục bộ)
```bash
pip install -r requirements.txt
python app.py
```
`app.py` là **điểm khởi chạy duy nhất**. Toàn bộ các file `.py` khác chỉ là
module được `app.py` import vào — không có file nào khác cần chạy trực tiếp.
Trình duyệt sẽ tự mở tại `http://127.0.0.1:5000`.

## Giao diện 2 chế độ (dạng tab, chuyển đổi trong 1 click)

| Tab | Camera nằm ở đâu |
|---|---|
| 🎥 **Quay trực tiếp** | Trình duyệt người dùng (`getUserMedia`) — hoạt động cả khi đã deploy web |
| 📁 **Phân tích video** | Không cần camera, chỉ cần file video tải lên |

Bấm nút tương ứng trên thanh tab để chuyển qua lại — mỗi tab hoạt động độc
lập, không làm mất trạng thái của tab kia. Rời khỏi tab "Quay trực tiếp" sẽ
tự động tắt camera trình duyệt (đèn camera tắt theo) để không lãng phí tài nguyên.

> Bản trước có thêm tab "Camera máy chủ" (server tự mở webcam bằng `cv2`/`pyautogui`
> ngay trên máy chạy `app.py`). Tab đó đã được **bỏ hẳn** vì trùng chức năng với
> "Quay trực tiếp" và không thể hoạt động khi deploy lên server cloud thật (server
> không có webcam của bạn). Toàn bộ giám sát trực tiếp giờ đi qua camera trình duyệt.

## Deploy web bằng GitHub

1. Đẩy code lên 1 repo GitHub (file `.gitignore` đã loại sẵn `.venv/`,
   `__pycache__/`, `.env`, và dữ liệu sinh ra lúc chạy trong `captures/`/`uploads/`).
2. Vào nền tảng deploy (Render, Railway, Fly.io...), chọn **"kết nối repo GitHub"**,
   trỏ vào repo này. Dự án đã có sẵn:
   - `Dockerfile` — hầu hết nền tảng tự nhận diện và build bằng Docker.
   - `Procfile` — cho nền tảng chạy kiểu buildpack (không qua Docker), lệnh chạy:
     `gunicorn app:app --bind 0.0.0.0:$PORT --workers 2 --threads 4 --timeout 120`.
   - `render.yaml` — nếu deploy trên **Render**: chọn "New → Blueprint" và trỏ vào
     repo, Render sẽ tự đọc file này và cấu hình sẵn, không cần điền tay.
3. Mỗi lần bạn `git push`, nền tảng deploy sẽ tự build & deploy lại bản mới
   (CI/CD tự động — đặc điểm chính của việc deploy qua GitHub).

### Biến môi trường khi deploy
Xem đầy đủ trong `.env.example`. Quan trọng nhất:
- `PORT` — hầu hết nền tảng tự cấp, không cần chỉnh tay.
- `OPEN_BROWSER=false` — server không có màn hình để tự mở trình duyệt
  (mặc định tự `false` khi hệ thống thấy biến `PORT` do nền tảng cấp).
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_UPLOAD_PRESET` — tuỳ chọn, để trống nếu không dùng.

### Lưu ý khi chạy nhiều người dùng cùng lúc
- Chế độ "Quay trực tiếp" (`browser_live.py`) hỗ trợ đa người dùng: mỗi trình
  duyệt là 1 phiên (`session_id`) riêng với model AI + trạng thái cảnh báo độc
  lập, tối đa `BROWSER_LIVE_MAX_SESSIONS` phiên cùng lúc (cấu hình trong
  `config.py`), phiên rảnh quá `BROWSER_LIVE_SESSION_TTL_SECONDS` giây sẽ tự dọn dẹp.
- Mỗi phiên giữ 1 model MediaPipe riêng trong RAM — nếu deploy cho lớp học
  đông, cân nhắc tăng RAM server hoặc giảm `BROWSER_LIVE_MAX_SESSIONS`.
- Ảnh minh chứng (từ cả giám sát trực tiếp lẫn phân tích video) lưu vào ổ đĩa
  cục bộ của server (`captures/`) — trên nền tảng có ổ đĩa tạm thời (ephemeral,
  vd Render free tier) ảnh sẽ mất khi server khởi động lại; muốn lưu bền vững,
  gắn thêm volume hoặc bật Cloudinary.

## Kiến trúc module

| File | Vai trò |
|---|---|
| `app.py` | Điểm khởi chạy. Tạo Flask app, khai báo route, chạy server. Không chứa logic AI/video chi tiết. |
| `config.py` | Toàn bộ hằng số/cấu hình (đường dẫn, ngưỡng, thông số model, biến môi trường deploy...) nằm ở một chỗ duy nhất. |
| `pose_engine.py` | "Bộ não" AI dùng chung: tải model MediaPipe, chạy nhận diện khung xương trên 1 frame, và luật suy đoán hành vi gian lận (`analyze_person_pose`). Cả 2 chế độ đều gọi vào đây, đảm bảo tiêu chí phát hiện thống nhất. |
| `cloud_storage.py` | Upload ảnh cảnh báo lên Cloudinary (tuỳ chọn, tự bỏ qua nếu chưa cấu hình). |
| `alert_manager.py` | `AlertManager`: chống báo cảnh báo trùng liên tục (cooldown) + lưu ảnh minh chứng. Dùng chung cho cả 2 chế độ giám sát. |
| `browser_live.py` | Chế độ giám sát trực tiếp qua camera trình duyệt — hoạt động được khi deploy web. Quản lý phiên đa người dùng. |
| `video_analyzer.py` | Phân tích 1 file video tải lên để tìm các khoảnh khắc nghi vấn gian lận, trả về báo cáo (thời điểm, ảnh minh chứng, thống kê). |
| `templates/index.html` | Giao diện dạng tab: Quay trực tiếp / Phân tích video. |
| `Dockerfile`, `.dockerignore` | Đóng gói app thành Docker image để deploy. |
| `Procfile` | Lệnh chạy production cho các nền tảng buildpack (Heroku, Render...). |
| `render.yaml` | Blueprint để Render tự cấu hình khi kết nối repo GitHub. |
| `.env.example` | Mẫu biến môi trường - copy thành `.env` khi chạy cục bộ. |
| `.gitignore` | Loại trừ file không nên đưa lên GitHub (venv, cache, `.env`, dữ liệu runtime). |

Sơ đồ phụ thuộc (module nào import module nào):

```
app.py
 ├── browser_live.py (chế độ giám sát trực tiếp - camera trình duyệt)
 │      ├── alert_manager.py ── cloud_storage.py
 │      └── pose_engine.py
 └── video_analyzer.py
        ├── alert_manager.py ── cloud_storage.py
        └── pose_engine.py
config.py  (được mọi module khác import)
```

## Chức năng: Phân tích video tải lên

Trên tab **"📁 Phân tích video"**, chọn 1 file video (`.mp4`, `.avi`, `.mov`,
`.mkv`, `.webm`) rồi bấm **"Phân tích Video"**. Hệ thống sẽ:

1. Chạy lại đúng model AI và đúng luật phát hiện gian lận (liếc bài, cúi đầu,
   quay ra sau) như khi giám sát trực tiếp, nhưng xử lý *offline* trên toàn bộ video.
2. Để xử lý nhanh, video được lấy mẫu tối đa `VIDEO_ANALYSIS_MAX_FPS`
   khung hình/giây (cấu hình trong `config.py`, mặc định 6 fps) thay vì xử lý
   từng khung hình gốc.
3. Trả về báo cáo gồm:
   - Thời lượng video, số khung hình đã phân tích.
   - Tổng số cảnh báo và số cảnh báo/phút (điểm rủi ro thô).
   - Thống kê theo từng loại hành vi.
   - Danh sách từng khoảnh khắc nghi vấn kèm mốc thời gian (mm:ss) và ảnh cắt
     cận cảnh minh chứng.
4. Video gốc sau khi phân tích xong sẽ được xoá để tiết kiệm dung lượng đĩa;
   chỉ giữ lại các ảnh minh chứng (thư mục `captures/video_reports/<video_id>/`).

### Tinh chỉnh
Có thể chỉnh các thông số sau trong `config.py` mà không cần sửa code logic:
- `VIDEO_ANALYSIS_MAX_FPS`: tăng để phân tích chính xác hơn (chậm hơn), giảm để
  phân tích nhanh hơn (có thể bỏ sót hành vi rất ngắn).
- `VIDEO_ALERT_COOLDOWN_SECONDS`: khoảng cách tối thiểu giữa 2 lần ghi nhận
  cảnh báo liên tiếp cho cùng 1 người trong video.
- `MAX_SNAPSHOTS_PER_VIDEO`: giới hạn số ảnh minh chứng lưu lại cho 1 video.

### Mở rộng thêm luật phát hiện
Muốn thêm tiêu chí gian lận mới, chỉ cần sửa **một chỗ duy nhất**: hàm
`analyze_person_pose()` trong `pose_engine.py`. Thay đổi sẽ tự động áp dụng
cho cả giám sát trực tiếp lẫn phân tích video tải lên. Hiện có 3 hành vi:
- `liếc sang nhìn bài`: quay đầu/liếc mắt sang một bên quá nhiều so với vai.
- `cúi xuống`: cúi đầu xuống thấp hơn nhiều so với vai.
- `quay ra sau`: vai vẫn thấy rõ nhưng không thấy mũi lẫn cả 2 tai → khuôn
  mặt không hướng về camera (quay lưng / quay hẳn đầu ra sau).

## Về việc lưu ảnh chụp cảnh báo

`alert_manager.py` tự tạo lại thư mục lưu ảnh mỗi lần chụp (phòng trường hợp
thư mục `captures/` bị xoá thủ công lúc app đang chạy), bọc thao tác lưu ảnh
trong `try/except` và in rõ lỗi ra console (`[AlertManager] Lỗi: ...`) hoặc
xác nhận thành công (`[AlertManager] Đã lưu ảnh...`) — nếu gặp sự cố, chạy
`python app.py` từ terminal (không double-click) để xem log cụ thể.
