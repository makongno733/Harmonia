// 主进程也需要解析 oto.ini：CJS 版本只做解码与切分，避免把 ESM 模块从主进程引入。
const ENCODINGS = ['utf-8', 'shift_jis', 'gbk'];

function decodeOtoBytes(bytes) {
  for (const encoding of ENCODINGS) {
    try { return new TextDecoder(encoding, { fatal: true }).decode(bytes); } catch { continue; }
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function parseOto(text) {
  const entries = [];
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const equals = line.indexOf('=');
    if (equals <= 0) continue;
    const file = line.slice(0, equals).trim();
    const fields = line.slice(equals + 1).split(',');
    if (fields.length < 5) continue;
    const alias = fields[0].trim() || file.replace(/^.*[\\/]/, '').replace(/\.wav$/i, '').trim();
    if (!file || !alias) continue;
    const cutoffRaw = String(fields[3] ?? '0').trim();
    const isPercent = cutoffRaw.endsWith('%');
    const cutoffValue = Number.parseFloat(cutoffRaw) || 0;
    const toSeconds = (value) => (Number.isFinite(Number(value)) ? Number(value) / 1000 : 0);
    entries.push({
      file,
      alias,
      offset: toSeconds(fields[1]),
      consonant: toSeconds(fields[2]),
      cutoff: isPercent ? null : Math.abs(cutoffValue) / 1000,
      cutoffFromEnd: !isPercent && cutoffValue >= 0,
      cutoffPercent: isPercent ? Math.abs(cutoffValue) : null,
      preutterance: toSeconds(fields[4]),
      overlap: toSeconds(fields[5] ?? fields[4] ?? 0)
    });
  }
  return entries;
}

module.exports = { decodeOtoBytes, parseOto };
