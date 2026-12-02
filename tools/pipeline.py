# -*- coding: utf-8 -*-
"""水豚噜噜・光标主题 —— 母版流水线（批量驱动）

一次跑完「原帖像素 → 母版 → 七档位 → .cur」的整条链路。

用法：
    python tools/pipeline.py Arrow            # 只做「正常选择」
    python tools/pipeline.py --all            # 全部 15 个角色
    python tools/pipeline.py --all --skip-done  # 跳过母版已存在的角色
    python tools/pipeline.py --list           # 打印配置表

素材分工：
    Arrow 用 ref1.jpg 的主视觉（约 464px，最干净、最大），
    其余 14 个用 ref3.jpg 的 5×3 卡片网格（每格约 111px），
    两者都先经 EDSR ×4 超分再降采样，保证「从同一套母版口径出发」。

分步细节与踩过的坑见 docs/pipeline.md。
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from make_master import build_role, MASTER_DIR  # noqa: E402

# 角色配置表
#   src   海报文件
#   box   裁剪框：ref1 用像素坐标；ref3 用 cardN（N=1..15，行优先）
#   mode  热点模式（自动取热点像素）
#   label 中文名，仅用于打印
ROLES = [
    dict(role="Arrow",       label="正常选择",   src="ref1.jpg", box="300,498,790,940", mode="left"),
    dict(role="Help",        label="帮助选择",   src="ref3.jpg", box="card2",  mode="left", flat=True),
    dict(role="AppStarting", label="后台运行",   src="ref3.jpg", box="card3",  mode="left", flat=True),
    dict(role="Wait",        label="忙碌等待",   src="ref3.jpg", box="card4",  mode="center", flat=True),
    dict(role="Crosshair",   label="精确选择",   src="ref3.jpg", box="card5",  mode="center", flat=True),
    dict(role="IBeam",       label="文本选择",   src="ref3.jpg", box="card6",  mode="center", flat=True),
    dict(role="NWPen",       label="手写输入",   src="ref3.jpg", box="card7",  mode="bottomleft", flat=True),
    dict(role="No",          label="不可用",     src="ref3.jpg", box="card8",  mode="center", flat=True),
    dict(role="SizeNS",      label="垂直调整",   src="ref3.jpg", box="card9",  mode="center", flat=True),
    dict(role="SizeWE",      label="水平调整",   src="ref3.jpg", box="card10", mode="center", flat=True),
    dict(role="SizeNWSE",    label="对角调整↘",  src="ref3.jpg", box="card11", mode="center", flat=True),
    dict(role="SizeNESW",    label="对角调整↗",  src="ref3.jpg", box="card12", mode="center", flat=True),
    dict(role="SizeAll",     label="移动",       src="ref3.jpg", box="card13", mode="center", flat=True),
    dict(role="Hand",        label="链接选择",   src="ref3.jpg", box="card14", mode="top", flat=True),
    dict(role="UpArrow",     label="复制备用",   src="ref3.jpg", box="card15", mode="left", flat=True),
]

BY_ROLE = {r["role"]: r for r in ROLES}


def run_one(cfg, skip_done=False):
    master = os.path.join(MASTER_DIR, f"{cfg['role']}.png")
    if skip_done and os.path.exists(master):
        print(f"跳过 {cfg['role']}（母版已存在）")
        return None
    print(f"\n=== {cfg['role']}　{cfg['label']}　{cfg['src']} {cfg['box']} ===")
    return build_role(cfg)


def main():
    args = sys.argv[1:]
    if not args or args[0] in ("-h", "--help"):
        print(__doc__)
        return
    if args[0] == "--list":
        for r in ROLES:
            print(f"  {r['role']:<12} {r['label']:<8} {r['src']} {r['box']:<6} {r['mode']}")
        return

    skip_done = "--skip-done" in args
    if "--all" in args:
        targets = ROLES
    else:
        names = [a for a in args if not a.startswith("--")]
        unknown = [n for n in names if n not in BY_ROLE]
        if unknown:
            print(f"未知角色：{unknown}\n可用：{', '.join(BY_ROLE)}")
            sys.exit(1)
        targets = [BY_ROLE[n] for n in names]

    results = []
    for cfg in targets:
        res = run_one(cfg, skip_done=skip_done)
        if res:
            results.append(res)

    if results:
        print("\n=== 汇总 ===")
        total = sum(r["cur_bytes"] for r in results)
        for r in results:
            print(f"  {r['role']:<12} 母版 {r['master']}px  热点 {r['hotspot']}  "
                  f"{r['cur_bytes'] / 1024:.0f} KB")
        print(f"  合计 {len(results)} 个，{total / 1024:.0f} KB")


if __name__ == "__main__":
    main()
