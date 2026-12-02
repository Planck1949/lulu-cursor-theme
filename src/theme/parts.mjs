// 「水豚噜噜」光标主题 · 可复用的矢量零件
//
// 设计空间固定为 32 x 32，构建时按 32 / 48 / 64 多尺寸栅格化，
// 因此所有尺寸都以「设计单位」书写，不要写 px 之外的绝对单位。
//
// 关键技巧 —— union()：
//   先按 2 倍线宽给每个零件描边，再把同样的零件实心填充一遍。
//   填充会盖掉相邻零件内部的描边，只留下外轮廓的一半，
//   于是多个基本形状可以拼成「一体化」的可爱剪影，而不出现接缝。

import { P, GRID } from './palette.mjs';

const n = (v) => Math.round(v * 100) / 100;

/** 元素工厂：{ tag, attrs } */
export const el = (tag, attrs) => ({ tag, attrs });

export function renderEl({ tag, attrs }) {
  const s = Object.entries(attrs)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}="${typeof v === 'number' ? n(v) : v}"`)
    .join(' ');
  return `<${tag} ${s}/>`;
}

/** 圆形路径（用于 union 时与其它形状保持同一种绘制方式） */
export const circle = (cx, cy, r, attrs = {}) => el('circle', { cx, cy, r, ...attrs });

/** 椭圆路径（可旋转，单位为度） */
export const ellipse = (cx, cy, rx, ry, rotate = 0, attrs = {}) =>
  el('ellipse', {
    cx, cy, rx, ry,
    ...(rotate ? { transform: `rotate(${n(rotate)} ${n(cx)} ${n(cy)})` } : {}),
    ...attrs,
  });

export const rect = (x, y, w, h, rx = 0, attrs = {}) =>
  el('rect', { x, y, width: w, height: h, rx, ...attrs });

export const path = (d, attrs = {}) => el('path', { d, ...attrs });

/**
 * 把若干零件合成一体剪影：先描粗边，再实心填充。
 * @param {Array} parts 零件数组
 * @param {object} opt  { fill, stroke, sw }  sw 为可见轮廓宽度
 */
export function union(parts, opt = {}) {
  const { fill = 'url(#furGrad)', stroke = P.outline, sw = 1.7 } = opt;
  const back = parts
    .map((p) =>
      renderEl({
        tag: p.tag,
        attrs: {
          ...p.attrs,
          fill: 'none',
          stroke,
          'stroke-width': sw * 2,
          'stroke-linejoin': 'round',
          'stroke-linecap': 'round',
        },
      }),
    )
    .join('');
  const front = parts
    .map((p) => renderEl({ tag: p.tag, attrs: { ...p.attrs, fill } }))
    .join('');
  return back + front;
}

// ---------------------------------------------------------------------------
// 主题级 defs：渐变 + 投影滤镜
// ---------------------------------------------------------------------------
export function defs() {
  return `<defs>
  <linearGradient id="furGrad" gradientUnits="userSpaceOnUse" x1="2" y1="1" x2="28" y2="31">
    <stop offset="0" stop-color="${P.furLight}"/>
    <stop offset="0.5" stop-color="${P.fur}"/>
    <stop offset="1" stop-color="${P.furMid}"/>
  </linearGradient>
  <linearGradient id="creamGrad" gradientUnits="userSpaceOnUse" x1="3" y1="2" x2="27" y2="30">
    <stop offset="0" stop-color="#FFFCF6"/>
    <stop offset="0.6" stop-color="${P.cream}"/>
    <stop offset="1" stop-color="${P.creamDeep}"/>
  </linearGradient>
  <linearGradient id="earGrad" gradientUnits="userSpaceOnUse" x1="4" y1="0" x2="24" y2="14">
    <stop offset="0" stop-color="${P.fur}"/>
    <stop offset="1" stop-color="${P.furDark}"/>
  </linearGradient>
  <linearGradient id="leafGrad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="32" y2="32">
    <stop offset="0" stop-color="${P.leaf}"/>
    <stop offset="1" stop-color="${P.leafDark}"/>
  </linearGradient>
  <linearGradient id="dangerGrad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="32" y2="32">
    <stop offset="0" stop-color="${P.dangerLight}"/>
    <stop offset="1" stop-color="${P.danger}"/>
  </linearGradient>
  <filter id="cursorShadow" x="-45%" y="-45%" width="190%" height="190%">
    <feDropShadow dx="0.45" dy="0.65" stdDeviation="0.55" flood-color="${P.shadow}" flood-opacity="0.3"/>
  </filter>
