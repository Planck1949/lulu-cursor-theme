// 噜噜（水豚）角色矢量库 v2
//
// 按原帖主视觉重画：大头短身、亮金→橙渐变、果冻高光、宽眼距+高光眼睛、
// 橙色口鼻小块、头顶小果蒂、圆滚四肢。
// 作图坐标系：32×32 设计空间。

import { el, renderEl } from './parts.mjs';

export const L = {
  bodyTop: '#FFDE72',
  bodyMid: '#FFC246',
  bodyDeep: '#F79A1C',
  bodyEdge: '#E07C0A',
  muzzle: '#FBA02A',
  muzzleDeep: '#EE7E12',
  ear: '#F59A20',
  eye: '#2A190E',
  nose: '#E9741A',
  noseDeep: '#B24C08',
  blush: '#FF6B3D',
  stem: '#F9A225',
  glyph: '#3A2317',
  glyphLight: '#FBF7F1',
  ring: '#4A2A1A',
  danger: '#6E2A1F',
};

export function luluDefs() {
  return `<defs>
  <linearGradient id="lBody" x1="0.2" y1="0" x2="0.75" y2="1">
    <stop offset="0" stop-color="${L.bodyTop}"/>
    <stop offset="0.42" stop-color="${L.bodyMid}"/>
    <stop offset="1" stop-color="${L.bodyDeep}"/>
  </linearGradient>
  <linearGradient id="lMuzzle" x1="0.25" y1="0" x2="0.8" y2="1">
    <stop offset="0" stop-color="${L.muzzle}"/>
    <stop offset="1" stop-color="${L.muzzleDeep}"/>
  </linearGradient>
  <radialGradient id="lGloss" cx="0.3" cy="0.2" r="0.62">
    <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.72"/>
    <stop offset="0.45" stop-color="#FFFFFF" stop-opacity="0.2"/>
    <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="lShade" cx="0.72" cy="0.9" r="0.62">
    <stop offset="0" stop-color="${L.bodyEdge}" stop-opacity="0.5"/>
    <stop offset="1" stop-color="${L.bodyEdge}" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="lGround" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#8A4A12" stop-opacity="0.3"/>
    <stop offset="0.7" stop-color="#8A4A12" stop-opacity="0.12"/>
    <stop offset="1" stop-color="#8A4A12" stop-opacity="0"/>
  </radialGradient>
  <filter id="glyphShadow" x="-45%" y="-45%" width="190%" height="190%">
    <feDropShadow dx="0.3" dy="0.5" stdDeviation="0.4" flood-color="#7A4A18" flood-opacity="0.28"/>
  </filter>
</defs>`;
}

const R = (v) => Math.round(v * 100) / 100;

/** 头顶小果蒂 */
export function stem(cx, cy, r) {
  return (
    renderEl(el('ellipse', { cx: R(cx), cy: R(cy), rx: R(r * 0.16), ry: R(r * 0.12), fill: L.stem })) +
    renderEl(el('ellipse', { cx: R(cx - r * 0.04), cy: R(cy - r * 0.12), rx: R(r * 0.1), ry: R(r * 0.07), fill: L.ear, opacity: 0.9 }))
  );
}

/**
 * 噜噜的头（大头短身里占主导）
 * eyes: dot | happy | closed | squint | wide；mouth: smile | open | flat | none
 */
