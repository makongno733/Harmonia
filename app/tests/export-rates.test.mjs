import assert from 'node:assert/strict';
import test from 'node:test';
import { encodeExport, formatInfo } from '../src/export.mjs';
import { DSD64_RATE } from '../src/audio-rates.mjs';

function signal(sampleRate, length) {
  const samples=Float32Array.from({length},(_,i)=> .3*Math.sin(2*Math.PI*220*i/sampleRate));
  return {sampleRate,length,numberOfChannels:2,getChannelData:()=>samples};
}

test('PCM export preserves 192 kHz and handles compressed FLAC frames beyond one-byte frame numbers', () => {
  assert.ok(formatInfo('flac').sampleRates.includes(192000));
  const buffer=signal(192000,4096*130);
  const wav=encodeExport(buffer,{format:'wav',bitDepth:24,dither:false}).bytes;
  assert.equal(new DataView(wav.buffer).getUint32(24,true),192000);
  const flac=encodeExport(buffer,{format:'flac',bitDepth:24,dither:false}).bytes;
  // 真压缩 FLAC 体积显著小于 WAV，且 STREAMINFO 含非零 MD5 校验与帧号 128 的双字节编码 (0xc2 0x80)
  assert.ok(flac.length < wav.length * 0.6, `expected compressed FLAC (${flac.length}) < 60% of WAV (${wav.length})`);
  const md5 = flac.subarray(26, 42);
  assert.ok(md5.some((b) => b !== 0), 'expected non-zero STREAMINFO MD5');
  const marker = Buffer.from([0xff, 0xf8, 0x70, 0x1c, 0xc2, 0x80]);
  assert.ok(Buffer.from(flac).indexOf(marker) >= 42, 'expected frame 128 header with two-byte UTF-8 frame number');
});

test('DSF contains a valid two-channel DSD64 header and modulated payload', () => {
  const dsf=encodeExport(signal(176400,3000),{format:'dsf'});
  const data=new DataView(dsf.bytes.buffer);
  assert.equal(new TextDecoder().decode(dsf.bytes.subarray(0,4)),'DSD ');
  assert.equal(data.getUint32(56,true),DSD64_RATE);
  assert.equal(data.getUint32(60,true),1);
  assert.equal(data.getBigUint64(64,true),48000n);
  assert.equal(data.getBigUint64(12,true),BigInt(dsf.bytes.length));
  assert.ok(new Set(dsf.bytes.slice(92,300)).size>8);
});

test('MP3 export format metadata is registered and built-in zero-FFmpeg encoder works', () => {
  const mp3 = formatInfo('mp3');
  assert.equal(mp3.name, 'MP3');
  assert.ok(mp3.sampleRates.includes(44100));
  assert.ok(mp3.sampleRates.includes(48000));
  assert.deepEqual(mp3.bitrates, [128, 192, 256, 320]);
  assert.equal(mp3.defaultBitrate, 320);
  const res = encodeExport(signal(44100, 4410), { format: 'mp3', audioBitrate: 320 });
  assert.equal(res.ext, 'mp3');
  assert.ok(res.bytes.length > 500, 'expected non-empty MP3 bitstream');
  assert.equal(res.bytes[0], 0xff);
  assert.equal(res.bytes[1] & 0xe0, 0xe0);
});
