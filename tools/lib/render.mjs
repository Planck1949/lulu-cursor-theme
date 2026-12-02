// SVG -> RGBA 栅格化（基于 @resvg/resvg-js，纯本地、无网络请求）
import { Resvg } from '@resvg/resvg-js';

/**
 * @param {string} svg  完整 SVG 文档
 * @param {number} size 输出边长（像素）
 * @returns {{ width:number, height:number, rgba:Uint8Array }}
 */
export function rasterize(svg, size) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: size },
    background: 'rgba(0,0,0,0)',
  });
  const img = resvg.render();
  return { width: img.width, height: img.height, rgba: img.pixels };
}

/** 统计非透明像素数量与包围盒，供构建期自检使用 */
export function analyze({ width, height, rgba }) {
  let ink = 0;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const a = rgba[(y * width + x) * 4 + 3];
      if (a > 8) {
        ink += 1;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  return {
    ink,
    coverage: ink / (width * height),
    bbox: maxX < 0 ? null : { minX, minY, maxX, maxY },
  };
}

/** 取某点的 alpha（0-255） */
export function alphaAt({ width, rgba }, x, y) {
  const px = Math.round(x);
  const py = Math.round(y);
  if (px < 0 || py < 0 || px >= width) return 0;
  return rgba[(py * width + px) * 4 + 3];
}