export function head(o) {
  const { cx, cy, r, eyes = 'dot', mouth = 'smile', blush = true, tilt = 0, turn = 0 } = o;
  const tx = (k) => cx + turn * r * k;

  // 头尺寸：宽 2.6r、高 2.15r，圆角极大
  const W = r * 2.6;
  const H = r * 2.15;
  const rx = r * 0.92;
  const x0 = cx - W / 2;
  const y0 = cy - H / 2;
  const out = [];

  // 耳朵（露在头顶两侧）
  for (const dir of [-1, 1]) {
    const far = dir * turn > 0;
    const ex = cx + dir * r * (far ? 0.72 : 0.9);
    const ey = cy - r * (far ? 0.84 : 0.94);
    const k = far ? 0.8 : 1;
    out.push(renderEl(el('ellipse', { cx: R(ex), cy: R(ey), rx: R(r * 0.32 * k), ry: R(r * 0.36 * k), fill: 'url(#lBody)' })));
    out.push(renderEl(el('ellipse', { cx: R(ex), cy: R(ey + r * 0.04), rx: R(r * 0.17 * k), ry: R(r * 0.2 * k), fill: L.ear, opacity: 0.7 })));
  }

  // 头 + 明暗 + 高光
  const headRect = (fill) => renderEl(el('rect', { x: R(x0), y: R(y0), width: R(W), height: R(H), rx: R(rx), fill }));
  out.push(headRect('url(#lBody)'));
  out.push(headRect('url(#lShade)'));
  out.push(headRect('url(#lGloss)'));
  // 边缘暗边（3D 感）
  out.push(renderEl(el('rect', {
    x: R(x0), y: R(y0), width: R(W), height: R(H), rx: R(rx),
    fill: 'none', stroke: L.bodyEdge, 'stroke-width': 0.5, opacity: 0.28,
  })));
  // 顶部轮廓光
  out.push(renderEl({ tag: 'path', attrs: {
    d: `M ${R(x0 + rx * 0.72)} ${R(y0 + 0.6)} Q ${R(cx)} ${R(y0 - 0.35)} ${R(x0 + W - rx * 0.72)} ${R(y0 + 0.6)}`,
    fill: 'none', stroke: '#FFFFFF', 'stroke-width': R(Math.max(0.4, r * 0.1)), 'stroke-linecap': 'round', opacity: 0.5,
  } }));


  // 口鼻（小巧的一块，颜色比脸浅）
  out.push(renderEl(el('ellipse', {
    cx: R(tx(0.34)), cy: R(cy + r * 0.47), rx: R(r * 0.82), ry: R(r * 0.44), fill: 'url(#lMuzzle)',
  })));
  // 口鼻高光
  out.push(renderEl(el('ellipse', {
    cx: R(tx(0.1)), cy: R(cy + r * 0.36), rx: R(r * 0.3), ry: R(r * 0.14),
    fill: '#FFFFFF', opacity: 0.18,
  })));

  // 鼻子 + 高光
  out.push(renderEl(el('ellipse', { cx: R(tx(0.22)), cy: R(cy + r * 0.26), rx: R(r * 0.18), ry: R(r * 0.11), fill: L.nose })));
  out.push(renderEl(el('ellipse', { cx: R(tx(0.16)), cy: R(cy + r * 0.25), rx: R(r * 0.07), ry: R(r * 0.045), fill: '#FFE0BC', opacity: 0.9 })));

  // 嘴
  const my = cy + r * 0.62;
  if (mouth === 'open') {
    out.push(renderEl(el('ellipse', { cx: R(cx), cy: R(my + r * 0.05), rx: R(r * 0.19), ry: R(r * 0.14), fill: '#7A2A10' })));
    out.push(renderEl(el('ellipse', { cx: R(cx), cy: R(my + r * 0.11), rx: R(r * 0.1), ry: R(r * 0.055), fill: '#F0644A' })));
  } else if (mouth === 'flat') {
    out.push(renderEl({ tag: 'path', attrs: {
      d: `M ${R(cx - r * 0.17)} ${R(my)} L ${R(cx + r * 0.17)} ${R(my)}`,
      stroke: L.noseDeep, 'stroke-width': R(Math.max(0.3, r * 0.055)), 'stroke-linecap': 'round', fill: 'none',
    } }));
  } else if (mouth !== 'none') {
    out.push(renderEl({ tag: 'path', attrs: {
      d: `M ${R(tx(0.36) - r * 0.34)} ${R(my - r * 0.04)} Q ${R(tx(0.36))} ${R(my + r * 0.26)} ${R(tx(0.36) + r * 0.34)} ${R(my - r * 0.04)}`,
      stroke: '#8A3A0C', 'stroke-width': R(Math.max(0.36, r * 0.075)), 'stroke-linecap': 'round', fill: 'none',
    } }));
  }

  // 腮红（贴在脸颊下方，靠外）
  if (blush) {
    for (const dir of [-1, 1]) {
      out.push(renderEl(el('ellipse', {
        cx: R(cx + dir * r * 0.86 - turn * r * 0.1), cy: R(cy + r * 0.38), rx: R(r * 0.32 * (dir * turn > 0 ? 0.55 : 1)), ry: R(r * 0.24 * (dir * turn > 0 ? 0.7 : 1)),
        fill: L.blush, opacity: 0.55,
      })));
    }
  }

  // 眼睛：眼距宽、竖向椭圆、左上高光
  // 眼距宽、竖向椭圆、左上高光
  const eyeY = cy - r * 0.26;
  const eyeX = r * (0.52 - Math.abs(turn) * 0.06);
  const ew = Math.max(0.38, r * 0.235);
  const eyeDotScaled = (ex, k) =>
    renderEl(el('ellipse', { cx: R(ex), cy: R(eyeY), rx: R(ew * k), ry: R(ew * 1.32 * k), fill: L.eye })) +
    renderEl(el('ellipse', { cx: R(ex - ew * 0.34), cy: R(eyeY - ew * 0.5), rx: R(ew * 0.4 * k), ry: R(ew * 0.46 * k), fill: '#FFFFFF' }));
  const eyeDot = (ex) =>
    renderEl(el('ellipse', { cx: R(ex), cy: R(eyeY), rx: R(ew), ry: R(ew * 1.32), fill: L.eye })) +
    renderEl(el('ellipse', { cx: R(ex - ew * 0.34), cy: R(eyeY - ew * 0.5), rx: R(ew * 0.4), ry: R(ew * 0.46), fill: '#FFFFFF' }));
  const arc = (ex, dir) =>
    renderEl({ tag: 'path', attrs: {
      d: `M ${R(ex - ew * 1.35)} ${R(eyeY + ew * 0.6 * dir)} Q ${R(ex)} ${R(eyeY - ew * 1.25 * dir)} ${R(ex + ew * 1.35)} ${R(eyeY + ew * 0.6 * dir)}`,
      stroke: L.eye, 'stroke-width': R(Math.max(0.36, r * 0.085)), 'stroke-linecap': 'round', fill: 'none',
    } });
  const eye = (dx) => {
    const ex = cx + dx + turn * r * 0.16;
    const farEye = dx * turn > 0;
    if (eyes === 'happy' || eyes === 'closed') return arc(ex, 1);
    if (eyes === 'squint') {
      return renderEl({ tag: 'path', attrs: {
        d: `M ${R(ex - ew * 1.2)} ${R(eyeY - ew * 0.75)} L ${R(ex + ew * 1.05)} ${R(eyeY)} L ${R(ex - ew * 1.2)} ${R(eyeY + ew * 0.75)}`,
        stroke: L.eye, 'stroke-width': R(Math.max(0.36, r * 0.085)), 'stroke-linejoin': 'round', 'stroke-linecap': 'round', fill: 'none',
      } });
    }
    return farEye ? eyeDotScaled(ex, 0.86) : eyeDot(ex);
  };
  out.push(eye(-eyeX), eye(eyeX));

  // 头顶果蒂
  out.push(stem(cx, y0 + r * 0.02, r));

  return `<g${tilt ? ` transform="rotate(${tilt} ${R(cx)} ${R(cy)})"` : ''}>${out.join('')}</g>`;
}


