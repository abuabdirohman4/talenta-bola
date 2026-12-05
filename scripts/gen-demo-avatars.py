#!/usr/bin/env python3
"""Generator deterministik 24 avatar kartun datar anak laki-laki untuk seed demo."""

from __future__ import annotations

import base64
import io
import json
from pathlib import Path
from PIL import Image, ImageDraw

CANVAS = 640
TARGET = 160
MAX_PNG_BYTES = 40 * 1024
LANCZOS = getattr(Image, "Resampling", Image).LANCZOS

# 12 variasi latar pastel (latar penuh, lingkaran dalam)
PASTEL_BACKGROUNDS: list[tuple[str, str]] = [
    ("#E0F2FE", "#BAE6FD"),  # biru langit
    ("#FEF3C7", "#FDE68A"),  # kuning hangat
    ("#EDE9FE", "#DDD6FE"),  # lavender lembut
    ("#FFEDD5", "#FED7AA"),  # persik pastel
    ("#DCFCE7", "#BBF7D0"),  # hijau mint
    ("#FFE4E6", "#FECDD3"),  # merah muda lembut
    ("#E0E7FF", "#C7D2FE"),  # periwinkle
    ("#CCFBF1", "#99F6E4"),  # pirus muda
    ("#FAE8FF", "#F5D0FE"),  # anggrek pastel
    ("#FEF9C3", "#FEF08A"),  # lemon lembut
    ("#DBEAFE", "#BFDBFE"),  # biru muda
    ("#F3E8FF", "#E9D5FF"),  # ungu muda
]

# 5 variasi warna kulit (kuning langsat sampai sawo matang): (utama, bayangan)
SKIN_TONES: list[tuple[str, str]] = [
    ("#F6D5B0", "#E2B88C"),  # kuning langsat terang
    ("#ECC096", "#D6A376"),  # kuning langsat hangat
    ("#DFAA78", "#C78D59"),  # sawo muda
    ("#C98E5B", "#AF7342"),  # sawo matang sedang
    ("#AE7242", "#93592C"),  # sawo matang gelap
]

HAIR_SHADES: list[tuple[str, str]] = [
    ("#1C1917", "#292524"),  # hitam arang
    ("#261E1B", "#382C27"),  # hitam kecokelatan
    ("#382417", "#4D3322"),  # cokelat tua gelap
]

JERSEY_GREEN = "#059669"
JERSEY_SEAM = "#047857"


def rgba(hex_color: str, alpha: int = 255) -> tuple[int, int, int, int]:
    h = hex_color.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), alpha)


def draw_round_line(
    draw: ImageDraw.ImageDraw,
    p0: tuple[int, int],
    p1: tuple[int, int],
    color: tuple[int, int, int, int],
    width: int,
) -> None:
    draw.line([p0, p1], fill=color, width=width)
    r = width // 2
    for px, py in (p0, p1):
        draw.ellipse([px - r, py - r, px + r, py + r], fill=color)


