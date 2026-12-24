import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  POST_FX_SCENES,
  normalizePostFx,
  applyPostFxScene,
  effectiveGateForTrack,
  postFxSummary,
  spectralDenoiseMono
} from '../src/post-fx.mjs';
import {
  lyricToPinyin,
  pinyinToVocaloidMandarin,
  buildVocaloidVpr,
  KNOWN_VOCALOID_VOICES
} from '../src/vocal/vpr.mjs';
import { normalizeDiscoveredSingers } from '../src/vocal-studio.mjs';
import { pedalboardMarkup } from '../src/pedalboard.mjs';
import { normalizeRecordingConfig } from '../src/recording-pro.mjs';
import { newProject, createAudioTrack, validateProject } from '../src/model.mjs';

const require = createRequire(import.meta.url);
const { createPluginHost } = require('../electron/plugin-host.cjs');

test('VOCALOID Mandarin X-SAMPA conversion and .vpr ZIP container generation', () => {
  assert.equal(lyricToPinyin('平'), 'ping');
  assert.equal(lyricToPinyin('凡'), 'fan');
  assert.equal(lyricToPinyin('的'), 'de');
  assert.equal(lyricToPinyin('天'), 'tian');
  assert.equal(lyricToPinyin('依'), 'yi');

  assert.equal(pinyinToVocaloidMandarin('ping'), 'p_h iN');
  assert.equal(pinyinToVocaloidMandarin('fan'), 'f a_n');
  assert.equal(pinyinToVocaloidMandarin('de'), 't 7');
  assert.equal(pinyinToVocaloidMandarin('xing'), 's\\ iN');
  assert.equal(pinyinToVocaloidMandarin('guang'), 'k u A N');

  const built = buildVocaloidVpr({
    title: '洛天依测试曲',
    bpm: 128,
    bars: 8,
    compID: KNOWN_VOCALOID_VOICES.BL8CEAM5N4XN3LFK.compID,
    voiceName: 'Luo_Tianyi_Wan',
    langID: 4,
    notes: [
      { start: 0, duration: 1, pitch: 69, velocity: 0.8, lyric: '平' },
      { start: 1, duration: 1, pitch: 68, velocity: 0.8, lyric: '凡' },
      { start: 2, duration: 0.5, pitch: 68, velocity: 0.75, lyric: '的' }
    ]
  });

  // Verify valid ZIP header (PK\x03\x04)
  assert.equal(built.zipBytes[0], 0x50);
  assert.equal(built.zipBytes[1], 0x4b);
  assert.equal(built.zipBytes[2], 0x03);
  assert.equal(built.zipBytes[3], 0x04);
  assert.equal(built.noteCount, 3);
  assert.equal(built.sequence.voices[0].compID, 'BL8CEAM5N4XN3LFK');
  assert.equal(built.sequence.tracks[0].parts[0].notes[0].phoneme, 'p_h iN');

  // Verify system unzip can actually extract Project/sequence.json cleanly with valid CRC32
  const tmpVpr = path.join(os.tmpdir(), `harmonia-test-${Date.now()}.vpr`);
  fs.writeFileSync(tmpVpr, built.zipBytes);
  try {
    const extracted = execFileSync('unzip', ['-p', tmpVpr, 'Project/sequence.json'], { encoding: 'utf8' });
    const parsed = JSON.parse(extracted);
    assert.equal(parsed.version.major, 6);
    assert.equal(parsed.masterTrack.tempo.events[0].value, 12800);
    assert.equal(parsed.tracks[0].parts[0].notes.length, 3);
  } finally {
    fs.unlinkSync(tmpVpr);
  }
});

test('Post-FX exposes 12 scene presets including Telephone Booth and real denoise gate coupling', () => {
  assert.equal(POST_FX_SCENES.length, 12);
  const tel = POST_FX_SCENES.find((s) => s.id === 'telephone');
  assert.ok(tel, 'Telephone Booth preset must exist');
  assert.equal(tel.name, '电话亭');
  assert.ok(tel.scene.hpFreq >= 280 && tel.scene.lpFreq <= 3600);

  const track = createAudioTrack('人声录音', 16);
  applyPostFxScene(track, 'telephone');
  assert.equal(track.postFx.scene.on, true);
  assert.equal(track.postFx.scene.preset, 'telephone');
  assert.match(postFxSummary(track.postFx), /电话亭/);

  applyPostFxScene(track, 'studio-clean');
  assert.equal(track.postFx.denoise.on, true);
  const gate = effectiveGateForTrack({ on: false, threshold: -55, release: 0.12 }, track.postFx);
  assert.equal(gate.on, true);
  assert.ok(gate.threshold > -55, 'Denoise should engage adaptive noise-floor gating');

  // Project validator accepts postFx and auPlugins
  const proj = newProject();
  proj.tracks[0].postFx = normalizePostFx(track.postFx);
  proj.tracks[0].auPlugins = [{ id: 'aumf:FQ4p:FabF', name: 'Pro-Q 4', type: 'aumf', subtype: 'FQ4p', mfrCode: 'FabF' }];
  const validated = validateProject(proj);
  assert.equal(validated.tracks[0].postFx.scene.preset, 'studio-clean');
  assert.equal(validated.tracks[0].auPlugins.length, 1);
});

