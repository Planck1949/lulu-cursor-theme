# 🐹 水豚噜噜・鼠标指针主题

> 鼠标被噜噜接管啦 —— 按原帖 15 格海报逐格复刻的水豚噜噜鼠标指针主题。
> 17 种系统状态各有专属动作，全部从原帖位图复刻（EDSR ×4 母版 → 七档降采样），Windows 与 macOS 双端可用，双击即装。

![光标一览](docs/preview.png)

## 亮点

| | |
| --- | --- |
| **17 种状态** | 覆盖 Windows 全部光标角色（箭头 / 文本 / 链接 / 禁止 / 忙碌 / 移动 / 四向缩放 / 手写 / 帮助 / 位置 / 个人…） |
| **七档尺寸** | 每格内嵌 32 / 48 / 64 / 96 / 128 / 192 / 256，高分屏自动用到 256px 那份 |
| **多尺寸内嵌** | 每个 `.cur` / `.ani` 内嵌 32 / 48 / 64 三档，高分屏自动用清晰版本 |
| **配色可读** | 暖棕 + 奶油白配深可可描边，浅色桌面和深色桌面上都清楚好认 |
| **双击即换** | Windows 双击 `.bat` 就生效；macOS 双击 `.command` 交给 Mousecape |
| **可一键还原** | 安装时自动备份原方案，卸载脚本按备份逐项恢复 |
| **一套源码两端产物** | 全部图形写在 `src/theme` 的矢量定义里，`npm run build` 同时生成两平台资源 |
| **可对照、可迭代** | `reference/` 存原帖图与原帖图形，`npm run trace` / `npm run compare` 做矢量比对与客观评分 |

## 光标清单（与原帖 15 格一一对应）

| # | 原帖标签 | Windows 角色 | 帧数 | 画面 |
| --- | --- | --- | --- | --- |
| 1 | 正常选择 | `Arrow` | 1 | 噜噜趴在经典箭头上 |
| 2 | 帮助选择 | `Help` | 1 | 小箭头 + 问号，噜噜在旁边 |
| 3 | 后台运行 | `AppStarting` | 1 | 小箭头 + 放大镜 + 噜噜 |
| 4 | 忙碌等待 | `Wait` | 1 | 噜噜蜷在大圆环里 |
| 5 | 精确选择 | `Crosshair` | 1 | 细十字准星 + 噜噜 |
| 6 | 文本选择 | `IBeam` | 1 | 大 I 形光标 + 噜噜 |
| 7 | 手写输入 | `NWPen` | 1 | 噜噜握着铅笔 |
| 8 | 不可用 | `No` | 1 | 禁止符号里的委屈噜噜 |
| 9 | 垂直调整 | `SizeNS` | 1 | 上下双头箭头 + 噜噜 |
| 10 | 水平调整 | `SizeWE` | 1 | 左右双头箭头 + 噜噜 |
| 11 | 对角调整 ↘ | `SizeNWSE` | 1 | 斜向双头箭头 + 噜噜 |
| 12 | 对角调整 ↗ | `SizeNESW` | 1 | 另一条斜向 + 噜噜 |
| 13 | 移动 | `SizeAll` | 1 | 四向箭头 + 噜噜 |
| 14 | 链接选择 | `Hand` | 1 | 白色小手 + 噜噜 |
| 15 | 复制备用 | `UpArrow` | 1 | 小箭头 + 大噜噜 + 小噜噜 |
| 16 | （扩展） | `Pin` | 1 | 位置选择：噜噜地图钉（矢量占位，原帖无此格） |
| 17 | （扩展） | `Person` | 1 | 个人选择：站着的噜噜（矢量占位，原帖无此格） |

## 第二套主题：雨后散步（雨天版）

同一只噜噜，换成雨天造型：蓝雨靴、小蓝围巾，链接指针会撑开一把小蓝伞 ☔

![雨天版一览](docs/preview-rain.png)

| | |
| --- | --- |
| **外观** | 蓝雨靴 + 小蓝围巾 + 橙色小帽，部分状态带水洼和小伞 |
| **15 个角色** | 默认指针 / 帮助指针 / 后台处理中 / 忙碌 / 精确选择 / 文本选择 / 手写 / 不可用 / 垂直调整 / 水平调整 / 斜向调整 ↘ / 斜向调整 ↗ / 移动 / 备用指针 / 链接指针 |
| **尺寸** | 每个 `.cur` 内嵌 32 / 48 / 64 / 96 / 128 / 192 / 256 七档 |
| **安装包** | `dist/Windows/水豚噜噜・雨后散步/`，双击「安装雨后散步光标.bat」 |
| **素材与管线** | 见 `docs/pipeline.md` 第七节；出图命令 `python tools/pipeline.py --variant rain --all` |

原帖作者：吖吖桌面造物（小红书《雨停啦，跟着噜噜去散步☔》），仅供个人桌面使用。

## 安装

### Windows 10 / 11

1. 下载或解压后进入 `dist/Windows` 文件夹
2. 双击 **`安装噜噜光标.bat`**
   - 脚本会先用 `LoadCursorFromFile` 把 17 个光标逐个交给系统校验，全部通过才继续
   - 备份当前方案到 `%LOCALAPPDATA%\LuLuCursors\backup.json`
   - 写入 `HKCU\Control Panel\Cursors` 并广播刷新，立刻生效
