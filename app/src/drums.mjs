// 鼓组按「部件」拆开的混音参数：底鼓、军鼓、通鼓、镲……每一件都能单独调音量、声像和三段 EQ。
// 落点是 track.drums，音频侧在 mix.mjs 里按部件建总线（gain → 低/中/高 → 声像 → 轨道链）。
export const DRUM_PIECES = [
  { id: 'kick', name: '底鼓', en: 'KICK', pitches: [35, 36] },
  { id: 'snare', name: '军鼓', en: 'SNARE', pitches: [38, 40] },
  { id: 'rim', name: '边击', en: 'RIM', pitches: [37] },
  { id: 'clap', name: '拍手', en: 'CLAP', pitches: [39] },
  { id: 'hat', name: '踩镲', en: 'HAT', pitches: [42, 44] },
  { id: 'openhat', name: '开镲', en: 'OPEN', pitches: [46] },
  { id: 'tom', name: '通鼓', en: 'TOM', pitches: [41, 43, 45, 47, 48, 50] },
  { id: 'ride', name: '叮镲', en: 'RIDE', pitches: [51, 53, 59] },
  { id: 'crash', name: '吊镲', en: 'CRASH', pitches: [49, 52, 55, 57] },
  { id: 'perc', name: '打击乐', en: 'PERC', pitches: [] }
];

export const DRUM_PIECE_IDS = DRUM_PIECES.map((piece) => piece.id);
const PIECE_BY_ID = new Map(DRUM_PIECES.map((piece) => [piece.id, piece]));

export const DEFAULT_DRUM_PIECE = Object.freeze({ gain: 1, pan: 0, low: 0, mid: 0, high: 0 });

const clamp = (value, min, max) => Math.max(min, Math.min(max, Number.isFinite(Number(value)) ? Number(value) : 0));

export function normalizeDrums(drums) {
  const source = drums && typeof drums === 'object' ? drums : {};
  const pieces = source.pieces && typeof source.pieces === 'object' ? source.pieces : {};
  const output = { pieces: {} };
  for (const id of DRUM_PIECE_IDS) {
    const raw = pieces[id] || {};
    output.pieces[id] = {
      gain: clamp(raw.gain ?? DEFAULT_DRUM_PIECE.gain, 0, 2),
      pan: clamp(raw.pan ?? DEFAULT_DRUM_PIECE.pan, -1, 1),
      low: clamp(raw.low ?? 0, -12, 12),
      mid: clamp(raw.mid ?? 0, -12, 12),
      high: clamp(raw.high ?? 0, -12, 12)
    };
  }
  return output;
}

/** 鼓件混音是否被改过（用来在界面上提示「已单独调整」）。 */
export function drumsAreCustom(drums) {
  const normalized = normalizeDrums(drums);
  return DRUM_PIECE_IDS.some((id) => {
    const piece = normalized.pieces[id];
    return Math.abs(piece.gain - 1) > 0.001 || Math.abs(piece.pan) > 0.001 || Math.abs(piece.low) > 0.001 || Math.abs(piece.mid) > 0.001 || Math.abs(piece.high) > 0.001;
  });
}

/** MIDI 音高 → 鼓件 id；没列进去的算「打击乐」。 */
export function pieceForPitch(pitch) {
  const value = Number(pitch);
  if (!Number.isFinite(value)) return 'perc';
  for (const piece of DRUM_PIECES) {
    if (piece.pitches.includes(value)) return piece.id;
  }
  return 'perc';
}

export function drumPieceInfo(id) {
  return PIECE_BY_ID.get(id) || PIECE_BY_ID.get('perc');
}
