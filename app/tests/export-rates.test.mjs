import assert from 'node:assert/strict';
import test from 'node:test';
import { encodeExport, formatInfo } from '../src/export.mjs';
import { DSD64_RATE } from '../src/audio-rates.mjs';

function signal(sampleRate, length) {
  const samples=Float32Array.from({length},(_,i)=> .3*Math.sin(2*Math.PI*220*i/sampleRate));
  return {sampleRate,length,numberOfChannels:2,getChannelData:()=>samples};
}

test('PCM export preserves 192 kHz and handles FLAC frames beyond one-byte frame numbers', () => {
  assert.ok(formatInfo('flac').sampleRates.includes(192000));
  const buffer=signal(192000,4096*130);
  const wav=encodeExport(buffer,{format:'wav',bitDepth:24,dither:false}).bytes;
  assert.equal(new DataView(wav.buffer).getUint32(24,true),192000);
  const flac=encodeExport(buffer,{format:'flac',bitDepth:24,dither:false}).bytes;
  const frame128=42+128*(4096*6+12);
  assert.deepEqual([...flac.slice(frame128,frame128+6)],[0xff,0xf8,0x70,0x1c,0xc2,0x80]);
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

test('MP3 export format metadata is registered with standard bitrates and sample rates', () => {
  const mp3 = formatInfo('mp3');
  assert.equal(mp3.name, 'MP3');
  assert.ok(mp3.sampleRates.includes(44100));
  assert.ok(mp3.sampleRates.includes(48000));
  assert.deepEqual(mp3.bitrates, [128, 192, 256, 320]);
  assert.equal(mp3.defaultBitrate, 320);
  assert.throws(() => encodeExport(signal(44100, 1024), { format: 'mp3' }), /MP3/);
});