/**
 * 「趴在图形上」的姿态：身子在图形后面、头和前爪在图形前面
 * 返回 { behind, front }，调用方在两者之间插入指针图形，形成「抱住」的层次
 */
export function draped(o) {
  const {
    cx, cy, angle = 37, r = 5.0, headAt = [0, 0],
    pawAt = [], tailAt = null,
  } = o;
  const rad = (angle * Math.PI) / 180;
  const behind = [];
  const front = [];

  // 身子：沿 angle 方向的长椭圆（头端细、尾端圆）
  behind.push(renderEl(el('ellipse', {
    cx: R(cx), cy: R(cy), rx: R(r * 1.32), ry: R(r * 0.78),
    transform: `rotate(${R(angle)} ${R(cx)} ${R(cy)})`, fill: 'url(#lBody)',
  })));
  behind.push(renderEl(el('ellipse', {
    cx: R(cx + Math.cos(rad) * r * 0.2), cy: R(cy + Math.sin(rad) * r * 0.2),
    rx: R(r * 1.0), ry: R(r * 0.52),
    transform: `rotate(${R(angle)} ${R(cx)} ${R(cy)})`, fill: 'url(#lShade)',
  })));

  // 后腿（尾端两只）
  const bodyEnd = [cx + Math.cos(rad) * r * 1.2, cy + Math.sin(rad) * r * 1.2];
  const perp = [-Math.sin(rad), Math.cos(rad)];
  for (const k of [0.3, -0.3]) {
    const lx = bodyEnd[0] + perp[0] * r * k - Math.cos(rad) * r * 0.12;
    const ly = bodyEnd[1] + perp[1] * r * k - Math.sin(rad) * r * 0.12;
    behind.push(renderEl(el('ellipse', { cx: R(lx), cy: R(ly), rx: R(r * 0.3), ry: R(r * 0.24), fill: 'url(#lBody)' })));
    behind.push(renderEl(el('ellipse', { cx: R(lx + r * 0.04), cy: R(ly + r * 0.06), rx: R(r * 0.26), ry: R(r * 0.18), fill: 'url(#lShade)' })));
  }
  // 小尾巴
  const tx = tailAt ? tailAt[0] : cx + Math.cos(rad) * r * 1.24 - perp[0] * r * 0.62;
  const ty = tailAt ? tailAt[1] : cy + Math.sin(rad) * r * 1.24 - perp[1] * r * 0.62;
  behind.push(renderEl(el('ellipse', { cx: R(tx), cy: R(ty), rx: R(r * 0.19), ry: R(r * 0.24), fill: 'url(#lBody)' })));
  behind.push(renderEl(el('ellipse', { cx: R(tx + r * 0.04), cy: R(ty + r * 0.06), rx: R(r * 0.13), ry: R(r * 0.16), fill: 'url(#lShade)' })));

  // 头
  front.push(head({ cx: headAt[0], cy: headAt[1], r: r * 0.92, eyes: 'dot', mouth: 'smile', tilt: 5, turn: 0.5 }));

  // 前爪：压在指针图形上
  for (const [px, py] of pawAt) {
    front.push(renderEl(el('ellipse', { cx: R(px), cy: R(py), rx: R(r * 0.29), ry: R(r * 0.22), fill: 'url(#lMuzzle)' })));
    // 三个脚趾
    for (const dx of [-0.14, 0, 0.14]) {
      front.push(renderEl(el('ellipse', {
        cx: R(px + dx * r), cy: R(py - r * 0.13), rx: R(r * 0.075), ry: R(r * 0.06),
        fill: '#FFD79A', opacity: 0.85,
      })));
    }
    front.push(renderEl(el('ellipse', { cx: R(px - r * 0.06), cy: R(py - r * 0.04), rx: R(r * 0.1), ry: R(r * 0.07), fill: '#FFFFFF', opacity: 0.22 })));
  }

  return { behind: behind.join(''), front: front.join('') };
}

