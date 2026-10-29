"""
pose_engine.py
--------------
"Bộ não" AI của hệ thống: tải model MediaPipe Pose Landmarker, chạy nhận diện
khung xương trên từng khung hình, và suy luận xem một người có đang có
hành vi nghi vấn gian lận hay không (liếc bài, cúi đầu...).

Module này KHÔNG biết gì về Flask, camera hay video - nó chỉ nhận vào
frame (ảnh) và trả ra kết quả. Nhờ vậy cả luồng giám sát trực tiếp qua trình duyệt (browser_live.py)
lẫn luồng phân tích video tải lên (video_analyzer.py) đều dùng chung logic này,
tránh lặp code và đảm bảo tiêu chí "gian lận" nhất quán ở mọi nơi.
"""

import os
import urllib.request

import cv2
import mediapipe as mp
from mediapipe.tasks.python import vision
from mediapipe.tasks.python.core import base_options as base_options_module
from mediapipe.tasks.python.vision import pose_landmarker as pose_landmarker_module
import numpy as np

import config

POSE_CONNECTIONS = [
    (c.start, c.end)
    for c in pose_landmarker_module.PoseLandmarksConnections.POSE_LANDMARKS
]


# ----------------------------------------------------------------------------
# TẢI & KHỞI TẠO MODEL
# ----------------------------------------------------------------------------
def ensure_weights():
  """Đảm bảo file model .task tồn tại trên máy, tự tải về nếu thiếu."""
  os.makedirs(os.path.dirname(config.MODEL_PATH), exist_ok=True)
  if (
      os.path.exists(config.MODEL_PATH)
      and os.path.getsize(config.MODEL_PATH) >= config.MIN_VALID_SIZE
  ):
    return True
  try:
    req = urllib.request.Request(
        config.MODEL_URL, headers={'User-Agent': 'Mozilla/5.0'}
    )
    with urllib.request.urlopen(req, timeout=30) as response, open(
        config.MODEL_PATH, 'wb'
    ) as out_file:
      while True:
        chunk = response.read(512 * 1024)
        if not chunk:
          break
        out_file.write(chunk)
    return True
  except Exception as e:
    print(f'Lỗi tải model: {e}')
    return False


def create_landmarker(running_mode=vision.RunningMode.VIDEO):
  """Tạo MỘT instance PoseLandmarker mới.

  Quan trọng: mỗi luồng xử lý độc lập (camera trực tiếp, hoặc mỗi lần phân
  tích 1 video tải lên) nên có landmarker RIÊNG, vì ở running_mode=VIDEO,
  mốc thời gian (timestamp_ms) đưa vào bắt buộc phải tăng dần liên tục theo
  từng luồng - dùng chung 1 instance giữa camera và video sẽ gây lỗi.
  """
  if not ensure_weights():
    return None
  try:
    base_options = base_options_module.BaseOptions(
        model_asset_path=config.MODEL_PATH
    )
    options = vision.PoseLandmarkerOptions(
        base_options=base_options,
        running_mode=running_mode,
        num_poses=config.MAX_PEOPLE,
        min_pose_detection_confidence=0.5,
        min_pose_presence_confidence=0.5,
        min_tracking_confidence=0.5,
    )
    return vision.PoseLandmarker.create_from_options(options)
  except Exception as e:
    print(f'Lỗi load model: {e}')
    return None


# ----------------------------------------------------------------------------
# TRUY XUẤT KEYPOINT
# ----------------------------------------------------------------------------
def get_kpt(kpts, idx):
  return kpts[idx * 3], kpts[idx * 3 + 1], kpts[idx * 3 + 2]


def get_landmark_xy(person, idx):
  x, y, c = get_kpt(person['kpts'], idx)
  if c <= config.KPT_CONF_THRESH:
    return None
  return x, y


# ----------------------------------------------------------------------------
# SUY LUẬN HÀNH VI GIAN LẬN TỪ TƯ THẾ
# ----------------------------------------------------------------------------

# Nhãn tiếng Việt hiển thị trên màn hình / báo cáo -> mã ngắn dùng an toàn
# trong tên file (không dấu, không khoảng trắng). Xem slugify_reasons() bên dưới.
REASON_SLUGS = {
    'liếc sang nhìn bài': 'glance',
    'cúi xuống': 'bow',
    'quay ra sau': 'turn_back',
}


def slugify_reasons(reasons):
  """Chuyển list nhãn tiếng Việt (vd: ['quay ra sau']) thành chuỗi an toàn để
  ghép vào tên file, vd: 'turn_back'. Nhãn lạ không có trong REASON_SLUGS sẽ
  được giữ lại nhưng bỏ dấu/khoảng trắng để tránh lỗi đường dẫn."""
  slugs = []
  for r in reasons:
    slug = REASON_SLUGS.get(r)
    if slug is None:
      slug = r.strip().lower().replace(' ', '_') or 'event'
    slugs.append(slug)
  return '_'.join(slugs) if slugs else 'event'


