import json
import math
import pathlib
import subprocess
import sys
import time

import cv2
import imageio_ffmpeg
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1080, 1920
FPS = 30

BASE = pathlib.Path("artifacts/video-mathtutor-promo")
PUBLIC = BASE / "public/mathtutor-promo"
AUDIO_DIR = BASE / "public/mathtutor-promo-sfx/audio"
VOICE_MP3 = BASE / "public/mathtutor-promo-sfx/voice.mp3"
FONTS_DIR = BASE / "fonts"
OUT_DIR = BASE / "out"
VERIFY_DIR = OUT_DIR / "verify-frames"
OUT_DIR.mkdir(parents=True, exist_ok=True)
VERIFY_DIR.mkdir(parents=True, exist_ok=True)

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

# Palette from brief
C_BG = (11, 13, 18)        # #0B0D12
C_NAVY = (16, 27, 53)      # #101B35
C_BLUE = (66, 133, 244)    # #4285F4
C_CYAN = (34, 211, 238)    # #22D3EE
C_WHITE = (255, 255, 255)
C_MUTED = (203, 213, 225)


def load_font(name, size):
    return ImageFont.truetype(str(FONTS_DIR / name), size)


F_EB_62 = load_font("BeVietnamPro-ExtraBold.ttf", 62)
F_EB_54 = load_font("BeVietnamPro-ExtraBold.ttf", 54)
F_EB_48 = load_font("BeVietnamPro-ExtraBold.ttf", 48)
F_B_44 = load_font("BeVietnamPro-Bold.ttf", 44)
F_B_36 = load_font("BeVietnamPro-Bold.ttf", 36)
F_B_32 = load_font("BeVietnamPro-Bold.ttf", 32)
F_SB_30 = load_font("BeVietnamPro-SemiBold.ttf", 30)
F_SB_26 = load_font("BeVietnamPro-SemiBold.ttf", 26)
F_SB_22 = load_font("BeVietnamPro-SemiBold.ttf", 22)
F_M_26 = load_font("BeVietnamPro-Medium.ttf", 26)
F_M_22 = load_font("BeVietnamPro-Medium.ttf", 22)
F_M_19 = load_font("BeVietnamPro-Medium.ttf", 19)

# Clean safe replacement for any arrow glyph not present in BeVietnamPro
def safe_text(txt):
    return txt.replace("⇔", " <-> ").replace("↔", " <-> ").replace("  <->  ", " <-> ")


def wrap_text(text, font, max_w):
    text = safe_text(text)
    words = text.split()
    lines, cur = [], ""
    for w in words:
        cand = (cur + " " + w).strip()
        if font.getlength(cand) <= max_w or not cur:
            cur = cand
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def ease_out_cubic(x):
    x = max(0.0, min(1.0, x))
    return 1.0 - (1.0 - x) ** 3


def ease_in_out(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3.0 - 2.0 * x)


def make_volumetric_backdrop(glow_x=0.5, glow_y=0.32):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    nx, ny = xx / W, yy / H
    d1 = np.sqrt(((nx - glow_x) * 1.15) ** 2 + ((ny - glow_y) * 1.65) ** 2)
    g1 = np.exp(-(d1 ** 2) * 3.2)
    d2 = np.sqrt(((nx - (1.0 - glow_x)) * 1.2) ** 2 + ((ny - min(0.82, glow_y + 0.35)) * 1.6) ** 2)
    g2 = np.exp(-(d2 ** 2) * 4.2)

    img = np.zeros((H, W, 3), dtype=np.float32)
    img[..., 0] = C_BG[0] + g1 * 28 + g2 * 10
    img[..., 1] = C_BG[1] + g1 * 56 + g2 * 44
    img[..., 2] = C_BG[2] + g1 * 116 + g2 * 62

    # Perspective 3D mathematical grid in lower half
    pil = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).convert("RGBA")
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    horizon_y = 1140
    # Radial perspective lines
    for i in range(-12, 13):
        x_top = W // 2 + i * 54
        x_bot = W // 2 + i * 240
        draw.line([(x_top, horizon_y), (x_bot, H)], fill=(66, 133, 244, 34), width=2)
    # Horizontal perspective depth lines
    for k in range(1, 14):
        t = (k / 13.0) ** 1.75
        y = int(horizon_y + t * (H - horizon_y))
        alpha = int(12 + 44 * t)
        draw.line([(0, y), (W, y)], fill=(34, 211, 238, alpha), width=2)

    # Subtle ambient mathematical watermark formulas (ASCII-safe for BeVietnamPro)
    formulas = [
        ("f'(x) = 0", 780, 140),
        ("lim f(x)", 70, 240),
        ("b² - 4ac", 760, 1460),
        ("3.14159", 74, 1490),
    ]
    for txt, fx, fy in formulas:
        draw.text((fx, fy), txt, font=F_SB_26, fill=(147, 197, 253, 28))

    # Top vignette fade for grid
    grad = np.zeros((H, W), dtype=np.float32)
    for y in range(horizon_y, H):
        grad[y, :] = min(1.0, (y - horizon_y) / 260.0)
    ov_arr = np.array(overlay, dtype=np.float32)
    ov_arr[horizon_y:, :, 3] *= grad[horizon_y:, :]
    pil = Image.alpha_composite(pil, Image.fromarray(ov_arr.astype(np.uint8)))
    return pil.convert("RGB")


