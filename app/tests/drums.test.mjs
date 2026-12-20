// 鼓件混音模型的回归测试：部件映射、默认值与「是否被单独调过」。
import test from 'node:test';
import assert from 'node:assert/strict';
import { DRUM_PIECES, DRUM_PIECE_IDS, normalizeDrums, drumsAreCustom, pieceForPitch, drumPieceInfo } from '../src/drums.mjs';

test('鼓件列表覆盖常见 GM 打击乐音高', () => {
  assert.ok(DRUM_PIECE_IDS.length >= 10);
  assert.equal(pieceForPitch(36), 'kick');
  assert.equal(pieceForPitch(35), 'kick');
  assert.equal(pieceForPitch(38), 'snare');
  assert.equal(pieceForPitch(42), 'hat');
  assert.equal(pieceForPitch(46), 'openhat');
  assert.equal(pieceForPitch(45), 'tom');
  assert.equal(pieceForPitch(49), 'crash');
  assert.equal(pieceForPitch(51), 'ride');
});

test('未知音高与非数字都归到打击乐', () => {
  assert.equal(pieceForPitch(99), 'perc');
  assert.equal(pieceForPitch(undefined), 'perc');
  assert.equal(pieceForPitch('abc'), 'perc');
});

test('默认值：全部音量为 1、声像与 EQ 为 0', () => {
  const drums = normalizeDrums();
  for (const id of DRUM_PIECE_IDS) {
    assert.deepEqual(drums.pieces[id], { gain: 1, pan: 0, low: 0, mid: 0, high: 0 });
  }
  assert.equal(drumsAreCustom(drums), false);
});

test('越界值被夹到合法范围，缺失的部件补默认值', () => {
  const drums = normalizeDrums({ pieces: { kick: { gain: 9, pan: -3, low: 99, mid: -99, high: 1.5 }, tom: { gain: 0.5 } } });
  assert.equal(drums.pieces.kick.gain, 2);
  assert.equal(drums.pieces.kick.pan, -1);
  assert.equal(drums.pieces.kick.low, 12);
  assert.equal(drums.pieces.kick.mid, -12);
  assert.equal(drums.pieces.tom.gain, 0.5);
  assert.equal(drums.pieces.snare.gain, 1);
  assert.equal(drumsAreCustom(drums), true);
});

test('每个部件的名字与英文缩写都在', () => {
  for (const piece of DRUM_PIECES) {
    assert.ok(piece.name && piece.en && piece.id);
    assert.equal(drumPieceInfo(piece.id).name, piece.name);
  }
  assert.equal(drumPieceInfo('nope').id, 'perc');
});

// —— 声部配色：同工程内不撞色（避免幽灵音符一个色调） ——
import { ensureTrackColors, hueOf, TRACK_PALETTE } from '../src/palette.mjs';

test('撞色的声部会被改成可区分的颜色', () => {
  const project = { tracks: Array.from({ length: 6 }, (_, index) => ({ name: 'T' + index, color: '#d8b26a' })) };
  const changed = ensureTrackColors(project);
  assert.equal(changed, 5);
  const hues = project.tracks.map((track) => hueOf(track.color));
  for (let i = 0; i < hues.length; i += 1) {
    for (let j = i + 1; j < hues.length; j += 1) {
      const diff = Math.abs(hues[i] - hues[j]) % 360;
      assert.ok(Math.min(diff, 360 - diff) >= 20, `第 ${i} 和第 ${j} 条仍然太接近`);
    }
  }
});

test('本来就不同的颜色不会被改动', () => {
  const project = { tracks: [{ color: '#c1d9a3' }, { color: '#9ec9e0' }, { color: '#c8aee2' }] };
  assert.equal(ensureTrackColors(project), 0);
  assert.deepEqual(project.tracks.map((track) => track.color), ['#c1d9a3', '#9ec9e0', '#c8aee2']);
});

test('调色板颜色都能解析出色相，且整体分散', () => {
  const hues = TRACK_PALETTE.map((color) => hueOf(color));
  assert.ok(hues.every((hue) => Number.isFinite(hue)));
  assert.ok(new Set(hues.map((hue) => Math.round(hue / 30))).size >= 6);
  assert.equal(hueOf('nope'), null);
});

// —— 扩展风格鼓组：金属 / Fusion / 摇滚 / 爵士 / 电子 / 808 ——
import { instrumentsInCategory, searchInstruments, getInstrument } from '../src/instruments.mjs';
import { CUSTOM_DRUM_KIT_IDS, DRUM_KIT_PROFILES, isCustomDrumKit } from '../src/drum-kits.mjs';

test('鼓组扩展包含金属、现代重金属、Fusion 等至少 8 套风格鼓组', () => {
  const drums = instrumentsInCategory('drums');
  assert.ok(drums.length >= 8, `当前只有 ${drums.length} 套鼓组`);
  for (const id of ['standard-kit', 'metal-kit', 'djent-metal-kit', 'fusion-kit', 'rock-room-kit', 'jazz-brush-kit', 'electronic-kit', 'tr808-kit']) {
    const kit = getInstrument(id);
    assert.ok(kit, `缺少鼓组 ${id}`);
    assert.equal(kit.bank, 128);
    assert.equal(kit.category, 'drums');
  }
  assert.ok(searchInstruments('金属').some((i) => i.id === 'metal-kit'));
  assert.ok(searchInstruments('fusion').some((i) => i.id === 'fusion-kit'));
});

test('所有自定义 DSP 鼓组都有完整参数配置且标准鼓仍走 SF2', () => {
  assert.equal(isCustomDrumKit('standard-kit'), false);
  for (const id of CUSTOM_DRUM_KIT_IDS) {
    assert.equal(isCustomDrumKit(id), true);
    const profile = DRUM_KIT_PROFILES[id];
    assert.ok(profile?.kick && profile?.snare && profile?.hat && profile?.tom && profile?.ride && profile?.crash, `${id} 缺少鼓件参数`);
  }
});
