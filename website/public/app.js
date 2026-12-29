// HARMONIA · 和律 v2.2.1 — Minimalist Studio Workstation Interactions
// Auto-OS binary targeting, 64-band RTA analyzer with peak-hold, 8-view workstation switcher & lightbox.

const SCREENS = [
  {
    src: '/assets/screens/08-vocal-studio-stage.png',
    title: 'VOCAL STUDIO · 全新极简高自动化歌姬舞台与 14 款大师调音风格',
    desc: '多歌姬全明星画廊（兼容本机重音 Teto、AI 神经歌姬、多语开源声库 + 4 位开箱即唱原创歌姬），内置 14 款实时轮廓图大师调音风格、2D 声线情绪 XY 调音盘、智能免空格分词填词与一键智能和声。'
  },
  {
    src: '/assets/screens/01-pro-console-workspace.png',
    title: 'PRO CONSOLE · 6 槽 Insert FX 混音台与像素乐器音轨',
    desc: '左侧每条音轨内置原创像素乐器插画与实时动态能量条（可横拉调增益、上下拖排位）；底部 6 槽可拖拽 Insert FX、Master LUFS 响度计与顶部迷你实时频谱 LCD 同屏协同。'
  },
  {
    src: '/assets/screens/02-pitch-vocal-studio.png',
    title: 'PITCH STUDIO · 底部停靠式人声音高精修工作台',
    desc: '有机波形音高气泡、自动滑音与换气雕琢；开放兼容 .ustx 开源歌声工程格式双向互导与本地歌声合成后台预测渲染。'
  },
  {
    src: '/assets/screens/03-step-rack-and-agent.png',
    title: '16-STEP RACK & SUPER MUSIC AGENT 2.0',
    desc: '16 步步进音序器（每条乐器下方可直接左右拖拉调节实时增益）；右侧 36 工具自主编曲 Agent 支持 SSE 流式思考链、权限控制与多轮乐理自检。'
  },
  {
    src: '/assets/screens/04-stompbox-fft-eq-rack.png',
    title: '压铸大旋钮实体单块 × 8 段实时 FFT 均衡 × SG-1 激励器',
    desc: '9 款原创压铸金属单块配备 44–66px 超大拉丝铝旋钮、11 刻度发光环、四角螺钉与一键 A/B 干湿直通对比，集成 60fps 实时 FFT 参量均衡与 88px 阳极金动态激励主旋钮。'
  },
  {
    src: '/assets/screens/05-instrument-rack-keyboard.png',
    title: '像素名片音源机架 · 复古铜管主音与 2 八度试听琴键',
    desc: '像素立绘名片式乐器选择面板，内置 2 八度实时试听琴键与经典乐句试听；深度调校的高穿透复古铜管合成内核具备强劲主音表现力。'
  },
  {
    src: '/assets/screens/06-command-palette.png',
    title: '无鼠标全键盘编曲流 & CMD+K 全局指令面板',
    desc: 'Q 长按延音写入、W 快速删除、E 剪刀裁剪，搭配罗马数字彩色调式键盘与全局命令面板，脱离鼠标也能保持高速精密编曲。'
  },
  {
    src: '/assets/screens/07-pro-sampler-edm-slicer.png',
    title: 'PRO SAMPLER & EDM GLITCH SLICER 专业采样切片机',
    desc: '拖入本地音频或抓取工程音轨，支持毫秒级波形精剪、瞬态/节拍切分、16 枚可互换打击垫与 6 套电音随机切片重排引擎。'
  }
];

