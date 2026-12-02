// 产物结构校验：直接按二进制规范解析 .cur / .ani，确认能通过 Windows 的解析逻辑
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'dist', 'Windows', '水豚噜噜光标');

let failures = 0;
const fail = (msg) => {
  failures += 1;
  console.error(`  ✗ ${msg}`);
};

/** 解析 CUR：返回 { count, images:[{width,height,hx,hy,bytes}] } */
function parseCur(buf) {
  if (buf.readUInt16LE(0) !== 0) throw new Error('reserved 字段不为 0');
  if (buf.readUInt16LE(2) !== 2) throw new Error('type 不是 2（光标）');
  const count = buf.readUInt16LE(4);
  if (!count) throw new Error('图像数量为 0');
  const images = [];
  for (let i = 0; i < count; i += 1) {
    const e = 6 + i * 16;
    const width = buf[e] === 0 ? 256 : buf[e];
    const height = buf[e + 1] === 0 ? 256 : buf[e + 1];
    const hx = buf.readUInt16LE(e + 4);
    const hy = buf.readUInt16LE(e + 6);
    const size = buf.readUInt32LE(e + 8);
    const offset = buf.readUInt32LE(e + 12);
    if (offset + size > buf.length) throw new Error(`第 ${i} 张图像越界`);
    const dib = buf.subarray(offset, offset + size);
    if (dib.readUInt32LE(0) !== 40) throw new Error(`第 ${i} 张图像不是 BITMAPINFOHEADER`);
    const bw = dib.readInt32LE(4);
    const bh = dib.readInt32LE(8);
    const bpp = dib.readUInt16LE(14);
    if (bw !== width || bh !== height * 2) throw new Error(`第 ${i} 张图像尺寸不一致 (${bw}x${bh})`);
    if (bpp !== 32) throw new Error(`第 ${i} 张图像不是 32bpp`);
    const expect = 40 + width * height * 4 + Math.ceil(width / 32) * 4 * height;
    if (size !== expect) throw new Error(`第 ${i} 张图像字节数不对：${size} != ${expect}`);
    if (hx >= width || hy >= height) throw new Error(`第 ${i} 张热区越界 (${hx},${hy})`);
    images.push({ width, height, hx, hy });
  }
  return { count, images };
}

/** 解析 ANI：返回 { frames: Buffer[], rate, anih } */
function parseAni(buf) {
  if (buf.toString('latin1', 0, 4) !== 'RIFF') throw new Error('缺少 RIFF 头');
  if (buf.readUInt32LE(4) + 8 !== buf.length) throw new Error('RIFF 长度与实际不符');
  if (buf.toString('latin1', 8, 12) !== 'ACON') throw new Error('不是 ACON 类型');

  let anih = null;
  let rate = null;
  const frames = [];
  let p = 12;
  while (p + 8 <= buf.length) {
    const id = buf.toString('latin1', p, p + 4);
    const size = buf.readUInt32LE(p + 4);
    const payload = buf.subarray(p + 8, p + 8 + size);
    if (id === 'anih') {
      anih = {
        frames: payload.readUInt32LE(4),
        steps: payload.readUInt32LE(8),
        width: payload.readUInt32LE(12),
        height: payload.readUInt32LE(16),
        bitCount: payload.readUInt32LE(20),
        rate: payload.readUInt32LE(28),
        flags: payload.readUInt32LE(32),
      };
    } else if (id === 'rate') {
      rate = payload.readUInt32LE(0);
    } else if (id === 'LIST' && payload.toString('latin1', 0, 4) === 'fram') {
      let q = 4;
      while (q + 8 <= payload.length) {
        const cid = payload.toString('latin1', q, q + 4);
        const csize = payload.readUInt32LE(q + 4);
        if (cid === 'icon') frames.push(payload.subarray(q + 8, q + 8 + csize));
        q += 8 + csize + (csize % 2);
      }
    }
    p += 8 + size + (size % 2);
  }
  if (!anih) throw new Error('缺少 anih 块');
  return { anih, rate, frames };
}

const files = readdirSync(DIR).filter((f) => /\.(cur|ani)$/i.test(f)).sort();
console.log(`\n结构校验：${files.length} 个光标文件\n`);
console.log(`  ${'文件'.padEnd(18)}${'尺寸'.padEnd(14)}${'热区'.padEnd(12)}${'帧'.padEnd(5)}体积`);
console.log('  ' + '-'.repeat(64));

for (const file of files) {
  const buf = readFileSync(path.join(DIR, file));
  try {
    if (file.endsWith('.ani')) {
      const { anih, rate, frames } = parseAni(buf);
      if (anih.frames !== frames.length) fail(`${file}: anih 帧数 ${anih.frames} 与实际 ${frames.length} 不符`);
      if (anih.steps !== frames.length) fail(`${file}: cSteps 与帧数不符`);
      if (rate === null || rate === 0) fail(`${file}: 缺少有效 rate 块`);
      if ((anih.flags & 1) === 0) fail(`${file}: 缺少 AF_ICON 标志`);
      const parsed = frames.map((f) => parseCur(f));
      const sizes = parsed[0].images.map((i) => `${i.width}`).join('/');
      const hot = `${parsed[0].images[0].hx},${parsed[0].images[0].hy}`;
      console.log(
        `  ${file.padEnd(18)}${sizes.padEnd(14)}${hot.padEnd(12)}${String(frames.length).padEnd(5)}${(buf.length / 1024).toFixed(1)} KB`,
      );
      // 各帧尺寸与热区必须一致
      parsed.forEach((p, i) => {
        if (p.count !== parsed[0].count) fail(`${file} 第 ${i + 1} 帧图像数量不一致`);
        p.images.forEach((img, k) => {
          const ref = parsed[0].images[k];
          if (img.width !== ref.width || img.hx !== ref.hx || img.hy !== ref.hy) {
            fail(`${file} 第 ${i + 1} 帧第 ${k} 张图的尺寸/热区与第 1 帧不一致`);
          }
        });
      });
    } else {
      const { images } = parseCur(buf);
      const sizes = images.map((i) => `${i.width}`).join('/');
      const hot = `${images[0].hx},${images[0].hy}`;
      console.log(`  ${file.padEnd(18)}${sizes.padEnd(14)}${hot.padEnd(12)}${'1'.padEnd(5)}${(buf.length / 1024).toFixed(1)} KB`);
      // 热区必须随尺寸等比缩放：以「最大的那一档」为基准反推比例，避免小尺寸取整误差被放大
      const base = images[images.length - 1];
      const fracX = base.hx / base.width;
      const fracY = base.hy / base.height;
      images.forEach((img) => {
        const expectX = fracX * img.width;
        const expectY = fracY * img.height;
        // 每个尺寸的热区都是「设计坐标 × 缩放比例」后取整，允许 1.5px 取整误差
        if (Math.abs(img.hx - expectX) > 1.5 || Math.abs(img.hy - expectY) > 1.5) {
          fail(`${file}: ${img.width}px 档热区 (${img.hx},${img.hy}) 与等比缩放值 (${expectX.toFixed(1)},${expectY.toFixed(1)}) 不一致`);
        }
      });
    }
  } catch (err) {
    fail(`${file}: ${err.message}`);
  }
}

if (failures) {
  console.error(`\n结构校验失败：${failures} 处问题\n`);
  process.exit(1);
}
console.log('\n  ✓ 全部文件结构合法（ICONDIR / BITMAPINFOHEADER / RIFF-ACON 全部符合规范）\n');
