// 把歌声声部的歌词按「气口」分组：连续唱下去的算一句，遇到停顿就断开。
// 编排区顶部那条歌词带就按这个结果铺在时间轴上。

const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

function isLatinWord(token) {
  return /^[A-Za-z][A-Za-z'’-]{1,}$/.test(token);
}

/** 一句里的多个歌词怎么连：CJK 直接拼，拉丁词之间留空格。 */
export function joinLyricText(tokens) {
  const list = (tokens || []).map((token) => String(token ?? '').trim()).filter(Boolean);
  let text = '';
  for (const token of list) {
    if (!text) {
      text = token;
      continue;
    }
    // 只有「两边都是拉丁词」才补空格；中日韩文字直接拼，混排也不加空格
    const needSpace = isLatinWord(token) && isLatinWord(text.split(/\s+/).pop() || '');
    text += needSpace ? ' ' + token : token;
  }
  return text;
}

/**
 * 把带歌词的音符分组成句。
 * @param {{start:number,duration:number,lyric?:string}[]} notes
 * @param {{gap?:number}} options gap = 允许的最大停顿（拍），超过就断句
 * @returns {{start:number,end:number,text:string,notes:any[]}[]}
 */
export function groupLyricPhrases(notes, { gap = 0.34 } = {}) {
  const limit = Math.max(0, Number(gap) || 0);
  const sung = (notes || [])
    .filter((note) => note && typeof note.lyric === 'string' && note.lyric.trim())
    .map((note) => ({ ...note, start: Math.max(0, Number(note.start) || 0), duration: Math.max(0.01, Number(note.duration) || 0.01) }))
    .sort((a, b) => a.start - b.start || a.duration - b.duration);

  const phrases = [];
  for (const note of sung) {
    const end = note.start + note.duration;
    const last = phrases[phrases.length - 1];
    if (last && note.start - last.end <= limit + 1e-6) {
      last.notes.push(note);
      last.end = Math.max(last.end, end);
      continue;
    }
    phrases.push({ start: note.start, end, notes: [note] });
  }
  return phrases.map((phrase) => ({ ...phrase, text: joinLyricText(phrase.notes.map((note) => note.lyric)) }));
}
