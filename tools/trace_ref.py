"""从原帖海报里抠出 15 个光标图形，并矢量化成 SVG。

用法：
    python tools/trace_ref.py                # 抠图 + 矢量化，写入 reference/sprites 与 src/theme/traced
    python tools/trace_ref.py --k 7 --eps 0.9  # 调整量化色数与轮廓简化强度

产物：
    reference/sprites/cardNN.png   抠出的透明位图（比对基准）
    src/theme/traced/cardNN.svg    矢量化结果（真·矢量，供构建使用）
    reference/sprites/palette.json 从原帖提取的主题配色
"""

import argparse
import json
import os
import sys
from collections import deque

import cv2
import numpy as np
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
POSTER = os.path.join(ROOT, "reference", "poster", "ref3.jpg")
SPRITE_DIR = os.path.join(ROOT, "reference", "sprites")
TRACED_DIR = os.path.join(ROOT, "src", "theme", "traced")

# ref3 是 5 列 × 3 行的卡片网格（像素坐标由行/列投影测得）
CARD_COLS = [(18, 205), (234, 421), (450, 637), (666, 853), (882, 1069)]
CARD_ROWS = [(294, 627), (654, 987), (1014, 1347)]


def load_poster():
    im = Image.open(POSTER).convert("RGB")
    return np.asarray(im).astype(int)


def extract_sprite(a, x0, y0, x1, y1):
    """卡片内：从四边泛洪「白底」，剩下的就是图形本体"""
    sub = a[y0:y1, x0:x1]
    h, w, _ = sub.shape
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
    mask = (~outside).astype(np.uint8)
    # 用连通域面积过滤零星噪点（比形态学开运算保守，不会咬断细线条）
    n, lab, stats, _ = cv2.connectedComponentsWithStats(mask, 8)
    if n > 1:
        keep = np.zeros_like(mask)
        for i in range(1, n):
            if stats[i, cv2.CC_STAT_AREA] >= 24:
                keep[lab == i] = 1
        mask = keep
    ys, xs = np.where(mask > 0)
    if len(xs) == 0:
        return None
    bx0, bx1, by0, by1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    return sub[by0:by1, bx0:bx1], mask[by0:by1, bx0:bx1]


def kmeans_palette(pixels, k):
    data = pixels.astype(np.float32)
    crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.5)
    _, labels, centers = cv2.kmeans(data, k, None, crit, 8, cv2.KMEANS_PP_CENTERS)
    return labels.ravel(), centers


def snap(centers, theme):
    """把聚类中心吸附到主题统一配色上，避免每个光标各有一套相近但不一致的颜色"""
    out = []
    for c in centers:
        d = ((theme - c.reshape(1, 3)) ** 2).sum(axis=1)
        out.append(theme[int(np.argmin(d))])
    return np.array(out)


def trace_mask(mask, eps, min_area):
    """二值掩码 -> 多个闭合子路径（外轮廓 + 洞，统一用 evenodd 填充）"""
    cnts, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    subs = []
    for c in cnts:
        if cv2.contourArea(c) < min_area:
            continue
        ap = cv2.approxPolyDP(c, eps, True).reshape(-1, 2)
        if len(ap) < 3:
            continue
        pts = " L ".join(f"{x:.1f} {y:.1f}" for x, y in ap)
        subs.append(f"M {pts} Z")
    return " ".join(subs)


