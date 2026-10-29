"""Sinh tests/fixtures/pose-parity.json: chạy HÀM GỐC analyze_person_pose của alert2.0 (services/alert/pose_engine.py)
trên nhiều bộ landmark, để tests/pose-proctor.js đối chiếu bản JS (js/pose-proctor.js) cho ra cùng kết quả.
Chạy: python3 tools/gen_pose_fixtures.py   (cần: pip install mediapipe opencv-python-headless numpy)"""
import json, os, random, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'services', 'alert'))
import config, pose_engine  # noqa: E402

W, H = 640, 480
random.seed(20261024)

def person_from(landmarks):
    """Y hệt vòng lặp trong pose_engine.run_inference (không cần model)."""
    kpts = np.zeros(config.NUM_KPTS * 3, dtype=np.float32); xs, ys = [], []
    for i, (x, y, v) in enumerate(landmarks):
        xp, yp = x * W, y * H
        kpts[i*3], kpts[i*3+1], kpts[i*3+2] = xp, yp, v
        if v > config.KPT_CONF_THRESH: xs.append(xp); ys.append(yp)
    bbox = (int(min(xs)), int(min(ys)), int(max(xs)), int(max(ys))) if xs else (0, 0, 0, 0)
    return {'bbox': bbox, 'kpts': kpts}

def rnd_vis(p_visible):
    return round(random.uniform(0.45, 1.0), 3) if random.random() < p_visible else round(random.uniform(0.0, 0.4), 3)

def structured(mode):
    """Tư thế giống người ngồi trước webcam. mode: normal | glance | bow | turnback | mixed."""
    cx = random.uniform(0.35, 0.65); sy = random.uniform(0.5, 0.8); sw = random.uniform(0.18, 0.4)
    yaw = random.uniform(-0.04, 0.04); head_y = sy - random.uniform(0.12, 0.25); nose_y = head_y + random.uniform(0.0, 0.03)
    far = random.random() < 0.5  # có/không thấy phần thân dưới (ảnh hưởng chiều cao khung bbox)
    if mode in ('glance', 'mixed'): yaw = random.choice([-1, 1]) * random.uniform(0.06, 0.22)
    if mode in ('bow', 'mixed'): nose_y = sy + random.uniform(-0.02, 0.14)
    lm = [(random.random(), random.random(), rnd_vis(0.5 if far else 0.0)) for _ in range(33)]
    fv = (lambda: rnd_vis(0.1)) if mode == 'turnback' else (lambda: rnd_vis(0.9))
    lm[0] = (cx + yaw, nose_y, fv())
    lm[7] = (cx - random.uniform(0.02, 0.1) + yaw * .4, head_y, fv())
    lm[8] = (cx + random.uniform(0.02, 0.1) + yaw * .4, head_y, fv())
    lm[11] = (cx + sw / 2, sy, rnd_vis(0.95)); lm[12] = (cx - sw / 2, sy, rnd_vis(0.95))
    return [(round(min(max(x, 0), 1), 3), round(min(max(y, 0), 1), 3), round(v, 2)) for x, y, v in lm]

def totally_random():
    return [(round(random.random(), 3), round(random.random(), 3), round(rnd_vis(0.6), 2)) for _ in range(33)]

cases = []
MODES = ['normal', 'glance', 'bow', 'turnback', 'mixed']
for i in range(900):
    lm = totally_random() if i % 9 == 0 else structured(MODES[i % len(MODES)])
    res = pose_engine.analyze_person_pose(person_from(lm))
    cases.append({'lm': [[x, y, v] for x, y, v in lm], 'reasons': res['reasons']})
from collections import Counter
cnt = Counter(tuple(c['reasons']) for c in cases)
out = {'width': W, 'height': H, 'cases': cases, 'summary': {' + '.join(k) or '(không có)': n for k, n in cnt.items()}}
os.makedirs(os.path.join(HERE, '..', 'tests', 'fixtures'), exist_ok=True)
with open(os.path.join(HERE, '..', 'tests', 'fixtures', 'pose-parity.json'), 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
print(len(cases), 'ca;', out['summary'])
