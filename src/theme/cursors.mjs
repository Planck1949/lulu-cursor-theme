// 「水豚噜噜・鼠标指针主题」—— 全部光标状态定义
//
// 每个状态：
//   id           内部标识
//   label        中文名（与系统设置里的光标名称对应）
//   windowsRole  Windows 注册表 HKCU\Control Panel\Cursors 下的键名
//   macIdentifier macOS / Mousecape 使用的光标标识符
//   hotspot      [x, y] 热区，设计空间（32 x 32）坐标，构建时按尺寸等比缩放
//   frames       帧数（1 = 静态光标 .cur，>1 = 动画光标 .ani）
//   rate         动画帧间隔，单位 1/60 秒（仅 frames > 1 有效）
//   draw(i)      返回第 i 帧的 SVG 内容

import { P } from './palette.mjs';
import {
  circle,
  dot,
  ellipse,
  face,
  orbit,
  path,
  rect,
  renderEl,
  union,
  withShadow,
} from './parts.mjs';

// 「正常选择」箭头的轮廓：左上角就是热区顶点
const ARROW_MAIN =
  'M 3.2 2.2 L 3.2 23.6 L 8.5 18.9 L 11.7 26.1 L 15.5 24.4 L 12.3 17.4 L 18.9 17 Z';

// 箭头背部的一对耳朵（沿箭头上边缘，外法线方向是右上）
const ARROW_EARS = [
  ellipse(7.9, 4.8, 1.5, 1.9, 43),
  ellipse(11.3, 8.0, 1.5, 1.9, 43),
];

const arrowEarDecor =
  renderEl(ellipse(7.9, 4.8, 0.62, 0.85, 43, { fill: P.blush, opacity: 0.5 })) +
  renderEl(ellipse(11.3, 8.0, 0.62, 0.85, 43, { fill: P.blush, opacity: 0.5 }));

const arrowEdgeGloss = renderEl(
  path('M 4.9 5.4 L 4.9 20.4', {
    fill: 'none',
    stroke: P.white,
    'stroke-width': 1.05,
    'stroke-linecap': 'round',
    opacity: 0.45,
  }),
);

/** 噜噜化身的小箭头（正常选择 / 备用选择的底稿） */
function luluArrow({ ears = true, gloss = true } = {}) {
  return (
    union([path(ARROW_MAIN), ...(ears ? ARROW_EARS : [])], { sw: 1.75 }) +
    (ears ? arrowEarDecor : '') +
    (gloss ? arrowEdgeGloss : '')
  );
}

/** 双头箭头（上下 / 左右 / 对角调整大小、移动） */
function doubleArrow(rotate = 0, len = 1) {
  const top = 16 - 12.05 * len;
  const bottom = 16 + 12.05 * len;
  const headHalf = 5.8;
  const shaftHalf = 2.05;
  const headDepth = 6.6;
  const d =
    `M 16 ${top} L ${16 - headHalf} ${top + headDepth} L ${16 - shaftHalf} ${top + headDepth} ` +
    `L ${16 - shaftHalf} ${bottom - headDepth} L ${16 - headHalf} ${bottom - headDepth} ` +
    `L 16 ${bottom} L ${16 + headHalf} ${bottom - headDepth} L ${16 + shaftHalf} ${bottom - headDepth} ` +
    `L ${16 + shaftHalf} ${top + headDepth} L ${16 + headHalf} ${top + headDepth} Z`;
  const body = union([path(d)], { sw: 1.6 });
  return rotate
    ? `<g transform="rotate(${rotate} 16 16)">${body}</g>`
    : body;
}

/** 24 帧内「忙碌」旋转的三个小点 */
function spin(cx, cy, radius, frame, frames, count = 3, dotR = 1.45, fill = P.furDark) {
  return orbit(cx, cy, radius, frame, frames, count, dotR, fill);
}

