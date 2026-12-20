// HARMONIA · 和律 v2.0.0 官方下载站交互脚本
// 负责操作系统自动检测、内置示范曲 Web Audio 频谱可视化播放器、7 屏实机展示与高清灯箱、以及一键复制。

const SCREENS = [
  {
    src: '/assets/screens/01-pro-console-workspace.png',
    title: 'Pro Console 专业主控台 & RPG 装备槽音轨',
    desc: '左侧每条 MIDI 音轨内置原创手绘像素乐器插画与实时音量动态能量条；底部 6 槽可拖拽 Insert FX 混音台、Master LUFS 实时响度计与随节拍起舞的 13 位像素伴舞同屏协同。'
  },
  {
    src: '/assets/screens/02-melodyne-vocal-studio.png',
    title: 'Docked Celemony Melodyne 人声精修工作台',
    desc: '停靠式音高气泡块、滑音/颤音/换气自动雕琢，无缝联动 OpenUtau .ustx 工程与 UTAU / DiffSinger 声库渲染管线，让虚拟歌声清澈咬字精准。'
  },
  {
    src: '/assets/screens/03-fl-rack-and-agent2.png',
    title: 'FL 步进音序器 & Super Music Agent 2.0',
    desc: '16 步经典步进机，每条乐器下方均配有可左右拖拽的实时增益条；右侧 Super Music Agent 2.0 具备 36 个结构化工具、SSE 流式思考、Full Access 自主编曲与多轮乐理自检。'
  },
  {
    src: '/assets/screens/04-boss-fabfilter-soundgoodizer.png',
    title: 'BOSS 像素压铸单块 × FabFilter Pro-Q × Soundgoodizer',
    desc: '像素风实体金属单块效果器完整呈现外壳、旋钮、脚踏开关与音频连线；配备 60fps FFT 实时频谱均衡器与四档 Soundgoodizer 音色激励旋钮。'
  },
  {
    src: '/assets/screens/05-kontakt-zunpet-keyboard.png',
    title: 'Kontakt 像素名片乐器库 & 狂放神主风 ZUN 号',
    desc: '全新小名片式像素插画乐器选择面板，点击耳机即奏爵士经典 The Lick 试听；为东方力量金属深度调校的 ZUN 号音源具备真实爆裂感与高音穿透力。'
  },
  {
    src: '/assets/screens/06-command-palette.png',
    title: '无鼠标全键盘编曲流 & Cmd+K 指令面板',
    desc: 'Q 长按延音写入、W 快速删除、E 剪刀裁剪，搭配彩色罗马数字调内级数钢琴键盘与毫秒响应的全局命令面板，笔记本触控板也能行云流水编曲。'
  },
  {
    src: '/assets/screens/07-pro-sampler-edm-slicer.png',
    title: 'Pro Sampler & EDM Glitch Slicer 专业采样切片机',
    desc: '拖拽导入本地音频采样，毫秒级波形起止精剪、瞬态切片分割与一键随机电音 Glitch 编排，并支持全部采样垫与效果槽位自由拖拽排序。'
  }
];

