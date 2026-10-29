"""
camera_stream.py
-----------------
Quản lý nguồn hình ảnh TRỰC TIẾP: webcam thường (qua cv2.VideoCapture) hoặc
cửa sổ ứng dụng DroidCam Client trên máy tính (qua chụp màn hình pyautogui).

Chạy trên một thread nền riêng, luôn giữ sẵn frame mới nhất trong bộ nhớ để
các phần khác (stream video, worker AI) đọc ra bất cứ lúc nào mà không bị
chặn (non-blocking).
"""

import threading
import time

import cv2
import numpy as np

try:
  import pyautogui  # Thư viện chụp màn hình cửa sổ DroidCam
except Exception:
  pyautogui = None


class CameraStream:
  """Đọc frame liên tục từ 1 nguồn (webcam index, URL DroidCam IP, hoặc
  chuỗi 'droidcam' để chụp cửa sổ DroidCam Client) trên thread nền."""

  def __init__(self, src=0):
    self.src = src
    self.lock = threading.Lock()
    self.frame = None
    self.running = True
    self.cap = None
    self.is_droidcam_window = False
    self._init_source(src)
    self.thread = threading.Thread(target=self._update, daemon=True)
    self.thread.start()

  def _init_source(self, src):
    if str(src).strip().lower() == 'droidcam':
      self.is_droidcam_window = True
    else:
      self.is_droidcam_window = False
      cam_idx = int(src) if str(src).isdigit() else 0
      self.cap = cv2.VideoCapture(cam_idx if str(src).isdigit() else src)
      self.cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)

  def _update(self):
    while self.running:
      if self.is_droidcam_window:
        if pyautogui is None:
          time.sleep(0.5)
          continue
        try:
          windows = pyautogui.getWindowsWithTitle('DroidCam Client')
          if windows:
            win = windows[0]
            # Tọa độ cắt chuẩn xác: loại bỏ viền, thanh menu và các nút điều khiển phía dưới
            box = (
                win.left + 15,
                win.top + 50,
                win.width - 30,
                win.height - 145,
            )
            if box[2] > 50 and box[3] > 50:
              screenshot = pyautogui.screenshot(region=box)
              frame = cv2.cvtColor(np.array(screenshot), cv2.COLOR_RGB2BGR)
              with self.lock:
                self.frame = frame
          else:
            time.sleep(0.5)
        except Exception:
          time.sleep(0.2)
      else:
        if self.cap is None or not self.cap.isOpened():
          time.sleep(0.1)
          continue
        success, frame = self.cap.read()
        if not success:
          time.sleep(0.05)
          continue
        with self.lock:
          self.frame = frame

  def read(self):
    with self.lock:
      return None if self.frame is None else self.frame.copy()

  def set_source(self, new_src):
    with self.lock:
      self.running = False
    if self.thread.is_alive():
      self.thread.join(timeout=1)
    if self.cap:
      self.cap.release()
      self.cap = None

    self.src = new_src
    self._init_source(new_src)

    self.running = True
    self.thread = threading.Thread(target=self._update, daemon=True)
    self.thread.start()

  def stop(self):
    self.running = False
    self.thread.join(timeout=1)
    if self.cap:
      self.cap.release()
