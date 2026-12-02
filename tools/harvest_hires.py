"""从原帖的「主视觉大图」里抠出光标图形，生成高清多尺寸 .cur / .png。

为什么需要它：187px 的目录卡降采样到 32px 会糊；主视觉图里同一只噜噜要大得多
（约 300-400px），用它做源，32/48/64/96/128/192/256 全是「降采样」，不会糊。

用法：
  python tools/harvest_hires.py ref1.jpg 230,540,830,970 Arrow 0.6 12.7
    参数：源图 裁剪框(x0,y0,x1,y1) 角色名 热区x 热区y（32 网格）
"""

import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DERIVED = os.path.join(ROOT, "reference", "derived")
OUT_DIR = os.path.join(ROOT, "src", "theme", "derived")
SIZES = [32, 48, 64, 96, 128, 192, 256]


def flood_background(sub, tol=60):
    """从四边泛洪掉「与背景色接近」的像素，剩下的就是图形（浅色光标内部被深色描边封闭，不会漏）"""
    h, w, _ = sub.shape
    corners = np.concatenate([
        sub[:12, :12].reshape(-1, 3), sub[:12, -12:].reshape(-1, 3),
        sub[-12:, :12].reshape(-1, 3), sub[-12:, -12:].reshape(-1, 3),
    ])
    bg = np.median(corners, axis=0)
    near = np.abs(sub - bg).sum(axis=2) < tol

    outside = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if near[y, x] and not outside[y, x]:
                outside[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if near[y, x] and not outside[y, x]:
                outside[y, x] = True
                q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and near[ny, nx] and not outside[ny, nx]:
                outside[ny, nx] = True
                q.append((ny, nx))
    return ~outside, bg


def drop_specks(mask, min_area=64):
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    cur = 0
    for yy in range(h):
        for xx in range(w):
            if mask[yy, xx] and lab[yy, xx] == 0:
                cur += 1
                comp = []
                q = deque([(yy, xx)])
                lab[yy, xx] = cur
                while q:
                    cy, cx = q.popleft()
                    comp.append((cy, cx))
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and lab[ny, nx] == 0:
                            lab[ny, nx] = cur
                            q.append((ny, nx))
                if len(comp) < min_area:
                    for cy, cx in comp:
                        mask[cy, cx] = False
    return mask


def drop_enclosed_bg(mask, rgb):
    """被图形包住的米黄色区域（渐变背景的残留）判为背景：
    米黄底 R-B 约 20+，白箭头 R-B 约 8，用这个差值区分，不会误删箭头。"""
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    cur = 0
    removed = 0
    for yy in range(h):
        for xx in range(w):
            if mask[yy, xx] and lab[yy, xx] == 0:
                cur += 1
                comp = []
                q = deque([(yy, xx)])
                lab[yy, xx] = cur
                touch_border = False
                while q:
                    cy, cx = q.popleft()
                    comp.append((cy, cx))
                    if cy in (0, h - 1) or cx in (0, w - 1):
                        touch_border = True
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and lab[ny, nx] == 0:
                            lab[ny, nx] = cur
                            q.append((ny, nx))
                if touch_border or len(comp) < 40:
                    continue
                px = rgb[[c[0] for c in comp], [c[1] for c in comp]]
                rb = (px[:, 0] - px[:, 2]).mean()
                lum = px.mean()
                if rb > 15 and lum > 215:
                    for cy, cx in comp:
                        mask[cy, cx] = False
                    removed += 1
    return mask, removed


def soft_alpha(rgb, mask, bg):
    """边缘抗锯齿：边缘像素按「与背景的距离 / 参考差」给 alpha"""
    m = mask.astype(np.float64)
    edge = np.zeros_like(mask)
    edge[1:, :] |= mask[1:, :] != mask[:-1, :]
    edge[:-1, :] |= mask[:-1, :] != mask[1:, :]
    edge[:, 1:] |= mask[:, 1:] != mask[:, :-1]
    edge[:, :-1] |= mask[:, :-1] != mask[:, 1:]
    edge &= mask
    alpha = m * 255
    for y, x in zip(*np.where(edge)):
        d = np.abs(rgb[y, x] - bg).sum()
        alpha[y, x] = 255 * min(1.0, max(0.0, d / 90.0))
    return alpha


def square(arr):
    h, w, _ = arr.shape
    s = max(h, w)
    canvas = np.zeros((s, s, 4), np.uint8)
    canvas[(s - h) // 2:(s - h) // 2 + h, (s - w) // 2:(s - w) // 2 + w] = arr
    return canvas


def resize(arr, size):
    im = Image.fromarray(arr, "RGBA")
    out = im.resize((size, size), Image.LANCZOS)
    # 放大时轻微锐化，抵消插值糊
    if size > max(arr.shape[0], arr.shape[1]):
        out = out.filter(ImageFilter.UnsharpMask(radius=1.0, percent=60, threshold=2))
    return np.asarray(out).astype(np.uint8)


def make_dib(arr):
    h, w, _ = arr.shape
    header = bytearray(40)
    header[0:4] = (40).to_bytes(4, "little")
    header[4:8] = w.to_bytes(4, "little", signed=True)
    header[8:12] = (h * 2).to_bytes(4, "little", signed=True)
    header[12:14] = (1).to_bytes(2, "little")
    header[14:16] = (32).to_bytes(2, "little")
    header[20:24] = (w * h * 4).to_bytes(4, "little")
    px = bytearray()
    for y in range(h - 1, -1, -1):
        for x in range(w):
            r, g, b, a = arr[y, x]
            px += bytes((int(b), int(g), int(r), int(a)))
    stride = ((w + 31) // 32) * 4
    mask = bytearray(stride * h)
    for y in range(h):
        src_y = h - 1 - y
        for x in range(w):
            if arr[src_y, x, 3] < 8:
                mask[y * stride + (x >> 3)] |= 0x80 >> (x & 7)
    return bytes(header) + bytes(px) + bytes(mask)


def build_cur(path, images, hotspot):
    count = len(images)
    out = bytearray((0).to_bytes(2, "little") + (2).to_bytes(2, "little") + count.to_bytes(2, "little"))
    blobs = [make_dib(im) for _, im in images]
    offset = 6 + 16 * count
    for (sz, _), blob in zip(images, blobs):
        hx = round(hotspot[0] * sz / 32)
        hy = round(hotspot[1] * sz / 32)
        out += bytes((sz if sz < 256 else 0, sz if sz < 256 else 0, 0, 0))
        out += hx.to_bytes(2, "little") + hy.to_bytes(2, "little")
        out += len(blob).to_bytes(4, "little") + offset.to_bytes(4, "little")
        offset += len(blob)
    for blob in blobs:
        out += blob
    open(path, "wb").write(out)
    return len(out)


def verify_cur(path, src_square):
    raw = open(path, "rb").read()
    count = int.from_bytes(raw[4:6], "little")
    print(f"    {'尺寸':<7}{'一致像素':>9}{'平均差':>8}{'最大差':>7}")
    worst = 0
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
        ref = resize(src_square, size)
        d = np.abs(bgra.astype(int) - ref.astype(int))
        same = (d.sum(axis=2) == 0).mean() * 100
        print(f"    {size:<7}{same:8.1f}%{d.mean():8.2f}{d.max():7d}")
        worst = max(worst, d.max())
    return worst


def main():
    src_name = sys.argv[1] if len(sys.argv) > 1 else "ref1.jpg"
    box = tuple(int(v) for v in (sys.argv[2] if len(sys.argv) > 2 else "230,540,830,970").split(","))
    role = sys.argv[3] if len(sys.argv) > 3 else "Arrow"
    hx = float(sys.argv[4]) if len(sys.argv) > 4 else 0.6
    hy = float(sys.argv[5]) if len(sys.argv) > 5 else 12.7

    os.makedirs(DERIVED, exist_ok=True)
    os.makedirs(OUT_DIR, exist_ok=True)

    src = Image.open(os.path.join(ROOT, "reference", "poster", src_name)).convert("RGB")
    sub = np.asarray(src.crop(box)).astype(int)
    print(f"源图 {src_name}  裁剪 {box}  → {sub.shape[1]}x{sub.shape[0]}")

    tol = float(sys.argv[6]) if len(sys.argv) > 6 else 60
    mask, bg = flood_background(sub, tol)
    mask = drop_specks(mask, 64)
    mask, killed = drop_enclosed_bg(mask, sub)
    print(f"  清掉 {killed} 块被包住的米黄底")
    ys, xs = np.where(mask)
    bx0, bx1, by0, by1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    rgb = sub[by0:by1, bx0:bx1]
    m = mask[by0:by1, bx0:bx1]
    alpha = soft_alpha(rgb, m, bg)
    art = np.dstack([rgb, alpha]).astype(np.uint8)
    sq = square(art)
    print(f"  抠出图形 {art.shape[1]}x{art.shape[0]}px → 画布 {sq.shape[1]}x{sq.shape[0]}px")
    opaque = (sq[:, :, 3] > 8).mean() * 100
    corners = [sq[2, 2, 3], sq[2, -3, 3], sq[-3, 2, 3], sq[-3, -3, 3]]
    print(f"  不透明占比 {opaque:.1f}%｜四角 alpha {corners}（应全为 0）")

    Image.fromarray(sq, "RGBA").save(os.path.join(DERIVED, f"{role}-hires.png"))

    images = []
    for size in SIZES:
        im = resize(sq, size)
        images.append((size, im))
        Image.fromarray(im, "RGBA").save(os.path.join(OUT_DIR, f"{role}-{size}.png"))
        Image.fromarray(im, "RGBA").save(os.path.join(DERIVED, f"{role}-{size}.png"))

    cur = os.path.join(OUT_DIR, f"{role}.cur")
    n = build_cur(cur, images, (hx, hy))
    print(f"  生成 {cur}  {n/1024:.1f} KB  内嵌 {SIZES}")
    print("  逐像素自检：")
    verify_cur(cur, sq)


if __name__ == "__main__":
    main()
