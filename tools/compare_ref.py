"""原帖图形 vs 我的矢量化结果：客观相似度评分。

指标：
  alpha IoU      轮廓重合度（1.0 = 轮廓完全一致）
  RGB 误差       两者都不透明区域的平均色差（0–255，越小越像）
  配色重合       双方主色集合的重合比例
"""

import glob
import json
import os
import sys

import numpy as np
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPRITES = os.path.join(ROOT, "reference", "sprites")
RENDERS = os.path.join(ROOT, "build", "traced-render")
SIZES = (32, 48, 64)


def load_rgba(path, size):
    im = Image.open(path).convert("RGBA")
    w, h = im.size
    side = max(w, h)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(im, ((side - w) // 2, (side - h) // 2))
    canvas = canvas.resize((size, size), Image.LANCZOS)
    return np.asarray(canvas).astype(int)


def score(ref, got):
    ra, ga = ref[:, :, 3] > 128, got[:, :, 3] > 128
    inter = np.logical_and(ra, ga).sum()
    union = np.logical_or(ra, ga).sum()
    iou = inter / union if union else 0.0
    both = np.logical_and(ra, ga)
    if both.sum() > 0:
        err = np.abs(ref[:, :, :3][both] - got[:, :, :3][both]).mean()
    else:
        err = 255.0
    return iou, err


def palette_of(rgba, top=6):
    m = rgba[:, :, 3] > 128
    if not m.any():
        return set()
    px = (rgba[:, :, :3][m] // 24 * 24)
    u, c = np.unique(px, axis=0, return_counts=True)
    o = np.argsort(-c)[:top]
    return {tuple(int(v) for v in u[i]) for i in o}


def main():
    cards = sorted(glob.glob(os.path.join(SPRITES, "card*.png")))
    print(f"{'图形':<10}{'尺寸':<6}{'IoU':>7}{'RGB误差':>9}{'配色重合':>9}")
    print("-" * 44)
    rows = []
    for c in cards:
        name = os.path.basename(c)[:-4]
        for size in SIZES:
            ref = load_rgba(c, size)
            got_path = os.path.join(RENDERS, f"{name}-{size}.png")
            if not os.path.exists(got_path):
                print(f"{name} 缺少渲染 {size}")
                continue
            got = load_rgba(got_path, size)
            iou, err = score(ref, got)
            pr, pg = palette_of(ref), palette_of(got)
            # 允许 ±32 色差的一对一匹配，避免 JPEG 噪点让同一颜色被判成不同色
            matched, used = 0, set()
            for a in pr:
                for i, b in enumerate(sorted(pg)):
                    if i in used:
                        continue
                    if max(abs(a[j] - b[j]) for j in range(3)) <= 32:
                        matched += 1
                        used.add(i)
                        break
            overlap = matched / max(1, len(pr))
            rows.append((name, size, iou, err, overlap))
            print(f"{name:<10}{size:<6}{iou:7.3f}{err:9.1f}{overlap:9.2f}")
    if rows:
        iou = np.mean([r[2] for r in rows])
        err = np.mean([r[3] for r in rows])
        ov = np.mean([r[4] for r in rows])
        print("-" * 44)
        print(f"{'平均':<10}{'':<6}{iou:7.3f}{err:9.1f}{ov:9.2f}")
        with open(os.path.join(ROOT, "build", "tracing-score.json"), "w", encoding="utf-8") as f:
            json.dump(
                {"meanIoU": float(iou), "meanRGBErr": float(err), "meanPaletteOverlap": float(ov),
                 "rows": [{"name": r[0], "size": r[1], "iou": r[2], "err": r[3], "palette": r[4]} for r in rows]},
                f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()