</defs>`;
}

// ---------------------------------------------------------------------------
// 噜噜的招牌表情：一对圆耳朵 + 圆滚滚的大脸 + 奶油色口鼻
// ---------------------------------------------------------------------------

/** 耳朵（一对），返回 { parts, decor }：parts 参与 union，decor 是画在脸之上的内耳粉 */
export function ears(cx, cy, r, opt = {}) {
  const { spread = 0.66, lift = 0.72, size = 0.46, rotate = 0 } = opt;
  const parts = [];
  const decor = [];
  for (const dir of [-1, 1]) {
    const ex = cx + dir * r * spread;
    const ey = cy - r * lift;
    const rx = r * size * 0.82;
    const ry = r * size;
    const rot = rotate === 0 ? dir * 16 : rotate;
    parts.push(ellipse(ex, ey, rx, ry, rot));
    decor.push(
      renderEl(
        ellipse(ex, ey + r * 0.04, rx * 0.48, ry * 0.5, rot, {
          fill: P.blush,
          opacity: 0.55,
        }),
      ),
    );
  }
  return { parts, decor: decor.join('') };
}

/** 给剪影加一层柔和投影（feDropShadow 会把阴影画在图形后面） */
export function withShadow(content) {
  return `<g filter="url(#cursorShadow)">${content}</g>`;
}

/**
 * 噜噜的脸。
 * @param {number} cx 圆心 x
 * @param {number} cy 圆心 y
 * @param {number} r  半径
 * @param {object} opt 眼睛样式：dot | happy | closed | squint | wide | wink
 */
export function face(cx, cy, r, opt = {}) {
  const {
    eyes = 'dot',
    muzzle = true,
    blush = true,
    showEars = true,
    earRotate = 0,
    earSpread = 0.66,
    earLift = 0.72,
    earSize = 0.46,
    skull = 'url(#furGrad)',
  } = opt;

  const ear = ears(cx, cy, r, { spread: earSpread, lift: earLift, size: earSize, rotate: earRotate });

  const outlineW = Math.max(0.42, Math.min(1.5, r * 0.19));
  const out = [];

  // 头 + 耳 一体化剪影
  out.push(
    union([circle(cx, cy, r), ...(showEars ? ear.parts : [])], {
      fill: skull,
      sw: outlineW,
    }),
  );
  if (showEars) out.push(ear.decor);

  // 奶油色口鼻
  if (muzzle) {
    out.push(
      renderEl(
        ellipse(cx, cy + r * 0.4, r * 0.6, r * 0.38, 0, {
          fill: P.cream,
          opacity: 0.92,
        }),
      ),
    );
    // 鼻子（一个小小的圆角梯形）
    out.push(
      renderEl(
        path(
          `M ${n(cx - r * 0.19)} ${n(cy + r * 0.3)} ` +
            `Q ${n(cx)} ${n(cy + r * 0.2)} ${n(cx + r * 0.19)} ${n(cy + r * 0.3)} ` +
            `Q ${n(cx + r * 0.16)} ${n(cy + r * 0.52)} ${n(cx)} ${n(cy + r * 0.52)} ` +
            `Q ${n(cx - r * 0.16)} ${n(cy + r * 0.52)} ${n(cx - r * 0.19)} ${n(cy + r * 0.3)} Z`,
          { fill: P.nose },
        ),
      ),
    );
    // 微笑
    out.push(
      renderEl(
        path(
          `M ${n(cx - r * 0.13)} ${n(cy + r * 0.63)} Q ${n(cx)} ${n(cy + r * 0.78)} ${n(cx + r * 0.13)} ${n(cy + r * 0.63)}`,
          {
            fill: 'none',
            stroke: P.nose,
            'stroke-width': Math.max(0.28, r * 0.09),
            'stroke-linecap': 'round',
            opacity: 0.85,
          },
        ),
      ),
    );
  }

  // 眼睛
  const eyeY = cy - r * 0.1;
  const eyeX = r * 0.42;
  const ew = Math.max(0.34, r * 0.15);
  const stroke = { fill: 'none', stroke: P.eye, 'stroke-linecap': 'round' };
  const eye = (dx) => {
    switch (eyes) {
      case 'happy': // ^ ^ 弯弯笑眼
        return renderEl(
          path(
            `M ${n(cx + dx - ew * 1.5)} ${n(eyeY + ew * 0.7)} Q ${n(cx + dx)} ${n(eyeY - ew * 1.2)} ${n(cx + dx + ew * 1.5)} ${n(eyeY + ew * 0.7)}`,
            { ...stroke, 'stroke-width': Math.max(0.34, r * 0.14) },
          ),
        );
      case 'closed': // 睡着的弧线
        return renderEl(
          path(
            `M ${n(cx + dx - ew * 1.5)} ${n(eyeY)} Q ${n(cx + dx)} ${n(eyeY + ew * 1.3)} ${n(cx + dx + ew * 1.5)} ${n(eyeY)}`,
            { ...stroke, 'stroke-width': Math.max(0.34, r * 0.13) },
          ),
        );
      case 'squint': // > < 眯眼（禁止）
        return renderEl(
          path(
            `M ${n(cx + dx - ew * 1.3)} ${n(eyeY - ew * 0.8)} L ${n(cx + dx + ew * 1.1)} ${n(eyeY)} L ${n(cx + dx - ew * 1.3)} ${n(eyeY + ew * 0.8)}`,
            { ...stroke, 'stroke-width': Math.max(0.34, r * 0.14), 'stroke-linejoin': 'round' },
          ),
        );
      case 'wide': // 大眼睛
        return (
          renderEl(ellipse(cx + dx, eyeY, ew * 1.25, ew * 1.5, 0, { fill: P.eye })) +
          renderEl(ellipse(cx + dx - ew * 0.35, eyeY - ew * 0.5, ew * 0.42, ew * 0.5, 0, { fill: P.white }))
        );
      case 'wink': // 一只眨眼
        return dx < 0
          ? renderEl(ellipse(cx + dx, eyeY, ew, ew * 1.35, 0, { fill: P.eye }))
          : renderEl(
              path(
                `M ${n(cx + dx - ew * 1.4)} ${n(eyeY + ew * 0.4)} Q ${n(cx + dx)} ${n(eyeY - ew * 1.1)} ${n(cx + dx + ew * 1.4)} ${n(eyeY + ew * 0.4)}`,
                { ...stroke, 'stroke-width': Math.max(0.34, r * 0.14) },
              ),
            );
      default: // 圆豆豆眼
        return renderEl(ellipse(cx + dx, eyeY, ew, ew * 1.22, 0, { fill: P.eye }));
    }
  };
  out.push(eye(-eyeX), eye(eyeX));

  if (blush) {
    out.push(
      renderEl(ellipse(cx - r * 0.74, cy + r * 0.24, r * 0.2, r * 0.13, 0, { fill: P.blush, opacity: 0.85 })),
      renderEl(ellipse(cx + r * 0.74, cy + r * 0.24, r * 0.2, r * 0.13, 0, { fill: P.blush, opacity: 0.85 })),
    );
  }
  return out.join('');
}

/** 小圆点（动画轨道用） */
export function dot(cx, cy, r, fill, opacity = 1) {
  return renderEl(circle(cx, cy, r, { fill, opacity }));
}

/** 围绕某点排布的轨道点，用于「忙碌」类动画 */
export function orbit(cx, cy, radius, frame, frames, count = 3, dotR = 1.5, fill = P.furDark) {
  let s = '';
  const step = 360 / frames;
  for (let i = 0; i < count; i += 1) {
    const a = ((frame * step + (i * 360) / count) * Math.PI) / 180;
    const opacity = 1 - i * 0.28;
    s += dot(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, dotR * (1 - i * 0.12), fill, opacity);
  }
  return s;
}

/** SVG 文档外壳 */
export function svgDoc(inner, size = GRID) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${GRID} ${GRID}">${defs()}${inner}</svg>`;
}