function detectPlatform() {
  const ua = (navigator.userAgent || '').toLowerCase();
  const plat = ((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '').toLowerCase();
  if (plat.includes('win') || ua.includes('windows')) return 'windows';
  if (plat.includes('mac') || ua.includes('mac os') || ua.includes('macintosh')) return 'macos';
  return 'macos';
}

function initPlatformCTA() {
  const os = detectPlatform();
  const osLabel = document.getElementById('detected-os-label');
  const primaryBtn = document.getElementById('primary-dl-btn');
  const primaryTitle = document.getElementById('primary-dl-title');
  const primaryMeta = document.getElementById('primary-dl-meta');
  const navBtn = document.getElementById('nav-download-btn');

  if (os === 'windows') {
    if (osLabel) osLabel.textContent = '已自动识别您的系统：Windows 64-bit';
    if (primaryBtn) primaryBtn.href = '/download/windows';
    if (primaryTitle) primaryTitle.textContent = '下载 Harmonia v2.0.0 (Windows 安装版)';
    if (primaryMeta) primaryMeta.textContent = 'Harmonia-Setup-x64.exe · 243 MB · Windows 10 / 11';
    if (navBtn) navBtn.href = '/download/windows';
  } else {
    if (osLabel) osLabel.textContent = '已自动识别您的系统：macOS (Apple Silicon)';
    if (primaryBtn) primaryBtn.href = '/download/macos';
    if (primaryTitle) primaryTitle.textContent = '下载 Harmonia v2.0.0 (macOS Apple Silicon)';
    if (primaryMeta) primaryMeta.textContent = 'Harmonia-2.0.0-macos-arm64.zip · 273 MB · macOS 14+';
    if (navBtn) navBtn.href = '/download/macos';
  }

  document.querySelectorAll('.dl-card').forEach((card) => {
    const isMatch = card.dataset.platform === os;
    card.classList.toggle('is-recommended', isMatch);
    const badge = card.querySelector('.rec-badge');
    if (badge) badge.hidden = !isMatch;
  });

  // Auto-select matching install guide tab
  activateGuide(os === 'windows' ? 'win' : 'mac');
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function initDemoDeck() {
  const audio = document.getElementById('demo-audio');
  const playBtn = document.getElementById('demo-play-btn');
  const seek = document.getElementById('demo-seek');
  const vol = document.getElementById('demo-vol');
  const curEl = document.getElementById('audio-current');
  const durEl = document.getElementById('audio-duration');
  const led = document.getElementById('deck-led');
  const canvas = document.getElementById('demo-visualizer');
  const cueBtns = Array.from(document.querySelectorAll('.cue-chip'));

  if (!audio || !playBtn || !canvas) return;
  const ctx2d = canvas.getContext('2d');
  audio.volume = Number(vol ? vol.value : 0.82);

  let audioCtx = null;
  let analyser = null;
  let freqData = null;
  let isSeeking = false;
  let phase = 0;

  function ensureWebAudio() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      audioCtx = new AudioCtx();
      const src = audioCtx.createMediaElementSource(audio);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;
      src.connect(analyser);
      analyser.connect(audioCtx.destination);
      freqData = new Uint8Array(analyser.frequencyBinCount);
    } catch {
      analyser = null;
    }
  }

  function syncPlayingUI() {
    const playing = !audio.paused && !audio.ended;
    playBtn.classList.toggle('is-playing', playing);
    playBtn.setAttribute('aria-label', playing ? '暂停示范曲' : '播放示范曲');
    if (led) {
      led.classList.toggle('led-playing', playing);
      led.classList.toggle('led-amber', !playing);
    }
  }

  function togglePlay() {
    ensureWebAudio();
    if (audio.paused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }

  playBtn.addEventListener('click', togglePlay);
  audio.addEventListener('play', syncPlayingUI);
  audio.addEventListener('pause', syncPlayingUI);
  audio.addEventListener('ended', syncPlayingUI);

  audio.addEventListener('loadedmetadata', () => {
    if (durEl && Number.isFinite(audio.duration)) {
      durEl.textContent = formatTime(audio.duration);
    }
  });

  audio.addEventListener('timeupdate', () => {
    if (curEl) curEl.textContent = formatTime(audio.currentTime);
    if (!isSeeking && seek && Number.isFinite(audio.duration) && audio.duration > 0) {
      seek.value = String(Math.round((audio.currentTime / audio.duration) * 1000));
    }
    let activeIdx = 0;
    cueBtns.forEach((btn, idx) => {
      const t = Number(btn.dataset.cue || 0);
      if (audio.currentTime >= t - 0.5) activeIdx = idx;
    });
    cueBtns.forEach((btn, idx) => btn.classList.toggle('active', idx === activeIdx));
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

  cueBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const sec = Number(btn.dataset.cue || 0);
      ensureWebAudio();
      audio.currentTime = sec;
      if (audio.paused) audio.play().catch(() => {});
    });
  });

  // Pixel hardware segmented spectrum analyzer
  function drawVisualizer() {
    requestAnimationFrame(drawVisualizer);
    const w = canvas.width;
    const h = canvas.height;
    ctx2d.clearRect(0, 0, w, h);

    // Subtle horizontal dB guide lines
    ctx2d.fillStyle = 'rgba(255,255,255,0.035)';
    for (let y = 16; y < h; y += 18) {
      ctx2d.fillRect(0, y, w, 1);
    }

    const bars = 40;
    const gap = 3;
    const barW = Math.floor((w - gap * (bars - 1)) / bars);
    const playing = !audio.paused && !audio.ended;

    if (analyser && freqData && playing) {
      analyser.getByteFrequencyData(freqData);
    }
    phase += playing ? 0.08 : 0.025;

    for (let i = 0; i < bars; i++) {
      let norm;
      if (analyser && freqData && playing) {
        const idx = Math.min(freqData.length - 1, Math.floor((i / bars) * (freqData.length * 0.82)));
        norm = freqData[idx] / 255;
      } else {
        // Gentle idle hardware wave
        const wave = Math.sin(phase + i * 0.34) * 0.5 + 0.5;
        const env = Math.sin((i / (bars - 1)) * Math.PI);
        norm = 0.08 + wave * env * 0.24;
      }

      const maxSegs = 12;
      const activeSegs = Math.max(1, Math.round(norm * maxSegs));
      const x = i * (barW + gap);
      const segH = 4;
      const segGap = 2;

      for (let s = 0; s < activeSegs; s++) {
        const y = h - (s + 1) * (segH + segGap);
        if (s >= 10) ctx2d.fillStyle = '#ff6289';
        else if (s >= 7) ctx2d.fillStyle = '#f5b84b';
        else if (s >= 4) ctx2d.fillStyle = '#5fd4ff';
        else ctx2d.fillStyle = '#3ee08e';
        ctx2d.fillRect(x, y, barW, segH);
      }
    }
  }

  drawVisualizer();
}

