import json
import pathlib
import re

base = pathlib.Path("artifacts/video-mathtutor-promo")
tl_path = base / "public/mathtutor-promo-sfx/audio/timeline-synced.json"
tl = json.loads(tl_path.read_text(encoding="utf-8"))

# 1. Merge tiny orphan cues (<= 3 words) into the previous cue so subtitles never flash briefly
merged = []
for c in tl["subtitles"]:
    if merged and len(c["text"].split()) <= 3:
        merged[-1]["end"] = c["end"]
        merged[-1]["text"] = merged[-1]["text"].rstrip() + " " + c["text"].lstrip()
    else:
        merged.append(dict(c))

# 2. Polish exact brand names, terms, numbers, and Vietnamese capitalization
REPLACEMENTS = [
    ("THPT&D", "THPTND"),
    ("MathTutor THPT&D", "MathTutor THPTND"),
    ("học toán từ con số không", "học Toán từ con số 0"),
    ("từ con số không", "từ con số 0"),
    ("hiểu toán.", "hiểu Toán."),
    ("học toán thành", "học Toán thành"),
    ("mất gốc v2", "Mất gốc v2"),
    ("bảy bước", "7 bước"),
    ("ba phần", "3 phần"),
    ("bốn câu đúng sai, sáu câu trả lời ngắn", "4 câu đúng/sai, 6 câu trả lời ngắn"),
    ("bốn bước khép kín", "4 bước khép kín"),
    ("lộ trình sáu bậc", "Lộ trình 6 bậc"),
    ("danh sách đề thi", "Danh sách đề thi"),
    ("trường THPT Nguyễn Du", "Trường THPT Nguyễn Du"),
    ("gia sư AI", "Gia sư AI"),
    ("mô phỏng máy tính Casio", "Mô phỏng máy tính Casio"),
    ("phím S đổi D", "phím S-D"),
    ("phòng luyện khắc phục 10x", "Phòng Luyện Khắc Phục 10x"),
    ("tỷ lệ hoàn hảo", "Tỷ lệ Hoàn hảo"),
    ("người khởi hành", "Người Khởi Hành"),
    ("huyền thoại tuyệt đối", "Huyền Thoại Tuyệt Đối"),
    ("mất gốc.", "Mất gốc."),
    ("giữa kỳ cuối kỳ", "giữa kì - cuối kì"),
    ("giữa kỳ, cuối kỳ", "giữa kì - cuối kì"),
    ("giữa kì cuối kì", "giữa kì - cuối kì"),
    ("giữa kỳ - cuối kỳ", "giữa kì - cuối kì"),
    ("Truy cập mathtutor", "Truy cập MathTutor"),
    ("MathTutor-thptnd.vercel.app", "mathtutor-thptnd.vercel.app"),
]

for c in merged:
    t = c["text"]
    for a, b in REPLACEMENTS:
        t = t.replace(a, b)
    c["text"] = t

tl["subtitles"] = merged
tl_path.write_text(json.dumps(tl, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

def fmt_ts(t):
    ms = int(round(t * 1000))
    h = ms // 3600000; ms %= 3600000
    m = ms // 60000; ms %= 60000
    s = ms // 1000; ms %= 1000
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"

srt_text = "\n".join(
    f"{i}\n{fmt_ts(c['start'])} --> {fmt_ts(c['end'])}\n{c['text']}\n"
    for i, c in enumerate(merged, 1)
)
for slug in ["mathtutor-promo-silent", "mathtutor-promo-sfx"]:
    (base / "videos" / slug / "subtitles.srt").write_text(srt_text, encoding="utf-8")

print(f"Polished {len(merged)} subtitle cues cleanly:")
for i, c in enumerate(merged, 1):
    print(f"  {i:2d} [{c['start']:6.2f}s - {c['end']:6.2f}s] {c['text']}")