/** 角色脚下的接触阴影 */
export function ground(cx, cy, rx, ry) {
  return renderEl(el('ellipse', { cx: R(cx), cy: R(cy), rx: R(rx), ry: R(ry), fill: 'url(#lGround)' }));
}

/** 身体：sit | lie | stand | curl */
export function body(o) {
  const { cx, cy, r, pose = 'sit' } = o;
  const out = [];

  if (pose === 'sit') {
    // 圆滚滚的身子，比头宽一点，下缘圆
    out.push(renderEl(el('ellipse', { cx: R(cx), cy: R(cy), rx: R(r * 0.98), ry: R(r * 0.86), fill: 'url(#lBody)' })));
    out.push(renderEl(el('ellipse', { cx: R(cx), cy: R(cy + r * 0.12), rx: R(r * 0.8), ry: R(r * 0.66), fill: 'url(#lShade)' })));
    // 前爪
    for (const dir of [-1, 1]) {
      out.push(renderEl(el('ellipse', {
        cx: R(cx + dir * r * 0.42), cy: R(cy + r * 0.44), rx: R(r * 0.28), ry: R(r * 0.2), fill: 'url(#lMuzzle)',
      })));
    }
  } else if (pose === 'lie') {
    out.push(renderEl(el('ellipse', { cx: R(cx), cy: R(cy), rx: R(r * 1.12), ry: R(r * 0.72), fill: 'url(#lBody)' })));
    out.push(renderEl(el('ellipse', { cx: R(cx + r * 0.15), cy: R(cy + r * 0.24), rx: R(r * 0.85), ry: R(r * 0.44), fill: 'url(#lShade)' })));
    for (const dx of [-0.62, -0.12, 0.42]) {
      out.push(renderEl(el('ellipse', { cx: R(cx + r * dx), cy: R(cy + r * 0.56), rx: R(r * 0.2), ry: R(r * 0.12), fill: L.muzzleDeep, opacity: 0.75 })));
    }
  } else if (pose === 'stand') {
    out.push(renderEl(el('ellipse', { cx: R(cx), cy: R(cy), rx: R(r * 0.62), ry: R(r * 0.95), fill: 'url(#lBody)' })));
    out.push(renderEl(el('ellipse', { cx: R(cx + r * 0.14), cy: R(cy + r * 0.22), rx: R(r * 0.46), ry: R(r * 0.64), fill: 'url(#lShade)' })));
    for (const dx of [-0.3, 0.3]) {
      out.push(renderEl(el('ellipse', { cx: R(cx + r * dx), cy: R(cy + r * 0.9), rx: R(r * 0.17), ry: R(r * 0.13), fill: L.muzzleDeep, opacity: 0.8 })));
    }
  } else if (pose === 'curl') {
    out.push(renderEl(el('ellipse', { cx: R(cx), cy: R(cy), rx: R(r * 1.1), ry: R(r * 0.92), fill: 'url(#lBody)' })));
    out.push(renderEl(el('ellipse', { cx: R(cx), cy: R(cy + r * 0.26), rx: R(r * 0.8), ry: R(r * 0.5), fill: 'url(#lShade)' })));
  }

  return out.join('');
}

