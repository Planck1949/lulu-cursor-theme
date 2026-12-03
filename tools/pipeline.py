# -*- coding: utf-8 -*-
"""水豚噜噜・光标主题 —— 母版流水线（批量驱动 / 多套主题）

一次跑完「原帖像素 → 母版 → 七档位 → .cur」的整条链路。

用法：
    python tools/pipeline.py --list                     # 打印所有主题和角色
    python tools/pipeline.py Arrow                      # 原版：只做「正常选择」
    python tools/pipeline.py --variant rain Arrow        # 雨后散步版：只做「默认指针」
    python tools/pipeline.py --variant rain --all        # 雨后散步版：全部 15 个
    python tools/pipeline.py --all --skip-done           # 跳过母版已存在的角色

两套主题：
    lulu  原版「水豚噜噜」     素材 ref1.jpg 主视觉 + ref3.jpg 5×3 卡片网格
    rain  雨天版「雨后散步」    素材 reference/poster/rain/*.png（从帖子 15 格表逐格裁出，
                              蓝雨靴 + 小蓝伞，白底卡片 → flat 模式）

分步细节与踩过的坑见 docs/pipeline.md。
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import make_master as mm  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ---------------------------------------------------------------------------
# 主题一：原版「水豚噜噜」
#   src   海报文件（相对 reference/poster/）
#   box   裁剪框：像素坐标 / cardN（ref3 的卡片，行优先）/ full（整张素材）
#   mode  热点模式：left / top / bottomleft / center / keep
#   flat  白底卡片为 True（判前景走「偏离背景且不接近白」）
# ---------------------------------------------------------------------------
LULU_ROLES = [
    dict(role="Arrow",       label="正常选择",   src="ref1.jpg", box="300,498,790,940", mode="left"),
    dict(role="Help",        label="帮助选择",   src="ref3.jpg", box="card2",  mode="left",     flat=True),
    dict(role="AppStarting", label="后台运行",   src="ref3.jpg", box="card3",  mode="left",     flat=True),
    dict(role="Wait",        label="忙碌等待",   src="ref3.jpg", box="card4",  mode="center",   flat=True),
    dict(role="Crosshair",   label="精确选择",   src="ref3.jpg", box="card5",  mode="center",   flat=True),
    dict(role="IBeam",       label="文本选择",   src="ref3.jpg", box="card6",  mode="center",   flat=True),
    dict(role="NWPen",       label="手写输入",   src="ref3.jpg", box="card7",  mode="bottomleft", flat=True),
    dict(role="No",          label="不可用",     src="ref3.jpg", box="card8",  mode="center",   flat=True),
    dict(role="SizeNS",      label="垂直调整",   src="ref3.jpg", box="card9",  mode="center",   flat=True),
    dict(role="SizeWE",      label="水平调整",   src="ref3.jpg", box="card10", mode="center",   flat=True),
    dict(role="SizeNWSE",    label="对角调整↘",  src="ref3.jpg", box="card11", mode="center",   flat=True),
    dict(role="SizeNESW",    label="对角调整↗",  src="ref3.jpg", box="card12", mode="center",   flat=True),
    dict(role="SizeAll",     label="移动",       src="ref3.jpg", box="card13", mode="center",   flat=True),
    dict(role="Hand",        label="链接选择",   src="ref3.jpg", box="card14", mode="top",      flat=True),
    dict(role="UpArrow",     label="复制备用",   src="ref3.jpg", box="card15", mode="left",     flat=True),
]

# ---------------------------------------------------------------------------
# 主题二：雨天版「雨后散步」
#   素材来自帖子第 1 张 15 格总表，已按格裁好放在 reference/poster/rain/
#   每格 236×126，白底 → flat 模式；图形和卡皮巴拉是分开的连通域，靠 flat 保留
# ---------------------------------------------------------------------------
RAIN_ROLES = [
    dict(role="Arrow",       label="默认指针",   src="rain/Arrow.png",       box="full", mode="left",   flat=True),
    dict(role="Help",        label="帮助指针",   src="rain/Help.png",        box="full", mode="left",   flat=True),
    dict(role="AppStarting", label="后台处理中", src="rain/AppStarting.png", box="full", mode="left",   flat=True),
    dict(role="Wait",        label="忙碌",       src="rain/Wait.png",        box="full", mode="center", flat=True),
    dict(role="Crosshair",   label="精确选择",   src="rain/Crosshair.png",   box="full", mode="center", flat=True),
    dict(role="IBeam",       label="文本选择",   src="rain/IBeam.png",       box="full", mode="center", flat=True),
    dict(role="NWPen",       label="手写",       src="rain/NWPen.png",       box="full", mode="center", flat=True),
    dict(role="No",          label="不可用",     src="rain/No.png",          box="full", mode="center", flat=True),
    dict(role="SizeNS",      label="垂直调整",   src="rain/SizeNS.png",      box="full", mode="center", flat=True),
    dict(role="SizeWE",      label="水平调整",   src="rain/SizeWE.png",      box="full", mode="center", flat=True),
    dict(role="SizeNWSE",    label="斜向调整↘",  src="rain/SizeNWSE.png",    box="full", mode="center", flat=True),
    dict(role="SizeNESW",    label="斜向调整↗",  src="rain/SizeNESW.png",    box="full", mode="center", flat=True),
    dict(role="SizeAll",     label="移动",       src="rain/SizeAll.png",     box="full", mode="center", flat=True),
    dict(role="UpArrow",     label="备用指针",   src="rain/UpArrow.png",     box="full", mode="center", flat=True),
    dict(role="Hand",        label="链接指针",   src="rain/Hand.png",        box="full", mode="top",    flat=True),
]

# 雨天版素材是干净的白底卡片（每格约 117px）：不做 NLM 去噪，
# 用插值 + 轻锐化放大，抗锯齿带也收窄——否则放大到 256 会比原帖更糊。
for _r in RAIN_ROLES:
    _r.update(denoise="bil3", sr="lanczos", sharpen=0.35, soft_max=0.40, unmix=True)

VARIANTS = {
    "lulu": dict(label="水豚噜噜", roles=LULU_ROLES,
                 masters=os.path.join(ROOT, "src", "theme", "masters"),
                 derived=os.path.join(ROOT, "src", "theme", "derived")),
    "rain": dict(label="水豚噜噜・雨后散步", roles=RAIN_ROLES,
                 masters=os.path.join(ROOT, "src", "theme", "rain", "masters"),
                 derived=os.path.join(ROOT, "src", "theme", "rain", "derived")),
}


def run_one(cfg, variant, skip_done=False):
    master = os.path.join(variant["masters"], f"{cfg['role']}.png")
    if skip_done and os.path.exists(master):
        print(f"跳过 {cfg['role']}（母版已存在）")
        return None
    print(f"\n=== {cfg['role']}　{cfg['label']}　{cfg['src']} {cfg['box']} ===")
    return mm.build_role(cfg)


def main():
    args = sys.argv[1:]
    if not args or args[0] in ("-h", "--help"):
        print(__doc__)
        return

    variant_name = "lulu"
    if "--variant" in args:
        i = args.index("--variant")
        variant_name = args[i + 1] if i + 1 < len(args) else ""
        args = args[:i] + args[i + 2:]
    if variant_name not in VARIANTS:
        print(f"未知主题：{variant_name}\n可用：{', '.join(VARIANTS)}")
        sys.exit(1)
    variant = VARIANTS[variant_name]
    by_role = {r["role"]: r for r in variant["roles"]}

    if args and args[0] == "--list":
        for name, v in VARIANTS.items():
            print(f"\n[{name}] {v['label']}  母版 → {os.path.relpath(v['masters'], ROOT)}")
            for r in v["roles"]:
                print(f"  {r['role']:<12} {r['label']:<8} {r['src']:<22} {r['box']:<22} {r['mode']}")
        return

    # 母版/产物目录按主题切换
    mm.MASTER_DIR = variant["masters"]
    mm.OUT_DIR = variant["derived"]
    os.makedirs(mm.MASTER_DIR, exist_ok=True)
    os.makedirs(mm.OUT_DIR, exist_ok=True)

    skip_done = "--skip-done" in args
    if "--all" in args:
        targets = variant["roles"]
    else:
        names = [a for a in args if not a.startswith("--")]
        unknown = [n for n in names if n not in by_role]
        if unknown:
            print(f"未知角色：{unknown}\n可用：{', '.join(by_role)}")
            sys.exit(1)
        targets = [by_role[n] for n in names]

    results = []
    for cfg in targets:
        res = run_one(cfg, variant, skip_done=skip_done)
        if res:
            results.append(res)

    if results:
        print(f"\n=== 汇总（{variant['label']}）===")
        total = sum(r["cur_bytes"] for r in results)
        for r in results:
            print(f"  {r['role']:<12} 母版 {r['master']}px  热点 {r['hotspot']}  "
                  f"{r['cur_bytes'] / 1024:.0f} KB")
        print(f"  合计 {len(results)} 个，{total / 1024:.0f} KB")


if __name__ == "__main__":
    main()
