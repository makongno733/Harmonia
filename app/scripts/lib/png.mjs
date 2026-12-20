// 极简 PNG 解码（8 位 RGB/RGBA、非隔行）。只为「像素级断言」服务，不引入依赖。
// 用法：const img = decodePng(file)；pixelAt(img, x, y) → [r,g,b,a]
import zlib from 'node:zlib';
import fs from 'node:fs';

export function decodePng(file) {
  const buf = fs.readFileSync(file);
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('latin1', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) throw new Error(`不支持的 PNG 格式：${bitDepth}bit / colorType ${colorType}`);
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (!width || !height) throw new Error(`读取 PNG 失败：${file}`);
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const channels = colorType === 6 ? 4 : 3;
  const stride = width * channels;
  const out = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? line[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      let v = line[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[x] = v & 0xff;
    }
    prev = line;
    for (let x = 0; x < width; x++) {
      const s = x * channels;
      const d = (y * width + x) * 4;
      out[d] = line[s];
      out[d + 1] = line[s + 1];
      out[d + 2] = line[s + 2];
      out[d + 3] = channels === 4 ? line[s + 3] : 255;
    }
  }
  return { width, height, data: out };
}

export const pixelAt = (img, x, y) => {
  const d = (y * img.width + x) * 4;
  return [img.data[d], img.data[d + 1], img.data[d + 2], img.data[d + 3]];
};

// 比较两张整页截图里同一块区域的差异。
// 返回：变化像素占比、是否存在「满宽/满高」的直线（= 像方框）、按钮外环带内的变化像素数。
export function compareRegion(before, after, box, { pad = 14, tolerance = 24 } = {}) {
  const x0 = Math.max(0, box.x - pad);
  const y0 = Math.max(0, box.y - pad);
  const x1 = Math.min(before.width, box.x + box.width + pad);
  const y1 = Math.min(before.height, box.y + box.height + pad);
  const W = x1 - x0;
  const H = y1 - y0;
  const differs = (x, y) => {
    const p = pixelAt(before, x, y);
    const q = pixelAt(after, x, y);
    return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) > tolerance;
  };
  const rows = new Array(H).fill(0);
  const cols = new Array(W).fill(0);
  let changed = 0;
  let ring = 0;
  let ringPixels = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ax = x0 + x;
      const ay = y0 + y;
      const hit = differs(ax, ay);
      if (hit) {
        changed++;
        rows[y]++;
        cols[x]++;
      }
      const outside = ax < box.x || ax >= box.x + box.width || ay < box.y || ay >= box.y + box.height;
      if (outside) {
        ringPixels++;
        if (hit) ring++;
      }
    }
  }
  const strongRows = rows.filter((count) => count > W * 0.5).length;
  const strongCols = cols.filter((count) => count > H * 0.5).length;
  return { width: W, height: H, changed, ratio: +(changed / (W * H)).toFixed(4), strongRows, strongCols, ring, ringPixels };
}
