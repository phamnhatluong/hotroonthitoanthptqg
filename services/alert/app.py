"""
app.py
------
ĐIỂM KHỞI CHẠY DUY NHẤT của toàn bộ hệ thống.

File này KHÔNG chứa logic AI/video chi tiết - nó chỉ:
  1. Import các module con (mỗi module phụ trách một phần việc riêng).
  2. Khai báo route Flask, nối các route đó với hàm xử lý trong module tương ứng.
  3. Chạy server.

Chạy khi phát triển cục bộ:  python app.py
Chạy khi deploy production:  gunicorn app:app  (xem Dockerfile / Procfile)
"""

import os
import threading
import webbrowser

from flask import Flask, jsonify, render_template, request, send_from_directory
from werkzeug.exceptions import RequestEntityTooLarge
from werkzeug.utils import secure_filename

import browser_live
import config
from video_analyzer import allowed_video_file, analyze_video, new_video_id

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = config.MAX_UPLOAD_SIZE_MB * 1024 * 1024


# ----------------------------------------------------------------------------
# TRANG CHỦ
# ----------------------------------------------------------------------------
@app.route('/')
def index():
  return render_template('index.html')


@app.route('/health')
def health():
  """Endpoint kiểm tra sức khoẻ - nhiều nền tảng deploy (Render, Railway...)
  dùng route dạng này để biết server đã sẵn sàng nhận traffic hay chưa."""
  return jsonify({'status': 'ok'})


# ----------------------------------------------------------------------------
# CHỨC NĂNG MỚI: GIÁM SÁT TRỰC TIẾP QUA CAMERA TRÌNH DUYỆT
# (hoạt động cả khi deploy web lên server cloud, vì camera nằm ở trình duyệt)
# ----------------------------------------------------------------------------
@app.route('/live/start', methods=['POST'])
def live_start():
  session_id, error = browser_live.start_session()
  if error:
    status = 503 if session_id is None and 'quá nhiều phiên' in error else 500
    return jsonify({'ok': False, 'error': error}), status
  return jsonify({'ok': True, 'session_id': session_id})


@app.route('/live/frame', methods=['POST'])
def live_frame():
  data = request.get_json(silent=True) or {}
  session_id = data.get('session_id')
  image = data.get('image')
  if not session_id or not image:
    return jsonify({'ok': False, 'error': 'Thiếu session_id hoặc image'}), 400

  result, error = browser_live.process_frame(session_id, image)
  if error:
    return jsonify({'ok': False, 'error': error}), 400
  return jsonify({'ok': True, **result})


@app.route('/live/stop', methods=['POST'])
def live_stop():
  data = request.get_json(silent=True) or {}
  session_id = data.get('session_id')
  if session_id:
    browser_live.stop_session(session_id)
  return jsonify({'ok': True})


# ----------------------------------------------------------------------------
# PHÂN TÍCH HÀNH VI GIAN LẬN TỪ VIDEO TẢI LÊN
# ----------------------------------------------------------------------------
@app.errorhandler(RequestEntityTooLarge)
def handle_file_too_large(e):
  return jsonify({
      'ok': False,
      'error': f'File vượt quá giới hạn cho phép ({config.MAX_UPLOAD_SIZE_MB}MB).',
  }), 413


@app.route('/analyze_video', methods=['POST'])
def analyze_video_route():
  if 'video' not in request.files:
    return jsonify({'ok': False, 'error': 'Vui lòng chọn 1 file video.'}), 400

  file = request.files['video']
  if file.filename == '':
    return jsonify({'ok': False, 'error': 'Vui lòng chọn 1 file video.'}), 400

  if not allowed_video_file(file.filename):
    allowed = ', '.join(sorted(config.ALLOWED_VIDEO_EXTENSIONS))
    return jsonify(
        {'ok': False, 'error': f'Định dạng không hỗ trợ. Chỉ nhận: {allowed}'}
    ), 400

  video_id = new_video_id()
  safe_name = secure_filename(file.filename) or 'video'
  saved_path = os.path.join(config.UPLOAD_DIR, f'{video_id}_{safe_name}')
  file.save(saved_path)

  try:
    report = analyze_video(saved_path, video_id=video_id)
  except (RuntimeError, ValueError) as e:
    return jsonify({'ok': False, 'error': str(e)}), 500
  finally:
    # Xoá video gốc sau khi phân tích xong để tiết kiệm dung lượng đĩa.
    # Ảnh minh chứng (snapshot) tại các khoảnh khắc nghi vấn vẫn được giữ lại.
    try:
      os.remove(saved_path)
    except OSError:
      pass

  # Gắn thêm URL đầy đủ cho từng ảnh minh chứng để giao diện có thể hiển thị
  for event in report['events']:
    if event['snapshot']:
      event['snapshot_url'] = (
          f"/video_snapshot/{report['snapshot_folder']}/{event['snapshot']}"
      )
    else:
      event['snapshot_url'] = None

  return jsonify({'ok': True, 'report': report})


@app.route('/video_snapshot/<video_id>/<filename>')
def video_snapshot(video_id, filename):
  folder = os.path.join(config.VIDEO_REPORT_DIR, video_id)
  return send_from_directory(folder, filename)


# ----------------------------------------------------------------------------
# CHẠY SERVER
# ----------------------------------------------------------------------------
if __name__ == '__main__':
  if config.OPEN_BROWSER:
    threading.Timer(
        1.0, lambda: webbrowser.open(f'http://127.0.0.1:{config.PORT}')
    ).start()
  app.run(
      host=config.HOST,
      port=config.PORT,
      debug=config.DEBUG,
      use_reloader=False,
      threaded=True,
  )