def build_theme_palette(sprites, k=8):
    px = np.concatenate([s[0][s[1] > 0].reshape(-1, 3) for s in sprites])
    labels, centers = kmeans_palette(px, k)
    counts = np.bincount(labels, minlength=k)
    order = np.argsort(-counts)
    theme = centers[order]
    return theme, counts[order] / counts.sum()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--k", type=int, default=6, help="每个图形的量化色数")
    ap.add_argument("--eps", type=float, default=0.9, help="轮廓简化容差（像素）")
    ap.add_argument("--min-area", type=float, default=8.0)
    ap.add_argument("--theme-k", type=int, default=8)
    args = ap.parse_args()

    os.makedirs(SPRITE_DIR, exist_ok=True)
    os.makedirs(TRACED_DIR, exist_ok=True)

    a = load_poster()
    sprites = []
    for r, (y0, y1) in enumerate(CARD_ROWS):
        for c, (x0, x1) in enumerate(CARD_COLS):
            got = extract_sprite(a, x0 + 8, y0 + 10, x1 - 8, y1 - 100)
            if got is None:
                continue
            sprites.append((got[0], got[1], r + 1, c + 1))

    theme, share = build_theme_palette([(s[0], s[1]) for s in sprites], args.theme_k)
    with open(os.path.join(SPRITE_DIR, "palette.json"), "w", encoding="utf-8") as f:
        json.dump(
            {
                "source": "reference/poster/ref3.jpg",
                "colors": [
                    {"hex": "#%02X%02X%02X" % tuple(int(v) for v in c), "share": float(s)}
                    for c, s in zip(theme, share)
                ],
            },
            f,
            ensure_ascii=False,
            indent=2,
        )
    print("主题配色（从全部图形聚类得到）：")
    for c, s in zip(theme, share):
        print(f"  #{int(c[0]):02X}{int(c[1]):02X}{int(c[2]):02X}  {s*100:5.1f}%")

    print(f"\n{'卡片':<8}{'位置':<10}{'尺寸':<12}{'色块':<6}{'子路径':<7}用色")
    for idx, (rgb, mask, r, c) in enumerate(sprites, 1):
        # 保存抠图
        rgba = np.dstack([rgb, (mask * 255).astype(np.uint8)]).astype(np.uint8)
        Image.fromarray(rgba, "RGBA").save(os.path.join(SPRITE_DIR, f"card{idx:02d}.png"))

        # 量化 + 吸附
        pixels = rgb[mask > 0].reshape(-1, 3)
        labels, centers = kmeans_palette(pixels, args.k)
        centers = snap(centers, theme)
        full = np.full((rgb.shape[0], rgb.shape[1]), -1, np.int32)
        full[mask > 0] = labels

        areas = []
        for k in range(args.k):
            m = (full == k) * (mask > 0)
            areas.append((int(m.sum()), k))
        areas.sort(reverse=True)

        paths, used = [], []
        counts = {}
        for area, k in areas:
            if area < args.min_area * 2:
                continue
            m = ((full == k) & (mask > 0)).astype(np.uint8)
            if m.sum() < args.min_area * 2:
                continue
            d = trace_mask(m, args.eps, args.min_area)
            if not d:
                continue
            col = "#%02X%02X%02X" % tuple(int(v) for v in centers[k])
            counts[col] = counts.get(col, 0) + int(area)
            paths.append((int(area), col, d))

        def lum(col):
            return (
                int(col[1:3], 16) * 0.299
                + int(col[3:5], 16) * 0.587
                + int(col[5:7], 16) * 0.114
            )

        # 第一层：完整剪影打底，任何量化碎片都不会在形状里留下空洞
        sil = trace_mask(mask, args.eps, args.min_area)
        body_col = None
        for area_tmp, col_tmp, _ in sorted(paths, key=lambda p: -p[0]):
            if lum(col_tmp) >= 150:
                body_col = col_tmp
                break
        if body_col is None:
            body_col = "#F8F2E8"

        layers = [(0, body_col, sil)] if sil else []
        # 浅色块先画、深色线稿后画，最后叠在剪影上
        paths.sort(key=lambda item: (1 if lum(item[1]) < 120 else 0, -item[0]))
        layers.extend(paths)

        h, w, _ = rgb.shape
        body = "\n".join(
            f'  <path fill="{col}" fill-rule="evenodd" d="{d}"/>' for _, col, d in layers
        )
        svg = (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" '
            f'viewBox="0 0 {w} {h}">\n{body}\n</svg>\n'
        )
        with open(os.path.join(TRACED_DIR, f"card{idx:02d}.svg"), "w", encoding="utf-8") as f:
            f.write(svg)
        used = " ".join(f"{k}:{v*100//max(1, mask.sum())}%" for k, v in counts.items())
        print(f"card{idx:02d}  行{r}列{c}   {w}x{h}px    {len(paths):<6}{sum(len(p[2]) for p in paths):<7}{used}")

    print(f"\n写出 {len(sprites)} 个 SVG → src/theme/traced/")


if __name__ == "__main__":
    main()