export const cursors = [
  // -------------------------------------------------------------------------
  // 正常选择 —— 噜噜化身小箭头
  // -------------------------------------------------------------------------
  {
    id: 'arrow',
    label: '正常选择',
    windowsRole: 'Arrow',
    macIdentifier: 'com.apple.cursor.coregraphics.arrow',
    hotspot: [3.2, 2.4],
    frames: 1,
    draw: () => withShadow(luluArrow()),
  },

  // -------------------------------------------------------------------------
  // 帮助选择 —— 箭头 + 小问号气泡
  // -------------------------------------------------------------------------
  {
    id: 'help',
    label: '帮助选择',
    windowsRole: 'Help',
    macIdentifier: 'com.apple.cursor.coregraphics.help',
    hotspot: [2.9, 2.2],
    frames: 1,
    draw: () =>
      withShadow(
        `<g transform="translate(0.5 0.4) scale(0.84)">${luluArrow()}</g>` +
          union([circle(23.1, 21.6, 5.6)], { fill: 'url(#creamGrad)', sw: 1.15 }) +
          renderEl(
            path(
              'M 21.05 19.4 A 2.35 2.35 0 0 1 25.15 19.4 Q 25.1 22.4 23.4 22.9 L 23.4 23.3',
              {
                fill: 'none',
                stroke: P.nose,
                'stroke-width': 1.55,
                'stroke-linecap': 'round',
              },
            ),
          ) +
          dot(23.4, 25.1, 0.98, P.nose),
      ),
  },

  // -------------------------------------------------------------------------
  // 后台运行 —— 箭头 + 转圈点点
  // -------------------------------------------------------------------------
  {
    id: 'appstarting',
    label: '后台运行',
    windowsRole: 'AppStarting',
    macIdentifier: 'com.apple.cursor.coregraphics.busybutclickable',
    hotspot: [2.9, 2.2],
    frames: 8,
    rate: 6,
    draw: (i) =>
      withShadow(
        `<g transform="translate(0.4 0.4) scale(0.86)">${luluArrow()}</g>` +
          union([circle(23.4, 23.2, 4.9)], { fill: 'url(#creamGrad)', sw: 1.0 }) +
          spin(23.4, 23.2, 2.35, i, 8, 3, 1.05, P.furDark),
      ),
  },

  // -------------------------------------------------------------------------
  // 忙碌 —— 噜噜转圈
  // -------------------------------------------------------------------------
  {
    id: 'wait',
    label: '忙碌',
    windowsRole: 'Wait',
    macIdentifier: 'com.apple.cursor.coregraphics.busy',
    hotspot: [16, 16],
    frames: 8,
    rate: 6,
    draw: (i) =>
      withShadow(face(16, 16, 6.9, { eyes: 'closed', blush: true, earSize: 0.44 })) +
      spin(16, 16, 12.4, i, 8, 3, 1.5, P.furDark),
  },

  // -------------------------------------------------------------------------
  // 精确选择 —— 十字准星 + 噜噜的小鼻子
  // -------------------------------------------------------------------------
  {
    id: 'crosshair',
    label: '精确选择',
    windowsRole: 'Crosshair',
    macIdentifier: 'com.apple.cursor.coregraphics.crosshair',
    hotspot: [16, 16],
    frames: 1,
    draw: () =>
      union(
        [
          rect(15.05, 3.4, 1.9, 9.6, 0.95),
          rect(15.05, 19.0, 1.9, 9.6, 0.95),
          rect(3.4, 15.05, 9.6, 1.9, 0.95),
          rect(19.0, 15.05, 9.6, 1.9, 0.95),
        ],
        { fill: P.outline, stroke: P.cream, sw: 0.85 },
      ) +
      dot(16, 16, 2.0, P.cream) +
      dot(16, 16, 1.1, P.nose),
  },

  // -------------------------------------------------------------------------
  // 文本选择 —— I 形光标，噜噜乖乖守在旁边
  // -------------------------------------------------------------------------
  {
    id: 'ibeam',
    label: '文本选择',
    windowsRole: 'IBeam',
    macIdentifier: 'com.apple.cursor.coregraphics.iBeam',
    hotspot: [16, 15],
    frames: 1,
    draw: () =>
      withShadow(
        union(
          [
            rect(14.65, 4.4, 2.7, 23.2, 1.35),
            rect(10.2, 4.2, 11.6, 2.5, 1.25),
            rect(10.2, 25.4, 11.6, 2.5, 1.25),
          ],
          { fill: P.outline, stroke: P.cream, sw: 0.8 },
        ),
      ) + face(23.2, 22.0, 4.3, { eyes: 'dot', earSize: 0.42, blush: true }),
  },

  // -------------------------------------------------------------------------
  // 手写 —— 噜噜的小铅笔
  // -------------------------------------------------------------------------
  {
    id: 'nwpen',
    label: '手写',
    windowsRole: 'NWPen',
    macIdentifier: 'com.apple.cursor.coregraphics.pen',
    hotspot: [9.4, 9.4],
    frames: 1,
    draw: () =>
      withShadow(
        `<g transform="rotate(135 16 16)">` +
          union(
            [
              rect(13.4, 5.2, 5.2, 15.9, 0.7),
              path('M 13.4 21.1 L 18.6 21.1 L 16 26.6 Z'),
            ],
            { fill: 'url(#creamGrad)', sw: 1.45 },
          ) +
          renderEl(rect(13.4, 5.2, 5.2, 3.6, 0.7, { fill: P.furMid, opacity: 0.95 })) +
          renderEl(path('M 13.9 20.2 L 18.1 20.2 L 16 24.5 Z', { fill: P.nose })) +
          `</g>`,
      ),
  },

  // -------------------------------------------------------------------------
  // 不可用 —— 噜噜委屈：禁止符号
  // -------------------------------------------------------------------------
  {
    id: 'no',
    label: '不可用',
    windowsRole: 'No',
    macIdentifier: 'com.apple.cursor.coregraphics.notallowed',
    hotspot: [16, 15.6],
    frames: 1,
    draw: () =>
      withShadow(face(16, 15.4, 5.7, { eyes: 'squint', earSize: 0.42 })) +
      renderEl(circle(16, 15.6, 10.3, { fill: 'none', stroke: 'url(#dangerGrad)', 'stroke-width': 2.7 })) +
      renderEl(
        path('M 8.55 8.15 L 23.45 23.05', {
          fill: 'none',
          stroke: 'url(#dangerGrad)',
          'stroke-width': 2.7,
          'stroke-linecap': 'round',
        }),
      ),
  },

  // -------------------------------------------------------------------------
  // 垂直调整大小
  // -------------------------------------------------------------------------
  {
    id: 'sizens',
    label: '垂直调整大小',
    windowsRole: 'SizeNS',
    macIdentifier: 'com.apple.cursor.coregraphics.resizeupdown',
    hotspot: [16, 16],
    frames: 1,
    draw: () => withShadow(doubleArrow(0, 1)) + face(16, 16, 3.4, { eyes: 'dot', earSize: 0.44 }),
  },

  // -------------------------------------------------------------------------
  // 水平调整大小
  // -------------------------------------------------------------------------
  {
    id: 'sizewe',
    label: '水平调整大小',
    windowsRole: 'SizeWE',
    macIdentifier: 'com.apple.cursor.coregraphics.resizeleftright',
    hotspot: [16, 16],
    frames: 1,
    draw: () => withShadow(doubleArrow(90, 1)) + face(16, 16, 3.4, { eyes: 'dot', earSize: 0.44 }),
  },

  // -------------------------------------------------------------------------
  // 对角线调整大小 1（西北 — 东南）
  // -------------------------------------------------------------------------
  {
    id: 'sizenwse',
    label: '对角线调整大小 1',
    windowsRole: 'SizeNWSE',
    macIdentifier: 'com.apple.cursor.coregraphics.resizeupleftdownright',
    hotspot: [16, 16],
    frames: 1,
    draw: () => withShadow(doubleArrow(45, 0.82)) + face(16, 16, 3.4, { eyes: 'dot', earSize: 0.44 }),
  },

  // -------------------------------------------------------------------------
  // 对角线调整大小 2（东北 — 西南）
  // -------------------------------------------------------------------------
  {
    id: 'sizenesw',
    label: '对角线调整大小 2',
    windowsRole: 'SizeNESW',
    macIdentifier: 'com.apple.cursor.coregraphics.resizeuprightdownleft',
    hotspot: [16, 16],
    frames: 1,
    draw: () => withShadow(doubleArrow(-45, 0.82)) + face(16, 16, 3.4, { eyes: 'dot', earSize: 0.44 }),
  },

  // -------------------------------------------------------------------------
  // 移动 —— 四向箭头，中间是噜噜
  // -------------------------------------------------------------------------
  {
    id: 'sizeall',
    label: '移动',
    windowsRole: 'SizeAll',
    macIdentifier: 'com.apple.cursor.coregraphics.move',
    hotspot: [16, 16],
    frames: 1,
    draw: () =>
      withShadow(doubleArrow(0, 0.78) + doubleArrow(90, 0.78)) +
      face(16, 16, 3.5, { eyes: 'dot', earSize: 0.44 }),
  },

  // -------------------------------------------------------------------------
  // 备用选择 —— 向上箭头
  // -------------------------------------------------------------------------
  {
    id: 'uparrow',
    label: '备用选择',
    windowsRole: 'UpArrow',
    macIdentifier: 'com.apple.cursor.coregraphics.alias',
    hotspot: [16, 4.2],
    frames: 1,
    draw: () =>
      withShadow(
        union(
          [
            path('M 16 3.6 L 6.4 14.4 L 12.6 14.4 L 12.6 26.9 L 19.4 26.9 L 19.4 14.4 L 25.6 14.4 Z'),
            ellipse(11.1, 12.6, 1.5, 1.9, -32),
            ellipse(20.9, 12.6, 1.5, 1.9, 32),
          ],
          { sw: 1.7 },
        ),
      ) +
      renderEl(ellipse(12.3, 17.4, 1.5, 0.95, 0, { fill: P.blush, opacity: 0.8 })) +
      renderEl(ellipse(19.7, 17.4, 1.5, 0.95, 0, { fill: P.blush, opacity: 0.8 })),
  },

  // -------------------------------------------------------------------------
  // 链接选择 —— 小手手伸出来
  // -------------------------------------------------------------------------
  {
    id: 'hand',
    label: '链接选择',
    windowsRole: 'Hand',
    macIdentifier: 'com.apple.cursor.coregraphics.pointinghand',
    hotspot: [14.8, 4.6],
    frames: 1,
    draw: () =>
      withShadow(
        union(
          [
            rect(9.8, 13.0, 12.8, 14.4, 5.7),
            rect(12.6, 3.4, 4.4, 12.2, 2.2),
            ellipse(9.5, 17.8, 2.5, 4.0, -22),
            ellipse(20.9, 18.4, 2.4, 3.2, 6),
          ],
          { fill: 'url(#creamGrad)', sw: 1.5 },
        ),
      ) +
      renderEl(ellipse(14.2, 20.2, 1.55, 1.35, 0, { fill: P.furMid, opacity: 0.9 })) +
      renderEl(ellipse(18.1, 19.8, 1.35, 1.2, 0, { fill: P.furMid, opacity: 0.9 })) +
      renderEl(ellipse(16.2, 24.2, 1.45, 1.15, 0, { fill: P.furMid, opacity: 0.9 })) +
      renderEl(ellipse(14.8, 7.2, 1.15, 1.9, 0, { fill: P.blush, opacity: 0.35 })),
  },

  // -------------------------------------------------------------------------
  // 位置选择 —— 噜噜地图钉（Windows 10 / 11）
  // -------------------------------------------------------------------------
  {
    id: 'pin',
    label: '位置选择',
    windowsRole: 'Pin',
    macIdentifier: 'com.apple.cursor.coregraphics.pin',
    hotspot: [16, 10.8],
    frames: 1,
    draw: () =>
      withShadow(
        union(
          [
            circle(16, 12.6, 6.4),
            path('M 11.6 16.4 Q 16 19.6 16 28.2 Q 16 19.6 20.4 16.4 Z'),
          ],
          { sw: 1.55 },
        ),
      ) + face(16, 12.4, 4.2, { eyes: 'dot', earSize: 0.42, blush: true }),
  },

  // -------------------------------------------------------------------------
  // 个人选择 —— 噜噜站着（Windows 10 / 11）
  // -------------------------------------------------------------------------
  {
    id: 'person',
    label: '个人选择',
    windowsRole: 'Person',
    macIdentifier: 'com.apple.cursor.coregraphics.person',
    hotspot: [16, 10.4],
    frames: 1,
    draw: () =>
      withShadow(
        union([rect(9.6, 17.2, 12.8, 10.8, 5.4)], { sw: 1.6 }) +
          renderEl(ellipse(16, 23.0, 3.5, 3.1, 0, { fill: 'url(#creamGrad)', opacity: 0.95 })),
      ) + face(16, 11.6, 4.4, { eyes: 'dot', earSize: 0.42, blush: true }),
  },
];

export const stateById = Object.fromEntries(cursors.map((c) => [c.id, c]));

export const themeMeta = {
  name: '水豚噜噜',
  fullName: '水豚噜噜・鼠标指针主题',
  author: '噜噜工作室',
  version: '1.0.0',
  schemeName: '水豚噜噜',
  description: '圆滚滚的水豚噜噜接管你的鼠标，17 种状态各有专属动作，Windows / macOS 双端可用。',
};
