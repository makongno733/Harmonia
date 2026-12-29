// HARMONIA 独立语音控制模块（语音识别与大语言模型完全解耦）
// 优先使用桌面原生离线语音识别（Electron IPC -> macOS SFSpeechRecognizer / 可扩展本地 Whisper），
// 彻底规避 Electron 内置 Chromium Web Speech API 无 Google Key 导致的 network 报错。

function downsampleTo16k(floatChunks, inputRate) {
  let totalLen = 0;
  for (const c of floatChunks) totalLen += c.length;
  const merged = new Float32Array(totalLen);
  let off = 0;
  for (const c of floatChunks) {
    merged.set(c, off);
    off += c.length;
  }
  const targetRate = 16000;
  if (inputRate <= targetRate) return { samples: merged, sampleRate: inputRate };
  const ratio = inputRate / targetRate;
  const outLen = Math.max(1, Math.floor(merged.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(merged.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += merged[j];
    out[i] = sum / Math.max(1, end - start);
  }
  return { samples: out, sampleRate: targetRate };
}

function encodeMonoWav(samples, sampleRate = 16000) {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (offset, s) => { for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);
  let pos = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(pos, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    pos += 2;
  }
  return new Uint8Array(buffer);
}

export class VoiceController {
  constructor({ lang = 'zh-CN', provider = null } = {}) {
    this.lang = lang;
    this.provider = provider;
    this.active = false;
    this._starting = false;
    this._startSeq = 0;
    this._stream = null;
    this._ctx = null;
    this._proc = null;
    this._chunks = [];
    this._timer = 0;
    this._maxTimer = 0;
    this._callbacks = null;
    this._bridge = null;
  }

  setProvider(provider) {
    this.provider = provider;
  }

  async start({ bridge, onInterim, onFinal, onState, onError } = {}) {
    // 若正在请求麦克风权限时再次点击 -> 取消本次启动并回收资源
    if (this._starting) {
      this.stop();
      onState?.(false);
      return;
    }
    // 再次点击麦克风 -> 停止录音并开始本地转写（或停止自定义 provider）
    if (this.active) {
      if (this.provider && typeof this.provider.start === 'function') {
        try { this.provider.stop?.(); } catch {}
        this.active = false;
        onState?.(false);
        return;
      }
      await this.stopAndTranscribe();
      return;
    }

    if (this.provider && typeof this.provider.start === 'function') {
      this.active = true;
      onState?.(true);
      this.provider.start(
        (text) => onInterim?.(text),
        (text) => { this.active = false; onState?.(false); onFinal?.(text); },
        (err) => { this.active = false; onState?.(false); onError?.(err); }
      );
      return;
    }

    if (!bridge?.transcribeVoice) {
      onError?.(new Error('原生本地语音识别需要在桌面应用中使用，请直接键入文字指令。'));
      return;
    }

    this._starting = true;
    const seq = ++this._startSeq;
    let stream = null;
    let ctx = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      if (seq !== this._startSeq) {
        try { stream.getTracks().forEach((t) => t.stop()); } catch {}
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      const chunks = [];
      proc.onaudioprocess = (ev) => {
        if (!this.active) return;
        const input = ev.inputBuffer.getChannelData(0);
        chunks.push(new Float32Array(input));
      };
      source.connect(proc);
      // 通过 0 增益静音节点连接输出，防止麦克风声音从扬声器回授产生啸叫/杂音干扰识别
      const silentSink = ctx.createGain();
      silentSink.gain.value = 0;
      proc.connect(silentSink);
      silentSink.connect(ctx.destination);

      this._starting = false;
      this.active = true;
      this._stream = stream;
      this._ctx = ctx;
      this._proc = proc;
      this._chunks = chunks;
      this._bridge = bridge;
      this._callbacks = { onInterim, onFinal, onState, onError };

      const startedAt = Date.now();
      onState?.(true);
      onInterim?.('正在录音 0.0s · 说完后再点一次麦克风开始识别…');
      this._timer = setInterval(() => {
        if (!this.active) return;
        const sec = ((Date.now() - startedAt) / 1000).toFixed(1);
        onInterim?.(`正在录音 ${sec}s · 说完后再点一次麦克风开始识别…`);
      }, 200);
      // 最长自动录 15 秒
      this._maxTimer = setTimeout(() => {
        if (this.active) this.stopAndTranscribe();
      }, 15000);
    } catch (error) {
      try { stream?.getTracks().forEach((t) => t.stop()); } catch {}
      try { ctx?.close(); } catch {}
      this.stop();
      const msg = error?.name === 'NotAllowedError'
        ? '麦克风权限被拒绝，请在系统设置中允许 Harmonia 访问麦克风。'
        : `无法打开麦克风：${error?.message || error}`;
      onError?.(new Error(msg));
    }
  }

  async stopAndTranscribe() {
    if (!this.active) return;
    const { _chunks: chunks, _ctx: ctx, _bridge: bridge, _callbacks: cbs } = this;
    const sampleRate = ctx?.sampleRate || 44100;
    this.stop();
    cbs?.onState?.(false);

    if (!chunks || !chunks.length) {
      cbs?.onError?.(new Error('录音时间过短，请重试。'));
      return;
    }

    cbs?.onInterim?.('正在本地离线识别语音…');
    try {
      const { samples, sampleRate: outRate } = downsampleTo16k(chunks, sampleRate);
      // 检测是否几乎完全静音
      let peak = 0;
      for (let i = 0; i < samples.length; i++) {
        const a = Math.abs(samples[i]);
        if (a > peak) peak = a;
      }
      if (peak < 0.002) {
        cbs?.onInterim?.('');
        cbs?.onError?.(new Error('未检测到清晰人声，请靠近麦克风重试。'));
        return;
      }
      // 自动归一化录音音量，让轻声说话也能清晰识别
      const normGain = Math.min(8, 0.85 / peak);
      for (let i = 0; i < samples.length; i++) {
        samples[i] = Math.max(-1, Math.min(1, samples[i] * normGain));
      }
      const wavBytes = encodeMonoWav(samples, outRate);
      const res = await bridge.transcribeVoice({ wavBytes, lang: this.lang });
      if (!res?.ok) throw new Error(res?.error || '语音转写失败');
      const text = String(res.text || '').trim();
      if (!text) {
        cbs?.onInterim?.('');
        cbs?.onError?.(new Error('未能识别出文字内容，请说得更清晰一些再试。'));
        return;
      }
      cbs?.onFinal?.(text);
    } catch (error) {
      cbs?.onInterim?.('');
      cbs?.onError?.(error);
    }
  }

  stop() {
    this._startSeq += 1;
    this._starting = false;
    this.active = false;
    try { this.provider?.stop?.(); } catch {}
    if (this._timer) { clearInterval(this._timer); this._timer = 0; }
    if (this._maxTimer) { clearTimeout(this._maxTimer); this._maxTimer = 0; }
    if (this._proc) { try { this._proc.disconnect(); } catch {} this._proc = null; }
    if (this._ctx) { try { this._ctx.close(); } catch {} this._ctx = null; }
    if (this._stream) {
      try { this._stream.getTracks().forEach((t) => t.stop()); } catch {}
      this._stream = null;
    }
    this._chunks = [];
  }
}
