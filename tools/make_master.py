"""高分辨率母版管线：干净抠图 → 去噪 → AI 超分 → 逐档降采样。

针对当前产物的三个问题：
  1. 白边：用「腐蚀 + 边缘去背景色污染」消除，而不是简单阈值
  2. 色块 / 压缩黑点：NLM 去噪 + 中值滤波，去掉 JPEG 振铃
  3. 不够高清：以最高分辨率素材为准，AI（EDSR x4）超分后再往下缩

产物：
  src/theme/masters/<Role>.png      母版（最长边 >= 256，带 alpha）
  src/theme/derived/<Role>-N.png    各档位（从母版降采样）
  src/theme/derived/<Role>.cur      多档位光标

用法：
  python tools/make_master.py Arrow ref1.jpg 275,560,780,930 0.6 12.7
  python tools/make_master.py IBeam ref3.jpg card6 16 16
"""

import os
import sys

import cv2
import numpy as np
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
POSTER_DIR = os.path.join(ROOT, "reference", "poster")
MASTER_DIR = os.path.join(ROOT, "src", "theme", "masters")
OUT_DIR = os.path.join(ROOT, "src", "theme", "derived")
MODEL = os.path.join(os.environ.get("PI_SCRATCH_DIR", ""), "models", "EDSR_x4.pb")

SIZES = [32, 48, 64, 96, 128, 192, 256]

CARD_COLS = [(18, 205), (234, 421), (450, 637), (666, 853), (882, 1069)]
CARD_ROWS = [(294, 627), (654, 987), (1014, 1347)]


