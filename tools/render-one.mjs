import { stateById } from "../src/theme/cursors.mjs";
import { svgDoc } from "../src/theme/parts.mjs";
import { luluDefs } from "../src/theme/lulu.mjs";
import { rasterize } from "./lib/render.mjs";
import { encodePng } from "./lib/png.mjs";
import fs from "node:fs";
const st = stateById.arrow;
for (const size of [32, 64, 128, 256]) {
  const svg = svgDoc(luluDefs() + st.draw(0), size);
  fs.writeFileSync(`build/arrow-${size}.png`, encodePng(rasterize(svg, size)));
}
// 32px 放大 8 倍（最近邻）看清真实像素效果
const small = rasterize(svgDoc(luluDefs() + st.draw(0), 32), 32);
const zoom = { width: 256, height: 256, rgba: new Uint8Array(256 * 256 * 4) };
for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
  const s = ((y >> 3) * 32 + (x >> 3)) * 4, d = (y * 256 + x) * 4;
  zoom.rgba[d] = small.rgba[s]; zoom.rgba[d+1] = small.rgba[s+1]; zoom.rgba[d+2] = small.rgba[s+2]; zoom.rgba[d+3] = small.rgba[s+3];
}
fs.writeFileSync("build/arrow-32-zoom.png", encodePng(zoom));
console.log("ok");
