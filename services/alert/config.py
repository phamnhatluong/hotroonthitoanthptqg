"""
config.py
---------
Toàn bộ hằng số / cấu hình của hệ thống nằm ở một chỗ duy nhất.
Các module khác chỉ import từ đây, không tự định nghĩa lại hằng số.
"""

import os

try:
  from dotenv import load_dotenv
  load_dotenv()  # đọc file .env (nếu có) khi chạy cục bộ - không lỗi nếu file không tồn tại
except ImportError:
  pass  # python-dotenv chưa cài -> vẫn chạy bình thường, chỉ là phải tự set biến môi trường

# ----------------------------------------------------------------------------
# ĐƯỜNG DẪN THƯ MỤC
# ----------------------------------------------------------------------------
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CAPTURE_DIR = os.path.join(BASE_DIR, 'captures')          # ảnh cảnh báo từ camera trực tiếp
UPLOAD_DIR = os.path.join(BASE_DIR, 'uploads')             # video người dùng tải lên
VIDEO_REPORT_DIR = os.path.join(BASE_DIR, 'captures', 'video_reports')  # ảnh cắt từ video

os.makedirs(CAPTURE_DIR, exist_ok=True)
os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(VIDEO_REPORT_DIR, exist_ok=True)

# ----------------------------------------------------------------------------
# STREAM / HIỂN THỊ TRỰC TIẾP
# ----------------------------------------------------------------------------
JPEG_QUALITY = 70
STREAM_MAX_FPS = 30
MAX_PEOPLE = 8
ALERT_COOLDOWN_SECONDS = 8.0

# ----------------------------------------------------------------------------
# CLOUDINARY (tuỳ chọn - MẶC ĐỊNH TẮT; chỉ bật khi tự đặt biến môi trường.
# Bản gốc alert2.0 có sẵn cloud_name/preset mặc định trong mã: đã bỏ khi ghép vào
# MathTutor để ảnh minh chứng của học sinh không tự đẩy lên tài khoản bên ngoài.)
# ----------------------------------------------------------------------------
CLOUDINARY_CLOUD_NAME = os.getenv('CLOUDINARY_CLOUD_NAME', '')
CLOUDINARY_UPLOAD_PRESET = os.getenv('CLOUDINARY_UPLOAD_PRESET', '')

# ----------------------------------------------------------------------------
# MODEL MEDIAPIPE POSE LANDMARKER
# ----------------------------------------------------------------------------
MODEL_PATH = os.path.join(BASE_DIR, 'weights', 'pose_landmarker_lite.task')
MODEL_URL = (
    'https://storage.googleapis.com/mediapipe-models/pose_landmarker/'
    'pose_landmarker_lite/float16/latest/pose_landmarker_lite.task'
)
MIN_VALID_SIZE = 4_000_000  # dùng để kiểm tra file model tải về có hợp lệ không

NUM_KPTS = 33
KPT_CONF_THRESH = 0.4

# ----------------------------------------------------------------------------
# PHÂN TÍCH VIDEO TẢI LÊN (chức năng mới)
# ----------------------------------------------------------------------------
ALLOWED_VIDEO_EXTENSIONS = {'.mp4', '.avi', '.mov', '.mkv', '.webm'}
MAX_UPLOAD_SIZE_MB = 300

# Để phân tích nhanh, không cần xử lý từng khung hình của video gốc.
# Giới hạn số khung hình/giây được đưa vào model khi phân tích video.
VIDEO_ANALYSIS_MAX_FPS = 6

# Khoảng cách tối thiểu (giây) giữa 2 lần ghi nhận cảnh báo cho CÙNG một người
# trong lúc phân tích video ngoại tuyến (offline), để tránh báo trùng liên tục.
VIDEO_ALERT_COOLDOWN_SECONDS = 3.0

# Số ảnh minh chứng tối đa lưu lại cho mỗi lần phân tích video
# (tránh video dài gây ra hàng nghìn ảnh).
MAX_SNAPSHOTS_PER_VIDEO = 60

# ----------------------------------------------------------------------------
# GIÁM SÁT TRỰC TIẾP QUA CAMERA TRÌNH DUYỆT (browser webcam)
# ----------------------------------------------------------------------------
# Đây là chế độ "trực tiếp" hoạt động được cả khi deploy lên máy chủ cloud,
# vì camera nằm ở trình duyệt người dùng, không phải ở server. Mỗi trình
# duyệt kết nối là 1 "phiên" (session) với model + trạng thái cảnh báo riêng.
BROWSER_LIVE_SESSION_TTL_SECONDS = 120  # phiên không hoạt động quá lâu sẽ tự dọn dẹp
BROWSER_LIVE_MAX_SESSIONS = 20          # giới hạn số phiên đồng thời (bảo vệ tài nguyên server)

# ----------------------------------------------------------------------------
# CẤU HÌNH TRIỂN KHAI (DEPLOY) - đọc từ biến môi trường để dễ deploy web
# ----------------------------------------------------------------------------
# Các nền tảng deploy phổ biến (Render, Railway, Heroku, Fly.io...) tự cấp
# biến môi trường PORT - dùng biến này để suy đoán "đang chạy trên cloud".
IS_CLOUD = bool(os.getenv('PORT'))

HOST = os.getenv('HOST', '0.0.0.0')
PORT = int(os.getenv('PORT', '5000'))
DEBUG = os.getenv('DEBUG', 'false').strip().lower() in ('1', 'true', 'yes')

# Tự mở trình duyệt khi chạy `python app.py` - chỉ hữu ích khi chạy trên máy
# cá nhân, KHÔNG nên bật khi chạy trên server (không có màn hình để mở).
OPEN_BROWSER = os.getenv('OPEN_BROWSER', 'false' if IS_CLOUD else 'true').strip().lower() in (
    '1', 'true', 'yes',
)
