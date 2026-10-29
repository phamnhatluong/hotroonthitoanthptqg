"""
browser_live.py
-----------------
CHỨC NĂNG MỚI: chế độ giám sát trực tiếp mà camera nằm ở TRÌNH DUYỆT (client),
không phải ở máy chủ. Đây là cách để tính năng "quay trực tiếp" hoạt động
được khi đã deploy web lên server cloud thật sự - server không có webcam hay
màn hình của người dùng, chỉ trình duyệt của họ mới có.

Cách hoạt động:
  1. Trình duyệt dùng getUserMedia() để lấy hình từ webcam, định kỳ chụp lại
     1 khung hình từ thẻ <video>, gửi lên server dưới dạng ảnh JPEG (base64)
     qua route POST /live/frame (định nghĩa trong app.py).
  2. Server chạy đúng bộ não AI trong pose_engine.py trên khung hình đó
     (giống hệt logic dùng ở camera server / phân tích video), vẽ khung
     xương + cảnh báo lên ảnh, rồi trả ảnh đã vẽ (base64) và danh sách cảnh
     báo về lại cho trình duyệt hiển thị.
  3. Mỗi trình duyệt kết nối là 1 "phiên" (session) độc lập, có model AI +
     AlertManager riêng - BẮT BUỘC phải tách riêng vì running_mode=VIDEO của
     MediaPipe yêu cầu timestamp tăng dần liên tục cho MỖI luồng, và nhiều
     người dùng có thể giám sát cùng lúc.
  4. Phiên không hoạt động quá BROWSER_LIVE_SESSION_TTL_SECONDS sẽ tự được
     dọn dẹp (đóng model, giải phóng bộ nhớ) để tránh rò rỉ tài nguyên khi
     có nhiều người dùng ra vào liên tục.
"""

import base64
import threading
import time
import uuid

import cv2
import numpy as np

import config
from alert_manager import AlertManager
import pose_engine

_sessions = {}
_sessions_lock = threading.Lock()


class _Session:

  def __init__(self):
    self.landmarker = pose_engine.create_landmarker()
    self.alert_manager = AlertManager(
        capture_dir=config.CAPTURE_DIR,
        cooldown_seconds=config.ALERT_COOLDOWN_SECONDS,
    )
    self.last_timestamp_ms = 0
    self.last_used = time.time()

  def close(self):
    if self.landmarker is not None:
      try:
        self.landmarker.close()
      except Exception:
        pass


def _cleanup_idle_sessions():
  now = time.time()
  with _sessions_lock:
    stale_ids = [
        sid
        for sid, sess in _sessions.items()
        if now - sess.last_used > config.BROWSER_LIVE_SESSION_TTL_SECONDS
    ]
    stale_sessions = [_sessions.pop(sid) for sid in stale_ids]
  for sess in stale_sessions:
    sess.close()


def start_session():
  """Tạo 1 phiên giám sát trực tiếp mới. Trả về (session_id, error)."""
  _cleanup_idle_sessions()

  with _sessions_lock:
    if len(_sessions) >= config.BROWSER_LIVE_MAX_SESSIONS:
      return None, 'Server đang có quá nhiều phiên giám sát cùng lúc, vui lòng thử lại sau ít phút.'

  session = _Session()
  if session.landmarker is None:
    return None, 'Không thể khởi tạo model AI trên server.'

  session_id = uuid.uuid4().hex
  with _sessions_lock:
    _sessions[session_id] = session
  return session_id, None


def stop_session(session_id):
  with _sessions_lock:
    session = _sessions.pop(session_id, None)
  if session:
    session.close()


def process_frame(session_id, image_data_url):
  """Nhận 1 khung hình (data URL base64) từ trình duyệt, chạy AI, trả về
  {'image': <data URL đã vẽ khung xương>, 'alerts': [...], 'people_count': N}.
  Trả về (None, thông_báo_lỗi) nếu có lỗi."""
  with _sessions_lock:
    session = _sessions.get(session_id)
  if session is None:
    return None, 'Phiên giám sát không tồn tại hoặc đã hết hạn. Vui lòng bắt đầu lại.'

  try:
    raw_b64 = image_data_url.split(',', 1)[-1]  # bỏ tiền tố "data:image/jpeg;base64,"
    img_bytes = base64.b64decode(raw_b64)
    arr = np.frombuffer(img_bytes, dtype=np.uint8)
    frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if frame is None:
      return None, 'Không giải mã được ảnh gửi lên từ trình duyệt.'
  except Exception as e:
    return None, f'Lỗi giải mã ảnh: {e}'

  now_ms = int(time.time() * 1000)
  if now_ms <= session.last_timestamp_ms:
    now_ms = session.last_timestamp_ms + 1
  session.last_timestamp_ms = now_ms
  session.last_used = time.time()

  try:
    people = pose_engine.run_inference(session.landmarker, frame, now_ms)
  except Exception as e:
    return None, f'Lỗi phân tích khung hình: {e}'

  alerts = []
  for idx, person in enumerate(people):
    analysis = pose_engine.analyze_person_pose(person)
    reasons = analysis.get('reasons', [])
    color = (0, 0, 255) if reasons else pose_engine.get_person_color(idx)
    pose_engine.draw_pose(frame, person['kpts'], color)
    x1, y1, x2, y2 = person['bbox']
    cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)

    if reasons:
      key = (int((x1 + x2) / 2), int((y1 + y2) / 2), idx)
      if session.alert_manager.should_alert(key, time.time()):
        session.alert_manager.save_alert_capture(
            frame, person, reasons, idx, prefix='browser_live'
        )
        alerts.append({'person_index': idx, 'reasons': reasons})
      cv2.putText(
          frame,
          'CẢNH BÁO: ' + ', '.join(reasons),
          (max(10, x1), max(20, y1 - 10)),
          cv2.FONT_HERSHEY_SIMPLEX,
          0.6,
          (0, 0, 255),
          2,
      )

  ok, buffer = cv2.imencode(
      '.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, config.JPEG_QUALITY]
  )
  if not ok:
    return None, 'Lỗi mã hoá ảnh kết quả.'

  annotated_data_url = 'data:image/jpeg;base64,' + base64.b64encode(
      buffer.tobytes()
  ).decode('ascii')

  return {
      'image': annotated_data_url,
      'alerts': alerts,
      'people_count': len(people),
  }, None