// ---------------------------------------------------------------------------
// 指针图形：奶白填充 + 深棕粗描边（原帖的图形语言）
// ---------------------------------------------------------------------------
const G = { fill: L.glyphLight, stroke: L.glyph, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };

/** 经典箭头（tip 在左上） */
export function arrowGlyph(o = {}) {
  const { cx = 9.4, cy = 10.2, scale = 1.06, rotate = 0, outline = 1.9 } = o;
  const d = 'M -5.9 -9.0 L -5.9 3.4 L -3.1 0.4 L -1.3 4.7 L 1.8 3.6 L 0 -0.4 L 3.4 -0.6 Z';
  return (
    `<g transform="translate(${R(cx)} ${R(cy)}) rotate(${rotate}) scale(${scale})" filter="url(#glyphShadow)">` +
    renderEl({ tag: 'path', attrs: { d, ...G, 'stroke-width': outline } }) +
    `</g>`
  );
}

/** I 形光标 */
export function ibeamGlyph(cx, cy, h = 20) {
  const w = 3.6;
  return (
    `<g filter="url(#glyphShadow)">` +
    renderEl({ tag: 'path', attrs: {
      d: `M ${R(cx - w)} ${R(cy - h / 2)} L ${R(cx + w)} ${R(cy - h / 2)}
          M ${R(cx - w)} ${R(cy + h / 2)} L ${R(cx + w)} ${R(cy + h / 2)}
          M ${R(cx)} ${R(cy - h / 2)} L ${R(cx)} ${R(cy + h / 2)}`,
      fill: 'none', stroke: L.glyph, 'stroke-width': 2.4, 'stroke-linecap': 'round',
    } }) +
    `</g>`
  );
}

