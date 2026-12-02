// 把 src/theme/traced/*.svg 渲染成正方形画布上的 PNG，供与原帖图形比对
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { rasterize } from './lib/render.mjs';
import { encodePng } from './lib/png.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TRACED = path.join(ROOT, 'src', 'theme', 'traced');
const OUT = path.join(ROOT, 'build', 'traced-render');
const SIZES = [32, 48, 64, 128];

mkdirSync(OUT, { recursive: true });

/** 读出 traced SVG 的宽高与内容，重新包成正方形画布（居中） */
export function squareSvg(svgText, grid = 32) {
  const m = svgText.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  if (!m) throw new Error('缺少 viewBox');
  const w = parseFloat(m[1]);
  const h = parseFloat(m[2]);
  const side = Math.max(w, h);
  const ox = (side - w) / 2;
  const oy = (side - h) / 2;
  const inner = svgText.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const s = grid / side;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${grid}" height="${grid}" viewBox="0 0 ${grid} ${grid}">` +
    `<g transform="translate(${(ox * s).toFixed(3)} ${(oy * s).toFixed(3)}) scale(${s.toFixed(5)})">${inner}</g></svg>`
  );
}

const files = readdirSync(TRACED).filter((f) => f.endsWith('.svg')).sort();
for (const f of files) {
  const svg = readFileSync(path.join(TRACED, f), 'utf8');
  const base = path.basename(f, '.svg');
  const squared = squareSvg(svg);
  writeFileSync(path.join(OUT, `${base}.square.svg`), squared);
  for (const size of SIZES) {
    const img = rasterize(squared, size);
    writeFileSync(path.join(OUT, `${base}-${size}.png`), encodePng(img));
  }
}
console.log(`渲染 ${files.length} 个 traced SVG → build/traced-render/（尺寸 ${SIZES.join('/')}）`);