test('Offline FFT spectral subtraction denoiser significantly suppresses background noise while preserving signal', () => {
  const sr = 44100;
  const total = sr * 2; // 2 seconds: 0..0.8s quiet noise floor, 0.8..2.0s 440Hz tone + noise + 50Hz hum
  const noisy = new Float32Array(total);
  let seed = 1337;
  const nextRand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return ((seed >>> 0) / 2147483648) - 1;
  };
  for (let i = 0; i < total; i++) {
    const t = i / sr;
    const white = nextRand() * 0.06;
    const hum = Math.sin(2 * Math.PI * 50 * t) * 0.05;
    const tone = t >= 0.8 ? Math.sin(2 * Math.PI * 440 * t) * 0.45 : 0;
    noisy[i] = tone + white + hum;
  }

  const cleaned = spectralDenoiseMono(noisy, sr, { amount: 0.8, rumbleHz: 85, humMode: '50hz' });

  const rms = (arr, from, to) => {
    let s = 0;
    for (let i = from; i < to; i++) s += arr[i] * arr[i];
    return Math.sqrt(s / (to - from));
  };
  const noiseBefore = rms(noisy, Math.floor(sr * 0.15), Math.floor(sr * 0.70));
  const noiseAfter = rms(cleaned, Math.floor(sr * 0.15), Math.floor(sr * 0.70));
  const sigBefore = rms(noisy, Math.floor(sr * 1.0), Math.floor(sr * 1.8));
  const sigAfter = rms(cleaned, Math.floor(sr * 1.0), Math.floor(sr * 1.8));

  assert.ok(noiseAfter < noiseBefore * 0.35, `Expected >65% noise reduction, got before=${noiseBefore.toFixed(4)} after=${noiseAfter.toFixed(4)}`);
  assert.ok(sigAfter > sigBefore * 0.72, `Expected 440Hz tone preserved, got before=${sigBefore.toFixed(4)} after=${sigAfter.toFixed(4)}`);
});

test('Pedalboard markup renders Post-FX Lab, Telephone Booth preset, spectral denoise, and AU plugin hook', () => {
  const track = createAudioTrack('录音主唱', 16);
  applyPostFxScene(track, 'telephone');
  const html = pedalboardMarkup(track, () => '', {});
  assert.match(html, /POST FX · 声音后期实验室/);
  assert.match(html, /data-pf-scene="telephone"/);
  assert.match(html, /电话亭/);
  assert.match(html, /id="pf-spectral-denoise"/);
  assert.match(html, /id="pf-open-au-hub"/);
});

test('Vocal Studio roster prioritizes discovered VOCALOID5 Luo Tianyi voicebanks and RecordingConfig persists autoDenoise', () => {
  const roster = normalizeDiscoveredSingers(
    [{ name: '重音テト', folder: 'teto', path: '/tmp/teto', aliases: 200, engine: 'utau' }],
    [
      { compID: 'BL8CEAM5N4XN3LFK', fileStem: 'Luo_Tianyi_Wan', name: '洛天依 · 婉', voiceType: '温婉清甜 · V5 中文', language: 'zh', langID: 4, sizeMB: 4990 },
      { compID: 'BD79E492NWWK3DDF', fileStem: 'Luo_Tianyi_Ning', name: '洛天依 · 凝', voiceType: '清亮张力 · V5 中文', language: 'zh', langID: 4, sizeMB: 3214 }
    ]
  );
  assert.equal(roster[0].name, '洛天依 · 婉');
  assert.equal(roster[0].isVocaloid, true);
  assert.equal(roster[1].name, '洛天依 · 凝');
  assert.ok(roster.some((s) => s.name === '重音 Teto'));

  const rec = normalizeRecordingConfig({ countInBars: 2, autoDenoise: true, latencyMs: 15 });
  assert.equal(rec.autoDenoise, true);
  assert.equal(rec.countInBars, 2);
});

test('Plugin host scans system Audio Units / VST3 / VOCALOID banks cleanly without crashing', async () => {
  const host = createPluginHost(path.join(os.tmpdir(), 'harmonia-test-plugin-host'));
  const res = await host.scanAll();
  assert.equal(typeof res.auHostAvailable, 'boolean');
  assert.ok(Array.isArray(res.audioUnits));
  assert.ok(Array.isArray(res.vst3Plugins));
  assert.ok(Array.isArray(res.vocaloidBanks));
  if (process.platform === 'darwin' && res.auHostAvailable) {
    assert.ok(res.audioUnits.length > 0, 'Should discover macOS Audio Units');
  }
});
