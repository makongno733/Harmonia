// HARMONIA 原创像素艺术资产库（全部采用 crispEdges 逐像素绘制，无外部依赖）
// 包含：
// 1. BOSS 风格启发但属于 Harmonia 原创工业设计的单块效果器像素图标、脚踏垫、接口与信号连线
// 2. 左侧乐器音轨槽专属像素乐器插画（按具体 MIDI 乐器类型精准匹配）

/**
 * 单块效果器主题配置：外壳主色、高光色、暗部色、指示灯色、机身型号编号、像素徽标 SVG。
 * 视觉上各自拥有鲜明辨识度，同时保持整体专业工作室调性。
 */
export const PEDAL_THEMES = Object.freeze({
  gate: {
    code: 'HN-2',
    series: 'Noise Suppressor',
    name: 'GATE',
    cn: '降噪门',
    body: '#c8d0dc',
    bodyLight: '#eef3fa',
    bodyDark: '#6c7686',
    deck: '#161920',
    plateBg: '#1c2028',
    accent: '#7cd8ff',
    led: '#ff3b30',
    lightBody: true,
    badge: `
      <rect x="2" y="2" width="2" height="10" fill="#7cd8ff"/>
      <rect x="20" y="2" width="2" height="10" fill="#7cd8ff"/>
      <rect x="4" y="3" width="16" height="1" fill="#566171"/>
      <rect x="6" y="6" width="2" height="4" fill="#5cd6ff"/>
      <rect x="9" y="4" width="2" height="6" fill="#eef3fa"/>
      <rect x="12" y="7" width="2" height="3" fill="#5cd6ff"/>
      <rect x="15" y="9" width="3" height="1" fill="#566171"/>
      <rect x="4" y="10" width="16" height="1" fill="#232830"/>
    `
  },
  comp: {
    code: 'HC-3',
    series: 'Compression Sustainer',
    name: 'COMP',
    cn: '压缩器',
    body: '#1e5ba8',
    bodyLight: '#4389e0',
    bodyDark: '#0f3363',
    deck: '#111d30',
    plateBg: '#0d2242',
    accent: '#8cd0ff',
    led: '#ff3b30',
    badge: `
      <rect x="2" y="10" width="20" height="1" fill="#7ec4ff" opacity=".5"/>
      <rect x="3" y="9" width="2" height="1" fill="#7ec4ff"/>
      <rect x="5" y="7" width="2" height="2" fill="#7ec4ff"/>
      <rect x="7" y="5" width="2" height="2" fill="#b3e0ff"/>
      <rect x="9" y="4" width="4" height="2" fill="#ffffff"/>
      <rect x="13" y="4" width="4" height="1" fill="#7ec4ff"/>
      <rect x="17" y="3" width="4" height="1" fill="#47b8ff"/>
      <rect x="11" y="6" width="1" height="4" fill="#47b8ff" opacity=".6"/>
    `
  },
  amp: {
    code: 'HD-1',
    series: 'Distortion / Amp',
    name: 'DISTORTION',
    cn: '失真音箱',
    body: '#e66314',
    bodyLight: '#ff9040',
    bodyDark: '#8c3504',
    deck: '#17110d',
    plateBg: '#24140a',
    accent: '#ffd584',
    led: '#ff3224',
    badge: `
      <rect x="2" y="2" width="20" height="10" fill="#1b110c"/>
      <rect x="3" y="3" width="18" height="8" fill="#3a2417"/>
      <rect x="5" y="4" width="2" height="2" fill="#ff9040"/><rect x="9" y="4" width="2" height="2" fill="#ff9040"/>
      <rect x="13" y="4" width="2" height="2" fill="#ff9040"/><rect x="17" y="4" width="2" height="2" fill="#ff9040"/>
      <rect x="5" y="8" width="2" height="2" fill="#e66314"/><rect x="9" y="8" width="2" height="2" fill="#e66314"/>
      <rect x="13" y="8" width="2" height="2" fill="#e66314"/><rect x="17" y="8" width="2" height="2" fill="#e66314"/>
      <rect x="10" y="6" width="4" height="2" fill="#ffd584"/>
    `
  },
  chorus: {
    code: 'HCE-2',
    series: 'Super Chorus',
    name: 'CHORUS',
    cn: '立体合唱',
    body: '#178fb2',
    bodyLight: '#45c3e6',
    bodyDark: '#0b4f66',
    deck: '#0e2028',
    plateBg: '#0b2f3d',
    accent: '#9cf5ff',
    led: '#ff3b30',
    badge: `
      <rect x="2" y="7" width="3" height="2" fill="#8cf2ff"/><rect x="5" y="5" width="3" height="2" fill="#8cf2ff"/>
      <rect x="8" y="3" width="3" height="2" fill="#ffffff"/><rect x="11" y="5" width="3" height="2" fill="#8cf2ff"/>
      <rect x="14" y="7" width="3" height="2" fill="#8cf2ff"/><rect x="17" y="5" width="3" height="2" fill="#8cf2ff"/>
      <rect x="4" y="9" width="3" height="2" fill="#2eb2c9"/><rect x="7" y="7" width="3" height="2" fill="#2eb2c9"/>
      <rect x="10" y="5" width="3" height="2" fill="#40f0ff"/><rect x="13" y="7" width="3" height="2" fill="#2eb2c9"/>
      <rect x="16" y="9" width="4" height="2" fill="#2eb2c9"/>
    `
  },
  phaser: {
    code: 'HPH-3',
    series: 'Phase Shifter',
    name: 'PHASER',
    cn: '全通相位',
    body: '#1c9154',
    bodyLight: '#41c782',
    bodyDark: '#0d4f2c',
    deck: '#0e2117',
    plateBg: '#0a301c',
    accent: '#98f7c7',
    led: '#ff3b30',
    badge: `
      <rect x="8" y="2" width="8" height="1" fill="#8df5c3"/>
      <rect x="6" y="3" width="2" height="2" fill="#8df5c3"/><rect x="16" y="3" width="2" height="2" fill="#8df5c3"/>
      <rect x="5" y="5" width="2" height="4" fill="#36ad7b"/><rect x="17" y="5" width="2" height="4" fill="#36ad7b"/>
      <rect x="9" y="5" width="6" height="4" fill="#104730"/>
      <rect x="10" y="6" width="4" height="2" fill="#4dff9a"/>
      <rect x="6" y="9" width="2" height="2" fill="#8df5c3"/><rect x="16" y="9" width="2" height="2" fill="#8df5c3"/>
      <rect x="8" y="11" width="8" height="1" fill="#8df5c3"/>
    `
  },
  tremolo: {
    code: 'HTR-2',
    series: 'Super Tremolo',
    name: 'TREMOLO',
    cn: '振幅颤音',
    body: '#d69d18',
    bodyLight: '#f7c948',
    bodyDark: '#7d5606',
    deck: '#211909',
    plateBg: '#302206',
    accent: '#fff0a8',
    led: '#ff3b30',
    badge: `
      <rect x="2" y="6" width="2" height="2" fill="#ffe38a"/>
      <rect x="5" y="4" width="2" height="6" fill="#ffd24d"/>
      <rect x="8" y="2" width="2" height="10" fill="#ffffff"/>
      <rect x="11" y="5" width="2" height="4" fill="#d9a938"/>
      <rect x="14" y="3" width="2" height="8" fill="#ffd24d"/>
      <rect x="17" y="5" width="2" height="4" fill="#d9a938"/>
      <rect x="20" y="6" width="2" height="2" fill="#ffe38a"/>
    `
  },
  delay: {
    code: 'HDM-2',
    series: 'Analog Delay',
    name: 'DELAY',
    cn: '磁带延迟',
    body: '#b5223e',
    bodyLight: '#e64968',
    bodyDark: '#660e20',
    deck: '#210f15',
    plateBg: '#360d18',
    accent: '#ffb3c4',
    led: '#ff3b30',
    badge: `
      <rect x="3" y="3" width="4" height="8" fill="#ffffff"/>
      <rect x="9" y="4" width="3" height="6" fill="#ff9eb5"/>
      <rect x="14" y="5" width="3" height="4" fill="#d14b6a"/>
      <rect x="19" y="6" width="2" height="2" fill="#ff4f79"/>
    `
  },
  eq: {
    code: 'HGE-7',
    series: 'Graphic Equalizer',
    name: 'EQUALIZER',
    cn: '参数均衡',
    body: '#bfc7d4',
    bodyLight: '#e5ebf5',
    bodyDark: '#646e7d',
    deck: '#161a21',
    plateBg: '#1c2029',
    accent: '#f5be58',
    led: '#ff3b30',
    lightBody: true,
    badge: `
      <rect x="3" y="2" width="2" height="10" fill="#232830"/><rect x="2" y="4" width="4" height="2" fill="#f0b857"/>
      <rect x="9" y="2" width="2" height="10" fill="#232830"/><rect x="8" y="7" width="4" height="2" fill="#e8effa"/>
      <rect x="15" y="2" width="2" height="10" fill="#232830"/><rect x="14" y="3" width="4" height="2" fill="#f0b857"/>
      <rect x="20" y="2" width="2" height="10" fill="#232830"/><rect x="19" y="6" width="4" height="2" fill="#e8effa"/>
    `
  },
  reverb: {
    code: 'HRV-6',
    series: 'Studio Reverb',
    name: 'REVERB',
    cn: '空间混响',
    body: '#55468f',
    bodyLight: '#806ec7',
    bodyDark: '#2c2254',
    deck: '#161229',
    plateBg: '#1f183d',
    accent: '#d6c4ff',
    led: '#ff3b30',
    badge: `
      <rect x="3" y="10" width="18" height="2" fill="#cbb5ff"/>
      <rect x="5" y="5" width="2" height="5" fill="#8363cc"/><rect x="17" y="5" width="2" height="5" fill="#8363cc"/>
      <rect x="7" y="3" width="10" height="2" fill="#cbb5ff"/>
      <rect x="9" y="6" width="6" height="4" fill="#352261"/>
      <rect x="11" y="7" width="2" height="2" fill="#ffffff"/>
    `
  },
  goodizer: {
    code: 'HSG-1',
    series: 'Maximus Exciter',
    name: 'SOUNDGOODIZER',
    cn: '听感魔术师',
    body: '#b87d1a',
    bodyLight: '#f5c656',
    bodyDark: '#593906',
    deck: '#1b150c',
    plateBg: '#261b0b',
    accent: '#ffe28f',
    led: '#ffcc44',
    badge: `
      <rect x="8" y="2" width="8" height="10" fill="#f5c656"/>
      <rect x="10" y="4" width="4" height="6" fill="#1b150c"/>
      <rect x="11" y="5" width="2" height="4" fill="#fff2b8"/>
    `
  }
});