function detectPlatform() {
  const ua = (navigator.userAgent || '').toLowerCase();
  const plat = ((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '').toLowerCase();
  if (plat.includes('win') || ua.includes('windows')) return 'windows';
  return 'macos';
}

function initPlatformTargeting() {
  const os = detectPlatform();
  const meta = document.getElementById('detected-os-meta');
  const pBtn = document.getElementById('primary-dl-btn');
  const pTitle = document.getElementById('primary-dl-title');
  const pMeta = document.getElementById('primary-dl-meta');
  const sBtn = document.getElementById('secondary-dl-btn');
  const sTitle = document.getElementById('secondary-dl-title');
  const sMeta = document.getElementById('secondary-dl-meta');
  const navBtn = document.getElementById('nav-dl-btn');

  if (os === 'windows') {
    if (meta) meta.textContent = 'EDITION 2.2.1 · MIT OPEN SOURCE · DETECTED WINDOWS X64';
    if (pBtn) pBtn.href = '/download/windows';
    if (pTitle) pTitle.textContent = '下载 Windows x64 安装版';
    if (pMeta) pMeta.textContent = 'v2.2.1 · 247 MB';
    if (sBtn) sBtn.href = '/download/macos';
    if (sTitle) sTitle.textContent = 'macOS (.dmg)';
    if (sMeta) sMeta.textContent = '281 MB';
    if (navBtn) navBtn.href = '/download/windows';
  } else {
    if (meta) meta.textContent = 'EDITION 2.2.1 · MIT OPEN SOURCE · DETECTED MACOS APPLE SILICON';
    if (pBtn) pBtn.href = '/download/macos';
    if (pTitle) pTitle.textContent = '下载 macOS (.dmg)';
    if (pMeta) pMeta.textContent = 'v2.2.1 · 281 MB';
    if (sBtn) sBtn.href = '/download/windows';
    if (sTitle) sTitle.textContent = 'Windows x64 安装版';
    if (sMeta) sMeta.textContent = '247 MB';
    if (navBtn) navBtn.href = '/download/macos';
  }

  document.querySelectorAll('.rt-row').forEach((row) => {
    const match = row.dataset.platform === os;
    row.classList.toggle('is-recommended', match);
    const badge = row.querySelector('.rec-tag');
    if (badge) badge.hidden = !match;
    const actBtn = row.querySelector('.btn-row');
    if (actBtn) {
      actBtn.classList.toggle('btn-alabaster', match);
      actBtn.classList.toggle('btn-hairline', !match);
    }
  });

  activateGuide(os === 'windows' ? 'win' : 'mac');
}

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function initReferenceDeck() {
  const audio = document.getElementById('demo-audio');
  const playBtn = document.getElementById('demo-play-btn');
  const seek = document.getElementById('demo-seek');
  const vol = document.getElementById('demo-vol');
  const curEl = document.getElementById('audio-current');
  const durEl = document.getElementById('audio-duration');
  const led = document.getElementById('deck-led');
  const canvas = document.getElementById('demo-visualizer');
  const cueBtns = Array.from(document.querySelectorAll('.cue-btn'));

  if (!audio || !playBtn || !canvas) return;
  const ctx2d = canvas.getContext('2d');
  audio.volume = Number(vol ? vol.value : 0.82);

  let audioCtx = null;
  let analyser = null;
  let freqData = null;
  let isSeeking = false;
  let tPhase = 0;
  const BANDS = 64;
  const peaks = new Float32Array(BANDS);

  function ensureWebAudio() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      audioCtx = new AC();
      const src = audioCtx.createMediaElementSource(audio);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.8;
      src.connect(analyser);
      analyser.connect(audioCtx.destination);
      freqData = new Uint8Array(analyser.frequencyBinCount);
    } catch {
      analyser = null;
    }
  }

  function syncPlayState() {
    const playing = !audio.paused && !audio.ended;
    playBtn.classList.toggle('is-playing', playing);
    playBtn.setAttribute('aria-label', playing ? '暂停试听' : '播放试听');
    if (led) led.classList.toggle('live', playing);
  }

  playBtn.addEventListener('click', () => {
    ensureWebAudio();
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  });

  audio.addEventListener('play', syncPlayState);
  audio.addEventListener('pause', syncPlayState);
  audio.addEventListener('ended', syncPlayState);

  audio.addEventListener('loadedmetadata', () => {
    if (durEl && Number.isFinite(audio.duration)) durEl.textContent = formatTime(audio.duration);
  });

  audio.addEventListener('timeupdate', () => {
    if (curEl) curEl.textContent = formatTime(audio.currentTime);
    if (!isSeeking && seek && Number.isFinite(audio.duration) && audio.duration > 0) {
      seek.value = String(Math.round((audio.currentTime / audio.duration) * 1000));
    }
    let activeIdx = 0;
    cueBtns.forEach((b, i) => {
      if (audio.currentTime >= Number(b.dataset.cue || 0) - 0.4) activeIdx = i;
    });
    cueBtns.forEach((b, i) => b.classList.toggle('active', i === activeIdx));
  });

  if (seek) {
    seek.addEventListener('input', () => {
      isSeeking = true;
      if (Number.isFinite(audio.duration) && curEl) {
        curEl.textContent = formatTime((Number(seek.value) / 1000) * audio.duration);
      }
    });
    seek.addEventListener('change', () => {
      if (Number.isFinite(audio.duration)) {
        audio.currentTime = (Number(seek.value) / 1000) * audio.duration;
      }
      isSeeking = false;
    });
  }

  if (vol) {
    vol.addEventListener('input', () => {
      audio.volume = Number(vol.value);
    });
  }

  cueBtns.forEach((b) => {
    b.addEventListener('click', () => {
      ensureWebAudio();
      audio.currentTime = Number(b.dataset.cue || 0);
      if (audio.paused) audio.play().catch(() => {});
    });
  });

  // Precision 64-band monochrome + amber peak-hold studio RTA
  function renderRTA() {
    requestAnimationFrame(renderRTA);
    const w = canvas.width;
    const h = canvas.height;
    ctx2d.clearRect(0, 0, w, h);

    ctx2d.fillStyle = 'rgba(255,255,255,0.06)';
    ctx2d.fillRect(0, Math.floor(h * 0.25), w, 1);
    ctx2d.fillRect(0, Math.floor(h * 0.55), w, 1);
    ctx2d.fillRect(0, Math.floor(h * 0.82), w, 1);

    const playing = !audio.paused && !audio.ended;
    if (analyser && freqData && playing) {
      analyser.getByteFrequencyData(freqData);
    }
    tPhase += playing ? 0.06 : 0.018;

    const gap = 3;
    const barW = Math.max(2, (w - gap * (BANDS - 1)) / BANDS);

    for (let i = 0; i < BANDS; i++) {
      let val;
      if (analyser && freqData && playing) {
        const bin = Math.min(freqData.length - 1, Math.floor(Math.pow(i / BANDS, 1.35) * (freqData.length * 0.85)));
        val = freqData[bin] / 255;
      } else {
        const env = Math.sin((i / (BANDS - 1)) * Math.PI);
        const ripple = (Math.sin(tPhase + i * 0.24) * 0.5 + 0.5) * 0.16;
        val = 0.04 + env * (0.08 + ripple);
      }

      if (val > peaks[i]) peaks[i] = val;
      else peaks[i] = Math.max(val, peaks[i] - 0.009);

      const x = i * (barW + gap);
      const barH = Math.max(2, val * (h - 6));
      const y = h - barH;

      ctx2d.fillStyle = playing ? 'rgba(242, 242, 239, 0.82)' : 'rgba(242, 242, 239, 0.22)';
      ctx2d.fillRect(x, y, barW, barH);

      const peakY = Math.max(1, h - Math.max(3, peaks[i] * (h - 6)) - 2);
      ctx2d.fillStyle = playing ? '#c8a96e' : 'rgba(200, 169, 110, 0.45)';
      ctx2d.fillRect(x, peakY, barW, 2);
    }
  }

  renderRTA();
}

