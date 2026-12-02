#!/bin/bash
# 「水豚噜噜・鼠标指针主题」· macOS 安装
#
# macOS 不允许应用直接替换系统光标，需要用 Mousecape 加载 .cape 主题包。
# 本脚本做的事：
#   1. 找到同目录下的 水豚噜噜.cape
#   2. 复制到 ~/Library/Application Support/Mousecape/capes/
#   3. 如果装了 Mousecape 就打开它，没装就打开下载页面

set -u
cd "$(dirname "$0")" || exit 1

CAPE="水豚噜噜.cape"
CAPE_DIR="$HOME/Library/Application Support/Mousecape/capes"

echo ""
echo "  🐹  水豚噜噜・鼠标指针主题 · macOS"
echo "  ----------------------------------------"

if [ ! -f "$CAPE" ]; then
  echo "  × 找不到主题文件：$CAPE"
  echo ""
  read -n 1 -s -r -p "  按任意键关闭…"
  exit 1
fi

mkdir -p "$CAPE_DIR"
cp -f "$CAPE" "$CAPE_DIR/$CAPE"
echo "  ✓ 主题已放入：$CAPE_DIR"

if [ -d "/Applications/Mousecape.app" ]; then
  echo "  ✓ 正在打开 Mousecape，在列表里选择「水豚噜噜」后点 Apply 即可"
  open -a Mousecape
else
  echo "  ! 还没有安装 Mousecape（免费开源的光标主题工具）"
  echo "    下载地址：https://github.com/alexzielenski/Mousecape/releases"
  echo "    装好后再次双击本脚本即可"
  open "https://github.com/alexzielenski/Mousecape/releases"
fi

echo ""
read -n 1 -s -r -p "  按任意键关闭…"
echo ""
