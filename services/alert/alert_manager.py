"""
alert_manager.py
-----------------
Quản lý việc "một hành vi nghi vấn -> có nên ghi nhận cảnh báo mới hay không
(cooldown), lưu ảnh minh chứng ra đâu, và upload lên Cloudinary".

Dùng chung 1 class cho cả 2 chế độ:
  - Giám sát trực tiếp (browser_live.py): mỗi người trong khung hình có 1 "key"
    dựa trên vị trí, cooldown tính theo thời gian thực (wall-clock).
  - Phân tích video tải lên (video_analyzer.py): cooldown tính theo thời gian
    trong video (timestamp video), để không phụ thuộc tốc độ xử lý thực tế.
"""

import os
import time
import traceback
from datetime import datetime

import cv2

from cloud_storage import upload_to_cloudinary
from pose_engine import slugify_reasons


class AlertManager:

  def __init__(self, capture_dir, cooldown_seconds, upload_to_cloud=True):
    self.capture_dir = capture_dir
    self.cooldown_seconds = cooldown_seconds
    self.upload_to_cloud = upload_to_cloud
    self.last_alert_times = {}
    os.makedirs(self.capture_dir, exist_ok=True)

  def should_alert(self, key, now):
    """Kiểm tra xem đã đủ thời gian cooldown kể từ lần cảnh báo trước cho
    cùng 1 'key' (thường là vị trí + chỉ số người) hay chưa."""
    last_seen = self.last_alert_times.get(key, -1e9)
    if now - last_seen >= self.cooldown_seconds:
      self.last_alert_times[key] = now
      return True
    return False

  def save_alert_capture(self, frame, person, reasons, person_idx, prefix='alert'):
    """Cắt vùng ảnh quanh người vi phạm, lưu ra file, upload lên Cloudinary
    (nếu bật). Trả về đường dẫn file đã lưu, hoặc None nếu lỗi.

    Hàm này CHỦ ĐỘNG không để bất kỳ lỗi nào làm crash tiến trình chính
    (stream camera / phân tích video): mọi lỗi đều được bắt và in ra console
    kèm chi tiết, thay vì thất bại trong im lặng như trước đây (đây chính là
    nguyên nhân khiến trước đó không thấy ảnh chụp mà cũng không rõ vì sao).
    """
    try:
      # Luôn đảm bảo thư mục tồn tại ngay trước khi ghi - phòng trường hợp
      # thư mục bị xoá thủ công trong lúc ứng dụng đang chạy.
      os.makedirs(self.capture_dir, exist_ok=True)

      x1, y1, x2, y2 = person['bbox']
      pad_x = max(40, int((x2 - x1) * 0.6))
      pad_y = max(50, int((y2 - y1) * 0.9))
      crop_x1 = max(0, x1 - pad_x)
      crop_y1 = max(0, y1 - pad_y)
      crop_x2 = min(frame.shape[1], x2 + pad_x)
      crop_y2 = min(frame.shape[0], y2 + pad_y)
      crop = frame[crop_y1:crop_y2, crop_x1:crop_x2]

      if crop.size == 0:
        crop = frame

      # Dùng mã an toàn (không dấu, không khoảng trắng) cho tên file thay vì
      # nhúng thẳng nhãn tiếng Việt - tránh lỗi đường dẫn trên một số hệ
      # điều hành / cấu hình bảng mã Windows.
      now_str = datetime.now().strftime('%Y%m%d_%H%M%S%f')
      reason_slug = slugify_reasons(reasons[:2])
      file_name = f'{prefix}_{person_idx}_{now_str}_{reason_slug}.jpg'
      file_path = os.path.join(self.capture_dir, file_name)

      ok = cv2.imwrite(file_path, crop)
      if not ok:
        print(f'[AlertManager] Lỗi: cv2.imwrite trả về False cho "{file_path}"')
        return None

      if self.upload_to_cloud:
        upload_to_cloudinary(
            file_path, public_id=f'{prefix}_{person_idx}_{int(time.time())}'
        )
      print(f'[AlertManager] Đã lưu ảnh cảnh báo: {file_path}')
      return file_path
    except Exception:
      print('[AlertManager] Lỗi khi lưu ảnh cảnh báo:')
      traceback.print_exc()
      return None
