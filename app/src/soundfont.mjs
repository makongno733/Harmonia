// 采样音色库的加载入口。
// 桌面应用通过主进程读取随包分发的 SF2；浏览器环境退回 fetch。
// 解析与播放分别由 sf2/parse.mjs、sf2/player.mjs 负责。

import { parseSoundFont } from './sf2/parse.mjs';
import { findInstrumentByPreset } from './instruments.mjs';
import { SoundFontBank } from './sf2/player.mjs';

export const CORE_FONT = Object.freeze({
  id: 'museline-core',
  name: 'Museline Core',
  // 许可：衍生自 MuseScore_General.sf2（MIT）。版权声明见 assets/soundfonts/LICENSE。
  license: 'MIT',
  source: 'MuseScore_General.sf2 / FluidR3 by Frank Wen'
});

// 响度校准统一在 instruments.mjs 的注册表里（trim 字段），这里只做查表。
export function programTrim(bank, program) {
  const instrument = findInstrumentByPreset(bank, program);
  return instrument?.trim ?? 1;
}

let pending = null;

async function loadFont() {
  if (pending) return pending;
  pending = (async () => {
    let bytes;
    const bridge = globalThis.museline;
    const url = bridge?.soundFontUrl || 'assets/soundfonts/museline-core.sf2';
    const response = await fetch(url);
    if (!response.ok) throw new Error('找不到内置音色库文件。');
    bytes = new Uint8Array(await response.arrayBuffer());
    return parseSoundFont(bytes);
  })();
  pending.catch(() => { pending = null; });
  return pending;
}

// 每次返回新的 bank；切换明亮度会重建它（采样缓存随之重建，代价可接受）。
export async function loadSoundFontBank({ toneMode = 'faithful' } = {}) {
  return new SoundFontBank(await loadFont(), { toneMode });
}

/** 供界面列出可选音色；鼓组只在 bank 128 里出现。 */
export function listPresets(bank, { drums = false } = {}) {
  const presets = bank?.font?.presets ?? [];
  return presets
    .filter((preset) => (drums ? preset.bank === 128 : preset.bank !== 128))
    .map((preset) => ({ bank: preset.bank, program: preset.program, name: preset.name }))
    .sort((a, b) => a.program - b.program || a.bank - b.bank);
}
