// 声部配色：同一工程里各声部的颜色必须能区分开，否则钢琴窗里别的声部（幽灵音符）
// 全是一个色调，看不出是哪个乐器。
//
// 规则：保留用户/乐器自带的颜色，只在两条声部颜色太接近（色相距离小于阈值）时，
// 给后面那条换成一个离「已用颜色」最远的调色板颜色。结果写回 track.color，
// 编排区行色、片段色、钢琴窗音符色因此保持同一套。

export const TRACK_PALETTE = [
  '#c1d9a3', // 草绿
  '#9ec9e0', // 天蓝
  '#c8aee2', // 淡紫
  '#e8b39a', // 珊瑚
  '#d9d78f', // 芥末黄
  '#8fd3c2', // 青绿
  '#e6c78f', // 金
  '#a9b8e0', // 蓝紫
  '#e2a8c0', // 粉
  '#b7d69b', // 黄绿
  '#e0c2a8', // 沙
  '#9fd0a8', // 薄荷
  '#d8b0d8', // 洋红
  '#b8cfe8'  // 雾蓝
];

function channels(hex) {
  const value = String(hex || '').replace('#', '');
  if (value.length === 3) return [...value].map((char) => parseInt(char + char, 16));
  if (value.length === 6) return [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16));
  return null;
}

/** 取色相（0-360）；解析不了返回 null。 */
export function hueOf(hex) {
  const rgb = channels(hex);
  if (!rgb || rgb.some((value) => !Number.isFinite(value))) return null;
  const [r, g, b] = rgb.map((value) => value / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta === 0) return 0;
  let hue;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  hue *= 60;
  return (hue + 360) % 360;
}

function hueDistance(a, b) {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

function distanceToUsed(hue, used) {
  if (!used.length) return 360;
  return Math.min(...used.map((item) => hueDistance(hue, item)));
}

/**
 * 保证同一工程里的声部颜色互不撞色。
 * @param {object} project 工程（就地修改 tracks[].color）
 * @param {{threshold?: number}} options 色相阈值，默认 26°
 * @returns {number} 被改动的声部数
 */
export function ensureTrackColors(project, { threshold = 26 } = {}) {
  const tracks = Array.isArray(project?.tracks) ? project.tracks : [];
  const used = [];
  let changed = 0;
  for (const track of tracks) {
    const hue = hueOf(track.color);
    if (hue === null) {
      const fallback = TRACK_PALETTE[used.length % TRACK_PALETTE.length];
      track.color = fallback;
      used.push(hueOf(fallback));
      changed++;
      continue;
    }
    if (distanceToUsed(hue, used) >= threshold) {
      used.push(hue);
      continue;
    }
    // 挑一个离已用色最远的调色板颜色
    const best = TRACK_PALETTE
      .map((color) => ({ color, hue: hueOf(color) ?? 0 }))
      .sort((a, b) => distanceToUsed(b.hue, used) - distanceToUsed(a.hue, used))[0];
    track.color = best.color;
    used.push(best.hue);
    changed++;
  }
  return changed;
}