export function pedalBadgeSvg(pedalId) {
  const theme = PEDAL_THEMES[pedalId] || PEDAL_THEMES.eq;
  return `<svg class="stomp-badge-svg" viewBox="0 0 24 14" shape-rendering="crispEdges" aria-hidden="true">${theme.badge}</svg>`;
}

/** 像素风格 1/4 英寸单块输入/输出插头 + 编织跳线（用于效果器之间连接） */
export function pixelPatchCableSvg(active = false) {
  const wire = active ? '#e5a952' : '#4a5260';
  const wireHi = active ? '#ffe2a3' : '#657082';
  return `<svg class="stomp-cable-svg ${active ? 'active' : ''}" viewBox="0 0 28 24" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="0" y="9" width="4" height="6" fill="#8e99aa"/>
    <rect x="1" y="10" width="2" height="2" fill="#d3dce8"/>
    <rect x="4" y="8" width="4" height="8" fill="#232830"/>
    <rect x="5" y="9" width="2" height="6" fill="#3b4350"/>
    <rect x="8" y="11" width="12" height="3" fill="${wire}"/>
    <rect x="9" y="11" width="10" height="1" fill="${wireHi}"/>
    <rect x="20" y="8" width="4" height="8" fill="#232830"/>
    <rect x="21" y="9" width="2" height="6" fill="#3b4350"/>
    <rect x="24" y="9" width="4" height="6" fill="#8e99aa"/>
    <rect x="25" y="10" width="2" height="2" fill="#d3dce8"/>
  </svg>`;
}

