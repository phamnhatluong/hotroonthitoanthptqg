import json
import pathlib
import re

base = pathlib.Path("artifacts/video-mathtutor-promo")
stt_path = base / "public/mathtutor-promo-sfx/audio/voice-stt.json"
stt = json.loads(stt_path.read_text(encoding="utf-8"))
words = [w for w in stt.get("words", []) if w.get("type") == "word"]
print(f"Loaded {len(words)} words: {words[0]['start']:.2f}s -> {words[-1]['end']:.2f}s")

def norm(s):
    return re.sub(r"[^\w\s]", "", s.lower()).strip()

# Find the exact start timestamp of a phrase inside Scribe words
def find_phrase_start(phrase_words, after_idx=0):
    target = [norm(w) for w in phrase_words]
    for i in range(after_idx, len(words) - len(target) + 1):
        window = [norm(words[i + j]["text"]) for j in range(len(target))]
        if window == target:
            return i, float(words[i]["start"])
    # Fuzzy match (first word + at least 60% overlap)
    for i in range(after_idx, len(words) - len(target) + 1):
        window = [norm(words[i + j]["text"]) for j in range(len(target))]
        hits = sum(1 for a, b in zip(window, target) if a == b)
        if hits >= max(2, int(len(target) * 0.65)):
            return i, float(words[i]["start"])
    raise ValueError(f"Phrase not found: {phrase_words}")

anchors = [
    ("scene01", ["toán", "học", "không", "phải"]),
    ("scene02", ["đó", "là", "lý", "do"]),
    ("s3_b1",   ["bước", "đầu", "tiên", "vào"]),
    ("s3_b2",   ["tiếp", "theo", "mở", "mục"]),
    ("s3_b3",   ["khi", "đã", "vững", "kiến"]),
    ("s3_b4",   ["gặp", "bài", "khó", "chỉ"]),
    ("s4_b1",   ["để", "tối", "ưu", "tốc"]),
    ("s4_b2",   ["sau", "đó", "thực", "hành"]),
    ("s4_b3",   ["mọi", "kết", "quả", "làm"]),
    ("s4_b4",   ["từ", "đó", "phòng", "luyện"]),
    ("scene05", ["hành", "trình", "của", "bạn"]),
    ("scene06", ["biến", "việc", "học", "toán"]),
]

# Also locate exact start of "MathTutor THPTND – Học Toán từ con số 0" before "Biến việc học Toán"
pos = 0
found = {}
for name, ph in anchors:
    if name == "scene06":
        # Search for "học toán từ con số" after scene05
        idx, t = find_phrase_start(["học", "toán", "từ", "con"], pos)
        # Step back 2 words to include "MathTutor THPTND"
        idx2 = max(pos, idx - 3)
        while idx2 < idx and "math" not in norm(words[idx2]["text"]):
            idx2 += 1
        found[name] = (idx2, float(words[idx2]["start"]))
        pos = idx2 + 1
        continue
    idx, t = find_phrase_start(ph, pos)
    found[name] = (idx, t)
    pos = idx + 1

for k, (idx, t) in found.items():
    snippet = " ".join(w["text"] for w in words[idx:idx+6])
    print(f"  {k:8s} @ word {idx:3d} = {t:6.2f}s  | {snippet}")

total_audio_end = float(words[-1]["end"])
total_sec = round(total_audio_end + 1.8, 2)
total_frames = int(round(total_sec * 30))

# Build exact scene & beat timeline
timeline = {
    "fps": 30,
    "audioEndSec": total_audio_end,
    "totalSec": total_sec,
    "totalFrames": total_frames,
    "scenes": [
        {"id": "scene-01-problem", "startSec": 0.0, "endSec": found["scene02"][1]},
        {"id": "scene-02-transformation", "startSec": found["scene02"][1], "endSec": found["s3_b1"][1]},
        {
            "id": "scene-03-learn-smarter",
            "startSec": found["s3_b1"][1],
            "endSec": found["s4_b1"][1],
            "beats": [found["s3_b1"][1], found["s3_b2"][1], found["s3_b3"][1], found["s3_b4"][1]],
        },
        {
            "id": "scene-04-master-knowledge",
            "startSec": found["s4_b1"][1],
            "endSec": found["scene05"][1],
            "beats": [found["s4_b1"][1], found["s4_b2"][1], found["s4_b3"][1], found["s4_b4"][1]],
        },
        {"id": "scene-05-learning-journey", "startSec": found["scene05"][1], "endSec": found["scene06"][1]},
        {"id": "scene-06-brand-ending", "startSec": found["scene06"][1], "endSec": total_sec},
    ],
}

