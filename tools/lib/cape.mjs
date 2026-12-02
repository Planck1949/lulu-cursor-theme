// macOS 光标主题包（.cape）生成器
//
// .cape 是 Mousecape 使用的 plist：顶层 dict + Caps 里按光标标识符存放帧图像。
// 这里用 XML plist 输出，帧图像为 PNG（NSImage 可直接解码），
// HotSpot / Size 用 NSPoint / NSSize 的字符串形式，Mousecape 会按原样解析。

function xmlEscape(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * @param {object} opt
 * @param {object} opt.meta  { name, author, version, identifier }
 * @param {Array<{identifier:string, hotspot:[number,number], size:[number,number], frames:Buffer[], duration:number}>} opt.caps
 */
export function buildCape({ meta, caps }) {
  const lines = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push('<plist version="1.0">');
  lines.push('<dict>');
  lines.push('  <key>CapeName</key>');
  lines.push(`  <string>${xmlEscape(meta.name)}</string>`);
  lines.push('  <key>Author</key>');
  lines.push(`  <string>${xmlEscape(meta.author)}</string>`);
  lines.push('  <key>Version</key>');
  lines.push(`  <integer>${Number(meta.version) || 1}</integer>`);
  lines.push('  <key>Identifier</key>');
  lines.push(`  <string>${xmlEscape(meta.identifier)}</string>`);
  lines.push('  <key>Caps</key>');
  lines.push('  <dict>');
  for (const cap of caps) {
    const [hx, hy] = cap.hotspot;
    const [w, h] = cap.size;
    lines.push(`    <key>${xmlEscape(cap.identifier)}</key>`);
    lines.push('    <dict>');
    lines.push('      <key>FrameDuration</key>');
    lines.push(`      <real>${cap.frames.length > 1 ? cap.duration.toFixed(4) : 0}</real>`);
    lines.push('      <key>HotSpot</key>');
    lines.push(`      <string>{${Math.round(hx)}, ${Math.round(hy)}}</string>`);
    lines.push('      <key>Size</key>');
    lines.push(`      <string>{${w}, ${h}}</string>`);
    lines.push('      <key>Frames</key>');
    lines.push('      <array>');
    for (const frame of cap.frames) {
      lines.push(`        <data>${frame.toString('base64')}</data>`);
    }
    lines.push('      </array>');
    lines.push('    </dict>');
  }
  lines.push('  </dict>');
  lines.push('</dict>');
  lines.push('</plist>');
  return `${lines.join('\n')}\n`;
}
