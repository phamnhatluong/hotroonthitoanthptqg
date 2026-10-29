"""
video_analyzer.py
------------------
CHỨC NĂNG MỚI: phân tích một file VIDEO đã quay sẵn (được người dùng tải lên)
để tìm các khoảnh khắc có dấu hiệu gian lận (liếc bài, cúi đầu...), thay vì
chỉ giám sát camera trực tiếp như trước.

Cách hoạt động:
  1. Mở video bằng OpenCV, lấy FPS gốc & tổng số khung hình.
  2. Vì không cần xử lý real-time, ta CHỦ ĐỘNG bỏ bớt khung hình (sampling)
     xuống còn ~VIDEO_ANALYSIS_MAX_FPS khung/giây để phân tích nhanh hơn
     nhiều lần so với xử lý toàn bộ video, mà vẫn đủ dày để không bỏ sót
     hành vi (hành vi gian lận thường kéo dài ít nhất vài trăm ms).
  3. Với mỗi khung được chọn, chạy lại đúng bộ não AI trong pose_engine.py
     (giống hệt logic dùng cho camera trực tiếp) để đảm bảo tiêu chí phát
     hiện nhất quán giữa 2 chế độ.
  4. Khi phát hiện hành vi nghi vấn, dùng AlertManager để chống báo trùng
     liên tục (cooldown theo THỜI GIAN TRONG VIDEO, không phải thời gian xử lý
     thực tế) và lưu ảnh minh chứng.
  5. Trả về 1 báo cáo tổng hợp (JSON-serializable): danh sách các mốc thời
     gian nghi vấn, ảnh minh chứng, thống kê theo loại hành vi, điểm rủi ro.
"""

import os
import uuid

import cv2

import config
from alert_manager import AlertManager
import pose_engine


def allowed_video_file(filename):
  ext = os.path.splitext(filename)[1].lower()
  return ext in config.ALLOWED_VIDEO_EXTENSIONS


def new_video_id():
  return uuid.uuid4().hex[:12]


def format_timecode(seconds):
  seconds = max(0, int(seconds))
  m, s = divmod(seconds, 60)
  h, m = divmod(m, 60)
  if h:
    return f'{h:02d}:{m:02d}:{s:02d}'
  return f'{m:02d}:{s:02d}'


def analyze_video(video_path, video_id=None):
  """Phân tích toàn bộ file video, trả về dict báo cáo.

  Raises:
    RuntimeError: nếu không tải được model AI.
    ValueError: nếu không mở được file video.
  """
  video_id = video_id or new_video_id()

  landmarker = pose_engine.create_landmarker()
  if landmarker is None:
    raise RuntimeError('Không thể khởi tạo model AI để phân tích video.')

  cap = cv2.VideoCapture(video_path)
  if not cap.isOpened():
    landmarker.close()
    raise ValueError('Không thể mở file video. File có thể bị hỏng hoặc sai định dạng.')

  try:
    native_fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    if native_fps <= 0:
      native_fps = 25.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    duration_sec = total_frames / native_fps if total_frames > 0 else 0.0

    # Bước nhảy khung hình để giới hạn tốc độ phân tích ở VIDEO_ANALYSIS_MAX_FPS
    step = max(1, round(native_fps / config.VIDEO_ANALYSIS_MAX_FPS))

    snapshot_dir = os.path.join(config.VIDEO_REPORT_DIR, video_id)
    alert_manager = AlertManager(
        capture_dir=snapshot_dir,
        cooldown_seconds=config.VIDEO_ALERT_COOLDOWN_SECONDS,
        upload_to_cloud=False,  # video offline -> không cần đẩy lên Cloudinary
    )

    events = []
    reason_counts = {}
    frame_idx = 0
    analyzed_frames = 0
    snapshots_saved = 0

    while True:
      ok = cap.grab()
      if not ok:
        break

      if frame_idx % step == 0:
        ok2, frame = cap.retrieve()
        if ok2:
          time_sec = frame_idx / native_fps
          timestamp_ms = int(time_sec * 1000)
          analyzed_frames += 1

          try:
            people = pose_engine.run_inference(landmarker, frame, timestamp_ms)
          except Exception as e:
            print(f'Lỗi phân tích khung hình #{frame_idx}: {e}')
            people = []

          for person_idx, person in enumerate(people):
            analysis = pose_engine.analyze_person_pose(person)
            reasons = analysis.get('reasons', [])
            if not reasons:
              continue

            # key theo thứ tự người được phát hiện trong khung hình: đủ tốt
            # cho bối cảnh 1 camera cố định (phòng thi/bàn làm việc)
            if not alert_manager.should_alert(person_idx, time_sec):
              continue

            for r in reasons:
              reason_counts[r] = reason_counts.get(r, 0) + 1

            snapshot_name = None
            if snapshots_saved < config.MAX_SNAPSHOTS_PER_VIDEO:
              saved_path = alert_manager.save_alert_capture(
                  frame, person, reasons, person_idx, prefix='video'
              )
              if saved_path:
                snapshot_name = os.path.basename(saved_path)
                snapshots_saved += 1

            events.append({
                'time_sec': round(time_sec, 2),
                'timecode': format_timecode(time_sec),
                'frame_index': frame_idx,
                'person_index': person_idx,
                'reasons': reasons,
                'snapshot': snapshot_name,
            })

      frame_idx += 1

    total_alerts = len(events)
    minutes = duration_sec / 60.0 if duration_sec > 0 else 0.0
    alerts_per_minute = round(total_alerts / minutes, 2) if minutes > 0 else 0.0

    return {
        'video_id': video_id,
        'duration_sec': round(duration_sec, 2),
        'duration_timecode': format_timecode(duration_sec),
        'fps': round(native_fps, 2),
        'analyzed_frames': analyzed_frames,
        'total_frames': total_frames,
        'total_alerts': total_alerts,
        'alerts_per_minute': alerts_per_minute,
        'reason_counts': reason_counts,
        'events': events,
        'snapshot_folder': video_id,
    }
  finally:
    cap.release()
    landmarker.close()