let slideIndex = 0;

function setSlide(idx) {
  slideIndex = (idx + SCREENS.length) % SCREENS.length;
  const s = SCREENS[slideIndex];
  const label = `${String(slideIndex + 1).padStart(2, '0')} / ${String(SCREENS.length).padStart(2, '0')}`;

  const img = document.getElementById('stage-img');
  const title = document.getElementById('stage-title');
  const desc = document.getElementById('stage-desc');
  const counter = document.getElementById('stage-counter');

  if (img) {
    img.src = s.src;
    img.alt = s.title;
  }
  if (title) title.textContent = s.title;
  if (desc) desc.textContent = s.desc;
  if (counter) counter.textContent = label;

  document.querySelectorAll('.stage-tab').forEach((btn) => {
    const active = Number(btn.dataset.slide) === slideIndex;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  const lb = document.getElementById('lightbox');
  if (lb && !lb.hidden) syncLightbox();
}

function syncLightbox() {
  const s = SCREENS[slideIndex];
  const img = document.getElementById('lb-img');
  const title = document.getElementById('lb-title');
  const desc = document.getElementById('lb-desc');
  const counter = document.getElementById('lb-counter');
  if (img) {
    img.src = s.src;
    img.alt = s.title;
  }
  if (title) title.textContent = s.title;
  if (desc) desc.textContent = s.desc;
  if (counter) counter.textContent = `${String(slideIndex + 1).padStart(2, '0')} / ${String(SCREENS.length).padStart(2, '0')}`;
}

function openLightbox() {
  const lb = document.getElementById('lightbox');
  if (!lb) return;
  syncLightbox();
  lb.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeLightbox() {
  const lb = document.getElementById('lightbox');
  if (!lb) return;
  lb.hidden = true;
  document.body.style.overflow = '';
}

function initWorkstationStage() {
  document.querySelectorAll('.stage-tab').forEach((btn) => {
    btn.addEventListener('click', () => setSlide(Number(btn.dataset.slide)));
  });
  document.getElementById('slide-prev')?.addEventListener('click', () => setSlide(slideIndex - 1));
  document.getElementById('slide-next')?.addEventListener('click', () => setSlide(slideIndex + 1));
  document.getElementById('stage-zoom')?.addEventListener('click', openLightbox);
  document.getElementById('stage-img-trigger')?.addEventListener('click', openLightbox);
  document.getElementById('lb-close')?.addEventListener('click', closeLightbox);
  document.getElementById('lb-close-bg')?.addEventListener('click', closeLightbox);
  document.getElementById('lb-prev')?.addEventListener('click', () => setSlide(slideIndex - 1));
  document.getElementById('lb-next')?.addEventListener('click', () => setSlide(slideIndex + 1));

  document.addEventListener('keydown', (e) => {
    const lb = document.getElementById('lightbox');
    if (lb && !lb.hidden) {
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowLeft') setSlide(slideIndex - 1);
      else if (e.key === 'ArrowRight') setSlide(slideIndex + 1);
    }
  });
}

function activateGuide(key) {
  document.querySelectorAll('.v-tab').forEach((btn) => {
    const active = btn.dataset.guide === key;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.v-panel').forEach((p) => {
    p.classList.toggle('active', p.dataset.guidePanel === key);
  });
}

function initGuidesAndCopy() {
  document.querySelectorAll('.v-tab').forEach((btn) => {
    btn.addEventListener('click', () => activateGuide(btn.dataset.guide));
  });

  document.querySelectorAll('.copy-mini').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = btn.dataset.copy || '';
      if (!text) return;
      const orig = btn.textContent;
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = 'COPIED';
        btn.classList.add('copied');
        setTimeout(() => {
          btn.textContent = orig;
          btn.classList.remove('copied');
        }, 1500);
      } catch {
        btn.textContent = 'ERR';
        setTimeout(() => {
          btn.textContent = orig;
        }, 1500);
      }
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initPlatformTargeting();
  initReferenceDeck();
  initWorkstationStage();
  initGuidesAndCopy();
});