/** 像素风格 BOSS 灵感单块脚踏胶垫 + 金属铰链 + 中央凹雕徽牌 + 标志性底部防滑银色大拇指螺钉 */
export function stompFootswitchSvg(pedalId, on) {
  const theme = PEDAL_THEMES[pedalId] || PEDAL_THEMES.eq;
  const ledFill = on ? theme.led : '#332424';
  const ledCore = on ? '#ffffff' : '#4d3737';
  return `<svg class="stomp-treadle-svg" viewBox="0 0 104 48" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true">
    <!-- 顶部黑色转轴折痕 -->
    <rect x="3" y="0" width="98" height="3" fill="#0d0f14"/>
    <rect x="6" y="1" width="92" height="1" fill="#2c323d"/>
    <!-- 压铸脚踏面板外围橡胶边框 -->
    <rect x="2" y="3" width="100" height="37" fill="#0b0d11"/>
    <rect x="4" y="4" width="96" height="35" fill="#171a21"/>
    <rect x="5" y="5" width="94" height="1" fill="#2d3340"/>
    <!-- BOSS 标志性密集横向橡胶防滑棱纹 -->
    <rect x="7" y="7" width="90" height="2" fill="#262c36"/>
    <rect x="7" y="11" width="90" height="2" fill="#262c36"/>
    <rect x="7" y="15" width="90" height="2" fill="#262c36"/>
    <rect x="7" y="31" width="90" height="2" fill="#262c36"/>
    <rect x="7" y="35" width="90" height="2" fill="#222730"/>
    <!-- 中央凹陷品牌浮雕牌 -->
    <rect x="14" y="18" width="76" height="12" fill="#0d0f14"/>
    <rect x="16" y="19" width="72" height="10" fill="${theme.plateBg || theme.bodyDark}"/>
    <rect x="17" y="20" width="70" height="1" fill="${theme.bodyLight}" opacity=".55"/>
    <rect x="17" y="28" width="70" height="1" fill="#090b0f" opacity=".8"/>
    <!-- 左右指示小灯与压花点 -->
    <rect x="19" y="22" width="4" height="4" fill="${ledFill}"/>
    <rect x="20" y="23" width="2" height="2" fill="${ledCore}"/>
    <rect x="81" y="22" width="2" height="4" fill="${theme.accent}" opacity=".5"/>
    <rect x="84" y="22" width="2" height="4" fill="${theme.accent}" opacity=".25"/>
    <!-- 底部标志性滚花银色电池盖大拇指螺钉（吉他手一眼认出 BOSS 魂！） -->
    <rect x="43" y="39" width="18" height="3" fill="#12151c"/>
    <rect x="45" y="40" width="14" height="7" fill="#7c8799"/>
    <rect x="46" y="40" width="12" height="6" fill="#cdd6e4"/>
    <rect x="47" y="41" width="2" height="4" fill="#8f9bae"/>
    <rect x="51" y="41" width="2" height="4" fill="#8f9bae"/>
    <rect x="55" y="41" width="2" height="4" fill="#8f9bae"/>
    <rect x="46" y="40" width="12" height="1" fill="#ffffff"/>
    <rect x="45" y="46" width="14" height="2" fill="#3a414f"/>
  </svg>`;
}

/** 像素风格 IN / OUT 端口模块 */
export function pixelJackTerminalSvg(kind = 'in') {
  const isIn = kind === 'in';
  const led = isIn ? '#5ec287' : '#e5a952';
  return `<svg class="jack-terminal-svg" viewBox="0 0 32 48" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="2" y="2" width="28" height="44" fill="#181c22"/>
    <rect x="3" y="3" width="26" height="42" fill="#252b35"/>
    <rect x="4" y="4" width="24" height="2" fill="#3a4352"/>
    <!-- 四角像素铆钉 -->
    <rect x="5" y="6" width="2" height="2" fill="#6b7688"/>
    <rect x="25" y="6" width="2" height="2" fill="#6b7688"/>
    <rect x="5" y="40" width="2" height="2" fill="#6b7688"/>
    <rect x="25" y="40" width="2" height="2" fill="#6b7688"/>
    <!-- 指示灯 -->
    <rect x="14" y="9" width="4" height="4" fill="${led}"/>
    <rect x="15" y="10" width="2" height="2" fill="#ffffff"/>
    <!-- 1/4 英寸六角螺母插孔 -->
    <rect x="9" y="18" width="14" height="14" fill="#7c8799"/>
    <rect x="10" y="19" width="12" height="12" fill="#b4bfcf"/>
    <rect x="12" y="21" width="8" height="8" fill="#12151a"/>
    <rect x="13" y="22" width="6" height="6" fill="#090b0e"/>
    <rect x="11" y="19" width="4" height="2" fill="#eef4fc"/>
  </svg>`;
}

// ============================================================================
// 二、左侧乐器音轨槽专属像素乐器插画（64×28 像素画幅，直接嵌入音轨槽名称下方）
// ============================================================================