3. 想换回去：双击 **`卸载噜噜光标.bat`**

> 个别已经打开的程序需要重开一次才会换上新指针（系统只在程序初始化时读一次光标句柄）。

> **重要：不要把「设置 → 辅助功能 → 鼠标指针和触控 → 大小」的滑块调大。**
> 只要滑块离开最小档，Windows 就会强制切回它自带的「易用性大光标（EOA）」方案，
> 把自定义方案整体覆盖掉（表现为"噜噜突然消失"）。想恢复：先把滑块调回最小，
> 再双击 `重新应用噜噜光标.bat`。

### macOS

macOS 从系统层面限制了光标替换，需要借助免费开源的 [Mousecape](https://github.com/alexzielenski/Mousecape/releases)：

1. 先安装 Mousecape
2. 进入 `dist/macOS`，双击 **`安装噜噜光标.command`**
   - 脚本把 `水豚噜噜.cape` 复制到 `~/Library/Application Support/Mousecape/capes/`
   - 已安装 Mousecape 会直接打开它
3. 在 Mousecape 里选中「水豚噜噜」→ **Apply**

> 如果系统提示脚本没有执行权限，在终端执行：
> `chmod +x "dist/macOS/安装噜噜光标.command"`

### 想看看效果？

直接双击 `dist/预览.html`（单文件，图片全部内嵌），可以看到全部状态的放大图。

## 目录结构

```
src/theme/
  palette.mjs        设计调色板（一处改色，全主题跟着变）
  parts.mjs          可复用零件：耳朵、脸、union 剪影合成、投影、渐变
  cursors.mjs        17 个光标状态的定义（热区 / 帧数 / 每帧怎么画）
tools/
  build.mjs          构建入口：SVG → .cur/.ani + .cape + 预览 + 一览图
  verify.mjs         产物二进制结构校验（ICONDIR / BITMAPINFOHEADER / RIFF-ACON）
  verify.ps1         用 Windows API 真机校验（LoadCursorFromFile）
  lib/
    render.mjs       SVG → RGBA 栅格化（@resvg/resvg-js）
    cur.mjs          .cur / .ani 打包器（手写二进制格式）
    png.mjs          PNG 编码器（无第三方依赖）
    cape.mjs         macOS Mousecape 主题包生成器
install/
  windows/           安装 / 卸载 PowerShell 脚本与 .bat 启动器
  macos/             macOS 安装脚本
  preview.template.html  预览页模板
dist/                构建产物（可直接交付）
  Windows/           17 个光标 + 双击安装脚本
  macOS/             .cape 主题包 + 安装脚本 + 全部 PNG 帧
  预览.html / 使用说明.txt
docs/preview.png     README 用的一览图
```

## 自己构建 / 二次修改

```bash
npm install          # 只有 devDependency：@resvg/resvg-js（本地 SVG 渲染，不联网）
npm run build        # 生成 dist/ 与 docs/preview.png
npm run verify       # 结构校验（跨平台）
npm run verify:win   # Windows 真机 API 校验
```

改颜色：`src/theme/palette.mjs`。
改形状：`src/theme/parts.mjs`（`face()` 决定表情，`union()` 负责把多个基本形状合成一体剪影）。
加新光标：在 `src/theme/cursors.mjs` 的数组里加一项，填 `windowsRole` / `macIdentifier` / `hotspot` / `frames` / `draw()`，再同步 `install/windows/apply.ps1` 里的 `$roles` 表即可。

## 技术说明

**Windows 光标格式**

- `.cur` = `ICONDIR`（type=2） + 每个尺寸一份 32bpp DIB（`BITMAPINFOHEADER` 高度写 2 倍 + 自下而上 BGRA + 1bpp AND 掩码）
- `.ani` = `RIFF`/`ACON` + `anih`（帧数、默认帧率、`AF_ICON` 标志） + `rate` + `seq ` + `LIST/fram`，每帧的 `icon` 块里放**整份 CUR 文件字节**
- 多尺寸热区按设计坐标等比缩放后取整，全部落在图形的不透明像素上（构建期强制自检）

**macOS 主题包**

- `.cape` 是 plist：`Caps` 下按 `com.apple.cursor.coregraphics.*` 标识符存放 `Frames`（PNG）、`HotSpot`（`{x, y}`）、`Size`、`FrameDuration`

**美术实现**

- 所有图形都是矢量：`union()` 先按 2 倍线宽描边、再实心填充同一批形状，填充会盖掉相邻形状内部的描边，于是多个圆角矩形 / 椭圆能拼成没有接缝的一体剪影
- 投影用 `feDropShadow`，导出时已经烘焙进像素；每帧都是独立 PNG 内嵌，无外链、无字体依赖

## 已知限制

- macOS 端必须经 Mousecape 生效（系统不允许直接替换光标），仓库内的 `.cape` 未在真实 macOS 上验证（本机为 Windows）
- `Pin` / `Person` 是 Windows 10 及以后才有的光标角色，旧系统会忽略
- 卸载脚本依赖安装时写入的备份文件；备份丢失时会退回 Windows 自带的 Aero 指针

## 许可

图形与代码均以 MIT 许可发布，可自由用于个人与商业项目。