def draw_hair(
    draw: ImageDraw.ImageDraw,
    style: int,
    hair_main: tuple[int, int, int, int],
    hair_hi: tuple[int, int, int, int],
    skin_main: tuple[int, int, int, int],
) -> None:
    if style == 0:
        # Gaya 0: pendek rata
        draw.pieslice([178, 118, 462, 326], start=180, end=360, fill=hair_main)
        draw.polygon([(182, 208), (206, 208), (198, 272), (184, 266)], fill=hair_main)
        draw.polygon([(434, 208), (458, 208), (456, 266), (442, 272)], fill=hair_main)
        draw.rounded_rectangle([186, 186, 454, 224], radius=12, fill=hair_main)
        draw.polygon([(366, 225), (376, 205), (386, 225)], fill=skin_main)
        draw.arc([226, 136, 414, 204], start=200, end=340, fill=hair_hi, width=10)
    elif style == 1:
        # Gaya 1: jabrik / segitiga
        draw.pieslice([180, 126, 460, 316], start=180, end=360, fill=hair_main)
        draw.polygon([(182, 210), (206, 210), (196, 272), (184, 266)], fill=hair_main)
        draw.polygon([(434, 210), (458, 210), (456, 266), (444, 272)], fill=hair_main)
        spikes = [
            [(194, 178), (220, 108), (262, 156)],
            [(238, 156), (274, 86), (314, 148)],
            [(290, 148), (326, 78), (362, 148)],
            [(338, 148), (382, 90), (412, 158)],
            [(386, 158), (432, 114), (452, 180)],
        ]
        for tri in spikes:
            draw.polygon(tri, fill=hair_main)
        fringe = [
            [(210, 206), (232, 226), (256, 206)],
            [(276, 204), (302, 226), (326, 204)],
            [(346, 204), (370, 224), (394, 204)],
        ]
        for tri in fringe:
            draw.polygon(tri, fill=hair_main)
    elif style == 2:
        # Gaya 2: cepak tipis
        draw.pieslice([182, 130, 458, 304], start=180, end=360, fill=hair_main)
        draw.ellipse([204, 188, 436, 286], fill=skin_main)
        draw.polygon([(184, 204), (206, 204), (196, 270), (184, 264)], fill=hair_main)
        draw.polygon([(434, 204), (456, 204), (456, 264), (444, 270)], fill=hair_main)
        draw.arc([228, 146, 412, 208], start=200, end=340, fill=hair_hi, width=8)
    elif style == 3:
        # Gaya 3: keriting bulatan
        draw.pieslice([180, 124, 460, 310], start=180, end=360, fill=hair_main)
        curls = [
            (224, 152, 40),
            (272, 132, 44),
            (320, 124, 46),
            (368, 132, 44),
            (416, 152, 40),
            (196, 194, 34),
            (234, 184, 36),
            (278, 178, 36),
            (320, 176, 36),
            (362, 178, 36),
            (406, 184, 36),
            (444, 194, 34),
            (190, 234, 24),
            (450, 234, 24),
        ]
        for cx, cy, r in curls:
            draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=hair_main)
        for cx, cy, r in curls[:5]:
            ir = r - 12
            draw.arc([cx - ir, cy - ir, cx + ir, cy + ir], start=200, end=330, fill=hair_hi, width=6)
    else:
        # Gaya 4: topi / peci hitam
        draw.polygon([(184, 200), (210, 200), (198, 272), (184, 266)], fill=hair_main)
        draw.polygon([(430, 200), (456, 200), (456, 266), (442, 272)], fill=hair_main)
        peci_black = rgba("#18181B")
        peci_band = rgba("#27272A")
        peci_gold = rgba("#D97706")
        draw.ellipse([194, 104, 446, 136], fill=peci_black)
        draw.polygon([(180, 214), (194, 118), (446, 118), (460, 214)], fill=peci_black)
        draw.rounded_rectangle([178, 200, 462, 216], radius=6, fill=peci_band)
        draw.line([(196, 198), (444, 198)], fill=peci_gold, width=4)


