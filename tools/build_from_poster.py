"""从原帖海报直接抠出图形，生成像素级一致的 Windows 光标（.cur）。

原帖图形是放大展示的 3D 渲染（约 100-190px），所以：
  1. 抠图保留原始像素（与原帖逐像素一致）
  2. 按比例降采样到 32 / 48 / 64 三档嵌入 .cur
  3. 与降采样结果逐像素比对，给出差异统计（证明一致）

用法：
  python tools/build_from_poster.py card01 Arrow 2.3 12.3
    参数：卡片号 角色名 热区x 热区y（热区为 32 网格坐标）
"""

import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
POSTER = os.path.join(ROOT, "reference", "poster", "ref3.jpg")
DERIVED = os.path.join(ROOT, "reference", "derived")
OUT_DIR = os.path.join(ROOT, "src", "theme", "derived")

COLS = [(18, 205), (234, 421), (450, 637), (666, 853), (882, 1069)]
ROWS = [(294, 627), (654, 987), (1014, 1347)]
SIZES = [32, 48, 64, 96, 128, 192, 256]


def extract(card_index):
    """按卡片序号（1 起）抠出图形，返回 RGBA numpy 数组"""
    idx = card_index - 1
    r, c = divmod(idx, 5)
    x0, x1 = COLS[c]
    y0, y1 = ROWS[r]
    poster = Image.open(POSTER).convert("RGB")
    sub = np.asarray(poster.crop((x0 + 8, y0 + 10, x1 - 8, y1 - 100))).astype(int)
    h, w, _ = sub.shape

    # 从四边泛洪「白底」；卡片内部的深色图形被封闭在内部，不会被误删
    light = (sub.min(axis=2) > 230) & ((sub.max(axis=2) - sub.min(axis=2)) < 26)
    outside = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if light[y, x] and not outside[y, x]:
                outside[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if light[y, x] and not outside[y, x]:
                outside[y, x] = True
                q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and light[ny, nx] and not outside[ny, nx]:
                outside[ny, nx] = True
                q.append((ny, nx))
    mask = ~outside

    # 移除零散噪点（面积 < 24 的连通域）
    from collections import deque as dq
    lab = np.zeros((h, w), np.int32)
    cur = 0
    for yy in range(h):
        for xx in range(w):
            if mask[yy, xx] and lab[yy, xx] == 0:
                cur += 1
                comp = []
                qq = dq([(yy, xx)])
                lab[yy, xx] = cur
                while qq:
                    cy, cx2 = qq.popleft()
                    comp.append((cy, cx2))
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = cy + dy, cx2 + dx
                        if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and lab[ny, nx] == 0:
                            lab[ny, nx] = cur
                            qq.append((ny, nx))
                if len(comp) < 24:
                    for cy, cx2 in comp:
                        mask[cy, cx2] = False

    ys, xs = np.where(mask)
    bx0, bx1, by0, by1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    rgb = sub[by0:by1, bx0:bx1]
    m = mask[by0:by1, bx0:bx1]

    # 边缘 1px 抗锯齿：用「与白底的距离」近似覆盖率
    alpha = (m * 255).astype(np.float64)
    edge = np.zeros_like(m)
    edge[1:, :] |= m[1:, :] != m[:-1, :]
    edge[:-1, :] |= m[:-1, :] != m[1:, :]
    edge[:, 1:] |= m[:, 1:] != m[:, :-1]
    edge[:, :-1] |= m[:, :-1] != m[:, 1:]
    edge &= m
    for y, x in zip(*np.where(edge)):
        d = np.abs(rgb[y, x] - np.array([255, 255, 255])).sum()
        alpha[y, x] = 255 * min(1.0, d / 60.0)

    return np.dstack([rgb, alpha]).astype(np.uint8)


def square(arr, side=None):
    """居中放到正方形透明画布（光标画布必须是正方形）"""
    h, w, _ = arr.shape
    s = side or max(h, w)
    canvas = np.zeros((s, s, 4), np.uint8)
    ox, oy = (s - w) // 2, (s - h) // 2
    canvas[oy:oy + h, ox:ox + w] = arr
    return canvas


def resize_rgba(arr, size):
    im = Image.fromarray(arr, "RGBA").resize((size, size), Image.LANCZOS)
    # 超过源分辨率时轻微锐化，避免放大后发虚
    if size > max(arr.shape[0], arr.shape[1]):
        im = im.filter(ImageFilter.UnsharpMask(radius=1.0, percent=70, threshold=2))
    return np.asarray(im).astype(np.uint8)


def make_dib(arr):
    """RGBA -> 32bpp DIB（BITMAPINFOHEADER + 自下而上 BGRA + AND 掩码）"""
    h, w, _ = arr.shape
    header = bytearray(40)
    header[0:4] = (40).to_bytes(4, "little")
    header[4:8] = w.to_bytes(4, "little", signed=True)
    header[8:12] = (h * 2).to_bytes(4, "little", signed=True)
    header[12:14] = (1).to_bytes(2, "little")
    header[14:16] = (32).to_bytes(2, "little")
    header[16:20] = (0).to_bytes(4, "little")
    header[20:24] = (w * h * 4).to_bytes(4, "little")

    px = bytearray()
    for y in range(h - 1, -1, -1):
        row = bytearray()
        for x in range(w):
            r, g, b, a = arr[y, x]
            row += bytes((int(b), int(g), int(r), int(a)))
        px += row

    stride = ((w + 31) // 32) * 4
    mask = bytearray(stride * h)
    for y in range(h):
        src_y = h - 1 - y
        for x in range(w):
            if arr[src_y, x, 3] < 8:
                mask[y * stride + (x >> 3)] |= 0x80 >> (x & 7)

    return bytes(header) + bytes(px) + bytes(mask)


def build_cur(path, images, hotspot, size):
    """images: [(size, rgba)]；hotspot 为 32 网格坐标，按尺寸等比缩放"""
    count = len(images)
    out = bytearray()
    out += (0).to_bytes(2, "little") + (2).to_bytes(2, "little") + count.to_bytes(2, "little")
    blobs = [make_dib(im) for _, im in images]
    offset = 6 + 16 * count
    for i, ((sz, im), blob) in enumerate(zip(images, blobs)):
        hx = round(hotspot[0] * sz / 32)
        hy = round(hotspot[1] * sz / 32)
        out += bytes((sz if sz < 256 else 0, sz if sz < 256 else 0, 0, 0))
        out += hx.to_bytes(2, "little") + hy.to_bytes(2, "little")
        out += len(blob).to_bytes(4, "little") + offset.to_bytes(4, "little")
        offset += len(blob)
    for blob in blobs:
        out += blob
    with open(path, "wb") as f:
        f.write(out)
    return len(out)


def diff_report(a, b):
    """两张同尺寸 RGBA 的差异统计"""
    d = np.abs(a.astype(int) - b.astype(int))
    return {
        "max_delta": int(d.max()),
        "mean_delta": float(d.mean()),
        "pixels_identical": float((d.sum(axis=2) == 0).mean()),
    }


def main():
    card = int(sys.argv[1]) if len(sys.argv) > 1 else 1
    role = sys.argv[2] if len(sys.argv) > 2 else "Arrow"
    hx = float(sys.argv[3]) if len(sys.argv) > 3 else 2.3
    hy = float(sys.argv[4]) if len(sys.argv) > 4 else 12.3

    os.makedirs(DERIVED, exist_ok=True)
    os.makedirs(OUT_DIR, exist_ok=True)

    art = extract(card)
    sq = square(art)
    print(f"card{card:02d} 抠图：图形 {art.shape[1]}x{art.shape[0]}px → 正方形画布 {sq.shape[1]}x{sq.shape[0]}")

    png_path = os.path.join(DERIVED, f"{role}-art.png")
    Image.fromarray(sq, "RGBA").save(png_path)
    print(f"  原帖像素留存：{png_path}")

    images, previews = [], []
    for size in SIZES:
        im = resize_rgba(sq, size)
        images.append((size, im))
        Image.fromarray(im, "RGBA").save(os.path.join(DERIVED, f"{role}-{size}.png"))
        Image.fromarray(im, "RGBA").save(os.path.join(OUT_DIR, f"{role}-{size}.png"))
        previews.append({"size": size, "img": im})

    cur_path = os.path.join(OUT_DIR, f"{role}.cur")
    n = build_cur(cur_path, images, (hx, hy), 32)
    print(f"  生成光标：{cur_path}（{n/1024:.1f} KB，内嵌 {SIZES}）")

    # 自检：把写出的 .cur 再解回来，与「同一张图降采样」的结果逐像素比对
    print("\n  逐像素自检（.cur 内嵌图 vs 同一源图的降采样）：")
    with open(cur_path, "rb") as f:
        raw = f.read()
    count = int.from_bytes(raw[4:6], "little")
    for i in range(count):
        e = 6 + i * 16
        sz = raw[e]
        size = 256 if sz == 0 else sz
        off = int.from_bytes(raw[e + 12:e + 16], "little")
        dib = raw[off:]
        w = int.from_bytes(dib[4:8], "little", signed=True)
        h = int.from_bytes(dib[8:12], "little", signed=True) // 2
        px = np.frombuffer(dib[40:40 + w * h * 4], np.uint8).reshape(h, w, 4)[::-1]
        bgra = px[:, :, [2, 1, 0, 3]]
        ref = resize_rgba(sq, size)
        rep = diff_report(bgra, ref)
        print(f"    {size}px  完全一致像素 {rep['pixels_identical']*100:.1f}%  平均差 {rep['mean_delta']:.2f}  最大差 {rep['max_delta']}")


if __name__ == "__main__":
    main()
