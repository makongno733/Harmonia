// HARMONIA 独立语音控制模块（语音识别与大语言模型完全解耦）
// 优先使用本机/Web SpeechRecognition，并为本地 Whisper 或自定义语音识别服务预留统一 Provider 接口。

export class VoiceController {
  constructor({ lang = 'zh-CN', provider = null } = {}) {
    this.lang = lang;
    this.provider = provider; // 可扩展：{ start(onInterim, onFinal, onError), stop() }
    this.active = false;
    this._recognition = null;
  }

  static isSupported() {
    if (typeof window === 'undefined') return false;
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  setProvider(provider) {
    this.provider = provider;
  }

  start({ onInterim, onFinal, onState, onError } = {}) {
    if (this.active) {
      this.stop();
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

    const SpeechCtor = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechCtor) {
      onError?.(new Error('当前系统运行环境未启用内置语音识别，请直接输入文字指令或接入本地 Whisper 语音服务。'));
      return;
    }

    try {
      const rec = new SpeechCtor();
      rec.lang = this.lang;
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      let finalTranscript = '';
      rec.onstart = () => {
        this.active = true;
        onState?.(true);
      };
      rec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) finalTranscript += piece;
          else interim += piece;
        }
        if (interim || finalTranscript) onInterim?.(finalTranscript + interim);
      };
      rec.onerror = (event) => {
        this.active = false;
        onState?.(false);
        const reason = event.error === 'not-allowed'
          ? '麦克风权限被拒绝，请在系统隐私设置中允许 Harmonia 访问麦克风。'
          : event.error === 'no-speech'
            ? '未检测到语音输入，请重试。'
            : `语音识别暂不可用（${event.error || 'unknown'}），可直接键入文字指令。`;
        onError?.(new Error(reason));
      };
      rec.onend = () => {
        const wasActive = this.active;
        this.active = false;
        this._recognition = null;
        onState?.(false);
        if (wasActive && finalTranscript.trim()) {
          onFinal?.(finalTranscript.trim());
        }
      };

      this._recognition = rec;
      rec.start();
    } catch (error) {
      this.active = false;
      onState?.(false);
      onError?.(error);
    }
  }

  stop() {
    this.active = false;
    if (this.provider && typeof this.provider.stop === 'function') {
      try { this.provider.stop(); } catch {}
    }
    if (this._recognition) {
      try { this._recognition.stop(); } catch {}
      this._recognition = null;
    }
  }
}
