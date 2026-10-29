"""Sinh tests/fixtures/video-parity.json: chạy HÀM GỐC analyze_video của alert2.0 (services/alert/video_analyzer.py) trên một video
tổng hợp, với bộ nhận diện được thay bằng kịch bản ngẫu nhiên cố định, để đối chiếu js/video-analysis.js (createScanner).
Chạy: python3 tools/gen_video_fixtures.py   (cần opencv-python-headless, mediapipe, numpy)"""
import json, os, random, sys, tempfile
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'services', 'alert'))
import config, pose_engine, video_analyzer  # noqa: E402
random.seed(7)
FPS, N = 25.0, 1500  # 60 giây
path = os.path.join(tempfile.mkdtemp(), 'syn.avi')
vw = cv2.VideoWriter(path, cv2.VideoWriter_fourcc(*'MJPG'), FPS, (160, 120))
for _ in range(N): vw.write(np.zeros((120, 160, 3), np.uint8))
vw.release()
REASONS = ['quay ra sau', 'liếc sang nhìn bài', 'cúi xuống']
# kịch bản: mỗi khung được lấy mẫu → danh sách (tối đa 3 người) các lý do; có đoạn kéo dài để thử cooldown
schedule = {}
step = max(1, round(FPS / config.VIDEO_ANALYSIS_MAX_FPS)); sampled = list(range(0, N, step))
cur = [[] for _ in range(3)]
for fi in sampled:
    for p in range(3):
        if random.random() < 0.12: cur[p] = random.choice([[], [], [random.choice(REASONS)], random.sample(REASONS, 2)])
    schedule[fi] = [list(c) for c in cur[:random.choice([1, 2, 3])]]
class FakeLM:
    def close(self): pass
pose_engine.create_landmarker = lambda: FakeLM()
cur_frame = {'fi': 0}
# analyze_person_pose thay bằng tra kịch bản theo (khung hiện tại, người)
def fake_infer2(lm, frame, ts):
    fi = int(round(ts / 1000.0 * FPS))
    cand = [k for k in (fi, fi - 1, fi + 1) if k in schedule]
    cur_frame['fi'] = cand[0] if cand else fi
    return [{'bbox': (0, 0, 1, 1), 'kpts': None, 'idx': i} for i in range(len(schedule.get(cur_frame['fi'], [])))]
pose_engine.run_inference = fake_infer2
pose_engine.analyze_person_pose = lambda person: {'reasons': schedule[cur_frame['fi']][person['idx']], 'score': 0}
from alert_manager import AlertManager
AlertManager.save_alert_capture = lambda self, frame, person, reasons, idx, prefix='alert': os.path.join(self.capture_dir, 'x.jpg')
rep = video_analyzer.analyze_video(path)
out = {'fps': FPS, 'step': step, 'sample_frames': sampled, 'schedule': {str(k): v for k, v in schedule.items()},
       'expected': {'total_alerts': rep['total_alerts'], 'reason_counts': rep['reason_counts'], 'analyzed_frames': rep['analyzed_frames'],
                    'events': [{'time_sec': e['time_sec'], 'frame_index': e['frame_index'], 'person_index': e['person_index'], 'reasons': e['reasons'], 'timecode': e['timecode']} for e in rep['events']]},
       'duration_sec': rep['duration_sec'], 'alerts_per_minute': rep['alerts_per_minute']}
with open(os.path.join(HERE, '..', 'tests', 'fixtures', 'video-parity.json'), 'w', encoding='utf-8') as f: json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
print('alerts', rep['total_alerts'], 'analyzed', rep['analyzed_frames'], rep['reason_counts'], 'dur', rep['duration_sec'])