const TRACK_INSTRUMENT_SPRITES = {
  // 原声三角钢琴：黑檀木琴身 + 掀盖支撑 + 完整黑白琴键 + 踏板
  'grand-piano': `
    <rect x="6" y="4" width="28" height="14" fill="#16141d"/>
    <rect x="8" y="3" width="22" height="2" fill="#2c2738"/>
    <rect x="10" y="5" width="18" height="3" fill="#3d354f"/>
    <rect x="30" y="6" width="12" height="12" fill="#1b1824"/>
    <rect x="34" y="8" width="14" height="10" fill="#231f2e"/>
    <rect x="36" y="9" width="10" height="2" fill="#4c4361"/>
    <rect x="12" y="2" width="10" height="3" fill="#e5a952"/>
    <rect x="13" y="3" width="8" height="1" fill="#fff2cc"/>
    <rect x="8" y="15" width="40" height="6" fill="#f2ede2"/>
    <rect x="8" y="20" width="40" height="1" fill="#c9c0b1"/>
    <rect x="11" y="15" width="2" height="3" fill="#17141c"/><rect x="15" y="15" width="2" height="3" fill="#17141c"/>
    <rect x="21" y="15" width="2" height="3" fill="#17141c"/><rect x="25" y="15" width="2" height="3" fill="#17141c"/><rect x="29" y="15" width="2" height="3" fill="#17141c"/>
    <rect x="35" y="15" width="2" height="3" fill="#17141c"/><rect x="39" y="15" width="2" height="3" fill="#17141c"/><rect x="43" y="15" width="2" height="3" fill="#17141c"/>
    <rect x="10" y="21" width="3" height="6" fill="#1b1824"/><rect x="42" y="21" width="3" height="6" fill="#1b1824"/>
    <rect x="24" y="21" width="6" height="5" fill="#2a2433"/><rect x="25" y="25" width="1" height="2" fill="#e5a952"/><rect x="28" y="25" width="1" height="2" fill="#e5a952"/>
  `,
  // 电钢琴 / Rhodes：复古金属顶盖 + 暖金面板 + 琴键 + 支架
  'electric-piano': `
    <rect x="6" y="7" width="46" height="7" fill="#3a4556"/>
    <rect x="8" y="6" width="42" height="2" fill="#63748f"/>
    <rect x="8" y="11" width="42" height="3" fill="#1c222b"/>
    <rect x="11" y="12" width="3" height="1" fill="#e5a952"/><rect x="16" y="12" width="3" height="1" fill="#6da4e8"/><rect x="21" y="12" width="2" height="1" fill="#5ec287"/>
    <rect x="8" y="14" width="42" height="5" fill="#ece8dc"/>
    <rect x="11" y="14" width="2" height="3" fill="#181b21"/><rect x="15" y="14" width="2" height="3" fill="#181b21"/>
    <rect x="21" y="14" width="2" height="3" fill="#181b21"/><rect x="25" y="14" width="2" height="3" fill="#181b21"/>
    <rect x="31" y="14" width="2" height="3" fill="#181b21"/><rect x="35" y="14" width="2" height="3" fill="#181b21"/><rect x="41" y="14" width="2" height="3" fill="#181b21"/>
    <rect x="10" y="19" width="2" height="8" fill="#8b96a8"/><rect x="46" y="19" width="2" height="8" fill="#8b96a8"/>
    <rect x="12" y="23" width="34" height="1" fill="#525c6b"/>
  `,
  // 风琴 / 管风琴：胡桃木机身 + 音管阵列 + 双层手键盘
  'organ': `
    <rect x="10" y="2" width="40" height="11" fill="#4f3321"/>
    <rect x="12" y="3" width="3" height="9" fill="#d9b468"/><rect x="17" y="4" width="3" height="8" fill="#ebd091"/>
    <rect x="22" y="2" width="4" height="10" fill="#f5deaa"/><rect x="28" y="2" width="4" height="10" fill="#f5deaa"/>
    <rect x="34" y="4" width="3" height="8" fill="#ebd091"/><rect x="39" y="3" width="3" height="9" fill="#d9b468"/><rect x="44" y="5" width="3" height="7" fill="#c79e4f"/>
    <rect x="8" y="13" width="44" height="10" fill="#6b442b"/>
    <rect x="11" y="15" width="38" height="3" fill="#f2ece0"/>
    <rect x="11" y="19" width="38" height="3" fill="#dfd7c8"/>
    <rect x="10" y="23" width="40" height="4" fill="#3d2517"/>
  `,
  // 指弹贝斯：横置四弦电贝斯（长琴颈、四旋钮琴头、落日渐变/钴蓝琴身、拾音器）
  'bass': `
    <rect x="4" y="11" width="16" height="11" fill="#2c5c8f"/>
    <rect x="6" y="9" width="11" height="14" fill="#3a75b5"/>
    <rect x="8" y="11" width="8" height="10" fill="#5091d6"/>
    <rect x="11" y="13" width="3" height="6" fill="#181c24"/>
    <rect x="16" y="13" width="2" height="6" fill="#e5a952"/>
    <rect x="7" y="14" width="2" height="4" fill="#c7d0de"/>
    <rect x="20" y="14" width="28" height="4" fill="#c9935b"/>
    <rect x="20" y="15" width="28" height="1" fill="#e8e2d5" opacity=".8"/>
    <rect x="20" y="17" width="28" height="1" fill="#e8e2d5" opacity=".7"/>
    <rect x="26" y="14" width="1" height="4" fill="#704e2d"/><rect x="32" y="14" width="1" height="4" fill="#704e2d"/><rect x="38" y="14" width="1" height="4" fill="#704e2d"/><rect x="44" y="14" width="1" height="4" fill="#704e2d"/>
    <rect x="48" y="12" width="9" height="6" fill="#3a75b5"/>
    <rect x="50" y="10" width="2" height="2" fill="#d7e0ec"/><rect x="53" y="10" width="2" height="2" fill="#d7e0ec"/>
    <rect x="50" y="18" width="2" height="2" fill="#d7e0ec"/><rect x="53" y="18" width="2" height="2" fill="#d7e0ec"/>
  `,
  // 民谣/古典木吉他：暖木色共鸣箱 + 音孔 + 指板琴颈
  'acoustic-guitar': `
    <rect x="6" y="9" width="16" height="13" fill="#a85632"/>
    <rect x="8" y="7" width="12" height="17" fill="#cc7343"/>
    <rect x="10" y="9" width="9" height="13" fill="#e3925d"/>
    <rect x="13" y="13" width="5" height="5" fill="#2b1710"/>
    <rect x="14" y="14" width="3" height="3" fill="#170c08"/>
    <rect x="8" y="14" width="2" height="4" fill="#3d2218"/>
    <rect x="22" y="14" width="26" height="3" fill="#593524"/>
    <rect x="22" y="15" width="26" height="1" fill="#f5e3c6" opacity=".8"/>
    <rect x="48" y="13" width="8" height="5" fill="#7d4329"/>
    <rect x="49" y="11" width="2" height="2" fill="#e5c88a"/><rect x="53" y="11" width="2" height="2" fill="#e5c88a"/>
    <rect x="49" y="18" width="2" height="2" fill="#e5c88a"/><rect x="53" y="18" width="2" height="2" fill="#e5c88a"/>
  `,
  // 电吉他：双缺角摇滚电吉他（烈焰红/琥珀渐变 + 白色护板 + 双拾音器）
  'electric-guitar': `
    <rect x="5" y="10" width="17" height="12" fill="#b83232"/>
    <rect x="7" y="8" width="12" height="15" fill="#de4b45"/>
    <rect x="11" y="11" width="9" height="9" fill="#f0ece4"/>
    <rect x="13" y="13" width="2" height="5" fill="#1c2028"/><rect x="17" y="13" width="2" height="5" fill="#1c2028"/>
    <rect x="8" y="14" width="3" height="4" fill="#c7d0de"/>
    <rect x="22" y="14" width="26" height="3" fill="#d9b47c"/>
    <rect x="22" y="15" width="26" height="1" fill="#ffffff" opacity=".7"/>
    <rect x="48" y="12" width="9" height="5" fill="#b83232"/>
    <rect x="50" y="10" width="1" height="2" fill="#d7e0ec"/><rect x="52" y="10" width="1" height="2" fill="#d7e0ec"/><rect x="54" y="10" width="1" height="2" fill="#d7e0ec"/>
  `,
  // 鼓组：完整像素架子鼓（红金底鼓 + 军鼓 + 双通鼓 + 吊镲 + 踩镲）
  'drums': `
    <rect x="6" y="7" width="13" height="2" fill="#f2c465"/>
    <rect x="11" y="9" width="2" height="17" fill="#8e99aa"/>
    <rect x="44" y="5" width="14" height="2" fill="#f2c465"/>
    <rect x="50" y="7" width="2" height="19" fill="#8e99aa"/>
    <rect x="22" y="12" width="18" height="14" fill="#b83b3b"/>
    <rect x="24" y="14" width="14" height="10" fill="#f0e9dc"/>
    <rect x="28" y="17" width="6" height="4" fill="#e5a952"/>
    <rect x="29" y="18" width="4" height="2" fill="#fff2cc"/>
    <rect x="17" y="9" width="9" height="5" fill="#d65454"/><rect x="18" y="9" width="7" height="1" fill="#f0e9dc"/>
    <rect x="36" y="9" width="9" height="5" fill="#d65454"/><rect x="37" y="9" width="7" height="1" fill="#f0e9dc"/>
    <rect x="13" y="17" width="8" height="4" fill="#cbd3df"/><rect x="16" y="21" width="2" height="5" fill="#8e99aa"/>
    <rect x="41" y="17" width="8" height="6" fill="#d65454"/><rect x="42" y="17" width="6" height="1" fill="#f0e9dc"/>
  `,
  // 小提琴 / 弦乐：枫木提琴箱 + F孔 + 腮托 + 斜置琴弓
  'violin': `
    <rect x="10" y="10" width="14" height="12" fill="#9c4824"/>
    <rect x="12" y="8" width="10" height="16" fill="#c46333"/>
    <rect x="14" y="10" width="8" height="12" fill="#de7f47"/>
    <rect x="11" y="13" width="3" height="6" fill="#2e1911"/>
    <rect x="16" y="12" width="1" height="3" fill="#2e1911"/><rect x="16" y="17" width="1" height="3" fill="#2e1911"/>
    <rect x="19" y="13" width="2" height="6" fill="#f0d7a1"/>
    <rect x="24" y="14" width="22" height="3" fill="#2e1911"/>
    <rect x="46" y="13" width="5" height="5" fill="#9c4824"/>
    <rect x="48" y="11" width="2" height="2" fill="#2e1911"/><rect x="48" y="18" width="2" height="2" fill="#2e1911"/>
    <!-- 琴弓 -->
    <rect x="16" y="5" width="36" height="1" fill="#e8b878"/>
    <rect x="18" y="6" width="32" height="1" fill="#f7f2e6" opacity=".85"/>
  `,
  // 合成器：赛博复古合成器 + 发光波形屏 + 彩色推子旋钮 + 琴键
  'synth': `
    <rect x="6" y="4" width="48" height="21" fill="#25303d"/>
    <rect x="8" y="6" width="44" height="17" fill="#141b24"/>
    <rect x="10" y="8" width="18" height="8" fill="#091217"/>
    <rect x="12" y="13" width="2" height="1" fill="#4dffcf"/><rect x="14" y="11" width="2" height="2" fill="#4dffcf"/>
    <rect x="16" y="9" width="2" height="2" fill="#4dffcf"/><rect x="18" y="11" width="2" height="3" fill="#4dffcf"/>
    <rect x="20" y="13" width="2" height="1" fill="#e5a952"/><rect x="22" y="10" width="3" height="2" fill="#e5a952"/>
    <rect x="31" y="9" width="3" height="3" fill="#e5a952"/><rect x="36" y="9" width="3" height="3" fill="#6da4e8"/><rect x="41" y="9" width="3" height="3" fill="#e06666"/><rect x="46" y="9" width="3" height="3" fill="#5ec287"/>
    <rect x="10" y="18" width="40" height="4" fill="#e8edf5"/>
    <rect x="13" y="18" width="2" height="2" fill="#141b24"/><rect x="17" y="18" width="2" height="2" fill="#141b24"/>
    <rect x="23" y="18" width="2" height="2" fill="#141b24"/><rect x="27" y="18" width="2" height="2" fill="#141b24"/>
    <rect x="33" y="18" width="2" height="2" fill="#141b24"/><rect x="39" y="18" width="2" height="2" fill="#141b24"/><rect x="45" y="18" width="2" height="2" fill="#141b24"/>
  `,
  // ZUN号（东方 Project 幻想乡殿堂级像素徽章：鎏金神号 + 博丽红白御币丝带 + 阴阳玉 + 樱瓣与弹幕星弹）
  'zun-trumpet': `
    <!-- 梦幻神社绯金光环底纹 -->
    <rect x="2" y="2" width="56" height="24" fill="#21121a" opacity=".55"/>
    <rect x="38" y="3" width="19" height="22" fill="#4a1826" opacity=".45"/>
    <!-- 博丽红白飘带与御币结 -->
    <rect x="24" y="18" width="5" height="3" fill="#d92b42"/>
    <rect x="25" y="19" width="3" height="1" fill="#ff7085"/>
    <rect x="21" y="20" width="4" height="5" fill="#c71e35"/>
    <rect x="22" y="21" width="2" height="4" fill="#ff546b"/>
    <rect x="28" y="20" width="5" height="6" fill="#f7f2e8"/>
    <rect x="30" y="21" width="2" height="4" fill="#d92b42"/>
    <rect x="32" y="22" width="4" height="4" fill="#f7f2e8"/>
    <!-- 阴阳玉（左上角漂浮守护） -->
    <rect x="5" y="3" width="6" height="6" fill="#f7f2e8"/>
    <rect x="6" y="3" width="4" height="1" fill="#ffffff"/>
    <rect x="8" y="4" width="3" height="5" fill="#d92b42"/>
    <rect x="6" y="5" width="2" height="2" fill="#d92b42"/>
    <rect x="8" y="6" width="1" height="1" fill="#f7f2e8"/>
    <!-- 银白号嘴与金管身（多层金属渐变高光） -->
    <rect x="3" y="13" width="4" height="2" fill="#dce5f2"/>
    <rect x="4" y="12" width="2" height="4" fill="#9aa8bd"/>
    <rect x="7" y="12" width="29" height="4" fill="#c98518"/>
    <rect x="7" y="12" width="29" height="2" fill="#f5bc3d"/>
    <rect x="8" y="12" width="27" height="1" fill="#fff6cc"/>
    <!-- 底部调音回环管 -->
    <rect x="13" y="16" width="18" height="3" fill="#8f550a"/>
    <rect x="14" y="16" width="16" height="2" fill="#d99726"/>
    <rect x="16" y="17" width="12" height="1" fill="#ffe28a"/>
    <!-- 三颗珍珠顶盖活塞键 -->
    <rect x="16" y="7" width="2" height="5" fill="#f5bc3d"/><rect x="15" y="6" width="4" height="2" fill="#fff8e0"/>
    <rect x="20" y="7" width="2" height="5" fill="#f5bc3d"/><rect x="19" y="6" width="4" height="2" fill="#fff8e0"/>
    <rect x="24" y="7" width="2" height="5" fill="#f5bc3d"/><rect x="23" y="6" width="4" height="2" fill="#fff8e0"/>
    <!-- 华丽大喇叭口（鎏金外廓 + 绯红宝石内腔） -->
    <rect x="35" y="10" width="5" height="8" fill="#e6a229"/>
    <rect x="36" y="10" width="4" height="2" fill="#fff2b8"/>
    <rect x="39" y="7" width="5" height="14" fill="#f5bc3d"/>
    <rect x="40" y="7" width="4" height="2" fill="#fff7d6"/>
    <rect x="43" y="4" width="6" height="20" fill="#ffd966"/>
    <rect x="44" y="4" width="4" height="2" fill="#ffffff"/>
    <rect x="44" y="6" width="4" height="16" fill="#a81b30"/>
    <rect x="45" y="8" width="3" height="12" fill="#e63950"/>
    <rect x="46" y="10" width="2" height="8" fill="#5e0b18"/>
    <rect x="46" y="13" width="2" height="2" fill="#fff2cc"/>
    <!-- 喷涌而出的弹幕星弹与樱花瓣 -->
    <rect x="51" y="5" width="3" height="3" fill="#ffe885"/><rect x="52" y="6" width="1" height="1" fill="#ffffff"/>
    <rect x="55" y="9" width="3" height="2" fill="#ff7a9c"/><rect x="56" y="10" width="1" height="1" fill="#ffe0eb"/>
    <rect x="52" y="13" width="4" height="2" fill="#70e1ff"/><rect x="53" y="13" width="2" height="1" fill="#ffffff"/>
    <rect x="55" y="17" width="3" height="3" fill="#ff5470"/><rect x="56" y="18" width="1" height="1" fill="#ffffff"/>
    <rect x="51" y="21" width="3" height="2" fill="#ffd966"/><rect x="52" y="21" width="1" height="1" fill="#ffffff"/>
    <rect x="12" y="4" width="2" height="2" fill="#ffb3c6"/>
    <rect x="31" y="4" width="2" height="2" fill="#ffe885"/>
  `,
  // 羽管键琴：巴洛克雕花金边木箱 + 黑白反转古键
  'harpsichord': `
    <rect x="6" y="5" width="44" height="14" fill="#4f2d1e"/>
    <rect x="8" y="4" width="38" height="2" fill="#e5b85c"/>
    <rect x="10" y="7" width="36" height="5" fill="#75412b"/>
    <rect x="12" y="8" width="32" height="2" fill="#f0cb75" opacity=".7"/>
    <rect x="8" y="14" width="40" height="5" fill="#1b1821"/>
    <rect x="10" y="15" width="2" height="3" fill="#f2ece0"/><rect x="14" y="15" width="2" height="3" fill="#f2ece0"/>
    <rect x="18" y="15" width="2" height="3" fill="#f2ece0"/><rect x="24" y="15" width="2" height="3" fill="#f2ece0"/>
    <rect x="28" y="15" width="2" height="3" fill="#f2ece0"/><rect x="34" y="15" width="2" height="3" fill="#f2ece0"/>
    <rect x="40" y="15" width="2" height="3" fill="#f2ece0"/>
    <rect x="10" y="19" width="3" height="7" fill="#5e3422"/><rect x="43" y="19" width="3" height="7" fill="#5e3422"/>
  `,
  // 八音盒 / 钢片琴：星光木盒 + 金色音梳滚筒
  'music-box': `
    <rect x="12" y="9" width="36" height="15" fill="#3a2c4d"/>
    <rect x="14" y="11" width="32" height="11" fill="#231933"/>
    <rect x="17" y="13" width="18" height="5" fill="#e5b85c"/>
    <rect x="19" y="14" width="2" height="1" fill="#fff4cc"/><rect x="24" y="16" width="2" height="1" fill="#fff4cc"/><rect x="29" y="14" width="2" height="1" fill="#fff4cc"/>
    <rect x="37" y="13" width="6" height="7" fill="#b8c4d6"/>
    <rect x="48" y="14" width="5" height="2" fill="#e5b85c"/><rect x="52" y="11" width="2" height="8" fill="#ffd97d"/>
    <rect x="20" y="4" width="2" height="2" fill="#a8e0ff"/><rect x="30" y="3" width="3" height="3" fill="#ffe699"/><rect x="40" y="5" width="2" height="2" fill="#f5b3e6"/>
  `,
  // 颤音琴 / 马林巴：阶梯音条 + 金属共鸣管 + 琴槌
  'mallet': `
    <rect x="8" y="8" width="44" height="5" fill="#c97d42"/>
    <rect x="10" y="9" width="5" height="3" fill="#f0b66e"/><rect x="17" y="9" width="5" height="3" fill="#e5a055"/>
    <rect x="24" y="9" width="5" height="3" fill="#f0b66e"/><rect x="31" y="9" width="5" height="3" fill="#e5a055"/>
    <rect x="38" y="9" width="5" height="3" fill="#f0b66e"/><rect x="45" y="9" width="5" height="3" fill="#e5a055"/>
    <rect x="11" y="13" width="3" height="12" fill="#8b96a8"/><rect x="18" y="13" width="3" height="11" fill="#9eaac0"/>
    <rect x="25" y="13" width="3" height="10" fill="#8b96a8"/><rect x="32" y="13" width="3" height="9" fill="#9eaac0"/>
    <rect x="39" y="13" width="3" height="8" fill="#8b96a8"/><rect x="46" y="13" width="3" height="7" fill="#9eaac0"/>
    <rect x="20" y="3" width="2" height="5" fill="#f5e3c6"/><rect x="19" y="2" width="4" height="2" fill="#e06666"/>
  `,
  // 手风琴：红木风箱 + 褶皱 + 琴键
  'accordion': `
    <rect x="10" y="5" width="10" height="18" fill="#a8323e"/>
    <rect x="20" y="6" width="18" height="16" fill="#252830"/>
    <rect x="22" y="6" width="2" height="16" fill="#cfd6e3"/><rect x="26" y="6" width="2" height="16" fill="#cfd6e3"/>
    <rect x="30" y="6" width="2" height="16" fill="#cfd6e3"/><rect x="34" y="6" width="2" height="16" fill="#cfd6e3"/>
    <rect x="38" y="5" width="11" height="18" fill="#a8323e"/>
    <rect x="44" y="7" width="4" height="14" fill="#f2ece0"/>
    <rect x="12" y="8" width="2" height="2" fill="#f5d58a"/><rect x="15" y="12" width="2" height="2" fill="#f5d58a"/><rect x="12" y="16" width="2" height="2" fill="#f5d58a"/>
  `,
  // 音乐会竖琴：金色拱柱 + 银色琴弦
  'harp': `
    <rect x="14" y="3" width="4" height="23" fill="#e5b85c"/>
    <rect x="15" y="3" width="2" height="22" fill="#fff0b8"/>
    <rect x="18" y="4" width="10" height="3" fill="#d9a13b"/>
    <rect x="28" y="6" width="10" height="3" fill="#e5b85c"/>
    <rect x="36" y="9" width="8" height="14" fill="#c48a29"/>
    <rect x="14" y="23" width="30" height="3" fill="#a8701b"/>
    <rect x="21" y="7" width="1" height="16" fill="#dce6f5"/><rect x="25" y="7" width="1" height="16" fill="#f5d58a"/>
    <rect x="29" y="9" width="1" height="14" fill="#dce6f5"/><rect x="33" y="10" width="1" height="13" fill="#dce6f5"/>
  `,
  // 大提琴 / 低音提琴：深琥珀厚重琴箱 + 尾针
  'cello': `
    <rect x="9" y="8" width="18" height="15" fill="#7d3418"/>
    <rect x="11" y="6" width="14" height="19" fill="#a84a22"/>
    <rect x="13" y="8" width="10" height="15" fill="#c76232"/>
    <rect x="17" y="11" width="1" height="4" fill="#24120a"/><rect x="17" y="16" width="1" height="4" fill="#24120a"/>
    <rect x="21" y="12" width="2" height="7" fill="#f0d7a1"/>
    <rect x="27" y="14" width="22" height="3" fill="#24120a"/>
    <rect x="49" y="12" width="5" height="6" fill="#7d3418"/>
    <rect x="4" y="15" width="5" height="1" fill="#c7d0de"/>
  `,
  // 交响合唱：金色管风琴星光谱架 + 和声声波
  'choir': `
    <rect x="12" y="14" width="36" height="10" fill="#3a2947"/>
    <rect x="15" y="8" width="6" height="6" fill="#f0d7a1"/><rect x="27" y="6" width="6" height="8" fill="#ffe6b8"/><rect x="39" y="8" width="6" height="6" fill="#f0d7a1"/>
    <rect x="14" y="15" width="8" height="8" fill="#825aa8"/><rect x="26" y="14" width="8" height="9" fill="#a87bd4"/><rect x="38" y="15" width="8" height="8" fill="#825aa8"/>
    <rect x="20" y="3" width="2" height="2" fill="#ffe699"/><rect x="38" y="3" width="2" height="2" fill="#ffe699"/>
  `,
  // 圆号：螺旋金铜管 + 大喇叭口
  'french-horn': `
    <rect x="14" y="6" width="18" height="16" fill="#c98e26"/>
    <rect x="16" y="8" width="14" height="12" fill="#181c24"/>
    <rect x="18" y="9" width="10" height="10" fill="#e5b85c"/>
    <rect x="20" y="11" width="6" height="6" fill="#181c24"/>
    <rect x="32" y="10" width="8" height="10" fill="#e5a952"/>
    <rect x="38" y="6" width="9" height="18" fill="#f5c969"/>
    <rect x="41" y="9" width="4" height="12" fill="#7d4f12"/>
  `,
  // 和风古筝（Koto）：修长桐木筝身 + 十三白雁柱 + 琴弦
  'koto': `
    <rect x="4" y="10" width="52" height="9" fill="#9c5a2c"/>
    <rect x="6" y="11" width="48" height="7" fill="#c97b3e"/>
    <rect x="6" y="12" width="48" height="1" fill="#f7e6c4" opacity=".85"/>
    <rect x="6" y="15" width="48" height="1" fill="#f7e6c4" opacity=".85"/>
    <rect x="6" y="17" width="48" height="1" fill="#f7e6c4" opacity=".75"/>
    <rect x="14" y="11" width="2" height="7" fill="#f7f4ee"/><rect x="22" y="11" width="2" height="7" fill="#f7f4ee"/>
    <rect x="30" y="11" width="2" height="7" fill="#f7f4ee"/><rect x="38" y="11" width="2" height="7" fill="#f7f4ee"/>
    <rect x="46" y="11" width="2" height="7" fill="#f7f4ee"/>
    <rect x="4" y="10" width="4" height="9" fill="#b82c3a"/><rect x="52" y="10" width="4" height="9" fill="#b82c3a"/>
  `,
  // 三味线：白皮方琴箱 + 红布饰 + 长棹琴颈
  'shamisen': `
    <rect x="6" y="9" width="15" height="13" fill="#f0ece2"/>
    <rect x="7" y="10" width="13" height="11" fill="#fcfaf5"/>
    <rect x="6" y="9" width="15" height="2" fill="#8f4f28"/><rect x="6" y="20" width="15" height="2" fill="#8f4f28"/>
    <rect x="16" y="11" width="4" height="9" fill="#c93242"/>
    <rect x="21" y="14" width="29" height="3" fill="#5c321c"/>
    <rect x="21" y="15" width="29" height="1" fill="#ffe49e" opacity=".8"/>
    <rect x="50" y="12" width="6" height="6" fill="#422212"/>
    <rect x="51" y="9" width="2" height="3" fill="#f0ece2"/><rect x="51" y="18" width="2" height="3" fill="#f0ece2"/>
  `,
  // 尺八 / 竹笛：翠竹节 + 吹口 + 红漆内膛
  'shakuhachi': `
    <rect x="6" y="12" width="48" height="5" fill="#739c58"/>
    <rect x="6" y="12" width="48" height="2" fill="#9bc779"/>
    <rect x="16" y="12" width="2" height="5" fill="#4c6b36"/><rect x="28" y="12" width="2" height="5" fill="#4c6b36"/><rect x="40" y="12" width="2" height="5" fill="#4c6b36"/>
    <rect x="20" y="14" width="2" height="2" fill="#1c2416"/><rect x="25" y="14" width="2" height="2" fill="#1c2416"/>
    <rect x="33" y="14" width="2" height="2" fill="#1c2416"/><rect x="37" y="14" width="2" height="2" fill="#1c2416"/>
    <rect x="52" y="12" width="3" height="5" fill="#b82c3a"/>
  `,
  // 铜管 / 小号：亮金色小号 + 活塞键 + 喇叭口
  'trumpet': `
    <rect x="8" y="13" width="30" height="4" fill="#d99f32"/>
    <rect x="10" y="14" width="28" height="1" fill="#ffe49e"/>
    <rect x="16" y="17" width="16" height="4" fill="#b57d1e"/>
    <rect x="20" y="9" width="2" height="4" fill="#f5d58a"/><rect x="24" y="9" width="2" height="4" fill="#f5d58a"/><rect x="28" y="9" width="2" height="4" fill="#f5d58a"/>
    <rect x="38" y="10" width="6" height="10" fill="#e5a952"/>
    <rect x="44" y="7" width="6" height="16" fill="#f5c969"/>
    <rect x="46" y="9" width="3" height="12" fill="#8f5d1e"/>
    <rect x="5" y="14" width="3" height="2" fill="#c7d0de"/>
  `,
  // 萨克斯：金铜弯曲萨克斯 + 铃口 + 按键
  'sax': `
    <rect x="16" y="5" width="8" height="3" fill="#2c2f36"/>
    <rect x="22" y="6" width="5" height="14" fill="#d99f32"/>
    <rect x="24" y="8" width="2" height="10" fill="#ffe49e"/>
    <rect x="24" y="18" width="14" height="5" fill="#c98e26"/>
    <rect x="34" y="11" width="9" height="10" fill="#f0be59"/>
    <rect x="36" y="9" width="9" height="4" fill="#ffe49e"/>
    <rect x="37" y="10" width="7" height="2" fill="#7d4f12"/>
    <rect x="27" y="10" width="2" height="2" fill="#fff2cc"/><rect x="27" y="14" width="2" height="2" fill="#fff2cc"/>
  `,
  // 长笛：银白长笛 + 音孔按键
  'flute': `
    <rect x="6" y="13" width="48" height="4" fill="#b8c4d4"/>
    <rect x="6" y="13" width="48" height="1" fill="#edf3fa"/>
    <rect x="12" y="14" width="3" height="2" fill="#3a4352"/>
    <rect x="20" y="12" width="3" height="2" fill="#e5a952"/><rect x="25" y="12" width="3" height="2" fill="#ffffff"/>
    <rect x="30" y="12" width="3" height="2" fill="#ffffff"/><rect x="35" y="12" width="3" height="2" fill="#ffffff"/>
    <rect x="40" y="12" width="3" height="2" fill="#ffffff"/><rect x="45" y="12" width="3" height="2" fill="#e5a952"/>
  `,
  // 歌声：复古录音棚大振膜电容麦 + 防喷罩 + 声波星芒
  'vocal': `
    <rect x="22" y="4" width="12" height="14" fill="#cfd6e3"/>
    <rect x="24" y="6" width="8" height="10" fill="#7e899e"/>
    <rect x="25" y="7" width="6" height="1" fill="#f0f4fa"/><rect x="25" y="10" width="6" height="1" fill="#f0f4fa"/><rect x="25" y="13" width="6" height="1" fill="#f0f4fa"/>
    <rect x="27" y="18" width="2" height="6" fill="#9aa4b8"/>
    <rect x="21" y="24" width="14" height="2" fill="#cfd6e3"/>
    <rect x="12" y="8" width="2" height="2" fill="#f5a8c8"/><rect x="15" y="12" width="2" height="2" fill="#e5a952"/>
    <rect x="40" y="7" width="3" height="3" fill="#f5d58a"/><rect x="44" y="12" width="2" height="2" fill="#7ec4ff"/>
  `,
  // 采样器：4×2 彩色发光打击垫工作台
  'sampler': `
    <rect x="8" y="4" width="44" height="21" fill="#232a36"/>
    <rect x="10" y="6" width="40" height="17" fill="#141820"/>
    <rect x="13" y="8" width="7" height="5" fill="#e5a952"/><rect x="22" y="8" width="7" height="5" fill="#6da4e8"/>
    <rect x="31" y="8" width="7" height="5" fill="#5ec287"/><rect x="40" y="8" width="7" height="5" fill="#e06666"/>
    <rect x="13" y="15" width="7" height="5" fill="#b48be8"/><rect x="22" y="15" width="7" height="5" fill="#e5a952"/>
    <rect x="31" y="15" width="7" height="5" fill="#6da4e8"/><rect x="40" y="15" width="7" height="5" fill="#5ec287"/>
  `,
  // 音频轨：双盘磁带录音机
  'audio': `
    <rect x="8" y="4" width="44" height="21" fill="#252c36"/>
    <rect x="10" y="6" width="40" height="17" fill="#151920"/>
    <rect x="15" y="8" width="10" height="10" fill="#c7d0de"/><rect x="18" y="11" width="4" height="4" fill="#151920"/>
    <rect x="35" y="8" width="10" height="10" fill="#c7d0de"/><rect x="38" y="11" width="4" height="4" fill="#151920"/>
    <rect x="24" y="19" width="12" height="3" fill="#e5a952"/>
  `
};