/** 十字准星（细线穿过中心） */
export function crossGlyph(cx, cy, size = 15) {
  const a = size / 2;
  return (
    renderEl({ tag: 'path', attrs: {
      d: `M ${R(cx)} ${R(cy - a)} L ${R(cx)} ${R(cy + a)} M ${R(cx - a)} ${R(cy)} L ${R(cx + a)} ${R(cy)}`,
      fill: 'none', stroke: L.glyph, 'stroke-width': 1.3, 'stroke-linecap': 'round',
    } }) +
    renderEl(el('circle', { cx: R(cx), cy: R(cy), r: 0.8, fill: L.glyph }))
  );
}

/** 忙碌圆环（粗环 + 小缺口） */
export function ringGlyph(cx, cy, r, opt = {}) {
  const { width = 3.2, gapFrom = 40, gapTo = 66, color = L.ring } = opt;
  // 从缺口末端画回缺口起点（正向跨 360° − 缺口角度），这样画出来的是「整圈少一个缺口」
  const a0 = (gapTo * Math.PI) / 180;
  const a1 = ((gapFrom + 360) * Math.PI) / 180;
  const x0 = cx + Math.cos(a0) * r;
  const y0 = cy + Math.sin(a0) * r;
  const x1 = cx + Math.cos(a1) * r;
  const y1 = cy + Math.sin(a1) * r;
  return (
    `<g filter="url(#glyphShadow)">` +
    renderEl({ tag: 'path', attrs: {
      d: `M ${R(x0)} ${R(y0)} A ${R(r)} ${R(r)} 0 ${gapTo - gapFrom > 180 ? 0 : 1} 1 ${R(x1)} ${R(y1)}`,
      fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linecap': 'round',
    } }) +
    `</g>`
  );
}

/** 禁止符号 */
export function noGlyph(cx, cy, r, width = 2.8) {
  return (
    `<g filter="url(#glyphShadow)">` +
    renderEl(el('circle', { cx: R(cx), cy: R(cy), r: R(r), fill: 'none', stroke: L.danger, 'stroke-width': width })) +
    renderEl({ tag: 'path', attrs: {
      d: `M ${R(cx - r * 0.72)} ${R(cy - r * 0.72)} L ${R(cx + r * 0.72)} ${R(cy + r * 0.72)}`,
      stroke: L.danger, 'stroke-width': width, 'stroke-linecap': 'round',
    } }) +
    `</g>`
  );
}

