"""高分辨率母版管线 v2：抠图 → 去噪 → AI 超分 → 母版级重算 alpha → 预乘降采样。

相比 v1 修掉的问题：
  1. 桔子/细部被裁：裁剪框留足余量，不再切到头顶
  2. 边缘毛刺：alpha 不再来自卡片级二值掩码（那样会把台阶放大 4 倍），
     而是在超分后的母版上按「与背景的色差」重算，得到平滑的抗锯齿边
  3. 白边：alpha 带一点内缩（距离变换），且降采样在「预乘 alpha」空间做，
     不会把背景色混进边缘

用法：
  python tools/make_master.py Arrow ref1.jpg 260,520,790,940 0.6 12.7 1 left
  python tools/make_master.py IBeam ref3.jpg card6 16 16 1 center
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
# 1) 前景掩码（卡片白底 / 主视觉米黄底都适用）
# ---------------------------------------------------------------------------
def foreground_mask(rgb, tol=58, min_area=40, keep_all=False):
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
    n, lab, stats, _ = cv2.connectedComponentsWithStats(mask, 8)
    # keep_all=True（白底卡片）：十字、I 形、箭头都是独立连通域，
    # 离身体很远，按「只留主图形」会被整块删掉。
    if n > 1 and not keep_all:
        # 只保留「主图形」：最大连通域 + 与其包围盒相邻（4px 容差）的域
        areas = stats[1:, cv2.CC_STAT_AREA]
        main = 1 + int(np.argmax(areas))
        mb = stats[main]
        keep = np.zeros_like(mask)
        for i in range(1, n):
            s_ = stats[i]
            if i == main:
                keep[lab == i] = 1
            elif (s_[0] <= mb[0] + mb[2] + 4 and s_[0] + s_[2] >= mb[0] - 4
                  and s_[1] <= mb[1] + mb[3] + 4 and s_[1] + s_[3] >= mb[1] - 4
                  and s_[cv2.CC_STAT_AREA] >= min_area):
                keep[lab == i] = 1
        mask = keep
    return mask, bg


def refine_mask(rgb, mask, sat_th=0.22, dark_th=125, chroma_th=0.085, bg=None,
                rim_px=13, flat=False):
    """用颜色判「真正的前景」，把原帖的柔和投影排除掉。

    关键点是**色度**（颜色归一化后的比例）而不是 HSV 饱和度：
    原帖轮廓外有一圈暖色投影（实测 (207,182,152)），它的饱和度 0.266，
    比阈值 0.22 还高，所以按饱和度判断会把它当图形 →
    投影时有时无，轮廓上就出现凹口和一圈浅色边。
    投影是「变暗的米黄」，色度和背景几乎一样（距离 0.025），
    而橙色身体 (203,142,51) 的色度距离是 0.225 —— 两者天差地别。

    判据：
      - 色度离背景远（dch > chroma_th）→ 前景
      - 很暗（lum < dark_th）→ 前景（黑色描边）
      - 白色箭头填充与米黄底色度接近，但它被描边包围 → 靠「填洞」保住
    """
    rgb_f = rgb.astype(np.float32)
    if bg is None:
        corners = np.concatenate([
            rgb_f[:10, :10].reshape(-1, 3), rgb_f[:10, -10:].reshape(-1, 3),
            rgb_f[-10:, :10].reshape(-1, 3), rgb_f[-10:, -10:].reshape(-1, 3),
        ])
        bg = np.median(corners, axis=0)
    bg = np.asarray(bg, np.float32).reshape(1, 1, 3)
    lum = rgb_f.mean(axis=2)
    sc = rgb_f / (rgb_f.sum(axis=2, keepdims=True) + 1e-6)
    sbc = bg / (bg.sum() + 1e-6)
    dch = np.sqrt(((sc - sbc) ** 2).sum(axis=2))
    if flat:
        # 白底卡片（ref3）：底色是纯白，图形里有十字、I 形这类细灰线。
        # 它们的色度离白色只有 0.004，按色度会被整条抹掉；
        # 但亮度只有 170 左右，和卡片边框（≈230）差得很开。
        # 所以用「明显偏离背景色 且 不是接近白」来判，细线能保住、边框和标签不会进来。
        dev = np.abs(rgb_f - bg).max(axis=2)
        core = (((dev > 20) & (lum < 212)) | (lum < dark_th)) & (mask > 0)
    else:
        core = ((dch > chroma_th) | (lum < dark_th)) & (mask > 0)
    core = core.astype(np.uint8)

    # 边缘那圈浅色高光（原画自带的轮廓光）色度和米黄背景几乎一样，
    # 按色度会被一起排除 → 眼睛和轮廓被削。
    # 但它紧贴饱和主体（1~2 源像素内），而投影在它更外面，
    # 所以：把「紧贴主体的、色度略偏离背景的」像素收回图形里。
    grow = cv2.dilate(core, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (rim_px * 2 + 1,) * 2))
    rim = ((grow > 0) & (mask > 0) & (dch > 0.012)).astype(np.uint8)
    core = ((core > 0) | (rim > 0)).astype(np.uint8)

    # 填洞：从边界泛洪，没被填到的内部空洞判为前景（保住白色箭头填充）
    ff = core.copy()
    ff_mask = np.zeros((core.shape[0] + 2, core.shape[1] + 2), np.uint8)
    cv2.floodFill(ff, ff_mask, (0, 0), 1)
    holes = (ff == 0) & (mask > 0)
    filled = (core.astype(bool) | holes).astype(np.uint8)

    # 只留「主图形 + 距它 14px 内的连通域」
    # 注意：桔子顶部的细梗（约 6px 宽）在阈值图上与本体是断开的，
    #       若直接取最大连通域会把整根梗丢掉 → 桔子看起来被削平
    n, lab, stats, _ = cv2.connectedComponentsWithStats(filled, 8)
    # flat（白底卡片）：十字 / I 形 / 箭头都是独立连通域，离身体很远，
    # 这里同样不能只留主连通域，否则这些功能图形会整块消失。
    if n > 1 and not flat:
        main = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        keep = (lab == main).astype(np.uint8)
        grow = cv2.dilate(keep, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (29, 29)))
        filled = ((keep > 0) | ((grow > 0) & (filled > 0))).astype(np.uint8)
    return filled


def smooth_mask(mask, sigma=1.2):
    """抹平掩码边缘的 1px 锯齿（JPEG 噪声造成的台阶），SDF 才不会跟着抖"""
    soft = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), sigma)
    out = (soft > 0.5).astype(np.uint8)
    return out if out.sum() else mask


def fill_slits(mask, close_px=22, max_area=2500):
    """填掉轮廓上「窄而尖」的凹缝（放大看像一根扎进去的毛刺）。

    源图里腿和身体交界、爪子搭在箭头上这些地方有一条窄暗缝，
    掩码把它当成背景留空，就在轮廓上切出一道 1~2 像素的尖口。

    做法：闭运算找出「本该填上」的区域，但只保留**面积小**的那些块。
    这样小凹口/小口袋会被填平，而两只耳朵之间、箭头和身体之间
    那种大凹口（填充块面积大）保持原样。
    close_px / max_area 都是母版像素口径（EDSR 4 倍后）。
    """
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (close_px * 2 + 1,) * 2)
    closed = cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_CLOSE, k)
    added = ((closed > 0) & (mask == 0)).astype(np.uint8)
    if added.sum() == 0:
        return mask
    n, lab, stats, _ = cv2.connectedComponentsWithStats(added, 8)
    keep = np.zeros_like(added)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] <= max_area:
            keep[lab == i] = 1
    if keep.sum() == 0:
        return mask
    return ((mask > 0) | (keep > 0)).astype(np.uint8)


def unmix_bg(rgb, alpha, bg, min_a=0.15):
    """按 alpha 反解混色：源图的抗锯齿边本身就是「图形色 + 底色」的混合物。
       C_obs = a*C_true + (1-a)*C_bg  →  C_true = (C_obs - (1-a)*C_bg) / a
    小素材的混色环有 1~2 源像素宽，取色（pull_color）够不到那么深，
    反解则能把整圈还原成图形本色——深色底上就不会再多出一条浅色「重影」。
    """
    a = np.clip(alpha, min_a, 1.0)[..., None].astype(np.float32)
    out = (rgb.astype(np.float32) - (1.0 - a) * np.asarray(bg, np.float32).reshape(1, 1, 3)) / a
    return np.clip(out, 0, 255)


def pull_color(rgb, mask, band_px=12, pull_px=9):
    """沿「向内的法线」取样，替换掉边缘被米黄底污染的那圈颜色。

    为什么不能用腐蚀：箭头描边整体只有 16 个母版像素宽，
    从两侧同时腐蚀会整条消失；而源图的污染带只有约 2 个「源图像素」宽
    （EDSR 4 倍后≈8 母版像素）。
    所以对每个靠近轮廓的像素，沿 mask 的梯度方向（指向内部）取 9px 处的颜色，
    既越过污染带，又不会跨到别的色块。
    """
    h, w = mask.shape
    m8 = (mask > 0).astype(np.uint8)
    # 用有符号距离（内部正、外部负）：轮廓内外两侧都要处理。
    # 只处理内部不够——外侧那几个像素虽然 alpha 只有 0.1~0.2，
    # 颜色还是米黄底，叠到深色背景上仍是一圈尾巴似的浅色毛边。
    sd = signed_distance(m8, band_limit=1)
    band = np.abs(sd) < band_px
    if not band.any():
        return rgb

    soft = cv2.GaussianBlur(m8.astype(np.float32), (0, 0), 2.0)
    gy, gx = np.gradient(soft)
    norm = np.sqrt(gx * gx + gy * gy) + 1e-6
    ux, uy = gx / norm, gy / norm

    X, Y = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    mapx = X + ux * pull_px
    mapy = Y + uy * pull_px
    pulled = cv2.remap(rgb.astype(np.float32), mapx, mapy,
                       interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    out = rgb.astype(np.float32).copy()
    out[band] = pulled[band]
    return out


def denoise(rgb, mask):
    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    out = cv2.fastNlMeansDenoisingColored(bgr, None, 6, 6, 7, 21)
    out = cv2.medianBlur(out, 3)
    out = cv2.cvtColor(out, cv2.COLOR_BGR2RGB)
    out[mask == 0] = rgb[mask == 0]
    return out


_sr = None


def super_resolve(rgb):
    global _sr
    if _sr is None:
        if not os.path.exists(MODEL):
            return None
        _sr = cv2.dnn_superres.DnnSuperResImpl_create()
        _sr.readModel(MODEL)
        _sr.setModel("edsr", 4)
    out = _sr.upsample(cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR))
    return cv2.cvtColor(out, cv2.COLOR_BGR2RGB)


# ---------------------------------------------------------------------------
# 2) 母版级 alpha：按与背景的色差重算（平滑抗锯齿），并向内收 0.4px
# ---------------------------------------------------------------------------
def alpha_from_color(rgb, mask, bg, lo=42, hi=96, shrink=0.4):
    d = np.sqrt(((rgb.astype(np.float32) - bg.reshape(1, 1, 3)) ** 2).sum(axis=2))
    a_color = np.clip((d - lo) / max(1e-3, hi - lo), 0.0, 1.0)

    # 掩码给出「这块属于图形」的强先验：像箭头白色填充这种「和白底几乎同色」的区域
    # 必须靠掩码保住，否则会被色差判成透明（此前的致命 bug）
    m = mask.copy()
    m = cv2.erode(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    if m.sum() == 0:
        m = mask.copy()
    a_mask = np.clip(cv2.GaussianBlur(m.astype(np.float32), (0, 0), 0.8), 0, 1)

    a = np.maximum(a_color * np.clip(cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 1.2), 0, 1), a_mask)

    # 深色增益：深色像素（十字、缩放箭头、I 形等细图形）直接判为不透明，
    # 否则缩到 32px 后这些 1px 细线会淡到看不见
    lum = rgb.astype(np.float32).mean(axis=2)
    dark_a = np.clip((175.0 - lum) / 85.0, 0.0, 1.0)
    a = np.maximum(a, dark_a * (cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 0.6) > 0.35))

    # 严格裁到图形内侧：图形外那一圈原本是背景/柔和投影，留着
    # 就会在深色底上显成一圈浅色的「白边 / 毛刺」
    m_soft = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 0.9)
    a = np.minimum(a, np.clip(m_soft * 1.5, 0, 1))

    a = cv2.GaussianBlur(a, (0, 0), 0.6)
    return np.clip(a, 0, 1)


def despeckle(rgb, alpha):
    lum = rgb.astype(np.float32).mean(axis=2)
    dark = (lum < 62).astype(np.float32)
    k8 = np.ones((3, 3), np.float32)
    k8[1, 1] = 0
    neigh = cv2.filter2D(dark, -1, k8)
    isolated = (dark > 0) & (neigh <= 1) & (alpha > 0.6)
    if isolated.any():
        med = cv2.medianBlur(rgb, 5)
        rgb[isolated] = med[isolated]
    return rgb


def to_master(rgb, alpha, margin=0.015):
    """裁到内容边界 + 正方形画布（alpha 预乘前保持分离）
    margin：四周留一点透明边距。否则桔子梗尖、箭头尖正好压在画布边缘，
    降采样时没有外侧像素可平均，尖端就被削平（看起来还是「不完整」）。
    """
    ys, xs = np.where(alpha > 0.06)
    rgb = rgb[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    alpha = alpha[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    h, w = alpha.shape
    s = max(h, w)
    pad = int(round(s * margin))
    s2 = s + 2 * pad
    out_rgb = np.zeros((s2, s2, 3), np.float32)
    out_a = np.zeros((s2, s2), np.float32)
    oy, ox = (s2 - h) // 2, (s2 - w) // 2
    out_rgb[oy:oy + h, ox:ox + w] = rgb.astype(np.float32)
    out_a[oy:oy + h, ox:ox + w] = alpha
    return out_rgb, out_a


# ---------------------------------------------------------------------------
# 3) 预乘降采样：避免边缘混入背景色 / 出现台阶
def signed_distance(mask, band_limit=4, smooth=7.0):
    """有符号距离场（内部正、外部负，单位=母版像素）。

    band_limit：先降到 1/band_limit 再放回，把距离场限制在源图分辨率上，
                避免 4 倍放大的亚像素噪声变成轮廓上的小凸起。
    smooth：对距离场本身做高斯模糊。
            二值掩码算出的 SDF，0.5 等值线是阶梯状的，
            缩小到 256px 就成了能看见的台阶（锯齿）。
            SDF 在边界附近是线性的，模糊它不改变等值线位置，只把台阶抹平。
    """
    m = mask.astype(np.uint8)
    h, w = m.shape
    if band_limit > 1:
        small = cv2.resize(m, (max(8, w // band_limit), max(8, h // band_limit)),
                           interpolation=cv2.INTER_AREA)
        m = cv2.resize(small, (w, h), interpolation=cv2.INTER_LINEAR)
        m = (m > 0.5).astype(np.uint8)
    dt_in = cv2.distanceTransform(m, cv2.DIST_L2, 5)
    dt_out = cv2.distanceTransform((1 - m).astype(np.uint8), cv2.DIST_L2, 5)
    sdf = dt_in - dt_out
    if smooth > 0:
        sdf = cv2.GaussianBlur(sdf.astype(np.float32), (0, 0), smooth)
    return sdf


def alpha_from_sdf(sdf, size, side, shrink=0.55, soft=0.75, super=1):
    """把距离场缩到目标尺寸后再做斜坡 → 任意分辨率都是平滑抗锯齿边。

    shrink / soft 都是「目标像素」单位，但向内收的量必须按源图比例换算：
    之前写成 shrink*(size/32)，256px 时就等于向内收 3.6px，
    把桔子梗尖和箭头尖整个削掉 → 放大看就是缺角 + 毛刺。

    soft 随尺寸收窄：256px 用 1.25（边界柔和、无台阶），
    32px 用约 0.75——否则 1px 宽的深色描边会被 1.25px 的斜坡稀释成半透明，
    在浅色背景上就看不见了。
    super：超采样倍数。alpha 直接在目标分辨率上算的话，每个像素只有一次量化，
           斜边就成逐像素台阶；先按 super 倍生成斜坡再面积平均，才是真正的覆盖率。
    """
    hi = int(size * super)
    sdf_s = cv2.resize(sdf.astype(np.float32), (hi, hi), interpolation=cv2.INTER_AREA)
    scale = hi / float(side)
    sdf_s *= scale
    sdf_s -= shrink * scale
    # 斜坡宽度按「目标像素」定义，超采样时同步放大
    soft_t = float(np.clip(soft * (size / 32.0) ** 0.5, soft, 2.8)) * super
    a = np.clip(sdf_s / soft_t + 0.5, 0.0, 1.0)
    if super > 1:
        a = cv2.resize(a, (size, size), interpolation=cv2.INTER_AREA)
    return a


def downscale(rgb, alpha, size):
    a = alpha[..., None]
    pm = np.concatenate([rgb * a, alpha[..., None] * 255.0], axis=2)
    out = cv2.resize(pm, (size, size), interpolation=cv2.INTER_AREA)
    a2 = np.clip(out[:, :, 3:4] / 255.0, 0, 1)
    rgb2 = np.where(a2 > 1e-4, out[:, :, :3] / np.maximum(a2, 1e-4), 0)
    rgba = np.dstack([np.clip(rgb2, 0, 255), np.clip(a2[..., 0] * 255, 0, 255)])
    return rgba.astype(np.uint8)


def resize_premul(rgb, alpha, size, interp=cv2.INTER_LANCZOS4):
    """预乘后一次性重采样到目标尺寸（只经过一次滤波，细节损失最小）。
    用于「目标尺寸 ≤ 源分辨率」的小档位：此时不需要任何放大，
    直接从源分辨率缩下来比「先放大到母版再缩」清晰得多。"""
    a = alpha[..., None]
    pm = np.concatenate([rgb * a, a * 255.0], axis=2).astype(np.float32)
    out = cv2.resize(pm, (size, size), interpolation=interp)
    a2 = np.clip(out[:, :, 3:4] / 255.0, 1e-4, 1)
    col = np.clip(out[:, :, :3] / a2, 0, 255)
    return np.dstack([col, out[:, :, 3]]).astype(np.uint8)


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


def build_role(cfg):
    """按配置跑完一整条管线，返回统计信息。

    cfg 字段：
      role     角色名（= 输出文件名，如 "Arrow"）
      src      海报文件（ref1.jpg 主视觉 / ref3.jpg 卡片网格）
      box      裁剪框 "x0,y0,x1,y1"，或 "cardN"（ref3 的第 N 张卡片）
      mode     热点模式：left / top / bottomleft / center / keep
      hx, hy   固定热点（mode=keep 时使用）
      use_sr   是否走 EDSR ×4 超分
    """
    role = cfg["role"]
    src_name = cfg.get("src", "ref1.jpg")
    box_arg = cfg.get("box", "260,520,790,940")
    hx = float(cfg.get("hx", 0.6))
    hy = float(cfg.get("hy", 12.7))
    use_sr = bool(cfg.get("use_sr", True))
    mode = cfg.get("mode", "keep")
    # 白底卡片（ref3.jpg）为 True，米黄底主视觉（ref1.jpg）为 False
    flat = bool(cfg.get("flat", False))
    flat = bool(cfg.get("flat", False))   # 白底卡片（ref3）为 True，米黄底主视觉为 False
    # 默认按 ×4 口径（edsr 分支不变）；lanczos 分支会按实际倍数覆盖
    k = 1.0
    p_close, p_area, p_sigma, p_band, p_pull, p_sdfs = 22, 2500, 5.0, 12, 9, 7.0

    os.makedirs(MASTER_DIR, exist_ok=True)
    os.makedirs(OUT_DIR, exist_ok=True)

    poster = Image.open(os.path.join(POSTER_DIR, src_name)).convert("RGB")
    if box_arg == "full":
        box = (0, 0, poster.width, poster.height)   # 整张素材就是这一格
    elif box_arg.startswith("card"):
        idx = int(box_arg[4:]) - 1
        r, c = divmod(idx, 5)
        x0, x1 = CARD_COLS[c]
        y0, y1 = CARD_ROWS[r]
        # 内收 10px：卡片自带的圆角边框会把泛洪填充挡住，导致整张卡被当成前景；
        # 下边界再上移 10px（y1-100）避开底部的标签文字。
        box = (x0 + 10, y0 + 10, x1 - 10, y1 - 100)
    else:
        box = tuple(int(v) for v in box_arg.split(","))

    crop = np.asarray(poster.crop(box)).astype(np.uint8)
    print(f"{role}: {src_name} 裁剪 {box} → {crop.shape[1]}x{crop.shape[0]}px")

    # ① 掩码：主连通域筛选 → 色度判前景 → 填窄缝 → 抹锯齿
    mask, bg = foreground_mask(crop, keep_all=flat)
    mask = smooth_mask(
        fill_slits(refine_mask(crop, mask, bg=bg, rim_px=4, flat=flat), close_px=5, max_area=160),
        sigma=1.2)
    # denoise 三档：
    #   True/"nlm"  NLM，压 JPEG 噪点（源图颗粒重时用）
    #   "bilateral" 保边滤波，抹平色块又不糊线条（干净小卡片 + 轻锐化时用）
    #   False       不去噪（源图本身干净）
    dn = cfg.get("denoise", True)
    if dn == "bilateral":
        rgb = cv2.bilateralFilter(crop, 9, 40, 40)
    elif dn == "bil3":
        rgb = cv2.bilateralFilter(crop, 3, 12, 12)
    elif dn:
        rgb = denoise(crop, mask)
    else:
        rgb = crop.copy()
    alpha = alpha_from_color(rgb, mask, bg)
    print(f"  抠图：掩码 {int(mask.sum())} px｜alpha 半透明像素 "
          f"{int(((alpha > 0.05) & (alpha < 0.95)).sum())}")

    # 放大前先留一份原尺寸状态（双母版要用）
    rgb1, mask1, alpha1 = rgb.copy(), mask.copy(), alpha.copy()

    # ② ×4 放大，放大后再重算一遍掩码与 alpha（此时参数按 4 倍换算）
    #    sr=edsr   模型超分，细节偏平滑（适合大尺寸、带压缩噪点的源）
    #    sr=lanczos 插值 + 轻锐化，线条更硬、更接近原图（适合干净的小尺寸卡片）
    if use_sr:
        if cfg.get("sr", "edsr") == "lanczos":
            # 放大倍数自适应：只放大到「最大输出档位」够用即可。
            # 对小素材（如 117px 卡片）硬放大 4 倍是过度上采样——多出来的都是插值，
            # 反而把围巾分层这类 1~2px 的细节抹平。
            ys1, xs1 = np.nonzero(mask > 0)
            src_side = max(ys1.max() - ys1.min() + 1, xs1.max() - xs1.min() + 1) if len(ys1) else max(rgb.shape[:2])
            factor = float(np.clip(max(SIZES) / float(src_side), 1.0, 4.0))
            # 母版级参数原先都是按 ×4 硬编码的；放大倍数变了就必须同步缩放，
            # 否则取色带 / 填缝 / 平滑的作用范围会按倍数放大，把 1~2 源像素宽的
            # 深色描边整个涂掉（表现：描边断成一节一节）。
            k = factor / 4.0
            p_close = int(round(22 * k))
            p_area = int(round(2500 * k * k))
            p_sigma = 5.0 * k
            p_band = int(round(12 * k))
            p_pull = int(round(9 * k))
            p_sdfs = 7.0 * k
            tw = int(round(rgb.shape[1] * factor))
            th = int(round(rgb.shape[0] * factor))
            up_rgb = cv2.resize(rgb, (tw, th), interpolation=cv2.INTER_LANCZOS4)
            print(f"  lanczos ×{factor:.2f}（源精灵 {src_side}px → 母版约 {int(src_side*factor)}px）")
            amt = float(cfg.get("sharpen", 0))
            if amt > 0:
                blur = cv2.GaussianBlur(up_rgb, (0, 0), 3.0)
                up_rgb = cv2.addWeighted(up_rgb, 1 + amt, blur, -amt, 0)
        else:
            up_rgb = super_resolve(rgb)
        if up_rgb is not None:
            up_rgb = up_rgb.astype(np.uint8)
            up_mask = cv2.resize(mask.astype(np.float32), (up_rgb.shape[1], up_rgb.shape[0]),
                                 interpolation=cv2.INTER_LINEAR)
            up_mask = (up_mask > 0.5).astype(np.uint8)
            rgb = up_rgb
            mask = smooth_mask(
                fill_slits(refine_mask(up_rgb, up_mask, bg=bg,
                                       rim_px=max(3, int(round(13 * k))), flat=flat),
                           close_px=p_close, max_area=p_area),
                sigma=p_sigma)
            alpha = alpha_from_color(rgb, mask, bg)
            print(f"  EDSR x4 → {rgb.shape[1]}x{rgb.shape[0]}px｜重算 alpha")

    # ③ 去暗点 + 沿内法线取色（去掉描边外侧被米黄底污染的那圈）
    rgb = despeckle(rgb, alpha)
    if cfg.get("unmix"):
        # 小素材：混色环厚，直接反解比取色干净
        rgb = unmix_bg(rgb, alpha, bg)
    else:
        rgb = pull_color(rgb, mask, band_px=p_band, pull_px=p_pull)

    # ④ 母版：裁内容框 + 正方形 + 1.5% 透明边距（尖端不贴边）
    m_rgb, m_a = to_master(rgb, alpha)
    m_mask = (m_a > 0.5).astype(np.uint8)
    # ⑤ 距离场：带限到源图分辨率 + 高斯平滑（抹掉 0.5 等值线的阶梯）
    sdf = signed_distance(m_mask, smooth=p_sdfs)

    # ⑤b 双母版：源素材本身很小时（如 117px 卡片），把它 4 倍放大再降采样回去，
    #     相当于白白过了一遍低通，小尺寸会发糊。所以再留一份「原尺寸母版」，
    #     凡是比它小的档位都从这份直接降采样——小尺寸才是像素级的清晰。
    sdf1 = m1_rgb = m1_a = None
    if cfg.get("dual_master") and rgb1 is not None:
        b1 = int(cfg.get("pull_band_1x", 3))
        rgb1p = pull_color(rgb1, mask1, band_px=b1, pull_px=max(2, b1 - 1))
        m1_rgb, m1_a = to_master(rgb1p, alpha1)
        sdf1 = signed_distance((m1_a > 0.5).astype(np.uint8), band_limit=1, smooth=1.6)

    master_rgba = np.dstack([
        np.clip(m_rgb, 0, 255),
        np.clip(m_a * 255, 0, 255),
    ]).astype(np.uint8)
    Image.fromarray(master_rgba, "RGBA").save(os.path.join(MASTER_DIR, f"{role}.png"))
    print(f"  母版 {master_rgba.shape[1]}x{master_rgba.shape[0]}px → {os.path.relpath(MASTER_DIR, ROOT)}/{role}.png")

    # ⑥ 各档位：预乘降采样取色 + 4 倍超采样算 alpha
    images = []
    side = m_rgb.shape[0]
    for size in SIZES:
        if m1_a is not None and size <= int(round(m1_a.shape[0])):
            # 小档位：源分辨率 → 目标尺寸，只重采样一次（不经过放大母版）
            im = resize_premul(m1_rgb, m1_a, size)
            mac = int(round(m1_a.shape[0]))
            a_smooth = alpha_from_sdf(sdf1, size, mac,
                                      soft=float(cfg.get("soft_max", 0.75)), super=4)
        else:
            im = downscale(m_rgb, m_a, size)
            a_smooth = alpha_from_sdf(sdf, size, side,
                                      soft=float(cfg.get("soft_max", 0.75)), super=4)
        if flat:
            # 白底卡片里的十字/I 形只有 1~2 个源像素宽，
            # 纯 SDF 斜坡 + 内缩会把它们磨没 → 用覆盖率取大值保住
            a_cov = cv2.resize((m_a * 255).astype(np.float32), (size, size), interpolation=cv2.INTER_AREA) / 255.0
            a_smooth = np.maximum(a_smooth, a_cov)
        im[:, :, 3] = np.clip(a_smooth * 255, 0, 255).astype(np.uint8)
        images.append((size, im))
        Image.fromarray(im, "RGBA").save(os.path.join(OUT_DIR, f"{role}-{size}.png"))

    # ⑦ 热点：按模式自动取，再按尺寸钳制（防止 32px 越界）
    if mode != "keep":
        a8 = master_rgba[:, :, 3]
        ys_o, xs_o = np.where(a8 > 100)
        S = master_rgba.shape[1]
        if mode == "left":
            i = int(np.argmin(xs_o))
            hx, hy = xs_o[i] * 32 / S, ys_o[i] * 32 / S
        elif mode == "top":
            i = int(np.argmin(ys_o))
            hx, hy = xs_o[i] * 32 / S, ys_o[i] * 32 / S
        elif mode == "bottomleft":
            i = int(np.argmin(xs_o - ys_o))
            hx, hy = xs_o[i] * 32 / S, ys_o[i] * 32 / S
        else:
            hx, hy = 16.0, 16.0
        hx = min(max(hx, 0.3), 31.7)
        hy = min(max(hy, 0.3), 31.7)
        hx, hy = float(round(hx, 2)), float(round(hy, 2))
        print(f"  热点（{mode}）：({hx}, {hy})")

    n = build_cur(os.path.join(OUT_DIR, f"{role}.cur"), images, (hx, hy))
    print(f"  {role}.cur  {n / 1024:.0f} KB  内嵌 {SIZES}")
    return dict(role=role, master=master_rgba.shape[1], cur_bytes=n,
                hotspot=(hx, hy), sizes=list(SIZES))


def main():
    # 命令行：python tools/make_master.py 角色 海报 裁剪框 hx hy 是否超分 热点模式
    role = sys.argv[1] if len(sys.argv) > 1 else "Arrow"
    build_role(dict(
        role=role,
        src=sys.argv[2] if len(sys.argv) > 2 else "ref1.jpg",
        box=sys.argv[3] if len(sys.argv) > 3 else "260,520,790,940",
        hx=float(sys.argv[4]) if len(sys.argv) > 4 else 0.6,
        hy=float(sys.argv[5]) if len(sys.argv) > 5 else 12.7,
        use_sr=(sys.argv[6] if len(sys.argv) > 6 else "1") != "0",
        mode=sys.argv[7] if len(sys.argv) > 7 else "keep",
    ))


if __name__ == "__main__":
    main()