# ---------------------------------------------------------------------------
# 抠图：返回 alpha（0-255 浮点）与已去掉背景污染的 RGB
# ---------------------------------------------------------------------------
def matte(rgb, tol=60, erode=1.2):
    """从四边泛洪背景 + 米黄判定；然后腐蚀 1.2px 去掉白边，再羽化 1px"""
    h, w, _ = rgb.shape
    corners = np.concatenate([
        rgb[:10, :10].reshape(-1, 3), rgb[:10, -10:].reshape(-1, 3),
        rgb[-10:, :10].reshape(-1, 3), rgb[-10:, -10:].reshape(-1, 3),
    ]).astype(np.float32)
    bg = np.median(corners, axis=0)

    near = np.abs(rgb.astype(np.float32) - bg).sum(axis=2) < tol
    outside = np.zeros((h, w), bool)
    stack = []
    for x in range(w):
        for y in (0, h - 1):
            if near[y, x]:
                outside[y, x] = True
                stack.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if near[y, x] and not outside[y, x]:
                outside[y, x] = True
                stack.append((y, x))
    while stack:
        y, x = stack.pop()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and near[ny, nx] and not outside[ny, nx]:
                outside[ny, nx] = True
                stack.append((ny, nx))

    mask = (~outside).astype(np.uint8)

    # 去掉零星噪点
    n, lab, stats, _ = cv2.connectedComponentsWithStats(mask, 8)
    if n > 1:
        keep = np.zeros_like(mask)
        for i in range(1, n):
            if stats[i, cv2.CC_STAT_AREA] >= 48:
                keep[lab == i] = 1
        mask = keep

    # 腐蚀：把「与背景混合过」的最外层像素去掉 → 消除白边
    if erode > 0:
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
        steps = max(1, int(round(erode)))
        for _ in range(steps):
            mask = cv2.erode(mask, k)

    # ---- 母版是「卡片白底的 4× 放大」，白边只需腐蚀 2px（≈卡片 0.5px）即可干净去掉 ----
    filled = rgb.copy()
    m = mask.copy()
    for _ in range(2):
        m = cv2.erode(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    if m.sum() == 0:
        m = mask.copy()

    # ---- 去孤立黑点（JPEG 振铃）：只处理 8 邻域暗点 ≤1 的像素 ----
    lum_all = filled.astype(np.float32).mean(axis=2)
    dark = (lum_all < 62).astype(np.float32)
    k8 = np.ones((3, 3), np.float32)
    k8[1, 1] = 0
    neigh = cv2.filter2D(dark, -1, k8)
    isolated = (dark > 0) & (neigh <= 1)
    if isolated.any():
        med_rgb = cv2.medianBlur(filled, 5)
        filled[isolated] = med_rgb[isolated]

    # ---- alpha：腐蚀后的掩码轻微羽化 ----
    alpha = cv2.GaussianBlur(m.astype(np.float32) * 255, (0, 0), 0.9)

    return filled, alpha, bg


# ---------------------------------------------------------------------------
# 去噪：NLM + 中值（针对 JPEG 色块和黑点）
# ---------------------------------------------------------------------------
def denoise(rgb, mask):
    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    out = cv2.fastNlMeansDenoisingColored(bgr, None, 6, 6, 7, 21)
    out = cv2.medianBlur(out, 3)
    out = cv2.bilateralFilter(out, 5, 28, 28)
    out = cv2.cvtColor(out, cv2.COLOR_BGR2RGB)
    # 只保留图形内部的改动，外部保持原样（反正会被 alpha 遮掉）
    out[mask == 0] = rgb[mask == 0]
    return out


# ---------------------------------------------------------------------------
# AI 超分（EDSR x4）
# ---------------------------------------------------------------------------
_sr = None


def super_resolve(rgb):
    global _sr
    if _sr is None:
        if not os.path.exists(MODEL):
            print("  ! 没找到 EDSR 模型，退化为 Lanczos 放大")
            return None
        _sr = cv2.dnn_superres.DnnSuperResImpl_create()
        _sr.readModel(MODEL)
        _sr.setModel("edsr", 4)
    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    out = _sr.upsample(bgr)
    return cv2.cvtColor(out, cv2.COLOR_BGR2RGB)


# ---------------------------------------------------------------------------
# 验收指标
# ---------------------------------------------------------------------------
def metrics(rgb, alpha, tag):
    a = alpha / 255.0
    lum = rgb.mean(axis=2)
    edge = (a > 0.15) & (a < 0.85)
    white_edge = edge & (lum > 232) & ((rgb.max(axis=2).astype(int) - rgb.min(axis=2)) < 18)

    solid = a > 0.95
    dark = solid & (lum < 45)
    # 孤立黑点：3x3 邻域里亮像素占多数
    k = np.ones((3, 3), np.float32) / 9
    local = cv2.filter2D(lum.astype(np.float32), -1, k)
    speck = dark & (local > 120)

    print(f"  [{tag}] 边缘像素 {int(edge.sum())}｜偏白边缘 {int(white_edge.sum())} "
          f"({white_edge.sum()*100/max(1,edge.sum()):.2f}%)｜孤立黑点 {int(speck.sum())}")
    return white_edge.sum(), speck.sum()


def square_rgba(rgb, alpha):
    h, w = alpha.shape
    s = max(h, w)
    canvas = np.zeros((s, s, 4), np.uint8)
    oy, ox = (s - h) // 2, (s - w) // 2
    canvas[oy:oy + h, ox:ox + w, :3] = rgb
    canvas[oy:oy + h, ox:ox + w, 3] = alpha
    return canvas


def resize(arr, size):
    im = Image.fromarray(arr, "RGBA")
    return np.asarray(im.resize((size, size), Image.LANCZOS)).astype(np.uint8)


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
        sy = h - 1 - y
        for x in range(w):
            if arr[sy, x, 3] < 8:
                mask[y * stride + (x >> 3)] |= 0x80 >> (x & 7)
    return bytes(header) + bytes(px) + bytes(mask)


def build_cur(path, images, hotspot):
    count = len(images)
    out = bytearray((0).to_bytes(2, "little") + (2).to_bytes(2, "little") + count.to_bytes(2, "little"))
    blobs = [make_dib(im) for _, im in images]
    offset = 6 + 16 * count
    for (sz, _), blob in zip(images, blobs):
        out += bytes((sz if sz < 256 else 0, sz if sz < 256 else 0, 0, 0))
        out += min(round(hotspot[0] * sz / 32), sz - 1).to_bytes(2, "little")
        out += min(round(hotspot[1] * sz / 32), sz - 1).to_bytes(2, "little")
        out += len(blob).to_bytes(4, "little") + offset.to_bytes(4, "little")
        offset += len(blob)
    for blob in blobs:
        out += blob
    open(path, "wb").write(out)
    return len(out)


def main():
    role = sys.argv[1] if len(sys.argv) > 1 else "Arrow"
    src_name = sys.argv[2] if len(sys.argv) > 2 else "ref1.jpg"
    box_arg = sys.argv[3] if len(sys.argv) > 3 else "275,560,780,930"
    hx = float(sys.argv[4]) if len(sys.argv) > 4 else 0.6
    hy = float(sys.argv[5]) if len(sys.argv) > 5 else 12.7
    use_sr = (sys.argv[6] if len(sys.argv) > 6 else "1") != "0"
    mode = sys.argv[7] if len(sys.argv) > 7 else "keep"

    os.makedirs(MASTER_DIR, exist_ok=True)
    os.makedirs(OUT_DIR, exist_ok=True)

    poster = Image.open(os.path.join(POSTER_DIR, src_name)).convert("RGB")

    if box_arg.startswith("card"):
        idx = int(box_arg[4:]) - 1
        r, c = divmod(idx, 5)
        x0, x1 = CARD_COLS[c]
        y0, y1 = CARD_ROWS[r]
        box = (x0 + 6, y0 + 8, x1 - 6, y1 - 96)
    else:
        box = tuple(int(v) for v in box_arg.split(","))

    crop = np.asarray(poster.crop(box)).astype(np.uint8)
    print(f"{role}: 源 {src_name} 裁剪 {box} → {crop.shape[1]}x{crop.shape[0]}px")

    rgb, alpha, bg = matte(crop)
    metrics(rgb, alpha, "抠图后")

    rgb = denoise(rgb, (alpha > 128).astype(np.uint8))
    metrics(rgb, alpha, "去噪后")

    if use_sr:
        up = super_resolve(rgb)
        if up is not None:
            alpha_up = cv2.resize(alpha, (up.shape[1], up.shape[0]), interpolation=cv2.INTER_CUBIC)
            rgb, alpha = up.astype(np.uint8), alpha_up
            # 超分后再压掉一层薄边
            m = (alpha > 110).astype(np.uint8)
            m = cv2.erode(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
            alpha = np.where(m > 0, alpha, 0)
            alpha = cv2.GaussianBlur(alpha, (0, 0), 1.2)
            print(f"  EDSR x4 超分 → {rgb.shape[1]}x{rgb.shape[0]}px")
            metrics(rgb, alpha, "超分后")

    # 裁到内容边界
    ys, xs = np.where(alpha > 8)
    rgb = rgb[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    alpha = alpha[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    master = square_rgba(rgb, alpha)
    Image.fromarray(master, "RGBA").save(os.path.join(MASTER_DIR, f"{role}.png"))
    print(f"  母版：{master.shape[1]}x{master.shape[0]}px → src/theme/masters/{role}.png")

    images = []
    for size in SIZES:
        im = resize(master, size)
        images.append((size, im))
        Image.fromarray(im, "RGBA").save(os.path.join(OUT_DIR, f"{role}-{size}.png"))
    # 自动热点（32 网格坐标）
    if mode != "keep":
        a8 = master[:, :, 3]
        ys_o, xs_o = np.where(a8 > 100)
        S = master.shape[1]
        if mode == "left":
            i = np.argmin(xs_o)
            hx, hy = xs_o[i] * 32 / S, ys_o[i] * 32 / S
        elif mode == "top":
            i = np.argmin(ys_o)
            hx, hy = xs_o[i] * 32 / S, ys_o[i] * 32 / S
        elif mode == "bottomleft":
            score = xs_o - ys_o
            i = int(np.argmin(score))
            hx, hy = xs_o[i] * 32 / S, ys_o[i] * 32 / S
        else:
            hx, hy = 16.0, 16.0
        hx = min(max(hx, 0.3), 31.7)
        hy = min(max(hy, 0.3), 31.7)
        hx, hy = round(hx, 2), round(hy, 2)
        print(f"  自动热点（{mode}）：({hx}, {hy})")

    n = build_cur(os.path.join(OUT_DIR, f"{role}.cur"), images, (hx, hy))
    print(f"  {role}.cur  {n/1024:.0f} KB  内嵌 {SIZES}")


if __name__ == "__main__":
    main()