/** 根据轨道精确解析对应的像素乐器插画 ID */
export function trackInstrumentArtId(track, family = 'piano') {
  if (!track) return 'grand-piano';
  if (track.kind === 'vocal') return 'vocal';
  if (track.kind === 'sampler') return 'sampler';
  if (track.kind === 'audio') return 'audio';
  if (track.synth) return 'synth';
  if (track.instrument === 'drums') return 'drums';
  const id = track.voice?.instrumentId || '';
  if (id === 'grand-piano' || id === 'bright-piano') return 'grand-piano';
  if (id === 'electric-piano') return 'electric-piano';
  if (id === 'harpsichord') return 'harpsichord';
  if (id === 'music-box' || id === 'celesta') return 'music-box';
  if (id === 'vibraphone' || id === 'marimba') return 'mallet';
  if (id === 'accordion') return 'accordion';
  if (id === 'drawbar-organ' || id === 'church-organ') return 'organ';
  if (id === 'nylon-guitar' || id === 'steel-guitar' || id === 'banjo' || id === 'sitar') return 'acoustic-guitar';
  if (id === 'clean-guitar' || id === 'jazz-guitar' || id === 'overdrive-guitar' || id === 'distortion-guitar') return 'electric-guitar';
  if (id === 'fingered-bass' || id === 'picked-bass' || id === 'fretless-bass' || id === 'slap-bass' || id === 'acoustic-bass' || id === 'synth-bass') return 'bass';
  if (id === 'violin' || id === 'viola' || id === 'strings' || id === 'pizzicato') return 'violin';
  if (id === 'cello' || id === 'contrabass') return 'cello';
  if (id === 'harp') return 'harp';
  if (id === 'choir-aahs') return 'choir';
  if (id === 'zun-trumpet') return 'zun-trumpet';
  if (id === 'french-horn') return 'french-horn';
  if (id === 'trumpet' || id === 'trombone' || id === 'brass-section' || id === 'synth-brass') return 'trumpet';
  if (id === 'alto-sax' || id === 'tenor-sax') return 'sax';
  if (id === 'flute' || id === 'oboe' || id === 'clarinet' || id === 'pan-flute') return 'flute';
  if (id === 'koto') return 'koto';
  if (id === 'shamisen') return 'shamisen';
  if (id === 'shakuhachi') return 'shakuhachi';
  if (id === 'standard-kit' || id === 'electronic-kit' || id === 'metal-kit' || id === 'djent-metal-kit' || id === 'fusion-kit' || id === 'rock-room-kit' || id === 'jazz-brush-kit' || id === 'tr808-kit') return 'drums';
  if (id === 'square-lead' || id === 'saw-lead' || id === 'warm-pad' || id === 'polysynth' || id === 'crystal-bell') return 'synth';
  // 兼容仅含 voice.name / program 的工程
  const label = `${track.voice?.name || ''} ${track.name || ''}`.toLowerCase();
  if (/电吉他|失真吉他|electric guitar|distortion/i.test(label)) return 'electric-guitar';
  if (/吉他|guitar|nylon|steel/i.test(label)) return 'acoustic-guitar';
  if (/贝斯|bass/i.test(label)) return 'bass';
  if (/鼓|drum|kit|镲/i.test(label)) return 'drums';
  if (/提琴|弦乐|violin|string|cello/i.test(label)) return 'violin';
  if (/萨克斯|sax/i.test(label)) return 'sax';
  if (/长笛|flute/i.test(label)) return 'flute';
  if (/小号|铜管|trumpet|brass/i.test(label)) return 'trumpet';
  if (/风琴|organ/i.test(label)) return 'organ';
  if (/电钢|rhodes/i.test(label)) return 'electric-piano';
  if (/合成|方波|锯齿|synth|lead|pad/i.test(label)) return 'synth';
  if (/钢琴|piano|键琴/i.test(label)) return 'grand-piano';
  // fallback by family
  const map = {
    piano: 'grand-piano',
    bass: 'bass',
    guitar: 'acoustic-guitar',
    drums: 'drums',
    strings: 'violin',
    wind: 'trumpet',
    synth: 'synth',
    vocal: 'vocal',
    sampler: 'sampler',
    audio: 'audio'
  };
  return map[family] || 'grand-piano';
}

export function trackSlotInstrumentSvg(track, family = 'piano') {
  const artId = trackInstrumentArtId(track, family);
  const body = TRACK_INSTRUMENT_SPRITES[artId] || TRACK_INSTRUMENT_SPRITES['grand-piano'];
  return `<svg class="track-slot-art-svg" data-art="${artId}" viewBox="0 0 60 28" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
}