let currentSlide = 0;

function renderSlide(idx) {
  currentSlide = (idx + SCREENS.length) % SCREENS.length;
  const item = SCREENS[currentSlide];

  const img = document.getElementById('showcase-img');
  const title = document.getElementById('showcase-title');
  const desc = document.getElementById('showcase-desc');
  const counter = document.getElementById('showcase-counter');

  if (img) {
    img.src = item.src;
    img.alt = item.title;
  }
  if (title) title.textContent = item.title;
  if (desc) desc.textContent = item.desc;
  if (counter) counter.textContent = `${String(currentSlide + 1).padStart(2, '0')} / ${String(SCREENS.length).padStart(2, '0')}`;

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const active = Number(btn.dataset.slide) === currentSlide;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  document.querySelectorAll('.thumb-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.slide) === currentSlide);
  });

  const lb = document.getElementById('lightbox');
  if (lb && !lb.hidden) {
    syncLightbox();
  }
}

function syncLightbox() {
  const item = SCREENS[currentSlide];
  const img = document.getElementById('lb-img');
  const title = document.getElementById('lb-title');
  const desc = document.getElementById('lb-desc');
  const counter = document.getElementById('lb-counter');
  if (img) {
    img.src = item.src;
    img.alt = item.title;
  }
  if (title) title.textContent = item.title;
  if (desc) desc.textContent = item.desc;
  if (counter) counter.textContent = `${String(currentSlide + 1).padStart(2, '0')} / ${String(SCREENS.length).padStart(2, '0')}`;
}

function openLightbox(idx) {
  if (typeof idx === 'number') renderSlide(idx);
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

function initShowcase() {
  const filmstrip = document.getElementById('showcase-filmstrip');
  if (filmstrip) {
    filmstrip.innerHTML = SCREENS.map(
      (s, i) => `
      <button class="thumb-btn ${i === 0 ? 'active' : ''}" type="button" data-slide="${i}" aria-label="查看 ${s.title}">
        <img src="${s.src}" alt="${s.title}" loading="lazy" />
      </button>`
    ).join('');

    filmstrip.addEventListener('click', (e) => {
      const btn = e.target.closest('.thumb-btn');
      if (btn) renderSlide(Number(btn.dataset.slide));
    });
  }

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => renderSlide(Number(btn.dataset.slide)));
  });

  document.getElementById('slide-prev')?.addEventListener('click', () => renderSlide(currentSlide - 1));
  document.getElementById('slide-next')?.addEventListener('click', () => renderSlide(currentSlide + 1));
  document.getElementById('showcase-zoom')?.addEventListener('click', () => openLightbox(currentSlide));

  document.querySelectorAll('[data-lightbox-index]').forEach((el) => {
    el.addEventListener('click', () => openLightbox(Number(el.dataset.lightboxIndex || 0)));
  });

  document.getElementById('lightbox-close')?.addEventListener('click', closeLightbox);
  document.getElementById('lightbox-close-bg')?.addEventListener('click', closeLightbox);
  document.getElementById('lb-prev')?.addEventListener('click', () => renderSlide(currentSlide - 1));
  document.getElementById('lb-next')?.addEventListener('click', () => renderSlide(currentSlide + 1));

  document.addEventListener('keydown', (e) => {
    const lb = document.getElementById('lightbox');
    if (lb && !lb.hidden) {
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowLeft') renderSlide(currentSlide - 1);
      else if (e.key === 'ArrowRight') renderSlide(currentSlide + 1);
    }
  });
}

function activateGuide(key) {
  document.querySelectorAll('.guide-tab').forEach((btn) => {
    const active = btn.dataset.guide === key;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.guide-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.dataset.guidePanel === key);
  });
}

function initGuidesAndCopy() {
  document.querySelectorAll('.guide-tab').forEach((btn) => {
    btn.addEventListener('click', () => activateGuide(btn.dataset.guide));
  });

  document.querySelectorAll('.copy-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = btn.dataset.copy || '';
      if (!text) return;
      const orig = btn.textContent;
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = '已复制 ✓';
        btn.classList.add('copied');
        setTimeout(() => {
          btn.textContent = orig;
          btn.classList.remove('copied');
        }, 1600);
      } catch {
        btn.textContent = '请手动复制';
        setTimeout(() => {
          btn.textContent = orig;
        }, 1600);
      }
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initPlatformCTA();
  initDemoDeck();
  initShowcase();
  initGuidesAndCopy();
});