def render_avatar(idx: int) -> str:
    bg_outer_hex, bg_inner_hex = PASTEL_BACKGROUNDS[idx % len(PASTEL_BACKGROUNDS)]
    skin_hex, shadow_hex = SKIN_TONES[idx % len(SKIN_TONES)]
    hair_style = (idx // 5) % 5
    hair_hex, hair_hi_hex = HAIR_SHADES[(idx * 3 + idx // 5) % len(HAIR_SHADES)]
    brow_var = idx % 3
    smile_var = (idx // 3) % 3

    skin_main = rgba(skin_hex)
    skin_shadow = rgba(shadow_hex)
    hair_main = rgba(hair_hex)
    hair_hi = rgba(hair_hi_hex)

    img = Image.new("RGB", (CANVAS, CANVAS), rgba(bg_outer_hex)[:3])
    draw = ImageDraw.Draw(img, "RGBA")

    # 1. Lingkaran pastel latar
    draw.ellipse([44, 44, 596, 596], fill=rgba(bg_inner_hex))

    # 2. Kaus bola hijau emerald #059669 + aksen bahu + kerah putih
    draw.ellipse([108, 454, 532, 790], fill=rgba(JERSEY_GREEN))
    draw.polygon([(164, 516), (186, 502), (222, 566), (200, 580)], fill=rgba("#FFFFFF", 220))
    draw.polygon([(476, 516), (454, 502), (418, 566), (440, 580)], fill=rgba("#FFFFFF", 220))
    draw.line([(208, 536), (188, 640)], fill=rgba(JERSEY_SEAM), width=6)
    draw.line([(432, 536), (452, 640)], fill=rgba(JERSEY_SEAM), width=6)
    draw.polygon([(244, 468), (320, 538), (396, 468), (368, 450), (272, 450)], fill=rgba("#FFFFFF"))

    # 3. Leher + bayangan dagu
    draw.rectangle([282, 396, 358, 474], fill=skin_main)
    draw.polygon([(282, 472), (320, 506), (358, 472)], fill=skin_main)
    draw.ellipse([278, 402, 362, 456], fill=skin_shadow)

    # 4. Telinga kecil kiri & kanan
    draw.ellipse([156, 268, 208, 334], fill=skin_main)
    draw.ellipse([168, 282, 198, 320], fill=skin_shadow)
    draw.ellipse([432, 268, 484, 334], fill=skin_main)
    draw.ellipse([442, 282, 472, 320], fill=skin_shadow)

    # 5. Kepala oval
    draw.ellipse([186, 138, 454, 434], fill=skin_main)

    # 6. Rambut / peci (5 gaya)
    draw_hair(draw, hair_style, hair_main, hair_hi, skin_main)

    # 7. Alis
    dy_out = (-3, 0, 3)[brow_var]
    dy_in = (2, 0, -2)[brow_var]
    draw_round_line(draw, (244, 255 + dy_out), (284, 252 + dy_in), hair_main, 10)
    draw_round_line(draw, (356, 252 + dy_in), (396, 255 + dy_out), hair_main, 10)

    # 8. Mata titik hitam dengan kilau putih kecil
    eye_black = rgba("#18181B")
    white = rgba("#FFFFFF")
    draw.ellipse([249, 275, 283, 309], fill=eye_black)
    draw.ellipse([357, 275, 391, 309], fill=eye_black)
    draw.ellipse([255, 280, 267, 292], fill=white)
    draw.ellipse([363, 280, 375, 292], fill=white)

    # 9. Pipi merona tipis + hidung kecil + senyum busur
    blush = (244, 114, 130, 72)
    draw.ellipse([210, 314, 260, 344], fill=blush)
    draw.ellipse([380, 314, 430, 344], fill=blush)
    draw.arc([310, 310, 330, 328], start=20, end=160, fill=skin_shadow, width=6)

    sw = 32 + smile_var * 5
    draw.arc([320 - sw, 326, 320 + sw, 374], start=18, end=162, fill=rgba("#572818"), width=10)

    small = img.resize((TARGET, TARGET), resample=LANCZOS)
    buf = io.BytesIO()
    small.save(buf, format="PNG", optimize=True)
    png_bytes = buf.getvalue()
    if len(png_bytes) >= MAX_PNG_BYTES:
        raise RuntimeError(f"Avatar #{idx} melebihi batas 40 KB ({len(png_bytes)} bytes)")
    encoded = base64.b64encode(png_bytes).decode("ascii")
    return f"data:image/png;base64,{encoded}"


def main() -> None:
    avatars = [render_avatar(idx) for idx in range(24)]
    out_path = Path(__file__).parent / "demo-avatars.json"
    out_path.write_text(json.dumps(avatars, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
