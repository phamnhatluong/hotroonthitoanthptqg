# Dockerfile để deploy ứng dụng dưới dạng web service.
# Build & chạy cục bộ để thử:
#   docker build -t pose-monitor .
#   docker run -p 8080:8080 pose-monitor
# rồi mở http://localhost:8080

FROM python:3.11-slim

# Thư viện hệ thống mà OpenCV/MediaPipe cần để giải mã ảnh/video
# (không cần gói GUI vì dự án dùng opencv-python-headless).
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Trên server không có webcam của bạn -> không tự mở trình duyệt (không có
# màn hình để mở). Chế độ "Quay trực tiếp" (camera trình duyệt) vẫn hoạt
# động bình thường vì camera nằm ở phía người dùng, không phải ở server.
ENV OPEN_BROWSER=false
ENV PORT=8080

EXPOSE 8080

CMD ["gunicorn", "app:app", "--bind", "0.0.0.0:8080", "--workers", "2", "--threads", "4", "--timeout", "120"]
