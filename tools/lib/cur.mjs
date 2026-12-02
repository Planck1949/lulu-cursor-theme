// Windows 光标打包：.cur（静态）与 .ani（动画）
//
// CUR 结构 = ICONDIR + 若干「DIB 图像」
//   ICONDIR:  reserved(2) type(2=光标) count(2)
//   ICONDIRENTRY: w h colorCount(0) reserved(0) hotspotX(2) hotspotY(2) bytes(4) offset(4)
//   图像：BITMAPINFOHEADER(40, 高度写 2 倍) + 32bpp BGRA 自下而上 + 1bpp AND 掩码
//
// ANI 结构 = RIFF('ACON') + 'anih' + 'rate' + 'seq ' + LIST('fram', 每帧一个 'icon' 块)
// 每帧的 'icon' 块里放的是「完整的 CUR 文件字节」，这是 Windows 动画光标的规范要求。

const aligned = (buf) => (buf.length % 2 ? Buffer.concat([buf, Buffer.alloc(1)]) : buf);

/** 单帧 DIB（含 AND 掩码） */
export function dibFromRgba({ width, height, rgba }) {
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0);
  header.writeInt32LE(width, 4);
  header.writeInt32LE(height * 2, 8);
  header.writeUInt16LE(1, 12);
  header.writeUInt16LE(32, 14);
  header.writeUInt32LE(0, 16); // BI_RGB
  header.writeUInt32LE(width * height * 4, 20);

  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const srcY = height - 1 - y; // DIB 自下而上
    for (let x = 0; x < width; x += 1) {
      const s = (srcY * width + x) * 4;
      const d = (y * width + x) * 4;
      pixels[d] = rgba[s + 2]; // B
      pixels[d + 1] = rgba[s + 1]; // G
      pixels[d + 2] = rgba[s]; // R
      pixels[d + 3] = rgba[s + 3]; // A
    }
  }

  const maskStride = Math.ceil(width / 32) * 4;
  const mask = Buffer.alloc(maskStride * height);
  for (let y = 0; y < height; y += 1) {
    const srcY = height - 1 - y;
    for (let x = 0; x < width; x += 1) {
      const a = rgba[(srcY * width + x) * 4 + 3];
      if (a < 8) {
        const byte = y * maskStride + (x >> 3);
        mask[byte] |= 0x80 >> (x & 7);
      }
    }
  }
  return Buffer.concat([header, pixels, mask]);
}

/**
 * 组装 .cur 文件
 * @param {Array<{width:number,height:number,rgba:Uint8Array,hotspotX:number,hotspotY:number}>} images
 */
export function buildCur(images) {
  const count = images.length;
  const dir = Buffer.alloc(6 + count * 16);
  dir.writeUInt16LE(0, 0);
  dir.writeUInt16LE(2, 2); // 2 = 光标
  dir.writeUInt16LE(count, 4);

  const blobs = images.map((img) => dibFromRgba(img));
  let offset = 6 + count * 16;
  images.forEach((img, i) => {
    const e = 6 + i * 16;
    dir[e] = img.width >= 256 ? 0 : img.width;
    dir[e + 1] = img.height >= 256 ? 0 : img.height;
    dir[e + 2] = 0;
    dir[e + 3] = 0;
    dir.writeUInt16LE(Math.round(img.hotspotX), e + 4);
    dir.writeUInt16LE(Math.round(img.hotspotY), e + 6);
    dir.writeUInt32LE(blobs[i].length, e + 8);
    dir.writeUInt32LE(offset, e + 12);
    offset += blobs[i].length;
  });
  return Buffer.concat([dir, ...blobs]);
}

function riffChunk(id, payload) {
  const head = Buffer.alloc(8);
  head.write(id, 0, 'latin1');
  head.writeUInt32LE(payload.length, 4);
  return Buffer.concat([head, aligned(payload)]);
}

/**
 * 组装 .ani 文件
 * @param {object} opt
 * @param {Buffer[]} opt.frames  每帧一个完整 .cur 文件
 * @param {number} opt.rate      帧间隔（1/60 秒）
 * @param {number} opt.width
 * @param {number} opt.height
 * @param {string} [opt.name]
 * @param {string} [opt.author]
 */
export function buildAni({ frames, rate, width, height, name, author }) {
  const anih = Buffer.alloc(36);
  anih.writeUInt32LE(36, 0);
  anih.writeUInt32LE(frames.length, 4); // cFrames
  anih.writeUInt32LE(frames.length, 8); // cSteps
  anih.writeUInt32LE(width, 12);
  anih.writeUInt32LE(height, 16);
  anih.writeUInt32LE(32, 20); // cBitCount
  anih.writeUInt32LE(1, 24); // cPlanes
  anih.writeUInt32LE(rate, 28); // JifRate
  anih.writeUInt32LE(1, 32); // AF_ICON

  const rateBuf = Buffer.alloc(4 * frames.length);
  frames.forEach((_, i) => rateBuf.writeUInt32LE(rate, i * 4));

  const seqBuf = Buffer.alloc(4 * frames.length);
  frames.forEach((_, i) => seqBuf.writeUInt32LE(i, i * 4));

  const framPayload = Buffer.concat(frames.map((f) => riffChunk('icon', f)));
  const framList = riffChunk('LIST', Buffer.concat([Buffer.from('fram', 'latin1'), framPayload]));

  const infoParts = [];
  if (name) infoParts.push(riffChunk('INAM', Buffer.from(`${name}\0`, 'utf8')));
  if (author) infoParts.push(riffChunk('IART', Buffer.from(`${author}\0`, 'utf8')));
  const infoList = infoParts.length
    ? riffChunk('LIST', Buffer.concat([Buffer.from('INFO', 'latin1'), ...infoParts]))
    : Buffer.alloc(0);

  const body = Buffer.concat([
    Buffer.from('ACON', 'latin1'),
    riffChunk('anih', anih),
    riffChunk('rate', rateBuf),
    riffChunk('seq ', seqBuf),
    infoList,
    framList,
  ]);

  const riff = Buffer.alloc(8);
  riff.write('RIFF', 0, 'latin1');
  riff.writeUInt32LE(body.length, 4);
  return Buffer.concat([riff, body]);
}
