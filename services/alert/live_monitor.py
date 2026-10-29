"""
live_monitor.py
----------------
Chế độ giám sát TRỰC TIẾP qua camera: chạy AI trên 1 thread nền liên tục,
vẽ khung xương + cảnh báo lên từng frame, rồi phát thành luồng MJPEG để
trình duyệt hiển thị qua thẻ <img>.

Đóng gói toàn bộ trạng thái (model, camera, detections mới nhất...) vào
1 class LiveMonitor thay vì dùng biến global rải rác như bản app.py gốc,
để app.py chỉ cần tạo 1 instance và gọi các phương thức của nó.
"""

import threading
import time

import cv2

import config
from alert_manager import AlertManager
from camera_stream import CameraStream
import pose_engine


class LiveMonitor:

  def __init__(self, camera_src=0):
    self.landmarker = pose_engine.create_landmarker()
    self.camera_stream = CameraStream(camera_src)
    self.alert_manager = AlertManager(
        capture_dir=config.CAPTURE_DIR,
        cooldown_seconds=config.ALERT_COOLDOWN_SECONDS,
    )

    self.latest_detections = []
    self.detections_lock = threading.Lock()
    self.inference_fps = 0.0
    self._last_timestamp_ms = 0

    if self.landmarker is not None:
      threading.Thread(target=self._pose_worker, daemon=True).start()
    else:
      print('Không thể khởi tạo model - chế độ giám sát trực tiếp bị tắt.')

  # --------------------------------------------------------------------
  # ĐIỀU KHIỂN NGUỒN CAMERA
  # --------------------------------------------------------------------
  def set_camera_source(self, source):
    self.camera_stream.set_source(source)

  # --------------------------------------------------------------------
  # WORKER CHẠY AI NGẦM (tách khỏi tốc độ phát luồng hình)
  # --------------------------------------------------------------------
  def _pose_worker(self):
    while True:
      frame = self.camera_stream.read()
      if frame is None:
        time.sleep(0.01)
        continue

      t0 = time.time()
      timestamp_ms = int(t0 * 1000)
      if timestamp_ms <= self._last_timestamp_ms:
        timestamp_ms = self._last_timestamp_ms + 1
      self._last_timestamp_ms = timestamp_ms

      try:
        people = pose_engine.run_inference(self.landmarker, frame, timestamp_ms)
        with self.detections_lock:
          self.latest_detections[:] = people
      except Exception as e:
        print(f'Lỗi pose worker: {e}')
        time.sleep(0.2)
        continue

      dt = time.time() - t0
      self.inference_fps = 1.0 / dt if dt > 0 else 0.0

  # --------------------------------------------------------------------
  # SINH LUỒNG MJPEG CHO TRÌNH DUYỆT
  # --------------------------------------------------------------------
  def generate_frames(self):
    frame_interval = 1.0 / config.STREAM_MAX_FPS
    while True:
      t0 = time.time()
      frame = self.camera_stream.read()
      if frame is None:
        time.sleep(0.01)
        continue

      with self.detections_lock:
        people = list(self.latest_detections)

      for idx, person in enumerate(people):
        analysis = pose_engine.analyze_person_pose(person)
        reasons = analysis.get('reasons', [])
        color = pose_engine.get_person_color(idx)
        if reasons:
          color = (0, 0, 255)
        pose_engine.draw_pose(frame, person['kpts'], color)
        x1, y1, x2, y2 = person['bbox']
        cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)

        if reasons:
          key = (int((x1 + x2) / 2), int((y1 + y2) / 2), idx)
          now = time.time()
          if self.alert_manager.should_alert(key, now):
            self.alert_manager.save_alert_capture(frame, person, reasons, idx)
            cv2.putText(
                frame,
                'CẢNH BÁO: ' + ', '.join(reasons),
                (max(10, x1), max(20, y1 - 10)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.7,
                (0, 0, 255),
                2,
            )

      ret, buffer = cv2.imencode(
          '.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, config.JPEG_QUALITY]
      )
      if not ret:
        continue

      yield (
          b'--frame\r\n'
          b'Content-Type: image/jpeg\r\n\r\n' + buffer.tobytes() + b'\r\n'
      )
      elapsed = time.time() - t0
      if elapsed < frame_interval:
        time.sleep(frame_interval - elapsed)