/** 双头箭头 */
export function doubleArrowGlyph(cx, cy, len, rotate = 0, opt = {}) {
  const { width = 2.0, head = 3.6, headDepth = 3.1 } = opt;
  const half = len / 2;
  const d =
    `M 0 ${R(-half)} L ${R(-head)} ${R(-half + headDepth)} L ${R(-width / 2)} ${R(-half + headDepth)} ` +
    `L ${R(-width / 2)} ${R(half - headDepth)} L ${R(-head)} ${R(half - headDepth)} L 0 ${R(half)} ` +
    `L ${R(head)} ${R(half - headDepth)} L ${R(width / 2)} ${R(half - headDepth)} ` +
    `L ${R(width / 2)} ${R(-half + headDepth)} L ${R(head)} ${R(-half + headDepth)} Z`;
  return (
    `<g transform="translate(${R(cx)} ${R(cy)}) rotate(${rotate})" filter="url(#glyphShadow)">` +
    renderEl({ tag: 'path', attrs: { d, fill: L.glyph, 'stroke-linejoin': 'round' } }) +
    `</g>`
  );
}

export function moveGlyph(cx, cy, len) {
  return doubleArrowGlyph(cx, cy, len, 0) + doubleArrowGlyph(cx, cy, len, 90);
}

/** 白色小手（指尖在左上） */
export function handGlyph(cx, cy, scale = 1, rotate = 0) {
  const d =
    'M -2.0 -7.0 Q -2.0 -9.2 0.2 -9.2 Q 2.4 -9.2 2.4 -7.0 L 2.4 1.4 ' +
    'Q 3.9 0.1 5.0 1.6 Q 5.7 2.9 4.6 4.2 L 1.8 7.6 Q 0.3 9.2 -1.9 9.2 L -5.0 9.2 ' +
    'Q -7.2 9.2 -7.2 6.9 L -7.2 1.2 Q -7.2 -0.9 -5.2 -0.9 Q -3.7 -0.9 -3.5 0.9 ' +
    'L -3.5 -5.0 Q -3.5 -7.0 -2.0 -7.0 Z';
  return (
    `<g transform="translate(${R(cx)} ${R(cy)}) rotate(${rotate}) scale(${scale})" filter="url(#glyphShadow)">` +
    renderEl({ tag: 'path', attrs: { d, ...G, 'stroke-width': 1.25 } }) +
    `</g>`
  );
}

/** 铅笔（握笔） */
export function penGlyph(x1, y1, x2, y2, opt = {}) {
  const { width = 2.8 } = opt;
  const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  const len = Math.hypot(x2 - x1, y2 - y1);
  return (
    `<g transform="translate(${R((x1 + x2) / 2)} ${R((y1 + y2) / 2)}) rotate(${R(ang)})" filter="url(#glyphShadow)">` +
    renderEl(el('rect', { x: R(-len / 2), y: R(-width / 2), width: R(len), height: R(width), rx: R(width / 2), fill: L.glyph })) +
    renderEl({ tag: 'path', attrs: {
      d: `M ${R(len / 2 - 0.2)} ${R(-width / 2 - 0.6)} L ${R(len / 2 + 2.6)} 0 L ${R(len / 2 - 0.2)} ${R(width / 2 + 0.6)} Z`,
      fill: '#E8C79A', stroke: L.glyph, 'stroke-width': 0.5,
    } }) +
    `</g>`
  );
}

/** 问号 */
export function questionGlyph(cx, cy, r) {
  return (
    `<g filter="url(#glyphShadow)">` +
    renderEl({ tag: 'path', attrs: {
      d: `M ${R(cx - r * 0.78)} ${R(cy - r * 0.24)} A ${R(r * 0.78)} ${R(r * 0.78)} 0 0 1 ${R(cx + r * 0.78)} ${R(cy - r * 0.24)}
          Q ${R(cx + r * 0.76)} ${R(cy + r * 0.48)} ${R(cx)} ${R(cy + r * 0.52)} L ${R(cx)} ${R(cy + r * 0.8)}`,
      fill: 'none', stroke: L.glyph, 'stroke-width': 2.0, 'stroke-linecap': 'round',
    } }) +
    renderEl(el('circle', { cx: R(cx), cy: R(cy + r * 1.22), r: 0.75, fill: L.glyph })) +
    `</g>`
  );
}