# Generate clean, exact word-synced subtitles (8-12 words per cue, respecting sentence punctuation)
cues = []
cur = []
for w in words:
    cur.append(w)
    txt = w["text"]
    end_punct = txt.endswith((".", "!", "?", "—", ":"))
    comma_break = txt.endswith(",") and len(cur) >= 7
    max_len = len(cur) >= 12
    if end_punct or comma_break or max_len:
        cues.append({
            "start": float(cur[0]["start"]),
            "end": float(cur[-1]["end"]),
            "text": " ".join(x["text"] for x in cur),
        })
        cur = []
if cur:
    cues.append({
        "start": float(cur[0]["start"]),
        "end": float(cur[-1]["end"]),
        "text": " ".join(x["text"] for x in cur),
    })

# Apply clean brand/term spelling normalization on STT text (preserving exact timestamps!)
FIXES = [
    (r"\b[Mm]ath\s*[Tt]utor\b", "MathTutor"),
    (r"\bTHPT\s*ND\b", "THPTND"),
    (r"\b[Cc]asio\b", "Casio"),
    (r"\b[Ff][Xx][-\s]?580\s*[Vv][Nn]\s*[Xx]\b", "fx-580VN X"),
    (r"\b[Ff][Xx][-\s]?880\s*[Bb][Tt][Gg]\b", "fx-880BTG"),
    (r"\b10[xX]\b", "10x"),
    (r"\b[Vv]2\b", "v2"),
    (r"\bAI\b", "AI"),
    (r"mathtutor[- ]?thptnd\.vercel\.app", "mathtutor-thptnd.vercel.app"),
]
for c in cues:
    t = c["text"]
    for pat, rep in FIXES:
        t = re.sub(pat, rep, t)
    c["text"] = t

timeline["subtitles"] = cues
out_tl = base / "public/mathtutor-promo-sfx/audio/timeline-synced.json"
out_tl.write_text(json.dumps(timeline, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

def fmt_ts(t):
    ms = int(round(t * 1000))
    h = ms // 3600000; ms %= 3600000
    m = ms // 60000; ms %= 60000
    s = ms // 1000; ms %= 1000
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"

srt_lines = []
for idx, c in enumerate(cues, 1):
    srt_lines.append(f"{idx}\n{fmt_ts(c['start'])} --> {fmt_ts(c['end'])}\n{c['text']}\n")
srt_text = "\n".join(srt_lines)

for slug in ["mathtutor-promo-silent", "mathtutor-promo-sfx"]:
    (base / "videos" / slug / "subtitles.srt").write_text(srt_text, encoding="utf-8")
    sp_p = base / "videos" / slug / "spec.json"
    sp = json.loads(sp_p.read_text(encoding="utf-8"))
    sp["totalFrames"] = total_frames
    prev_f = 0
    for i, (sc, tsc) in enumerate(zip(sp["scenes"], timeline["scenes"])):
        end_f = total_frames if i == len(sp["scenes"]) - 1 else int(round(tsc["endSec"] * 30))
        sc["startFrame"] = prev_f
        sc["durationFrames"] = end_f - prev_f
        sc["audioSegment"]["start"] = round(tsc["startSec"], 2)
        sc["audioSegment"]["end"] = round(tsc["endSec"], 2)
        prev_f = end_f
    sp_p.write_text(json.dumps(sp, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

print(f"Aligned {len(cues)} subtitle cues & 6 scenes -> totalFrames={total_frames} ({total_sec}s).")
