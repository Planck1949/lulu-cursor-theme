// 「水豚噜噜・鼠标指针主题」—— 按原帖 15 格海报 1:1 复刻的状态定义
//
// 原帖（作者：迷途）的 15 个状态与动作：
//   1 正常选择：噜噜趴在箭头上      2 帮助选择：小箭头 + 问号 + 噜噜
//   3 后台运行：小箭头 + 半圆环 + 噜噜   4 忙碌等待：噜噜蜷在大圆环里
//   5 精确选择：细十字 + 噜噜        6 文本选择：大 I + 噜噜
//   7 手写输入：噜噜握笔            8 不可用：禁止符号 + 噜噜
//   9 垂直调整：上下箭头 + 噜噜      10 水平调整：左右箭头 + 噜噜
//   11 对角调整↘                   12 对角调整↗
//   13 移动：四向箭头 + 噜噜         14 链接选择：白色小手 + 噜噜
//   15 复制备用：小箭头 + 小噜噜
// 另外补了 Windows 10+ 才有的「位置选择 / 个人选择」两个状态。

import {
  arrowGlyph,
  body,
  crossGlyph,
  doubleArrowGlyph,
  handGlyph,
  head,
  ibeamGlyph,
  moveGlyph,
  noGlyph,
  draped,
  penGlyph,
  questionGlyph,
  ringGlyph,
} from './lulu.mjs';

/** 坐着的噜噜（身子 + 头） */
function sitting(cx, cy, r, opt = {}) {
  const { eyes = 'dot', mouth = 'smile', headDy = -r * 0.95 } = opt;
  return (
    body({ cx, cy: cy + r * 0.25, r, pose: 'sit' }) +
    head({ cx, cy: cy + headDy, r: r * 0.95, eyes, mouth })
  );
}

/** 趴着的噜噜（横向） */
function lying(cx, cy, r, opt = {}) {
  const { eyes = 'dot', mouth = 'smile', flip = false } = opt;
  const hx = flip ? cx - r * 0.55 : cx + r * 0.55;
  return (
    body({ cx, cy, r, pose: 'lie', flip }) +
    head({ cx: hx, cy: cy - r * 0.55, r: r * 0.78, eyes, mouth })
  );
}

/** 站着的噜噜（侧身） */
function standing(cx, cy, r, opt = {}) {
  const { eyes = 'dot', mouth = 'smile' } = opt;
  return (
    body({ cx, cy: cy + r * 0.15, r, pose: 'stand' }) +
    head({ cx, cy: cy - r * 0.72, r: r * 0.85, eyes, mouth })
  );
}

/** 蜷成一团（忙碌/禁止用） */
function curled(cx, cy, r, opt = {}) {
  const { eyes = 'happy', mouth = 'smile' } = opt;
  return (
    body({ cx, cy, r, pose: 'curl' }) +
    head({ cx, cy: cy - r * 0.1, r: r * 0.62, eyes, mouth })
  );
}

