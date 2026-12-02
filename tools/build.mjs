// 构建脚本：一套矢量定义 → Windows .cur/.ani + macOS .cape + 预览资源
//
// 产出目录：
//   dist/Windows/                 安装脚本 + 17 个光标文件
//   dist/macOS/                   .cape 主题包 + 安装脚本 + 全部 PNG 帧
//   dist/预览.html                单文件预览页（图片内嵌，可直接发给别人）
//   docs/preview.png              README 用的光标一览图
//
// 构建期会自检：热区必须落在不透明像素上、每帧必须有内容，否则直接失败。

import { copyFileSync, existsSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { cursors, themeMeta } from '../src/theme/cursors.mjs';
import { defs, svgDoc } from '../src/theme/parts.mjs';
import { luluDefs } from '../src/theme/lulu.mjs';
import { alphaAt, analyze, rasterize } from './lib/render.mjs';
import { buildAni, buildCur } from './lib/cur.mjs';
import { encodePng } from './lib/png.mjs';
import { buildCape } from './lib/cape.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const SIZES = [32, 48, 64]; // Windows 光标内嵌尺寸
const MAC_SIZE = 32; // Mousecape 帧尺寸
const PREVIEW = { big: 96, mid: 64, small: 32 };

// ---------------------------------------------------------------------------
// 工具
// ---------------------------------------------------------------------------
const problems = [];
const notes = [];

rmSync(DIST, { recursive: true, force: true });

function writeFile(dest, data) {
  mkdirSync(path.dirname(dest), { recursive: true });
  writeFileSync(dest, data);
  return data.length ?? data.byteLength ?? 0;
}

function renderFrame(state, frame, size) {
  const svg = svgDoc(luluDefs() + state.draw(frame), size);
  const img = rasterize(svg, size);
  return {
    ...img,
    hotspotX: (state.hotspot[0] * size) / 32,
    hotspotY: (state.hotspot[1] * size) / 32,
  };
}

/** PowerShell 脚本必须带 BOM，否则 Windows PowerShell 5.1 会按 ANSI 读中文 */
function readInstallFile(rel) {
  return readFileSync(path.join(ROOT, 'install', rel), 'utf8');
}
function asPs1(text) {
  return `\uFEFF${text.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n')}`;
}
function asBat(text) {
  return text.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
}

// ---------------------------------------------------------------------------
// 1. Windows 光标
// ---------------------------------------------------------------------------
const winDir = path.join(DIST, 'Windows');
const cursorDir = path.join(winDir, '水豚噜噜光标');
const builtWindows = [];

for (const state of cursors) {
  const frameCurs = [];
  for (let f = 0; f < state.frames; f += 1) {
    const images = SIZES.map((size) => renderFrame(state, f, size));

    // 自检：热区必须落在不透明像素上
    const small = images.find((i) => i.width === 32);
    if (alphaAt(small, small.hotspotX, small.hotspotY) < 8) {
      problems.push(`${state.id} 第 ${f + 1} 帧的热区 (${state.hotspot}) 落在透明区域`);
    }
    const info = analyze(small);
    if (!info.bbox || info.coverage < 0.02) problems.push(`${state.id} 第 ${f + 1} 帧几乎没有内容`);
    frameCurs.push(buildCur(images));
  }

  let fileName;
  let bytes;
  // 若存在从原帖像素直接生成的 .cur（tools/build_from_poster.py），优先用它，做到像素级一致
  const derived = path.join(ROOT, 'src', 'theme', 'derived', `${state.windowsRole}.cur`);
  if (state.frames === 1 && existsSync(derived)) {
    fileName = `${state.windowsRole}.cur`;
    mkdirSync(cursorDir, { recursive: true });
    copyFileSync(derived, path.join(cursorDir, fileName));
    builtWindows.push({ ...state, fileName, bytes: readFileSync(derived).length, source: 'derived' });
    continue;
  }
  if (state.frames > 1) {
    fileName = `${state.windowsRole}.ani`;
    bytes = buildAni({
      frames: frameCurs,
      rate: state.rate,
      width: SIZES[SIZES.length - 1],
      height: SIZES[SIZES.length - 1],
      name: `${themeMeta.name}·${state.label}`,
      author: themeMeta.author,
    });
  } else {
    fileName = `${state.windowsRole}.cur`;
    bytes = frameCurs[0];
  }
  writeFile(path.join(cursorDir, fileName), bytes);
  builtWindows.push({ ...state, fileName, bytes: bytes.length });
}

// 安装 / 卸载脚本
writeFile(path.join(winDir, 'apply.ps1'), asPs1(readInstallFile('windows/apply.ps1')));
writeFile(path.join(winDir, 'uninstall.ps1'), asPs1(readInstallFile('windows/uninstall.ps1')));
writeFile(path.join(winDir, '安装噜噜光标.bat'), asBat(readInstallFile('windows/安装噜噜光标.bat')));
writeFile(path.join(winDir, '卸载噜噜光标.bat'), asBat(readInstallFile('windows/卸载噜噜光标.bat')));
writeFile(path.join(winDir, '重新应用噜噜光标.bat'), asBat(readInstallFile('windows/重新应用噜噜光标.bat')));

// ---------------------------------------------------------------------------
// 2. macOS 主题包 + PNG 素材
// ---------------------------------------------------------------------------
const macDir = path.join(DIST, 'macOS');
const pngDir = path.join(macDir, '光标PNG');

const caps = [];
for (const state of cursors) {
  const frames = [];
  const derivedPng = path.join(ROOT, 'src', 'theme', 'derived', `${state.windowsRole}-32.png`);
  if (state.frames === 1 && existsSync(derivedPng)) {
    caps.push({
      identifier: state.macIdentifier,
      hotspot: [(state.hotspot[0] * MAC_SIZE) / 32, (state.hotspot[1] * MAC_SIZE) / 32],
      size: [MAC_SIZE, MAC_SIZE],
      frames: [readFileSync(derivedPng)],
      duration: 0,
    });
    continue;
  }
  for (let f = 0; f < state.frames; f += 1) {
    const img = renderFrame(state, f, MAC_SIZE);
    const png = encodePng(img);
    frames.push(png);
    writeFile(path.join(pngDir, `${state.windowsRole}-${f + 1}-32.png`), png);
    writeFile(path.join(pngDir, `${state.windowsRole}-${f + 1}-64.png`), encodePng(renderFrame(state, f, PREVIEW.mid)));
  }
  caps.push({
    identifier: state.macIdentifier,
    hotspot: [(state.hotspot[0] * MAC_SIZE) / 32, (state.hotspot[1] * MAC_SIZE) / 32],
    size: [MAC_SIZE, MAC_SIZE],
    frames,
    duration: state.frames > 1 ? state.rate / 60 : 0,
  });
}

const cape = buildCape({
  meta: {
    name: themeMeta.name,
    author: themeMeta.author,
    version: 1,
    identifier: 'com.lulustudio.cursor.capybara',
  },
  caps,
});
writeFile(path.join(macDir, '水豚噜噜.cape'), cape);
writeFile(
  path.join(macDir, '安装噜噜光标.command'),
  `#!/bin/bash\n${readInstallFile('macos/安装噜噜光标.command').replace(/^#!.*\n/, '')}`,
);

// ---------------------------------------------------------------------------
// 3. 预览页
// ---------------------------------------------------------------------------
const cards = [];
for (const state of cursors) {
  const dataUri = (size, frame) => `data:image/png;base64,${encodePng(renderFrame(state, frame, size)).toString('base64')}`;
  const anim = [];
  if (state.frames > 1) {
    for (let f = 0; f < state.frames; f += 1) anim.push(dataUri(PREVIEW.mid, f));
  }
  cards.push({
    role: state.windowsRole,
    label: state.label,
    id: state.id,
    frames: state.frames,
    rate: state.frames > 1 ? state.rate : 0,
    hotspot: state.hotspot,
    imgs: { big: dataUri(PREVIEW.big, 0), small: dataUri(PREVIEW.small, 0) },
    anim,
  });
}

const template = readInstallFile('preview.template.html');
const previewHtml = template
  .replace('<!--CARDS-->', '')
  .replace('/*__PAYLOAD__*/[]', JSON.stringify(cards));
writeFile(path.join(DIST, '预览.html'), previewHtml);

// ---------------------------------------------------------------------------
// 4. README 用的一览图（把矢量内容直接拼进一张大图，无字体依赖）
// ---------------------------------------------------------------------------
function buildSheet() {
  const cols = 6;
  const cell = 128;
  const gap = 16;
  const rows = Math.ceil(cursors.length / cols);
  const width = cols * cell + (cols + 1) * gap;
  const height = rows * cell + (rows + 1) * gap;
  const scale = 96 / 32;
  let body = `<rect width="${width}" height="${height}" fill="#FDF8F0"/>`;
  cursors.forEach((state, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = gap + col * (cell + gap);
    const y = gap + row * (cell + gap);
    body += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="22" fill="#FFFFFF" stroke="#EBDCC7"/>`;
    const offsetX = x + (cell - 96) / 2;
    const offsetY = y + (cell - 96) / 2;
    body += `<g transform="translate(${offsetX} ${offsetY}) scale(${scale})">${state.draw(0)}</g>`;
  });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${defs()}${luluDefs()}${body}</svg>`;
  const img = rasterize(svg, width);
  writeFile(path.join(ROOT, 'docs', 'preview.png'), encodePng(img));
  return { width, height };
}
const sheet = buildSheet();

// ---------------------------------------------------------------------------
// 5. 使用说明
// ---------------------------------------------------------------------------
const readme = `水豚噜噜・鼠标指针主题 v${themeMeta.version}

【这是什么】
 一套围着水豚噜噜形象设计的鼠标指针主题，共 17 种系统状态，
 忙碌 / 后台运行是 8 帧动画，Windows 和 macOS 都能用。

【Windows 10 / 11】
 1. 进入 Windows 文件夹
 2. 双击「安装噜噜光标.bat」
 3. 脚本会先校验 17 个光标文件，再写入当前用户的光标设置并立即生效
 换回去：双击「卸载噜噜光标.bat」（会优先恢复到安装前的状态）
 注意：个别已经打开的程序需要重开一次才会用上新指针。

【macOS】
 1. 先安装免费开源的 Mousecape：https://github.com/alexzielenski/Mousecape/releases
 2. 进入 macOS 文件夹，双击「安装噜噜光标.command」
 3. 在 Mousecape 里选中「水豚噜噜」→ Apply
 备注：macOS 从系统层面限制了光标替换，必须借助 Mousecape 这类工具；
      如果双击后提示没有权限，在终端里执行：
      chmod +x "安装噜噜光标.command"

【其他工具 / 自定义】
 macOS/光标PNG 里是全部状态的 PNG 帧（32px 与 64px，动画状态已拆帧），
 可以喂给其他光标工具，或者自己二次加工。

【光标清单】
${cursors.map((c, i) => ` ${String(i + 1).padStart(2, ' ')}. ${c.label}（${c.windowsRole}${c.frames > 1 ? `，${c.frames} 帧动画` : ''}）`).join('\n')}

【自定义修改】
 所有图形都在 src/theme 下的矢量定义里，改完执行 npm run build 重新生成。
`;
writeFile(path.join(DIST, '使用说明.txt'), `\uFEFF${readme.replace(/\r?\n/g, '\r\n')}`);

// ---------------------------------------------------------------------------
// 6. 汇总
// ---------------------------------------------------------------------------
if (problems.length) {
  console.error('\n构建自检失败：');
  problems.forEach((p) => console.error(`  ✗ ${p}`));
  process.exit(1);
}

const pad = (s, n) => String(s).padEnd(n, ' ');
console.log('\n🐹  水豚噜噜・鼠标指针主题 · 构建完成\n');
console.log(`  ${pad('光标', 14)}${pad('Windows 角色', 14)}${pad('帧数', 6)}${pad('文件', 14)}大小`);
console.log('  ' + '-'.repeat(60));
for (const b of builtWindows) {
  console.log(
    `  ${pad(b.label, 14)}${pad(b.windowsRole, 14)}${pad(b.frames, 6)}${pad(b.fileName, 14)}${(b.bytes / 1024).toFixed(1)} KB`,
  );
}
console.log('');
console.log(`  Windows 光标：${builtWindows.length} 个 → dist/Windows/水豚噜噜光标/`);
console.log(`  macOS 主题包：dist/macOS/水豚噜噜.cape（${caps.length} 个状态，${(cape.length / 1024).toFixed(0)} KB）`);
console.log(`  预览页：dist/预览.html`);
console.log(`  一览图：docs/preview.png（${sheet.width}×${sheet.height}）`);
notes.forEach((n) => console.log(`  · ${n}`));
console.log('');