def make_circular_avatar(size):
    raw = Image.open(PUBLIC / "avt.png").convert("RGBA").resize((size, size), Image.Resampling.LANCZOS)
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    raw.putalpha(mask)

    pad = 44
    canvas = Image.new("RGBA", (size + pad * 2, size + pad * 2), (0, 0, 0, 0))
    # Soft cyan-blue volumetric halo
    halo = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    hd = ImageDraw.Draw(halo)
    hd.ellipse((pad - 12, pad - 12, pad + size + 12, pad + size + 12), fill=(34, 211, 238, 125))
    hd.ellipse((pad - 22, pad - 22, pad + size + 22, pad + size + 22), outline=(66, 133, 244, 110), width=10)
    halo = halo.filter(ImageFilter.GaussianBlur(18))
    canvas = Image.alpha_composite(canvas, halo)

    # Crisp gradient-feel ring
    rd = ImageDraw.Draw(canvas)
    rd.ellipse((pad - 5, pad - 5, pad + size + 5, pad + size + 5), outline=(34, 211, 238, 225), width=5)
    canvas.alpha_composite(raw, (pad, pad))
    return canvas


def make_browser_frame(img_rel, label, target_w=960, target_h=600, crop_y_frac=0.0):
    bar_h = 44
    total_h = bar_h + target_h
    pad = 28
    canvas = Image.new("RGBA", (target_w + pad * 2, total_h + pad * 2), (0, 0, 0, 0))

    # Ambient drop shadow + blue edge glow
    sh = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.rounded_rectangle((pad - 2, pad + 8, pad + target_w + 2, pad + total_h + 14), radius=26, fill=(0, 0, 0, 175))
    sd.rounded_rectangle((pad - 4, pad - 4, pad + target_w + 4, pad + total_h + 4), radius=28, outline=(66, 133, 244, 85), width=6)
    sh = sh.filter(ImageFilter.GaussianBlur(16))
    canvas = Image.alpha_composite(canvas, sh)

    # Frame body
    card = Image.new("RGBA", (target_w, total_h), (15, 23, 42, 255))
    cd = ImageDraw.Draw(card)
    cd.rectangle((0, 0, target_w, bar_h), fill=(16, 27, 53, 255))
    cd.line([(0, bar_h - 1), (target_w, bar_h - 1)], fill=(148, 163, 184, 52), width=1)
    for i, col in enumerate([(100, 116, 139, 220), (100, 116, 139, 220), (100, 116, 139, 220)]):
        cx = 24 + i * 20
        cd.ellipse((cx - 5, bar_h // 2 - 5, cx + 5, bar_h // 2 + 5), fill=col)

    bar_txt = safe_text(f"mathtutor-thptnd.vercel.app  ·  {label}")
    tw = F_M_19.getlength(bar_txt)
    cd.text(((target_w - tw) / 2, (bar_h - 22) / 2), bar_txt, font=F_M_19, fill=(203, 213, 225, 235))

    ui = Image.open(PUBLIC / img_rel).convert("RGB")
    # Preserve aspect cleanly while filling target_w x target_h
    scale = max(target_w / ui.width, target_h / ui.height)
    nw, nh = int(round(ui.width * scale)), int(round(ui.height * scale))
    ui_r = ui.resize((nw, nh), Image.Resampling.LANCZOS)
    max_y = max(0, nh - target_h)
    y0 = int(round(max_y * crop_y_frac))
    ui_c = ui_r.crop((0, y0, target_w, y0 + target_h))
    card.paste(ui_c, (0, bar_h))

    # Rounded mask
    mask = Image.new("L", (target_w, total_h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, target_w - 1, total_h - 1), radius=24, fill=255)
    card.putalpha(mask)
    canvas.alpha_composite(card, (pad, pad))

    # Crisp thin cyan-blue highlight border
    bd = ImageDraw.Draw(canvas)
    bd.rounded_rectangle((pad, pad, pad + target_w - 1, pad + total_h - 1), radius=24, outline=(66, 133, 244, 155), width=2)
    return canvas


def paste_rgba_np(dst_rgb, src_rgba, x, y, alpha_mul=1.0):
    if alpha_mul <= 0.002:
        return
    sh, sw = src_rgba.shape[:2]
    x0, y0 = int(round(x)), int(round(y))
    sx0 = max(0, -x0)
    sy0 = max(0, -y0)
    dx0 = max(0, x0)
    dy0 = max(0, y0)
    cw = min(sw - sx0, W - dx0)
    ch = min(sh - sy0, H - dy0)
    if cw <= 0 or ch <= 0:
        return
    crop = src_rgba[sy0:sy0 + ch, sx0:sx0 + cw]
    a = (crop[..., 3:4].astype(np.float32) / 255.0) * alpha_mul
    dst_slice = dst_rgb[dy0:dy0 + ch, dx0:dx0 + cw].astype(np.float32)
    out = crop[..., :3].astype(np.float32) * a + dst_slice * (1.0 - a)
    dst_rgb[dy0:dy0 + ch, dx0:dx0 + cw] = out.astype(np.uint8)


def draw_particles_np(frame_rgb, t):
    # Subtle cinematic volumetric light motes
    for i in range(16):
        px = int(((i * 97 + 43) % 940) + 70 + math.sin(t * 0.6 + i) * 14)
        py = int((((i * 173 + 120) - t * (18 + (i % 4) * 7)) % (H - 220)) + 110)
        r = 2 + (i % 3)
        pulse = 0.28 + 0.25 * math.sin(t * 1.9 + i * 0.9)
        col = C_CYAN if i % 3 == 0 else C_BLUE
        y1, y2 = max(0, py - r), min(H, py + r + 1)
        x1, x2 = max(0, px - r), min(W, px + r + 1)
        if y2 > y1 and x2 > x1:
            patch = frame_rgb[y1:y2, x1:x2].astype(np.float32)
            frame_rgb[y1:y2, x1:x2] = np.clip(
                patch * (1.0 - pulse) + np.array(col, dtype=np.float32) * pulse, 0, 255
            ).astype(np.uint8)


def draw_pill_badge(draw, x, y, text, font=F_SB_22, bg=(22, 42, 82, 215), border=(34, 211, 238, 165), fg=C_CYAN):
    text = safe_text(text)
    tw = font.getlength(text)
    pw, ph = int(tw + 38), 46
    draw.rounded_rectangle((x, y, x + pw, y + ph), radius=23, fill=bg, outline=border, width=2)
    draw.text((x + 19, y + 9), text, font=font, fill=fg)
    return pw, ph


SUB_CACHE = {}

def draw_subtitle(frame_rgb, text, alpha=1.0):
    if not text or alpha <= 0.01:
        return
    cached = SUB_CACHE.get(text)
    if cached is None:
        lines = wrap_text(text, F_B_32, 900)
        if len(lines) > 3:
            lines = lines[:3]
        line_h = 44
        box_h = len(lines) * line_h + 34
        box_w = 964
        bx = (W - box_w) // 2
        by = H - 246 + (130 - box_h) // 2

        ov = Image.new("RGBA", (box_w, box_h), (0, 0, 0, 0))
        od = ImageDraw.Draw(ov)
        od.rounded_rectangle((0, 0, box_w - 1, box_h - 1), radius=20, fill=(9, 14, 26, 216), outline=(34, 211, 238, 120), width=2)
        od.rounded_rectangle((0, 12, 8, box_h - 12), radius=4, fill=(34, 211, 238, 240))
        for idx, ln in enumerate(lines):
            tw = F_B_32.getlength(ln)
            tx = (box_w - tw) / 2 + 4
            ty = 15 + idx * line_h
            od.text((tx, ty + 2), ln, font=F_B_32, fill=(0, 0, 0, 175))
            od.text((tx, ty), ln, font=F_B_32, fill=(255, 255, 255, 255))
        cached = (np.array(ov), bx, by)
        SUB_CACHE[text] = cached

    ov_np, bx, by = cached
    paste_rgba_np(frame_rgb, ov_np, bx, by, alpha_mul=alpha)


def main():
    t0 = time.time()
    tl = json.loads((AUDIO_DIR / "timeline-synced.json").read_text(encoding="utf-8"))
    total_frames = int(tl["totalFrames"])
    scenes = tl["scenes"]
    subtitles = tl["subtitles"]

    print(f"Preparing high-craft assets for {total_frames} frames ({tl['totalSec']:.2f}s @ {FPS} FPS)...")

    # Pre-built backdrops & visual assets
    bg_center = np.array(make_volumetric_backdrop(0.50, 0.30))
    bg_left = np.array(make_volumetric_backdrop(0.32, 0.36))
    bg_right = np.array(make_volumetric_backdrop(0.68, 0.34))

    avt_156 = np.array(make_circular_avatar(156))
    avt_252 = np.array(make_circular_avatar(252))

    # Scene 01 photorealistic dark study desk (overscanned for smooth push-in)
    s01_raw = Image.open(PUBLIC / "scene01-study-hook.png").convert("RGB")
    s01_scale = max((W * 1.14) / s01_raw.width, (H * 1.14) / s01_raw.height)
    s01_big = np.array(
        s01_raw.resize((int(s01_raw.width * s01_scale), int(s01_raw.height * s01_scale)), Image.Resampling.LANCZOS)
    )
    # Dark editorial vignette scrim for Scene 01
    scrim = np.zeros((H, W, 4), dtype=np.uint8)
    for y in range(H):
        ny = y / H
        if ny < 0.44:
            a = int(215 * (1.0 - ny / 0.44) + 70)
        elif ny > 0.68:
            a = int(75 + 155 * ((ny - 0.68) / 0.32))
        else:
            a = 68
        scrim[y, :, 0] = 8
        scrim[y, :, 1] = 12
        scrim[y, :, 2] = 22
        scrim[y, :, 3] = min(232, a)

    # Pre-built browser mockups for all 10 real dark-mode screenshots
    ui_frames = {
        "home": np.array(make_browser_frame("ui/01-home.png", "Trang chủ", 960, 585)),
        "learn": np.array(make_browser_frame("ui/02-learn.png", "Học theo chương", 960, 595)),
        "practice": np.array(make_browser_frame("ui/03-practice.png", "Luyện tập theo dạng toán", 960, 595)),
        "exams": np.array(make_browser_frame("ui/04-exams.png", "Danh sách đề thi", 960, 595)),
        "tutor": np.array(make_browser_frame("ui/05-tutor.png", "Gia sư AI", 960, 595)),
        "casio": np.array(make_browser_frame("ui/06-casio.png", "Máy tính Casio", 960, 595)),
        "casio_sim": np.array(make_browser_frame("ui/07-casio-sim.png", "Mô phỏng máy tính Casio fx", 960, 595)),
        "stats": np.array(make_browser_frame("ui/08-stats.png", "Thống kê học tập", 960, 595)),
        "remedial": np.array(make_browser_frame("ui/09-remedial.png", "Phòng Luyện Khắc Phục 10x", 960, 595)),
        "roadmap": np.array(make_browser_frame("ui/10-roadmap.png", "Lộ trình 6 bậc", 960, 410, crop_y_frac=0.22)),
    }

    # Scene 06 recessed blurred Home UI background
    home_bg = Image.open(PUBLIC / "ui/01-home.png").convert("RGB")
    hscale = max((W * 1.12) / home_bg.width, (H * 1.12) / home_bg.height)
    home_bg = home_bg.resize((int(home_bg.width * hscale), int(home_bg.height * hscale)), Image.Resampling.LANCZOS)
    cx0 = (home_bg.width - W) // 2
    cy0 = (home_bg.height - H) // 2
    home_bg = home_bg.crop((cx0, cy0, cx0 + W, cy0 + H)).filter(ImageFilter.GaussianBlur(7))
    s06_bg = (np.array(home_bg, dtype=np.float32) * 0.22 + bg_center.astype(np.float32) * 0.78).astype(np.uint8)

    # Pre-render Scene 01 text overlays (3 staggered questions)
    s01_eyebrow = Image.new("RGBA", (W, 120), (0, 0, 0, 0))
    draw_pill_badge(ImageDraw.Draw(s01_eyebrow), 64, 24, "MATHTUTOR  ·  HỌC TOÁN THPT")
    s01_eyebrow_np = np.array(s01_eyebrow)

    def make_hook_line(txt, accent=False):
        im = Image.new("RGBA", (960, 145), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        lines = wrap_text(txt, F_EB_54 if accent else F_B_44, 920)
        font = F_EB_54 if accent else F_B_44
        col = C_CYAN if accent else C_WHITE
        y = 4
        for ln in lines:
            d.text((4, y + 3), ln, font=font, fill=(0, 0, 0, 190))
            d.text((4, y), ln, font=font, fill=col + (255,))
            y += 64 if accent else 54
        return np.array(im)

    s01_q1 = make_hook_line("Bạn đang gặp khó khăn với môn Toán?", accent=False)
    s01_q2 = make_hook_line("Quá nhiều kiến thức cần ghi nhớ?", accent=False)
    s01_q3 = make_hook_line("Không biết mình đang yếu ở đâu?", accent=True)

    # Pre-render Scene 02 static brand title + core quote card
    s02_title = Image.new("RGBA", (W, 200), (0, 0, 0, 0))
    d2 = ImageDraw.Draw(s02_title)
    t_main = "MathTutor"
    d2.text(((W - F_EB_62.getlength(t_main)) / 2, 10), t_main, font=F_EB_62, fill=C_WHITE + (255,))
    t_sub = "Học Toán từ con số 0"
    d2.text(((W - F_B_36.getlength(t_sub)) / 2, 92), t_sub, font=F_B_36, fill=C_CYAN + (255,))
    s02_title_np = np.array(s02_title)

    s02_quote = Image.new("RGBA", (940, 146), (0, 0, 0, 0))
    dq = ImageDraw.Draw(s02_quote)
    dq.rounded_rectangle((0, 0, 939, 145), radius=22, fill=(16, 27, 53, 215), outline=(66, 133, 244, 145), width=2)
    qlines = wrap_text("“Không chỉ học để giải một bài toán, mà học để thực sự hiểu Toán.”", F_SB_30, 860)
    for idx, ln in enumerate(qlines):
        dq.text(((940 - F_SB_30.getlength(ln)) / 2, 26 + idx * 46), ln, font=F_SB_30, fill=C_WHITE + (255,))
    s02_quote_np = np.array(s02_quote)

    # Pre-render Scene 03 (4 guided beats) & Scene 04 (4 guided beats) headers and bottom checklists
    S3_BEATS = [
        ("BƯỚC 1 · HỌC THEO CHƯƠNG", "Học bài bản từ nền tảng đến lớp 12.", "26 bài học · Lọc trạng thái · Ưu tiên bài Mất gốc", "learn"),
        ("BƯỚC 2 · LUYỆN TẬP THEO DẠNG", "Chọn đúng dạng, đúng mức độ.", "Mỗi câu hỏi kèm lời giải chi tiết 7 bước dễ hiểu", "practice"),
        ("BƯỚC 3 · ĐỀ THI CHUẨN 3 PHẦN", "Làm quen cấu trúc thi thật 90 phút.", "12 TN + 4 Đúng/Sai + 6 Trả lời ngắn · Đề giữa kì & cuối kì lớp 12", "exams"),
        ("BƯỚC 4 · GIA SƯ AI", "Gỡ rối ngay khi gặp bài khó.", "Nhập đề hoặc đính kèm ảnh · Gợi ý từng bước từ con số 0", "tutor"),
    ]
    S3_CHECKS = ["Học theo chương", "Luyện tập 7 bước", "Đề chuẩn 3 dạng thức", "Gia sư AI từng bước"]

    S4_BEATS = [
        ("BƯỚC 5 · MÁY TÍNH CASIO", "Làm chủ fx-580VN X & fx-880BTG.", "Chọn đúng dòng máy và lọc hướng dẫn bấm máy theo dạng bài", "casio"),
        ("BƯỚC 6 · MÔ PHỎNG CASIO TƯƠNG TÁC", "Thực hành trực tiếp ngay trên web.", "Nhập biểu thức bằng bàn phím · Chuyển dạng phân số/căn phím S-D", "casio_sim"),
        ("BƯỚC 7 · THỐNG KÊ HỌC TẬP", "Nhìn rõ điểm mạnh và lỗi hay gặp.", "Độ chính xác từng bài · Lịch sử điểm số · Dạng hay sai nhất", "stats"),
        ("BƯỚC 8 · PHÒNG LUYỆN KHẮC PHỤC 10X", "Tự động gom và xóa sạch lỗ hổng.", "Luyện đủ 10 câu đúng cho mỗi dạng yếu đến khi làm chủ", "remedial"),
    ]
    S4_CHECKS = ["05. Chuyên đề Casio", "06. Mô phỏng Casio", "07. Thống kê học tập", "08. Khắc phục 10x"]

    def make_beat_header(badge, title, detail):
        im = Image.new("RGBA", (960, 290), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        draw_pill_badge(d, 0, 4, badge)
        tlines = wrap_text(title, F_EB_48, 950)
        y = 70
        for ln in tlines:
            d.text((0, y), ln, font=F_EB_48, fill=C_WHITE + (255,))
            y += 58
        dlines = wrap_text(detail, F_M_26, 950)
        y += 8
        for ln in dlines:
            d.text((0, y), ln, font=F_M_26, fill=C_MUTED + (255,))
            y += 38
        return np.array(im)

    def make_checklist_strip(items, active_idx, footer_line=None):
        h_box = 166 + (54 if footer_line else 0)
        im = Image.new("RGBA", (960, h_box), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        cw = 470
        for idx, label in enumerate(items):
            col_i, row_i = idx % 2, idx // 2
            x = col_i * (cw + 20)
            y = row_i * 80
            act = idx == active_idx
            fill = (32, 66, 130, 215) if act else (16, 27, 53, 185)
            border = (34, 211, 238, 225) if act else (148, 163, 184, 58)
            d.rounded_rectangle((x, y, x + cw, y + 66), radius=16, fill=fill, outline=border, width=2)
            prefix = "▸  " if act else "•  "
            d.text((x + 22, y + 17), safe_text(prefix + label), font=F_SB_26 if act else F_M_26, fill=(C_WHITE if act else C_MUTED) + (255,))
        if footer_line:
            fl = safe_text(footer_line)
            tw = F_SB_26.getlength(fl)
            d.text(((960 - tw) / 2, 174), fl, font=F_SB_26, fill=C_CYAN + (255,))
        return np.array(im)

    s3_headers = [make_beat_header(b, t, d) for b, t, d, _ in S3_BEATS]
    s3_strips = [make_checklist_strip(S3_CHECKS, i, "Học đúng trọng tâm · Luyện tập có định hướng · Được hỗ trợ khi cần.") for i in range(4)]

    s4_headers = [make_beat_header(b, t, d) for b, t, d, _ in S4_BEATS]
    s4_strips = [make_checklist_strip(S4_CHECKS, i, "Hiểu kiến thức – Làm chủ công cụ – Nhận diện lỗ hổng.") for i in range(4)]

    # Pre-render Scene 05 Header & 4 Journey Stage Cards
    s05_hdr = Image.new("RGBA", (960, 170), (0, 0, 0, 0))
    d5 = ImageDraw.Draw(s05_hdr)
    draw_pill_badge(d5, 0, 0, "HÀNH TRÌNH CHINH PHỤC TOÁN HỌC")
    for idx, ln in enumerate(wrap_text("Rõ ràng và chủ động qua 4 bước khép kín", F_EB_48, 950)):
        d5.text((0, 62 + idx * 54), ln, font=F_EB_48, fill=C_WHITE + (255,))
    s05_hdr_np = np.array(s05_hdr)

    JOURNEY = [
        ("01", "Khám phá kiến thức", "Học bài bản theo từng chương từ nền tảng"),
        ("02", "Luyện tập có định hướng", "Chọn dạng toán, mức độ kèm lời giải 7 bước"),
        ("03", "Đánh giá năng lực", "Thi thử chuẩn 3 phần & đo Tỷ lệ Hoàn hảo"),
        ("04", "Cải thiện mỗi ngày", "Xóa lỗ hổng 10x · Thăng hạng Lộ trình 6 bậc"),
    ]
    def make_journey_card(num, title, desc, lit):
        im = Image.new("RGBA", (960, 122), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        bg = (16, 31, 62, 228) if lit else (16, 27, 53, 130)
        bd = (34, 211, 238, 195) if lit else (148, 163, 184, 52)
        d.rounded_rectangle((0, 0, 959, 121), radius=20, fill=bg, outline=bd, width=2)
        ccol = C_BLUE if lit else (30, 41, 59)
        d.ellipse((24, 31, 84, 91), fill=ccol + (255,), outline=C_CYAN + (235,) if lit else (71, 85, 105, 180), width=3)
        nw = F_B_32.getlength(num)
        d.text((54 - nw / 2, 40), num, font=F_B_32, fill=C_WHITE + (255,))
        d.text((110, 22), title, font=F_B_32, fill=(C_WHITE if lit else C_MUTED) + (255,))
        d.text((110, 68), desc, font=F_M_22, fill=(C_CYAN if lit else (148, 163, 184)) + (255,))
        return np.array(im)

    s05_cards_lit = [make_journey_card(n, t, desc, True) for n, t, desc in JOURNEY]
    s05_cards_dim = [make_journey_card(n, t, desc, False) for n, t, desc in JOURNEY]

    # Pre-render Scene 06 Brand Ending Text + URL Pill
    s06_text = Image.new("RGBA", (960, 390), (0, 0, 0, 0))
    d6 = ImageDraw.Draw(s06_text)
    t1 = "MATHTUTOR"
    d6.text(((960 - F_EB_62.getlength(t1)) / 2, 10), t1, font=F_EB_62, fill=C_WHITE + (255,))
    t2 = "Học Toán từ con số 0"
    d6.text(((960 - F_B_44.getlength(t2)) / 2, 98), t2, font=F_B_44, fill=C_CYAN + (255,))
    for idx, ln in enumerate(wrap_text("Biến việc học Toán thành hành trình chinh phục.", F_SB_30, 860)):
        d6.text(((960 - F_SB_30.getlength(ln)) / 2, 174 + idx * 44), ln, font=F_SB_30, fill=C_MUTED + (255,))
    # CTA pill
    url_txt = "https://mathtutor-thptnd.vercel.app/"
    uw = int(F_B_32.getlength(url_txt)) + 88
    ux = (960 - uw) // 2
    d6.rounded_rectangle((ux, 290, ux + uw, 370), radius=40, fill=(24, 52, 108, 225), outline=(34, 211, 238, 235), width=3)
    d6.text(((960 - F_B_32.getlength(url_txt)) / 2, 310), url_txt, font=F_B_32, fill=C_WHITE + (255,))
    s06_text_np = np.array(s06_text)

    # Helper to render a single scene at exact time t
    s0_end = scenes[0]["endSec"]
    s1_start, s1_end = scenes[1]["startSec"], scenes[1]["endSec"]
    s2_start, s2_end = scenes[2]["startSec"], scenes[2]["endSec"]
    s2_beats = scenes[2]["beats"]
    s3_start, s3_end = scenes[3]["startSec"], scenes[3]["endSec"]
    s3_beats = scenes[3]["beats"]
    s4_start, s4_end = scenes[4]["startSec"], scenes[4]["endSec"]
    s5_start, s5_end = scenes[5]["startSec"], scenes[5]["endSec"]

    def render_scene(scene_idx, t):
        if scene_idx == 0:
            # Scene 01: Slow cinematic push-in on study desk + 3 staggered hook lines
            prog = min(1.0, max(0.0, t / max(0.1, s0_end)))
            zoom = 1.00 + 0.10 * prog
            cw, ch = int(s01_big.shape[1] / zoom), int(s01_big.shape[0] / zoom)
            cx = (s01_big.shape[1] - cw) // 2
            cy = int((s01_big.shape[0] - ch) * (0.45 + 0.08 * prog))
            crop = s01_big[cy:cy + ch, cx:cx + cw]
            frame = cv2.resize(crop, (W, H), interpolation=cv2.INTER_LINEAR)
            paste_rgba_np(frame, scrim, 0, 0, 1.0)
            draw_particles_np(frame, t)
            paste_rgba_np(frame, s01_eyebrow_np, 0, 130, ease_out_cubic(t / 0.5))

            a1 = ease_out_cubic((t - 0.15) / 0.6)
            a2 = ease_out_cubic((t - 2.60) / 0.6)
            a3 = ease_out_cubic((t - 5.05) / 0.6)
            paste_rgba_np(frame, s01_q1, 64, 245 + (1.0 - a1) * 28, a1)
            paste_rgba_np(frame, s01_q2, 64, 385 + (1.0 - a2) * 28, a2)
            paste_rgba_np(frame, s01_q3, 64, 520 + (1.0 - a3) * 28, a3)
            return frame

        if scene_idx == 1:
            # Scene 02: Platform Transformation + New Official Circular Avatar + Real Home UI
            lt = max(0.0, t - s1_start)
            frame = bg_center.copy()
            draw_particles_np(frame, t)
            a_logo = ease_out_cubic(lt / 0.65)
            a_ui = ease_out_cubic((lt - 0.55) / 0.75)
            a_q = ease_out_cubic((lt - 1.50) / 0.75)
            paste_rgba_np(frame, avt_156, (W - avt_156.shape[1]) // 2, 135 + (1.0 - a_logo) * 32, a_logo)
            paste_rgba_np(frame, s02_title_np, 0, 350 + (1.0 - a_logo) * 24, a_logo)
            ui = ui_frames["home"]
            paste_rgba_np(frame, ui, (W - ui.shape[1]) // 2, 575 + (1.0 - a_ui) * 55, a_ui)
            paste_rgba_np(frame, s02_quote_np, (W - 940) // 2, 1330 + (1.0 - a_q) * 24, a_q)
            return frame

        if scene_idx in (2, 3):
            is_s3 = scene_idx == 2
            beats = s2_beats if is_s3 else s3_beats
            sc_end = s2_end if is_s3 else s3_end
            headers = s3_headers if is_s3 else s4_headers
            strips = s3_strips if is_s3 else s4_strips
            beat_specs = S3_BEATS if is_s3 else S4_BEATS

            b_idx = 0
            for i in range(len(beats)):
                if t >= beats[i]:
                    b_idx = i
            b_start = beats[b_idx]
            b_end = beats[b_idx + 1] if b_idx + 1 < len(beats) else sc_end
            lt = max(0.0, t - b_start)
            b_prog = min(1.0, lt / max(0.1, b_end - b_start))

            frame = (bg_left if b_idx % 2 == 0 else bg_right).copy()
            draw_particles_np(frame, t)

            # Top 4-segment progress bar
            seg_w = 226
            gap = 18
            bx0 = 60
            for i in range(4):
                sx = bx0 + i * (seg_w + gap)
                frame[142:150, sx:sx + seg_w] = (34, 48, 76)
                if i < b_idx:
                    frame[142:150, sx:sx + seg_w] = C_CYAN
                elif i == b_idx:
                    fill_w = max(8, int(seg_w * b_prog))
                    frame[142:150, sx:sx + fill_w] = C_BLUE
                    frame[142:150, max(sx, sx + fill_w - 14):sx + fill_w] = C_CYAN

            a_in = ease_out_cubic(lt / 0.55)
            slide_x = (1.0 - a_in) * 56
            paste_rgba_np(frame, headers[b_idx], 60 + slide_x, 182, a_in)
            ui = ui_frames[beat_specs[b_idx][3]]
            paste_rgba_np(frame, ui, (W - ui.shape[1]) // 2 + slide_x * 0.65, 520 + (1.0 - a_in) * 26, a_in)
            paste_rgba_np(frame, strips[b_idx], 60, 1265, 1.0)
            return frame

        if scene_idx == 4:
            # Scene 05: 4-Stage Learning Journey + Real 6-Tier Roadmap
            lt = max(0.0, t - s4_start)
            dur = max(0.1, s4_end - s4_start)
            prog = min(1.0, lt / dur)
            frame = bg_center.copy()
            draw_particles_np(frame, t)

            a_hdr = ease_out_cubic(lt / 0.5)
            paste_rgba_np(frame, s05_hdr_np, 60, 145 + (1.0 - a_hdr) * 24, a_hdr)

            # Vertical animated progress line behind badges
            spine_x = 112
            spine_y0, spine_y1 = 390, 825
            frame[spine_y0:spine_y1, spine_x:spine_x + 5] = (38, 54, 84)
            lit_h = int((spine_y1 - spine_y0) * ease_in_out(min(1.0, prog * 1.25)))
            if lit_h > 0:
                frame[spine_y0:spine_y0 + lit_h, spine_x:spine_x + 5] = C_CYAN

            for idx in range(4):
                reveal_t = idx * 2.1 + 0.3
                lit = lt >= reveal_t
                a_c = ease_out_cubic((lt - reveal_t) / 0.5) if lit else 0.45
                card = s05_cards_lit[idx] if lit else s05_cards_dim[idx]
                cy = 340 + idx * 140
                cx = 60 + ((1.0 - a_c) * 32 if lit else 0)
                paste_rgba_np(frame, card, cx, cy, min(1.0, max(0.45, a_c)))

            a_rm = ease_out_cubic((lt - 1.2) / 0.7)
            rm = ui_frames["roadmap"]
            paste_rgba_np(frame, rm, (W - rm.shape[1]) // 2, 950 + (1.0 - a_rm) * 35, a_rm)
            return frame

        # Scene 06: Brand Ending with official circular avt.png + subtle breathing glow + CTA
        lt = max(0.0, t - s5_start)
        frame = s06_bg.copy()
        draw_particles_np(frame, t)
        a_logo = ease_out_cubic(lt / 0.7)
        a_txt = ease_out_cubic((lt - 0.55) / 0.7)
        pulse = 1.0 + 0.025 * math.sin(lt * 2.6)
        av_w = int(round(avt_252.shape[1] * pulse))
        av_h = int(round(avt_252.shape[0] * pulse))
        av_scaled = cv2.resize(avt_252, (av_w, av_h), interpolation=cv2.INTER_LINEAR)
        paste_rgba_np(frame, av_scaled, (W - av_w) // 2, 340 + (1.0 - a_logo) * 36, a_logo)
        paste_rgba_np(frame, s06_text_np, (W - 960) // 2, 745 + (1.0 - a_txt) * 32, a_txt)
        return frame

    # Determine active scene & cross-dissolve blend (0.45s smooth transition)
    TRANS_SEC = 0.45
    scene_bounds = [(sc["startSec"], sc["endSec"]) for sc in scenes]

    # Pick 6 representative frames to save for visual verification
    verify_times = [
        ("s01-hook.png", 5.8),
        ("s02-transformation.png", 11.5),
        ("s03-learn-exams.png", 42.5),
        ("s04-casio-sim.png", 76.5),
        ("s05-journey.png", 109.0),
        ("s06-ending.png", 121.5),
    ]
    verify_frames = {int(round(vt * FPS)): name for name, vt in verify_times}

    silent_mp4 = OUT_DIR / "mathtutor-promo-silent.mp4"
    sfx_mp4 = OUT_DIR / "mathtutor-promo-sfx.mp4"

    # Start ffmpeg encoder piping raw RGB24 + Voiceover -> mathtutor-promo-silent.mp4
    cmd_silent = [
        FFMPEG, "-y",
        "-f", "rawvideo", "-vcodec", "rawvideo",
        "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
        "-i", "-",
        "-i", str(VOICE_MP3),
        "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "libx264", "-preset", "fast", "-crf", "19", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
        "-movflags", "+faststart",
        "-t", f"{tl['totalSec']:.3f}",
        str(silent_mp4),
    ]
    proc = subprocess.Popen(cmd_silent, stdin=subprocess.PIPE, stderr=subprocess.PIPE)

    sub_idx = 0
    for f in range(total_frames):
        t = f / FPS
        sc_idx = 0
        for i, (s0, s1) in enumerate(scene_bounds):
            if t >= s0:
                sc_idx = i

        frame = render_scene(sc_idx, t)

        # Smooth cross-dissolve at scene transition boundaries
        if sc_idx > 0:
            s_start = scene_bounds[sc_idx][0]
            if t - s_start < TRANS_SEC:
                blend = ease_in_out((t - s_start) / TRANS_SEC)
                prev_frame = render_scene(sc_idx - 1, t)
                frame = cv2.addWeighted(prev_frame, 1.0 - blend, frame, blend, 0.0)

        # Active subtitle lookup (exact Scribe v3 timestamps)
        while sub_idx < len(subtitles) and subtitles[sub_idx]["end"] < t - 0.05:
            sub_idx += 1
        if sub_idx < len(subtitles):
            cue = subtitles[sub_idx]
            if cue["start"] - 0.04 <= t <= cue["end"] + 0.08:
                fade_in = min(1.0, (t - (cue["start"] - 0.04)) / 0.14)
                fade_out = min(1.0, ((cue["end"] + 0.08) - t) / 0.14)
                draw_subtitle(frame, cue["text"], alpha=max(0.0, min(fade_in, fade_out)))

        # Crisp final fade-out on last 0.6s
        if f >= total_frames - 18:
            fade = max(0.0, (total_frames - 1 - f) / 18.0)
            frame = (frame.astype(np.float32) * fade).astype(np.uint8)

        if f in verify_frames:
            Image.fromarray(frame).save(VERIFY_DIR / verify_frames[f])

        proc.stdin.write(frame.tobytes())
        if f % 400 == 0 or f == total_frames - 1:
            print(f"  Rendered frame {f + 1}/{total_frames} ({(f + 1) * 100 / total_frames:.1f}%) [{time.time() - t0:.1f}s]", flush=True)

    proc.stdin.close()
    err = proc.stderr.read().decode("utf-8", errors="ignore")
    ret = proc.wait()
    if ret != 0:
        print("FFmpeg Silent failed:\n", err[-1500:])
        sys.exit(ret)
    print(f"Created {silent_mp4} ({silent_mp4.stat().st_size / (1024*1024):.2f} MB)")

    # Now build SFX version: stream-copy H.264 video + mix Voice + Looped Ambient Bed + 6 exact Scene-Entry SFX!
    sfx_events = [
        (0.00, "whoosh.mp3", 0.18),
        (scenes[1]["startSec"], "whip.mp3", 0.15),
        (scenes[2]["startSec"], "pageTurn.mp3", 0.20),
        (scenes[3]["startSec"], "whip.mp3", 0.16),
        (scenes[4]["startSec"], "whoosh.mp3", 0.18),
        (scenes[5]["startSec"], "whoosh.mp3", 0.20),
    ]

    cmd_sfx = [
        FFMPEG, "-y",
        "-i", str(silent_mp4),                                    # 0: H.264 video
        "-i", str(VOICE_MP3),                                     # 1: Vietnamese voiceover
        "-stream_loop", "-1", "-i", str(AUDIO_DIR / "ambient-loop.mp3"),  # 2: Seamless ambient underscore
    ]
    for _, fname, _ in sfx_events:
        cmd_sfx += ["-i", str(AUDIO_DIR / fname)]                 # 3..8: 6 transition SFX

    total_s = tl["totalSec"]
    end_start = scenes[5]["startSec"]
    fc_parts = [
        "[1:a]aresample=48000,volume=1.05[vo]",
        # Gentle ambient bed (0.14 during narration, rising softly to 0.22 on finale, clean fade in/out)
        f"[2:a]aresample=48000,atrim=0:{total_s:.3f},afade=t=in:st=0:d=2.0,afade=t=out:st={total_s - 2.6:.3f}:d=2.6,"
        f"volume='if(gte(t,{end_start:.2f}),0.22,0.14)':eval=frame[amb]",
    ]
    mix_inputs = ["[vo]", "[amb]"]
    for i, (st, _, vol) in enumerate(sfx_events):
        delay_ms = int(round(st * 1000))
        tag = f"sfx{i}"
        fc_parts.append(
            f"[{3 + i}:a]aresample=48000,volume={min(vol, 0.25):.2f},adelay={delay_ms}|{delay_ms}[{tag}]"
        )
        mix_inputs.append(f"[{tag}]")

    fc_parts.append(
        f"{''.join(mix_inputs)}amix=inputs={len(mix_inputs)}:duration=longest:normalize=0,alimiter=limit=0.95[aout]"
    )

    cmd_sfx += [
        "-filter_complex", ";".join(fc_parts),
        "-map", "0:v:0", "-map", "[aout]",
        "-c:v", "copy",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
        "-movflags", "+faststart",
        "-t", f"{total_s:.3f}",
        str(sfx_mp4),
    ]
    res = subprocess.run(cmd_sfx, capture_output=True, text=True)
    if res.returncode != 0:
        print("FFmpeg SFX failed:\n", res.stderr[-1500:])
        sys.exit(res.returncode)
    print(f"Created {sfx_mp4} ({sfx_mp4.stat().st_size / (1024*1024):.2f} MB)")
    print(f"Total render time: {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