export const cursors = [
  // 1 正常选择 —— 噜噜趴在箭头上
  {
    id: 'arrow',
    label: '正常选择',
    windowsRole: 'Arrow',
    macIdentifier: 'com.apple.cursor.coregraphics.arrow',
    hotspot: [2.3, 12.3],
    frames: 1,
    draw: () => {
      const d = draped({
        cx: 20.6, cy: 19.6, angle: 37, r: 5.85,
        headAt: [12.4, 11.0],
        pawAt: [[15.0, 16.9], [17.8, 19.3]],
        tailAt: null,
      });
      return d.behind + arrowGlyph({ cx: 14.6, cy: 22.6, scale: 1.5, rotate: -19, outline: 1.3 }) + d.front;
    },
  },

  // 2 帮助选择 —— 小箭头 + 问号 + 噜噜
  {
    id: 'help',
    label: '帮助选择',
    windowsRole: 'Help',
    macIdentifier: 'com.apple.cursor.coregraphics.help',
    hotspot: [3.2, 3.0],
    frames: 1,
    draw: () =>
      arrowGlyph({ cx: 8.2, cy: 8.6, scale: 0.74 }) +
      questionGlyph(16.4, 7.4, 3.5) +
      sitting(21.0, 20.4, 4.6),
  },

  // 3 后台运行 —— 小箭头 + 半圆环 + 噜噜
  {
    id: 'appstarting',
    label: '后台运行',
    windowsRole: 'AppStarting',
    macIdentifier: 'com.apple.cursor.coregraphics.busybutclickable',
    hotspot: [3.2, 3.0],
    frames: 1,   // 海报只提供静态素材，动画统一为静态 .cur
    rate: 6,
    draw: (i) =>
      arrowGlyph({ cx: 8.0, cy: 8.4, scale: 0.72 }) +
      `<g transform="rotate(${i * 45} 17.4 8.4)">${ringGlyph(17.4, 8.4, 4.0, { width: 2.8, gapFrom: 20, gapTo: 110 })}</g>` +
      sitting(20.6, 20.6, 4.6),
  },

  // 4 忙碌等待 —— 噜噜蜷在大圆环里（环的缺口随帧旋转）
  {
    id: 'wait',
    label: '忙碌等待',
    windowsRole: 'Wait',
    macIdentifier: 'com.apple.cursor.coregraphics.busy',
    hotspot: [16, 16],
    frames: 1,   // 海报只提供静态素材，动画统一为静态 .cur
    rate: 6,
    draw: (i) =>
      curled(16, 16.9, 5.4) +
      `<g transform="rotate(${i * 45} 16 16)">${ringGlyph(16, 16, 11.4, { width: 4.2, gapFrom: 34, gapTo: 60 })}</g>`,
  },

  // 5 精确选择 —— 细十字 + 噜噜
  {
    id: 'crosshair',
    label: '精确选择',
    windowsRole: 'Crosshair',
    macIdentifier: 'com.apple.cursor.coregraphics.crosshair',
    hotspot: [10.6, 10.6],
    frames: 1,
    draw: () => crossGlyph(10.6, 10.6, 15) + lying(21.4, 21.6, 5.4),
  },

  // 6 文本选择 —— 大 I + 噜噜
  {
    id: 'ibeam',
    label: '文本选择',
    windowsRole: 'IBeam',
    macIdentifier: 'com.apple.cursor.coregraphics.iBeam',
    hotspot: [9.2, 16],
    frames: 1,
    draw: () => ibeamGlyph(9.2, 16, 21) + standing(21.6, 18.4, 5.0),
  },

  // 7 手写输入 —— 噜噜握笔
  {
    id: 'nwpen',
    label: '手写输入',
    windowsRole: 'NWPen',
    macIdentifier: 'com.apple.cursor.coregraphics.pen',
    hotspot: [7.6, 24.4],
    frames: 1,
    draw: () => penGlyph(7.0, 25.0, 25.4, 6.2, { width: 2.6 }) + sitting(18.4, 20.0, 5.6),
  },

  // 8 不可用 —— 禁止符号 + 噜噜
  {
    id: 'no',
    label: '不可用',
    windowsRole: 'No',
    macIdentifier: 'com.apple.cursor.coregraphics.notallowed',
    hotspot: [16, 16],
    frames: 1,
    draw: () => noGlyph(16, 16, 10.9, 3.3) + curled(16, 17.2, 5.2, { eyes: 'squint' }),
  },

  // 9 垂直调整 —— 上下箭头 + 噜噜
  {
    id: 'sizens',
    label: '垂直调整',
    windowsRole: 'SizeNS',
    macIdentifier: 'com.apple.cursor.coregraphics.resizeupdown',
    hotspot: [16, 16],
    frames: 1,
    draw: () => doubleArrowGlyph(10.4, 16, 25.2, 0, { width: 1.9, head: 3.2, headDepth: 2.9 }) + lying(21.6, 16.4, 5.2),
  },

  // 10 水平调整 —— 左右箭头 + 噜噜
  {
    id: 'sizewe',
    label: '水平调整',
    windowsRole: 'SizeWE',
    macIdentifier: 'com.apple.cursor.coregraphics.resizeleftright',
    hotspot: [16, 16],
    frames: 1,
    draw: () => doubleArrowGlyph(16, 8.6, 27, 90, { width: 1.9, head: 3.2, headDepth: 2.9 }) + sitting(16, 22.6, 4.4),
  },

  // 11 对角调整 ↘ —— 斜向双头箭头 + 噜噜
  {
    id: 'sizenwse',
    label: '对角调整 ↘',
    windowsRole: 'SizeNWSE',
    macIdentifier: 'com.apple.cursor.coregraphics.resizeupleftdownright',
    hotspot: [15.2, 15.2],
    frames: 1,
    draw: () => doubleArrowGlyph(15.2, 15.2, 27, 45, { width: 1.8, head: 3.0, headDepth: 2.8 }) + sitting(22.4, 23.0, 4.0),
  },

  // 12 对角调整 ↗ —— 另一条斜向 + 噜噜
  {
    id: 'sizenesw',
    label: '对角调整 ↗',
    windowsRole: 'SizeNESW',
    macIdentifier: 'com.apple.cursor.coregraphics.resizeuprightdownleft',
    hotspot: [16, 16],
    frames: 1,
    draw: () => doubleArrowGlyph(15.2, 15.2, 27, 135, { width: 1.8, head: 3.0, headDepth: 2.8 }) + sitting(22.4, 8.6, 4.0),
  },

  // 13 移动 —— 四向箭头 + 噜噜
  {
    id: 'sizeall',
    label: '移动',
    windowsRole: 'SizeAll',
    macIdentifier: 'com.apple.cursor.coregraphics.move',
    hotspot: [12, 12],
    frames: 1,
    draw: () => moveGlyph(12, 12, 19.5) + sitting(22.4, 23.4, 4.2),
  },

  // 14 链接选择 —— 白色小手 + 噜噜
  {
    id: 'hand',
    label: '链接选择',
    windowsRole: 'Hand',
    macIdentifier: 'com.apple.cursor.coregraphics.pointinghand',
    hotspot: [12.7, 8.9],
    frames: 1,
    draw: () => handGlyph(12.4, 18.4, 1.15) + sitting(21.6, 11.4, 5.0),
  },

  // 15 复制备用 —— 小箭头 + 小噜噜（原帖的「复制备用」）
  {
    id: 'uparrow',
    label: '复制备用',
    windowsRole: 'UpArrow',
    macIdentifier: 'com.apple.cursor.coregraphics.alias',
    hotspot: [5.0, 12.4],
    frames: 1,
    draw: () =>
      arrowGlyph({ cx: 8.6, cy: 15.0, scale: 0.62 }) +
      sitting(21.0, 21.6, 5.2) +
      sitting(13.6, 25.0, 3.0, { headDy: -2.6 }),
  },

  // 16 位置选择 —— 噜噜地图钉（Windows 10+）
  {
    id: 'pin',
    label: '位置选择',
    windowsRole: 'Pin',
    macIdentifier: 'com.apple.cursor.coregraphics.pin',
    hotspot: [16, 10.4],
    frames: 1,
    draw: () =>
      sitting(16, 15.6, 5.4) +
      `<g filter="url(#glyphShadow)">${renderPathPin(16, 8.2, 4.6)}</g>`,
  },

  // 17 个人选择 —— 站着的噜噜（Windows 10+）
  {
    id: 'person',
    label: '个人选择',
    windowsRole: 'Person',
    macIdentifier: 'com.apple.cursor.coregraphics.person',
    hotspot: [16, 10.4],
    frames: 1,
    draw: () => standing(16, 17.0, 7.0),
  },
];

/** 位置选择的小圆点装饰 */
function renderPathPin(cx, cy, r) {
  return `<circle cx="${cx}" cy="${cy - r}" r="${r}" fill="none" stroke="#3A2317" stroke-width="1.6"/>`;
}

export const stateById = Object.fromEntries(cursors.map((c) => [c.id, c]));

export const themeMeta = {
  name: '水豚噜噜',
  fullName: '水豚噜噜・鼠标指针主题',
  author: '噜噜工作室',
  version: '2.0.0',
  schemeName: '水豚噜噜',
  description: '按原帖 15 格海报复刻：金黄果冻质感的水豚噜噜 + 经典指针图形，17 种状态，Windows / macOS 双端可用。',
};