def analyze_person_pose(person):
  """Trả về {'reasons': [...], 'score': float} cho MỘT người trong MỘT khung hình.

  Đây là "luật" phát hiện gian lận hiện tại:
    - turn_back: quay lưng / quay hẳn đầu ra sau khỏi camera (không thấy mặt
                 nhưng vẫn thấy vai)
    - glance:    quay đầu / liếc mắt sang một bên quá nhiều so với vai
    - bow:       cúi đầu xuống thấp hơn nhiều so với vai (nhìn xuống bài / điện thoại)
  """
  nose = get_landmark_xy(person, 0)
  left_ear = get_landmark_xy(person, 8)
  right_ear = get_landmark_xy(person, 7)
  left_shoulder = get_landmark_xy(person, 11)
  right_shoulder = get_landmark_xy(person, 12)

  # Không thấy rõ cả 2 vai -> không đủ dữ liệu để suy luận bất cứ điều gì
  # (người ra khỏi khung hình, bị che khuất hoàn toàn, model chưa nhận diện được...).
  if not (left_shoulder and right_shoulder):
    return {'reasons': [], 'score': 0.0}

  body_w = max(1.0, person['bbox'][2] - person['bbox'][0])
  body_h = max(1.0, person['bbox'][3] - person['bbox'][1])
  shoulder_mid_x = (left_shoulder[0] + right_shoulder[0]) / 2.0
  shoulder_mid_y = (left_shoulder[1] + right_shoulder[1]) / 2.0

  reasons = []

  # QUAY RA SAU: vai vẫn thấy rõ nhưng KHÔNG thấy mũi lẫn cả 2 tai
  # => khuôn mặt hoàn toàn không hướng về camera (quay lưng, hoặc quay đầu
  #    ra sau quá mức bình thường) -> khác với "liếc" (vẫn còn thấy mặt).
  if nose is None and left_ear is None and right_ear is None:
    reasons.append('quay ra sau')
    return {'reasons': reasons, 'score': len(reasons)}

  # Từ đây khuôn mặt còn thấy được ít nhất một phần -> xét tiếp liếc / cúi.
  if nose and left_ear and right_ear:
    face_span = abs(left_ear[0] - right_ear[0])
    nose_offset = abs(nose[0] - shoulder_mid_x)
    glance = face_span > 0.12 * body_w and nose_offset > 0.12 * body_w
    if glance:
      reasons.append('liếc sang nhìn bài')

  if nose:
    bow = nose[1] > shoulder_mid_y + 0.10 * body_h
    if bow:
      reasons.append('cúi xuống')

  return {'reasons': reasons, 'score': len(reasons)}


# ----------------------------------------------------------------------------
# CHẠY MODEL TRÊN 1 FRAME
# ----------------------------------------------------------------------------
def run_inference(landmarker, frame, timestamp_ms):
  """Chạy PoseLandmarker trên 1 frame BGR (OpenCV), trả về list người
  dạng [{'bbox':(x1,y1,x2,y2), 'kpts': np.array, 'conf': float, 'bbox_h': float}, ...]
  """
  h, w = frame.shape[:2]
  rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
  mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
  result = landmarker.detect_for_video(mp_image, timestamp_ms)

  people = []
  for landmarks in result.pose_landmarks:
    kpts = np.zeros(config.NUM_KPTS * 3, dtype=np.float32)
    xs, ys = [], []
    for i, lm in enumerate(landmarks):
      x_px, y_px, vis = lm.x * w, lm.y * h, lm.visibility
      kpts[i * 3], kpts[i * 3 + 1], kpts[i * 3 + 2] = x_px, y_px, vis
      if vis > config.KPT_CONF_THRESH:
        xs.append(x_px)
        ys.append(y_px)

    if xs:
      x1, y1, x2, y2 = min(xs), min(ys), max(xs), max(ys)
    else:
      x1 = y1 = x2 = y2 = 0.0
    conf = (
        float(np.mean([lm.visibility for lm in landmarks]))
        if landmarks
        else 0.0
    )
    people.append({
        'bbox': (int(x1), int(y1), int(x2), int(y2)),
        'kpts': kpts,
        'conf': conf,
        'bbox_h': float(y2 - y1),
    })
  return people


# ----------------------------------------------------------------------------
# VẼ KHUNG XƯƠNG / MÀU NGƯỜI
# ----------------------------------------------------------------------------
def draw_pose(frame, kpts, color, point_radius=3, line_thickness=2):
  for a, b in POSE_CONNECTIONS:
    xa, ya, ca = get_kpt(kpts, a)
    xb, yb, cb = get_kpt(kpts, b)
    if ca > config.KPT_CONF_THRESH and cb > config.KPT_CONF_THRESH:
      cv2.line(
          frame, (int(xa), int(ya)), (int(xb), int(yb)), color, line_thickness
      )
  for i in range(config.NUM_KPTS):
    x, y, c = get_kpt(kpts, i)
    if c > config.KPT_CONF_THRESH:
      cv2.circle(frame, (int(x), int(y)), point_radius, color, -1)


def get_person_color(idx):
  hue = (idx * 47) % 180
  hsv = np.uint8([[[hue, 220, 255]]])
  bgr = cv2.cvtColor(hsv, cv2.COLOR_HSV2BGR)[0][0]
  return tuple(int(c) for c in bgr)
