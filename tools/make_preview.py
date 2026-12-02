# -*- coding: utf-8 -*-
"""用真实产物生成 docs/preview.png（一览图）

为什么不复用 tools/build.mjs 的一览图：那条线是从 SVG 矢量渲染的，
现在真正装进系统的是从原帖位图复刻的 .cur，两者不一样，
预览图和实物必须一致，所以这里直接读 src/theme/derived/*-256.png。

用法：python tools/make_preview.py
"""

import os
import struct

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DERIVED = os.path.join(ROOT, "src", "theme", "derived")
DIST = os.path.join(ROOT, "dist", "Windows", "水豚噜噜光标")
OUT = os.path.join(ROOT, "docs", "preview.png")

ROLES = [
    ("Arrow", "正常选择"), ("Help", "帮助选择"), ("AppStarting", "后台运行"),
    ("Wait", "忙碌等待"), ("Crosshair", "精确选择"), ("IBeam", "文本选择"),
    ("NWPen", "手写输入"), ("No", "不可用"), ("SizeNS", "垂直调整"),
    ("SizeWE", "水平调整"), ("SizeNWSE", "对角调整 ↘"), ("SizeNESW", "对角调整 ↗"),
    ("SizeAll", "移动"), ("Hand", "链接选择"), ("UpArrow", "复制备用"),
    ("Pin", "位置选择"), ("Person", "个人选择"),
]

CELL, PAD, COLS = 128, 12, 6
BG = (252, 249, 242)
CARD = (255, 255, 255)
INK = (74, 60, 44)


def load_frame(role):
    """优先读 256 档 PNG；Pin/Person 没有海报素材，从 .cur 里取最大一帧。"""
    png = os.path.join(DERIVED, f"{role}-256.png")
    if os.path.exists(png):
        return Image.open(png).convert("RGBA")
    cur = os.path.join(DIST, f"{role}.cur")
    if not os.path.exists(cur):
        return None
    raw = open(cur, "rb").read()
    cnt = struct.unpack("<HHH", raw[:6])[2]
    best = None
    for i in range(cnt):
        w, h, _, _, hx, hy, size, off = struct.unpack("<BBBBHHII", raw[6 + 16 * i: 22 + 16 * i])
        w = w or 256
        blob = raw[off:off + size]
        hdr = struct.unpack("<IiiHHIIiiII", blob[:40])
        bw, bh = hdr[1], hdr[2] // 2
        px = np.frombuffer(blob[40:40 + bw * bh * 4], np.uint8).reshape(bh, bw, 4)[::-1]
        img = Image.fromarray(px[:, :, [2, 1, 0, 3]], "RGBA")
        if best is None or w > best[0]:
            best = (w, img)
    return best[1] if best else None


def main():
    rows = (len(ROLES) + COLS - 1) // COLS
    W = COLS * (CELL + PAD) + PAD
    H = rows * (CELL + PAD + 16) + PAD
    # 标签用系统中文字体，Pillow 默认字体没有中文字形（会显示成方块）
    font = None
    for name in ("msyh.ttc", "msyhl.ttc", "simhei.ttf", "simsun.ttc"):
        p = os.path.join(os.environ.get("WINDIR", r"C:\Windows"), "Fonts", name)
        if os.path.exists(p):
            try:
                font = ImageFont.truetype(p, 13)
                break
            except OSError:
                pass

    sheet = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(sheet)

    for i, (role, label) in enumerate(ROLES):
        c, r = i % COLS, i // COLS
        x = PAD + c * (CELL + PAD)
        y = PAD + r * (CELL + PAD + 16)
        draw.rounded_rectangle([x, y, x + CELL, y + CELL], radius=10, fill=CARD)

        img = load_frame(role)
        if img is not None:
            side = CELL - 18
            thumb = img.resize((side, side), Image.LANCZOS)
            base = Image.new("RGBA", (side, side), (0, 0, 0, 0))
            base.alpha_composite(thumb)
            sheet.paste(base, (x + 9, y + 9), base)
        draw.text((x + 4, y + CELL + 2), label, fill=INK, font=font)

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    sheet.save(OUT)
    print(f"一览图 → docs/preview.png  {sheet.width}x{sheet.height}")


if __name__ == "__main__":
    main()

