// HARMONIA 经典 Windows 回形针风格 · 40×52 柔和复古像素桌面小助手系统
// 柔和低对比色系（去生硬黑粗描边，用温润同色深浅层次过渡），小巧灵动，
// 每位角色拥有独立眼型神态、刘海轮廓、服装质感、自然眨眼/四处张望待机、专属 BPM 舞步与发呆彩蛋。

export const DANCER_GROUPS = Object.freeze([
  { id: 'classic', name: '经典桌面助手' },
  { id: 'touhou', name: '东方 Project' },
  { id: 'vocaloid', name: '虚拟歌姬' },
  { id: 'kamitsubaki', name: '神椿 V.W.P' }
]);

export const DANCERS = Object.freeze([
  // 经典桌面助手（1位）
  {
    id: 'clippy', name: '律夹', fullName: '律夹 · 复古回形针', group: 'classic', color: '#8fd3ff',
    kind: 'clippy', danceStyle: 'spring-hop',
    greeting: '嗨！看起来你正在写一首神曲！点我随时换角色，放音乐我就踩点蹦迪！',
    danceQuips: ['这节拍太上头了！♪', '回形针也要跟着 BPM 摇起来！'],
    idleEggs: [
      { action: 'knock', text: '咚咚咚——你还在吗？看起来你在发呆，需要我帮你按空格播放吗？' },
      { action: 'note-morph', text: '看！我把自己掰成了一个八分音符 ♪ 是不是很有老 Windows 的味道？' },
      { action: 'sleep', text: 'Zzz… 梦见 1998 年的桌面和一首忘了保存的 MIDI…' }
    ]
  },

  // 东方 Project（5位）
  {
    id: 'yukari', name: '八云紫', group: 'touhou', color: '#b47ef0',
    hair: '#f2d379', hairHi: '#fff3c4', hairShade: '#c7973c',
    eye: '#985ae0', eyeHi: '#dcc2ff',
    outfit: '#7445ab', outfit2: '#f5f0fa', outfitDark: '#4f2a7a', accent: '#e0486c',
    sock: '#f5f0fa', shoe: '#562e85', outfitStyle: 'dress',
    hairStyle: 'long', bangStyle: 'hime', eyeStyle: 'gentle', headgear: 'yukari-hat', backProp: 'gap', danceStyle: 'fan-sway',
    greeting: '呀啦呀啦，从隙间里过来听听你的新作呢～点我可以换下一位哦。',
    danceQuips: ['这旋律的境界很迷人呢～', '隙间也在跟着打拍子咯。'],
    idleEggs: [
      { action: 'gap-nap', text: '闲着也是闲着，我先钻回隙间里补个觉啦… Zzz' },
      { action: 'tea', text: '红茶泡好了，要不要顺便给副歌再叠一层弦乐？' },
      { action: 'knock', text: '喂——一直对着屏幕发呆，境界线都要松掉咯。' }
    ]
  },
  {
    id: 'ran', name: '八云蓝', group: 'touhou', color: '#6199e8',
    hair: '#f2d074', hairHi: '#fff2c2', hairShade: '#c49133',
    eye: '#d99830', eyeHi: '#ffe49e',
    outfit: '#3463ad', outfit2: '#f5f1e6', outfitDark: '#23457d', accent: '#f0be54',
    sock: '#f5f1e6', shoe: '#23457d', outfitStyle: 'dress',
    hairStyle: 'medium', bangStyle: 'parted', eyeStyle: 'bright', headgear: 'fox-hat', backProp: 'tails', danceStyle: 'tail-whirl',
    greeting: '九尾式神八云蓝报到！节奏与和弦计算交给我吧。',
    danceQuips: ['九条尾巴全部同步节拍！', '这个律动公式非常优雅！'],
    idleEggs: [
      { action: 'abacus', text: '趁你发呆，我顺手把这首歌的 9 种和弦进行算完啦。' },
      { action: 'sleep', text: '毛茸茸的尾巴盖在身上好暖和… Zzz…' },
      { action: 'tea', text: '休息一下，吃块油豆腐再继续编曲吧！' }
    ]
  },
  {
    id: 'reisen', name: '铃仙', fullName: '铃仙·优昙华院·因幡', group: 'touhou', color: '#cf8eed',
    hair: '#caa2e8', hairHi: '#edd9ff', hairShade: '#9467bd',
    eye: '#e0425c', eyeHi: '#ff9eb0',
    outfit: '#34384a', outfit2: '#f2f3f8', outfitDark: '#222533', accent: '#e0485e',
    sock: '#f2f3f8', shoe: '#2a2d3d', outfitStyle: 'blazer',
    hairStyle: 'long', bangStyle: 'hime', eyeStyle: 'shy', headgear: 'rabbit-ears', backProp: 'moon', danceStyle: 'ear-hop',
    greeting: '铃仙就位！我的长耳朵对每一个音准变化都超敏感哦。',
    danceQuips: ['兔耳跟着底鼓一左一右晃起来啦！', '月面波长同步完成！'],
    idleEggs: [
      { action: 'moon', text: '今晚的月色真适合写一段迷幻合成器独奏呢…' },
      { action: 'ear-flop', text: '呜… 好久没动鼠标了，我的耳朵都要耷拉下来啦。' },
      { action: 'knock', text: '叮——快回神！别盯着钢琴窗发呆了！' }
    ]
  },
  {
    id: 'cirno', name: '琪露诺', group: 'touhou', color: '#6dd0f7',
    hair: '#5ec0f2', hairHi: '#bcebff', hairShade: '#3288c4',
    eye: '#2d7cd6', eyeHi: '#9cdbff',
    outfit: '#3879cf', outfit2: '#eef6fc', outfitDark: '#235296', accent: '#a3eeff',
    sock: '#eef6fc', shoe: '#235296', outfitStyle: 'dress',
    hairStyle: 'short', bangStyle: 'fluffy', eyeStyle: 'bright', headgear: 'cirno-ribbon', backProp: 'ice-wings', danceStyle: 'ice-spin',
    greeting: '老娘是最强的冰之妖精琪露诺！快放最燃的歌给我跳！',
    danceQuips: ['冰翼全开！最强的舞步！⑨', '这节奏简直酷毙啦！'],
    idleEggs: [
      { action: 'freeze', text: '咔嚓！太无聊不小心把自己冻进冰块里了！' },
      { action: 'boast', text: '哼哼！有天才妖精坐镇，这首曲子绝对是 ⑨ 分满分！' },
      { action: 'sleep', text: '冰冰凉凉好舒服… 呼呼… Zzz…' }
    ]
  },
  {
    id: 'sakuya', name: '十六夜咲夜', group: 'touhou', color: '#9ab2de',
    hair: '#cfd7e6', hairHi: '#f2f6ff', hairShade: '#95a2ba',
    eye: '#5277bd', eyeHi: '#adc9ff',
    outfit: '#345185', outfit2: '#f4f7fc', outfitDark: '#223861', accent: '#40a676',
    sock: '#f4f7fc', shoe: '#283145', outfitStyle: 'maid',
    hairStyle: 'braids', bangStyle: 'side', eyeStyle: 'cool', headgear: 'maid-band', backProp: 'knives', danceStyle: 'knife-toss',
    greeting: '红魔馆女仆长咲夜为您效劳，每一拍时值都会精准掌控。',
    danceQuips: ['分毫不差，如怀表般优雅的律动。', '飞刀也按四四拍在空中回旋呢。'],
    idleEggs: [
      { action: 'tea', text: '您辛苦了，请先用一杯红茶，再继续打磨混音吧。' },
      { action: 'watch', text: '时间暂停 5 秒……咦，您怎么还是没动鼠标？' },
      { action: 'polish', text: '趁空闲擦亮银刀，待会儿帮您把拖拍的音符修整齐。' }
    ]
  },

  // 虚拟歌姬（4位）
  {
    id: 'luotianyi', name: '洛天依', group: 'vocaloid', color: '#75d2ff',
    hair: '#969fb3', hairHi: '#cbd3e6', hairShade: '#697287',
    eye: '#49c992', eyeHi: '#aefad8',
    outfit: '#ebf4fc', outfit2: '#58bff2', outfitDark: '#388fc2', accent: '#70d0ff',
    sock: '#f7fbff', shoe: '#388fc2', outfitStyle: 'dress',
    hairStyle: 'medium', bangStyle: 'parted', eyeStyle: 'bright', headgear: 'tianyi-buns', backProp: 'notes', danceStyle: 'idol-wave',
    greeting: '大家听见了吗～我是洛天依！快按播放一起唱吧！',
    danceQuips: ['音符亮起来啦～♪', '这个副歌超好听！'],
    idleEggs: [
      { action: 'bun', text: '嗷呜～趁休息偷吃一个热乎乎的小笼包，待会唱得更响亮！' },
      { action: 'hum', text: '啦啦啦～什么时候轮到我进棚试唱呀？' },
      { action: 'sleep', text: 'Zzz… 小笼包… 烤鸭… 奶茶…' }
    ]
  },
  {
    id: 'teto', name: '重音 Teto', fullName: '重音テト (Kasane Teto)', group: 'vocaloid', color: '#ff6e8a',
    hair: '#de5070', hairHi: '#ffa6ba', hairShade: '#a32f4c',
    eye: '#d94361', eyeHi: '#ffa3b5',
    outfit: '#373b4c', outfit2: '#f2f3f8', outfitDark: '#232633', accent: '#ff6987',
    sock: '#2b2f3d', shoe: '#373b4c', outfitStyle: 'blazer',
    hairStyle: 'short', bangStyle: 'fluffy', eyeStyle: 'bright', headgear: 'teto-drills', backProp: 'notes', danceStyle: 'drill-rock',
    greeting: '重音 Teto 登场！双马尾钻头已预热，国风电音全都放马过来！',
    danceQuips: ['高音全开！钻头高速旋转！', '燃起来啦！再来一段副歌！'],
    idleEggs: [
      { action: 'baguette', text: '咔哧咔哧！先啃一根脆皮法棍补充高音能量！' },
      { action: 'drill-spin', text: '呼噜噜——双马尾螺旋桨启动！准备起飞！' },
      { action: 'knock', text: '喂喂！别发呆啦，快去歌姬舞台给我换个风格试试！' }
    ]
  },
  {
    id: 'yanhe', name: '言和', group: 'vocaloid', color: '#9cf5f5',
    hair: '#e0e6f0', hairHi: '#ffffff', hairShade: '#aab6c9',
    eye: '#42bcc9', eyeHi: '#adf7ff',
    outfit: '#e8eff7', outfit2: '#353d4f', outfitDark: '#242a38', accent: '#62e3e3',
    sock: '#353d4f', shoe: '#242a38', outfitStyle: 'blazer',
    hairStyle: 'short', bangStyle: 'side', eyeStyle: 'cool', headgear: 'yanhe-pin', backProp: 'notes', danceStyle: 'keytar-groove',
    greeting: '言和在线。肩背键盘已经通电，随时可以开演。',
    danceQuips: ['肩背合成器节奏全开！', '清透干脆的律动，不错。'],
    idleEggs: [
      { action: 'headphones', text: '戴上监听耳机歇一会儿，新旋律马上就有眉目了。' },
      { action: 'coffee', text: '来杯黑咖啡提提神，低频细节瞬间清晰。' },
      { action: 'sleep', text: '静音待机模式… Zzz…' }
    ]
  },
  {
    id: 'ia', name: 'IA', group: 'vocaloid', color: '#f0b2ce',
    hair: '#f2dae5', hairHi: '#fff5fa', hairShade: '#cf95b0',
    eye: '#6faae8', eyeHi: '#c4e3ff',
    outfit: '#2f3342', outfit2: '#f5f2f8', outfitDark: '#1e212e', accent: '#eb6594',
    sock: '#282c3a', shoe: '#1e212e', outfitStyle: 'dress',
    hairStyle: 'long', bangStyle: 'hime', eyeStyle: 'gentle', headgear: 'ia-braids', backProp: 'stars', danceStyle: 'star-float',
    greeting: 'IA 已接入星海频道，让声音在空气里漂浮吧。',
    danceQuips: ['星尘跟着高频泛音闪耀起来了。', '进入无重力律动轨道～'],
    idleEggs: [
      { action: 'star', text: '抓住一颗像素流星～许愿这首歌混音一次通过！' },
      { action: 'float', text: '先在宇宙边缘静静飘一会儿，等你按下播放键。' },
      { action: 'sleep', text: '星光晚安… Zzz…' }
    ]
  },

  // 神椿工作室 V.W.P 五人组（5位）
  {
    id: 'kaf', name: '花谱', fullName: '花谱 (KAF)', group: 'kamitsubaki', color: '#f29ec0',
    hair: '#f2c7d8', hairHi: '#ffedf4', hairShade: '#c788a3',
    eye: '#5e88cf', eyeHi: '#b5d0ff',
    outfit: '#e6edf5', outfit2: '#39455c', outfitDark: '#273042', accent: '#f086b0',
    sock: '#39455c', shoe: '#273042', outfitStyle: 'hoodie',
    hairStyle: 'short', bangStyle: 'fluffy', eyeStyle: 'gentle', headgear: 'kaf-hood', backProp: 'petals', danceStyle: 'petal-twirl',
    greeting: '你好，我是花谱。我会安静陪在你桌角听完每一段旋律。',
    danceQuips: ['花瓣随鼓点飘起来了呢。', '这段旋律好温柔…'],
    idleEggs: [
      { action: 'petal', text: '接住了一片花瓣… 你心里的旋律现在是什么颜色呢？' },
      { action: 'sketch', text: '在速写本里悄悄记下了一句新歌词。' },
      { action: 'sleep', text: '拉上兜帽轻轻打个盹… Zzz…' }
    ]
  },
  {
    id: 'rim', name: '理芽', fullName: '理芽 (RIM)', group: 'kamitsubaki', color: '#7a88ed',
    hair: '#374061', hairHi: '#6b79ad', hairShade: '#232940',
    eye: '#7a8cf2', eyeHi: '#c4ceff',
    outfit: '#2b324f', outfit2: '#5f6ec2', outfitDark: '#1c2136', accent: '#96a6ff',
    sock: '#22273d', shoe: '#1c2136', outfitStyle: 'hoodie',
    hairStyle: 'long', bangStyle: 'hime', eyeStyle: 'cool', headgear: 'rim-clip', backProp: 'stars', danceStyle: 'lo-fi-nod',
    greeting: 'Yo，理芽在这。放轻松，跟着感觉写就好。',
    danceQuips: ['这个 groove 很舒服，点头停不下来。', '氛围拉满了！'],
    idleEggs: [
      { action: 'bubble', text: '啵——吹个泡泡，发呆也是找灵感的一部分哦。' },
      { action: 'headphones', text: '放空一分钟，说不定下一秒就能想到神级副歌。' },
      { action: 'sleep', text: 'Zzz… 深夜 Lo-Fi 电台播送中…' }
    ]
  },
  {
    id: 'harusaruhi', name: '春猿火', fullName: '春猿火 (Harusaruhi)', group: 'kamitsubaki', color: '#f27855',
    hair: '#5c3734', hairHi: '#945f59', hairShade: '#3b211f',
    eye: '#f06441', eyeHi: '#ffb599',
    outfit: '#d65133', outfit2: '#2d2a33', outfitDark: '#94321c', accent: '#ffbe59',
    sock: '#2d2a33', shoe: '#2d2a33', outfitStyle: 'hoodie',
    hairStyle: 'medium', bangStyle: 'side', eyeStyle: 'fierce', headgear: 'haru-streak', backProp: 'flame', danceStyle: 'rap-pump',
    greeting: '春猿火来啦！把节奏点着，让整个桌面都热起来！',
    danceQuips: ['Yeah！这鼓点够炸！', '火花四溅！节奏不要停！'],
    idleEggs: [
      { action: 'stretch', text: '嘿咻！伸个懒腰热热身，随时准备把 BPM 拉满！' },
      { action: 'mic', text: 'Check 1, 2——别发呆啦，快把 Beat 放出来！' },
      { action: 'sleep', text: '烤着火苗眯五分钟… Zzz…' }
    ]
  },
  {
    id: 'isekaijoucho', name: 'ヰ世界情绪', fullName: 'ヰ世界情绪 (Isekaijoucho)', group: 'kamitsubaki', color: '#dce6ff',
    hair: '#eef2fa', hairHi: '#ffffff', hairShade: '#b8c4db',
    eye: '#62a5e8', eyeHi: '#bce0ff',
    outfit: '#f2f5fa', outfit2: '#475980', outfitDark: '#2f3d5c', accent: '#de526c',
    sock: '#ffffff', shoe: '#2f3d5c', outfitStyle: 'dress',
    hairStyle: 'long', bangStyle: 'parted', eyeStyle: 'gentle', headgear: 'joucho-veil', backProp: 'wings', danceStyle: 'angel-glide',
    greeting: '这里是ヰ世界情绪。愿白羽与和声守护你的创作时光。',
    danceQuips: ['纯白羽翼随和声舒展起来了。', '如梦境般透明的音色呢。'],
    idleEggs: [
      { action: 'paint', text: '用画笔在空气里画了一朵云，送给发呆的你。' },
      { action: 'feather', text: '一片羽毛轻轻飘落，像钢琴最后的余韵。' },
      { action: 'sleep', text: '蜷在羽翼里小憩片刻… Zzz…' }
    ]
  },
  {
    id: 'koko', name: '幸祜', fullName: '幸祜 (KOKO)', group: 'kamitsubaki', color: '#eb4b68',
    hair: '#332b36', hairHi: '#6b5b70', hairShade: '#201a22',
    eye: '#f04665', eyeHi: '#ffa1b3',
    outfit: '#332530', outfit2: '#bf304a', outfitDark: '#20151d', accent: '#ff708a',
    sock: '#20151d', shoe: '#20151d', outfitStyle: 'blazer',
    hairStyle: 'long', bangStyle: 'side', eyeStyle: 'cool', headgear: 'koko-streak', backProp: 'flame', danceStyle: 'rock-shred',
    greeting: '幸祜已就绪。失真吉他接好线了，随时进副歌。',
    danceQuips: ['失真过载全开！爽！', '这摇滚律动太带感了！'],
    idleEggs: [
      { action: 'tune', text: '叮——琴弦已经调准，随时可以进副歌炸场！' },
      { action: 'coffee', text: '安静喝口咖啡，最滚烫的旋律往往在发呆时降临。' },
      { action: 'sleep', text: '靠着音箱待机充电… Zzz…' }
    ]
  }
]);

const BY_ID = new Map(DANCERS.map((d) => [d.id, d]));

export function getDancer(id) {
  return BY_ID.get(id) || DANCERS[0];
}

export function nextDancerId(currentId) {
  const idx = DANCERS.findIndex((d) => d.id === currentId);
  return DANCERS[(idx + 1) % DANCERS.length].id;
}

export function pickIdleEasterEgg(dancer, prevAction = '') {
  const d = typeof dancer === 'string' ? getDancer(dancer) : dancer;
  const eggs = Array.isArray(d?.idleEggs) && d.idleEggs.length
    ? d.idleEggs
    : [{ action: 'sleep', text: 'Zzz… 发呆一会儿，灵感马上回来。' }];
  const pool = eggs.length > 1 ? eggs.filter((e) => e.action !== prevAction) : eggs;
  return pool[Math.floor(Math.random() * pool.length)] || eggs[0];
}

const R = (x, y, w, h, fill, op = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${op ? ` opacity="${op}"` : ''}/>`;

function pxGrid(rows, ox, oy, palette) {
  let out = '';
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      const col = palette[ch];
      if (!col) { x++; continue; }
      let run = 1;
      while (x + run < row.length && row[x + run] === ch) run++;
      out += `<rect x="${ox + x}" y="${oy + y}" width="${run}" height="1" fill="${col}"/>`;
      x += run;
    }
  }
  return out;
}

// ── 40×52 柔和复古回形针（无硬黑框，柔和金属光泽 + 淡黄便签） ──────────────────
const CLIPPY_SOFT_PAL = {
  D: '#5f7691', // 柔和钢蓝暗部（取代生硬纯黑）
  M: '#90aac7', // 银灰主色
  L: '#cfe2f5', // 亮银
  W: '#ffffff', // 高光点
  Y: '#f7ebb2', // 温润便签黄
  G: '#ded08e', // 便签暗部
  T: '#b8a869', // 折角
  N: '#99b8de'  // 便签淡横线
};

const CLIPPY_PAD_40 = [
  '..YYYYYYYYYYYYYYYYYYYYYY..',
  '.YYNNNNNNNNNNNNNNNNNNNNYG.',
  '.YYYYYYYYYYYYYYYYYYYYYYGG.',
  'YYYYNNNNNNNNNNNNNNNNNNYGTT',
  'GGGGGGGGGGGGGGGGGGGGGGGTT.',
  '.TTTTTTTTTTTTTTTTTTTTTT...'
];

const CLIPPY_WIRE_40 = [
  '....DDWWWWWWDD....',
  '..DDWWLLMMLLWWDD..',
  '.DWLMD......DMWLD.',
  '.DWMD..DDDD..DMWD.',
  'DWMD..DWLLWD..DMWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD.DWMD.DMWD.MWD',
  'DWMD..DWLLWD..DMWD',
  'DWMD...DDDD...DMWD',
  '.DWMD........DMWD.',
  '.DWLMD......DMWLD.',
  '..DDWWLLMMLLWWDD..',
  '....DDMMMMMMDD....'
];

const CLIPPY_NOTE_40 = [
  '..........DDDDDD....',
  '.........DWWWWLWDD..',
  '.........DWMD..DLWDD',
  '.........DWMD....DWD',
  '.........DWMD....DWD',
  '.........DWMD...DMD.',
  '.........DWMD.......',
  '.........DWMD.......',
  '.........DWMD.......',
  '.........DWMD.......',
  '.........DWMD.......',
  '.........DWMD.......',
  '.........DWMD.......',
  '.........DWMD.......',
  '.........DWMD.......',
  '.........DWMD.......',
  '....DDDDDDWMD.......',
  '..DDWWWWLLWMD.......',
  '.DWWLLLLMMMD........',
  '.DWMMMMMMMMD........',
  '.DWMMMMDDDD.........',
  '..DDDDDD............'
];

function renderZzz40(ox, oy, f) {
  const b = f % 2 === 0 ? 0 : -1;
  return R(ox, oy + 4 + b, 5, 1, '#a8dbff') + R(ox + 3, oy + 5 + b, 1, 1, '#a8dbff')
    + R(ox + 1, oy + 6 + b, 2, 1, '#a8dbff') + R(ox, oy + 7 + b, 5, 1, '#d6eeff')
    + R(ox + 5, oy - b, 4, 1, '#e6f5ff') + R(ox + 7, oy + 1 - b, 1, 1, '#e6f5ff') + R(ox + 5, oy + 2 - b, 4, 1, '#ffffff');
}

function renderClippySvg(d, f, { mode = 'idle', action = '', blink = false } = {}) {
  const isDance = mode === 'dance';
  const isSleep = mode === 'easter' && action === 'sleep';
  const isKnock = mode === 'easter' && action === 'knock';
  const isMorph = mode === 'easter' && action === 'note-morph';

  const drawEyes = (ox, oy, pupilDx, browLift, blush) => {
    let s = '';
    // 柔和深灰弯眉（非纯黑）
    s += R(ox + 1, oy + (browLift < 0 ? -1 : 0), 5, 1, '#3b495e') + R(ox + 9, oy + (browLift > 0 ? -1 : 0), 5, 1, '#3b495e');
    if (blink || isSleep) {
      s += R(ox + 1, oy + 5, 5, 1, '#3b495e') + R(ox + 9, oy + 5, 5, 1, '#3b495e');
      return s;
    }
    for (const ex of [ox, ox + 8]) {
      s += R(ex + 1, oy + 2, 5, 6, '#ffffff') + R(ex, oy + 3, 7, 4, '#ffffff');
      s += R(ex + 1, oy + 7, 5, 1, '#dce8f5');
      const px = ex + 2 + pupilDx;
      s += R(px, oy + 3, 3, 4, '#253145') + R(px, oy + 3, 1, 1, '#ffffff') + R(px + 1, oy + 6, 1, 1, '#70cfff');
    }
    if (blush) {
      s += R(ox - 1, oy + 8, 2, 1, '#ff9bb5', '.7') + R(ox + 14, oy + 8, 2, 1, '#ff9bb5', '.7');
    }
    return s;
  };

  if (isMorph) {
    const bob = f % 2 === 0 ? 0 : -2;
    return `<svg class="dancer-svg clippy-svg" viewBox="0 0 40 52" shape-rendering="crispEdges" aria-hidden="true">
      ${R(10, 47, 20, 3, '#000000', '.34')}${R(12, 46, 16, 1, d.color, '.42')}
      ${pxGrid(CLIPPY_PAD_40, 7, 41, CLIPPY_SOFT_PAL)}
      ${pxGrid(CLIPPY_NOTE_40, 10, 14 + bob, CLIPPY_SOFT_PAL)}
      ${drawEyes(12, 20 + bob, f % 2 === 0 ? 1 : -1, 1, true)}
      ${R(4, 14 - bob, 2, 2, '#ffe175')}${R(34, 24 + bob, 2, 2, '#8fd3ff')}
    </svg>`;
  }

  const dy = isDance ? (f === 1 ? -3 : f === 3 ? -1 : 0)
    : isKnock ? (f % 2 === 0 ? -1 : 1)
    : isSleep ? 3
    : (f % 2 === 1 ? -1 : 0);
  const dx = isDance ? (f === 0 ? -1 : f === 2 ? 1 : 0) : isKnock && f % 2 === 1 ? 2 : 0;
  const lookDx = isDance ? (f === 0 ? -1 : f === 2 ? 1 : 0) : isKnock ? 1 : (f === 3 ? 1 : 0);
  const browLift = isDance ? (f === 1 ? 1 : f === 3 ? -1 : 0) : 0;

  let fx = '';
  if (isDance) {
    fx += R(3, f % 2 === 0 ? 9 : 6, 2, 5, '#ffe175') + R(5, f % 2 === 0 ? 9 : 6, 3, 2, '#ffe175') + R(2, f % 2 === 0 ? 13 : 10, 3, 2, '#ffe175');
    fx += R(34, f % 2 === 0 ? 14 : 11, 2, 4, '#8fd3ff') + R(33, f % 2 === 0 ? 17 : 14, 3, 2, '#8fd3ff');
  } else if (isSleep) {
    fx += renderZzz40(28, 7, f);
  } else if (isKnock) {
    const k = f % 2;
    fx += R(32, 16 - k, 2, 2, '#ffe175') + R(35, 14 + k, 2, 2, '#ffffff') + R(35, 19 - k, 2, 2, '#ffe175');
  }

  return `<svg class="dancer-svg clippy-svg" viewBox="0 0 40 52" shape-rendering="crispEdges" aria-hidden="true">
    ${R(10, 47, 20, 3, '#000000', '.34')}${R(12, 46, 16, 1, d.color, isDance ? '.62' : '.34')}
    ${pxGrid(CLIPPY_PAD_40, 7, 41, CLIPPY_SOFT_PAL)}
    ${pxGrid(CLIPPY_WIRE_40, 11 + dx, 11 + dy, CLIPPY_SOFT_PAL)}
    ${drawEyes(13 + dx, 16 + dy, lookDx, browLift, isDance)}
    ${fx}
  </svg>`;
}

// ── 40×52 柔和复古像素动漫小人（无硬黑描边、多眼型/多刘海/自然灵动动作） ──────────
function renderBackProp40(d, f, mode) {
  const isDance = mode === 'dance';
  const dy = isDance ? (f === 1 ? -2 : f === 3 ? -1 : 0) : (f % 2 === 1 ? -1 : 0);
  const sway = f === 0 ? -1 : f === 2 ? 1 : 0;
  const pulse = isDance && (f === 1 || f === 3);
  switch (d.backProp) {
    case 'gap':
      return R(2, 11 + dy, pulse ? 8 : 7, 22, '#411869', '.92')
        + R(3, 13 + dy, pulse ? 6 : 5, 18, '#64269e')
        + R(4, 18 + dy, 3, 8, '#e0486c') + R(5, 20 + dy, 1, 4, '#ffffff')
        + R(1, 13 + dy, 2, 2, '#e0486c') + R(7, 29 + dy, 2, 2, '#e0486c');
    case 'tails':
      return R(2 + sway, 26 + dy, 9, pulse ? 14 : 12, '#e8be58') + R(3 + sway, 27 + dy, 5, 5, '#fff3c4') + R(4 + sway, 33 + dy, 6, 5, '#c49133')
        + R(29 - sway, 26 + dy, 9, pulse ? 14 : 12, '#e8be58') + R(32 - sway, 27 + dy, 5, 5, '#fff3c4') + R(30 - sway, 33 + dy, 6, 5, '#c49133');
    case 'ice-wings': {
      const l = pulse ? -2 : 0;
      return R(1, 19 + dy + l, 9, 4, '#8ee5ff') + R(2, 20 + dy + l, 6, 2, '#e8fbff')
        + R(3, 25 + dy + l, 8, 4, '#5ec0f2') + R(5, 31 + dy + l, 6, 3, '#3879cf')
        + R(30, 19 + dy + l, 9, 4, '#8ee5ff') + R(32, 20 + dy + l, 6, 2, '#e8fbff')
        + R(29, 25 + dy + l, 8, 4, '#5ec0f2') + R(29, 31 + dy + l, 6, 3, '#3879cf');
    }
    case 'knives':
      return R(2 + (pulse ? 1 : 0), 16 + dy, 7, 2, '#e6eef7') + R(7 + (pulse ? 1 : 0), 16 + dy, 2, 2, '#40a676')
        + R(31 - (pulse ? 1 : 0), 23 + dy, 7, 2, '#e6eef7') + R(31 - (pulse ? 1 : 0), 23 + dy, 2, 2, '#40a676');
    case 'wings': {
      const l = pulse ? -2 : 0;
      return R(2, 21 + dy + l, 8, 12, '#e6eefc', '.92') + R(4, 23 + dy + l, 5, 7, '#ffffff') + R(3, 32 + dy + l, 3, 2, '#d2dff5')
        + R(30, 21 + dy + l, 8, 12, '#e6eefc', '.92') + R(31, 23 + dy + l, 5, 7, '#ffffff') + R(34, 32 + dy + l, 3, 2, '#d2dff5');
    }
    case 'flame':
      return R(3, 27 + dy - (pulse ? 2 : 0), 5, pulse ? 12 : 9, d.accent, '.88') + R(4, 30 + dy - (pulse ? 1 : 0), 3, 5, '#ffe680')
        + R(32, 25 + dy - (pulse ? 2 : 0), 5, pulse ? 12 : 10, d.accent, '.88') + R(33, 28 + dy - (pulse ? 1 : 0), 3, 5, '#ffe680');
    case 'petals':
      return R(3 + sway, 13 + dy, 3, 3, '#ffb8d4') + R(34 - sway, 19 + dy, 3, 3, '#a3dcff') + R(5 - sway, 31 + dy, 2, 2, '#ffd9e8');
    case 'moon':
      return R(3, 7 + dy, 7, 7, '#ffe699', '.88') + R(4, 8 + dy, 5, 5, '#fff9db') + R(7, 8 + dy, 2, 3, '#1e2230', '.35');
    case 'stars':
      return R(4 + sway, 12 + dy, 1, 5, d.accent) + R(2 + sway, 14 + dy, 5, 1, d.accent) + R(4 + sway, 14 + dy, 1, 1, '#ffffff')
        + R(34 - sway, 18 + dy, 3, 3, '#ffffff', '.75');
    default:
      return R(3 + sway, 13 + dy, 2, 5, d.accent, '.88') + R(2 + sway, 16 + dy, 3, 2, d.accent)
        + R(34 - sway, 18 + dy, 2, 4, d.color, '.75') + R(33 - sway, 21 + dy, 3, 2, d.color);
  }
}

function renderBangs40(d, dy) {
  // 4 种截然不同的前刘海造型，消除“统一换皮感”
  let s = R(11, 8 + dy, 18, 6, d.hair) + R(13, 7 + dy, 14, 2, d.hair)
    // 柔和高光天使环（无刺眼纯白块）
    + R(13, 10 + dy, 5, 1, d.hairHi) + R(20, 10 + dy, 2, 1, d.hairHi) + R(24, 10 + dy, 4, 1, d.hairHi);
  if (d.bangStyle === 'hime') {
    // 齐刘海 + 姬发式直鬓角
    s += R(11, 13 + dy, 18, 3, d.hair) + R(12, 15 + dy, 16, 1, d.hairShade, '.45')
      + R(9, 13 + dy, 3, 16, d.hair) + R(10, 26 + dy, 2, 3, d.hairShade)
      + R(28, 13 + dy, 3, 16, d.hair) + R(28, 26 + dy, 2, 3, d.hairShade);
  } else if (d.bangStyle === 'side') {
    // 帅气斜分刘海
    s += R(11, 13 + dy, 7, 4, d.hair) + R(18, 13 + dy, 6, 3, d.hair) + R(24, 13 + dy, 5, 2, d.hair)
      + R(10, 13 + dy, 2, 13, d.hair) + R(28, 13 + dy, 2, 11, d.hair);
  } else if (d.bangStyle === 'fluffy') {
    // 蓬松微翘碎刘海
    s += R(11, 13 + dy, 4, 4, d.hair) + R(16, 13 + dy, 3, 3, d.hair) + R(20, 13 + dy, 4, 4, d.hair) + R(25, 13 + dy, 4, 3, d.hair)
      + R(9, 14 + dy, 3, 11, d.hair) + R(28, 14 + dy, 3, 11, d.hair)
      + R(19, 6 + dy, 2, 2, d.hair); // 俏皮小呆毛
  } else {
    // 温柔中分刘海 + 垂耳卷发
    s += R(11, 13 + dy, 7, 4, d.hair) + R(22, 13 + dy, 7, 4, d.hair) + R(18, 13 + dy, 4, 2, d.hair)
      + R(9, 13 + dy, 3, 14, d.hair) + R(28, 13 + dy, 3, 14, d.hair);
  }
  return s;
}

function renderEyes40(d, dy, { closed = false, lookDx = 0, isDance = false, isMunch = false, f = 0 } = {}) {
  const lash = '#4a3a4d'; // 温润深紫灰睫毛（绝不用生硬纯黑）
  let s = '';
  if (closed) {
    s += R(14, 19 + dy, 4, 1, lash) + R(13, 18 + dy, 1, 1, lash)
      + R(22, 19 + dy, 4, 1, lash) + R(26, 18 + dy, 1, 1, lash);
  } else if (d.eyeStyle === 'cool') {
    // 冷艳细长半眯眼
    s += R(13, 17 + dy, 5, 1, lash) + R(14, 18 + dy, 4, 3, d.eye) + R(14 + lookDx, 18 + dy, 1, 1, '#ffffff') + R(15, 20 + dy, 2, 1, d.eyeHi);
    s += R(22, 17 + dy, 5, 1, lash) + R(22, 18 + dy, 4, 3, d.eye) + R(22 + lookDx, 18 + dy, 1, 1, '#ffffff') + R(23, 20 + dy, 2, 1, d.eyeHi);
  } else if (d.eyeStyle === 'gentle') {
    // 温柔垂眼
    s += R(14, 17 + dy, 4, 1, lash) + R(13, 18 + dy, 1, 1, lash)
      + R(14, 18 + dy, 4, 3, d.eye) + R(14 + lookDx, 18 + dy, 1, 1, '#ffffff') + R(15, 20 + dy, 2, 1, d.eyeHi);
    s += R(22, 17 + dy, 4, 1, lash) + R(26, 18 + dy, 1, 1, lash)
      + R(22, 18 + dy, 4, 3, d.eye) + R(22 + lookDx, 18 + dy, 1, 1, '#ffffff') + R(23, 20 + dy, 2, 1, d.eyeHi);
  } else if (d.eyeStyle === 'fierce') {
    // 燃系上挑元气眼
    s += R(13, 16 + dy, 2, 1, lash) + R(15, 17 + dy, 3, 1, lash)
      + R(14, 18 + dy, 4, 3, d.eye) + R(14 + lookDx, 18 + dy, 1, 1, '#ffffff') + R(15, 20 + dy, 2, 1, d.eyeHi);
    s += R(25, 16 + dy, 2, 1, lash) + R(22, 17 + dy, 3, 1, lash)
      + R(22, 18 + dy, 4, 3, d.eye) + R(22 + lookDx, 18 + dy, 1, 1, '#ffffff') + R(23, 20 + dy, 2, 1, d.eyeHi);
  } else if (d.eyeStyle === 'shy') {
    // 软萌兔耳小鹿眼
    s += R(14, 16 + dy, 3, 1, lash, '.65') + R(14, 17 + dy, 4, 4, d.eye) + R(14 + lookDx, 17 + dy, 2, 1, '#ffffff') + R(15, 20 + dy, 2, 1, d.eyeHi);
    s += R(23, 16 + dy, 3, 1, lash, '.65') + R(22, 17 + dy, 4, 4, d.eye) + R(22 + lookDx, 17 + dy, 2, 1, '#ffffff') + R(23, 20 + dy, 2, 1, d.eyeHi);
  } else {
    // 元气圆眼
    s += R(14, 17 + dy, 4, 4, d.eye) + R(14 + lookDx, 17 + dy, 1, 2, '#ffffff') + R(15, 20 + dy, 2, 1, d.eyeHi);
    s += R(22, 17 + dy, 4, 4, d.eye) + R(22 + lookDx, 17 + dy, 1, 2, '#ffffff') + R(23, 20 + dy, 2, 1, d.eyeHi);
  }

  // 柔和腮红
  s += R(12, 21 + dy, 2, 1, '#f59ab2', '.68') + R(26, 21 + dy, 2, 1, '#f59ab2', '.68');
  // 灵动小嘴
  if (isDance && (f === 1 || f === 3)) {
    s += R(19, 22 + dy, 2, 2, '#d97182') + R(19, 22 + dy, 2, 1, '#ff9eb0');
  } else if (isMunch) {
    s += R(18, 22 + dy, 1, 1, '#c97d7d') + R(20, 22 + dy, 1, 1, '#c97d7d') + R(19, 23 + dy, 2, 1, '#d98a8a');
  } else if (d.eyeStyle === 'cool') {
    s += R(19, 22 + dy, 3, 1, '#ba7b7b');
  } else {
    s += R(19, 22 + dy, 2, 1, '#c97f7f');
  }
  return s;
}

function renderHeadgear40(d, dy, f, mode, action) {
  const isDance = mode === 'dance';
  const earFlop = mode === 'easter' && action === 'ear-flop';
  const drillSpin = (mode === 'easter' && action === 'drill-spin') || (isDance && (f === 1 || f === 3));
  switch (d.headgear) {
    case 'yukari-hat':
      return R(12, 4 + dy, 16, 4, '#f5f0fa') + R(14, 3 + dy, 12, 2, '#ffffff')
        + R(11, 7 + dy, 18, 2, '#e0486c') + R(27, 6 + dy, 4, 4, '#e0486c');
    case 'fox-hat':
      return R(11, 1 + dy, 5, 7, '#f2d074') + R(12, 3 + dy, 3, 4, '#f7c8b8')
        + R(24, 1 + dy, 5, 7, '#f2d074') + R(25, 3 + dy, 3, 4, '#f7c8b8')
        + R(12, 5 + dy, 16, 4, '#f5f1e6') + R(18, 6 + dy, 4, 2, '#d94555');
    case 'rabbit-ears':
      if (earFlop) {
        return R(4, 8 + dy, 9, 3, '#f2f3f8') + R(5, 9 + dy, 7, 1, '#f2a8c0')
          + R(27, 8 + dy, 9, 3, '#f2f3f8') + R(28, 9 + dy, 7, 1, '#f2a8c0');
      }
      return R(isDance && f === 0 ? 12 : 13, 0 + dy, 4, 9, '#f2f3f8') + R(isDance && f === 0 ? 13 : 14, 2 + dy, 2, 5, '#f2a8c0')
        + R(isDance && f === 2 ? 24 : 23, 0 + dy, 4, 9, '#f2f3f8') + R(isDance && f === 2 ? 25 : 24, 2 + dy, 2, 5, '#f2a8c0');
    case 'cirno-ribbon':
      return R(8, 4 + dy, 8, 5, '#3879cf') + R(10, 5 + dy, 4, 2, '#85d6ff')
        + R(24, 4 + dy, 8, 5, '#3879cf') + R(26, 5 + dy, 4, 2, '#85d6ff')
        + R(16, 5 + dy, 8, 3, '#a3eeff');
    case 'maid-band':
      return R(11, 5 + dy, 18, 4, '#f4f7fc') + R(13, 4 + dy, 14, 1, '#ffffff') + R(12, 8 + dy, 16, 1, '#40a676');
    case 'tianyi-buns':
      return R(6, 6 + dy, 5, 6, '#969fb3') + R(7, 7 + dy, 2, 2, '#cbd3e6') + R(6, 11 + dy, 5, 2, '#70d0ff') + R(7, 13 + dy, 2, 4, '#70d0ff')
        + R(29, 6 + dy, 5, 6, '#969fb3') + R(31, 7 + dy, 2, 2, '#cbd3e6') + R(29, 11 + dy, 5, 2, '#70d0ff') + R(31, 13 + dy, 2, 4, '#70d0ff');
    case 'teto-drills': {
      const sp = drillSpin ? 2 : 0;
      return R(4 - sp, 9 + dy, 6 + sp, 5, '#de5070') + R(5 - sp, 10 + dy, 4, 1, '#ffa6ba')
        + R(5 - sp, 14 + dy, 5, 5, '#c43b5c') + R(6 - sp, 15 + dy, 3, 1, '#ffa6ba')
        + R(6 - sp, 19 + dy, 4, 5, '#a32f4c')
        + R(30, 9 + dy, 6 + sp, 5, '#de5070') + R(31, 10 + dy, 4, 1, '#ffa6ba')
        + R(30, 14 + dy, 5, 5, '#c43b5c') + R(31, 15 + dy, 3, 1, '#ffa6ba')
        + R(30, 19 + dy, 4, 5, '#a32f4c')
        + R(9, 9 + dy, 2, 3, '#ff9eb5') + R(29, 9 + dy, 2, 3, '#ff9eb5');
    }
    case 'haru-streak':
    case 'koko-streak':
      return R(23, 10 + dy, 4, 8, d.accent) + R(24, 11 + dy, 1, 6, '#ffffff', '.4');
    case 'joucho-veil':
      return R(11, 5 + dy, 18, 3, '#ffffff', '.92') + R(26, 6 + dy, 5, 5, '#de526c') + R(27, 7 + dy, 2, 2, '#ff9eb0');
    case 'kaf-hood':
      return R(10, 5 + dy, 20, 4, '#f086b0', '.9') + R(12, 5 + dy, 16, 1, '#ffc2da');
    case 'ia-braids':
      return R(8, 17 + dy, 3, 13, '#f2dae5') + R(8, 22 + dy, 3, 2, '#eb6594')
        + R(29, 17 + dy, 3, 13, '#f2dae5') + R(29, 22 + dy, 3, 2, '#eb6594');
    default:
      return R(24, 8 + dy, 4, 2, d.accent);
  }
}

function renderOutfit40(d, dy) {
  let s = '';
  // 上衣（柔和分色无黑硬框）
  s += R(14, 26 + dy, 12, 9, d.outfit) + R(14, 26 + dy, 2, 8, d.outfitDark, '.5') + R(24, 26 + dy, 2, 8, d.outfitDark, '.5');
  if (d.outfitStyle === 'maid') {
    s += R(16, 26 + dy, 8, 9, '#f4f7fc') + R(18, 27 + dy, 4, 3, d.accent) + R(19, 28 + dy, 2, 1, '#ffffff');
  } else if (d.outfitStyle === 'blazer') {
    s += R(17, 26 + dy, 6, 7, d.outfit2) + R(19, 27 + dy, 2, 6, d.accent);
  } else if (d.outfitStyle === 'hoodie') {
    s += R(16, 27 + dy, 1, 5, d.accent) + R(23, 27 + dy, 1, 5, d.accent) + R(16, 32 + dy, 8, 2, d.outfit2);
  } else {
    s += R(16, 26 + dy, 8, 4, d.outfit2) + R(18, 27 + dy, 4, 3, d.accent) + R(19, 28 + dy, 2, 1, '#ffffff', '.85');
  }
  // A 字微微展开的柔润褶皱裙（y=34..42）
  s += R(13, 34 + dy, 14, 2, d.outfitDark, '.85');
  s += R(11, 35 + dy, 18, 5, d.outfit);
  s += R(10, 38 + dy, 20, 3, d.outfit);
  // 轻柔裙褶暗影
  s += R(14, 35 + dy, 2, 6, d.outfitDark, '.48') + R(19, 35 + dy, 2, 6, d.outfitDark, '.42') + R(24, 35 + dy, 2, 6, d.outfitDark, '.48');
  if (d.outfitStyle === 'maid') {
    s += R(16, 35 + dy, 8, 6, '#f4f7fc');
  }
  // 蕾丝/饰边下摆
  s += R(10, 40 + dy, 20, 2, d.outfit2) + R(12, 39 + dy, 16, 1, d.accent, '.8');
  return s;
}

function renderDanceAccent40(d, f, dy) {
  const beat = f % 2 === 1;
  switch (d.danceStyle) {
    case 'fan-sway':
      return R(beat ? 30 : 29, 23 + dy, 7, 5, '#e0486c') + R(beat ? 31 : 30, 24 + dy, 5, 2, '#ffe175') + R(31, 28 + dy, 2, 2, '#985ae0');
    case 'idol-wave':
      return R(30, 22 + dy, 4, 4, '#70d0ff') + R(31, 23 + dy, 1, 1, '#ffffff') + R(31, 26 + dy, 2, 4, '#388fc2')
        + R(beat ? 3 : 5, 7 + dy, 2, 4, '#70d0ff') + R(beat ? 2 : 4, 10 + dy, 3, 2, '#ffffff');
    case 'keytar-groove':
      return R(10, 30 + dy, 20, 5, '#2b3242') + R(12, 32 + dy, 15, 2, '#ffffff') + R(beat ? 14 : 20, 31 + dy, 5, 1, '#62e3e3');
    case 'rock-shred':
      return R(9, 30 + dy, 22, 5, '#bf304a') + R(11, 31 + dy, 4, 3, '#20151d') + R(20, 31 + dy, 11, 2, '#e6d8c3')
        + (beat ? R(33, 24, 3, 3, '#ffe175') + R(35, 27, 2, 2, '#ff708a') : '');
    case 'ice-spin':
      return R(31, 7 + dy, 6, 6, '#a3eeff', '.92') + R(32, 8 + dy, 4, 4, '#3879cf') + R(33, 9 + dy, 2, 1, '#ffffff');
    case 'knife-toss':
      return R(32, 23 + dy, 1, 4, '#e0b85c') + R(beat ? 30 : 29, 27 + dy, 5, 5, '#f0be54') + R(beat ? 31 : 30, 28 + dy, 3, 3, '#ffffff');
    case 'rap-pump':
      return R(30, 23 + dy, 4, 4, '#ffbe59') + R(31, 27 + dy, 2, 4, '#2d2a33') + R(4, (beat ? 14 : 18) + dy, 3, 3, '#ffbe59');
    default:
      return beat
        ? R(3, 9, 2, 2, d.color) + R(35, 11, 2, 2, '#ffffff')
        : R(4, 11, 2, 2, '#ffffff') + R(34, 8, 2, 2, d.color);
  }
}

function renderEasterOverlay40(d, action, f, dy) {
  const bob = f % 2 === 0 ? 0 : -1;
  switch (action) {
    case 'sleep':
    case 'gap-nap':
      return renderZzz40(28, 7, f);
    case 'freeze':
      return R(7, 8 + dy, 26, 40, '#85e4ff', '.32')
        + R(7, 8 + dy, 26, 2, '#e3fbff', '.85')
        + R(7, 8 + dy, 2, 40, '#c7f5ff', '.7')
        + R(31, 8 + dy, 2, 40, '#3879cf', '.55')
        + R(11, 12 + dy, 3, 9, '#ffffff', '.52');
    case 'baguette':
      return R(25, 25 + dy + bob, 13, 5, '#de9840') + R(26, 26 + dy + bob, 11, 2, '#fae09e')
        + R(28, 25 + dy + bob, 1, 3, '#a6601e') + R(31, 25 + dy + bob, 1, 3, '#a6601e') + R(34, 25 + dy + bob, 1, 3, '#a6601e');
    case 'bun':
      return R(28, 26 + dy + bob, 9, 6, '#fffaf0') + R(30, 25 + dy + bob, 5, 2, '#ffffff') + R(29, 31 + dy + bob, 7, 1, '#e3d7c5')
        + R(30, 21 + dy - bob, 1, 3, '#ffffff', '.7') + R(34, 20 + dy + bob, 1, 3, '#ffffff', '.55');
    case 'tea':
    case 'coffee': {
      const c = action === 'coffee';
      return R(28, 31 + dy + bob, 9, 2, '#e8edf5') + R(29, 26 + dy + bob, 7, 5, c ? '#593b2c' : '#f5f2e9')
        + R(30, 27 + dy + bob, 5, 2, c ? '#2b180f' : '#d68245') + R(36, 27 + dy + bob, 2, 3, c ? '#593b2c' : '#e0d9ca')
        + R(31, 22 + dy - bob, 1, 3, '#ffffff', '.68') + R(34, 21 + dy + bob, 1, 3, '#ffffff', '.5');
    }
    case 'knock':
      return R(32, 16 + bob, 2, 2, '#ffe175') + R(35, 14 - bob, 2, 2, '#ffffff') + R(35, 19 + bob, 2, 2, '#ffe175');
    case 'bubble':
      return R(19, 21 + dy, 6 + (bob === 0 ? 0 : 1), 6 + (bob === 0 ? 0 : 1), '#f7a8d4', '.88') + R(20, 22 + dy, 2, 2, '#ffffff');
    case 'headphones':
      return R(9, 7 + dy, 22, 2, '#3a4459') + R(8, 9 + dy, 2, 8, '#3a4459') + R(30, 9 + dy, 2, 8, '#3a4459')
        + R(7, 16 + dy, 4, 7, '#3a4459') + R(8, 17 + dy, 2, 5, d.color)
        + R(29, 16 + dy, 4, 7, '#3a4459') + R(30, 17 + dy, 2, 5, d.color);
    case 'star':
    case 'moon':
      return R(29, 8 + bob, 7, 7, '#ffe680') + R(30, 9 + bob, 5, 5, '#fffbe0')
        + R(27, 11 + bob, 2, 1, '#ffe680') + R(36, 11 + bob, 2, 1, '#ffe680');
    case 'boast':
      return R(29, 10 + bob, 9, 9, '#ffffff') + R(30, 11 + bob, 7, 7, '#3879cf') + R(32, 12 + bob, 3, 2, '#ffffff') + R(34, 14 + bob, 1, 3, '#ffffff');
    case 'abacus':
    case 'sketch':
      return R(28, 24 + dy + bob, 9, 8, '#f5e6c8') + R(29, 26 + dy + bob, 7, 1, '#c49133') + R(29, 28 + dy + bob, 5, 1, '#6199e8') + R(29, 30 + dy + bob, 6, 1, '#e0486c');
    case 'watch':
    case 'tune':
    case 'polish':
      return R(32, 20 + dy, 1, 4, '#e0b85c') + R(29, 24 + dy + bob, 7, 7, '#ffe175') + R(30, 25 + dy + bob, 5, 5, '#ffffff') + R(32, 26 + dy + bob, 1, 2, '#3a4459');
    default:
      return R(30, 12 + bob, 3, 3, d.color) + R(34, 9 - bob, 2, 2, '#ffffff') + R(4, 14 - bob, 2, 2, d.accent || d.color);
  }
}

/**
 * 绘制 40×52 柔和复古像素陪伴小人（无硬黑描边、多神态差异、灵动自然）。
 */
export function dancerSpriteSvg(dancer, frame = 0, options = {}) {
  const d = typeof dancer === 'string' ? getDancer(dancer) : dancer;
  const mode = options?.mode || 'idle';
  const action = options?.action || '';
  const blink = Boolean(options?.blink);
  const f = ((frame % 4) + 4) % 4;

  if (d.kind === 'clippy') {
    return renderClippySvg(d, f, { mode, action, blink });
  }

  const isDance = mode === 'dance';
  const isSleep = mode === 'easter' && (action === 'sleep' || action === 'gap-nap');
  const isMunch = mode === 'easter' && (action === 'bun' || action === 'baguette' || action === 'tea' || action === 'coffee');
  const isFloat = (isDance && (d.danceStyle === 'star-float' || d.danceStyle === 'angel-glide'))
    || (mode === 'easter' && action === 'float');

  // 轻盈贴地律动（最大仅跃起 2px，脚不虚浮）
  const dy = isFloat ? (f === 1 || f === 2 ? -3 : -1)
    : isDance ? (f === 1 ? -2 : f === 3 ? -1 : 0)
    : isSleep ? 2
    : (f % 2 === 1 ? -1 : 0);

  const lArmY = isDance ? (f === 0 ? 23 : f === 1 ? 28 : f === 2 ? 25 : 29)
    : (mode === 'easter' && action === 'stretch') ? 21
    : 28;
  const rArmY = isDance ? (f === 0 ? 29 : f === 1 ? 23 : f === 2 ? 28 : 25)
    : (mode === 'easter' && ['tea', 'coffee', 'bun', 'baguette', 'knock', 'watch', 'boast', 'paint', 'stretch', 'abacus', 'sketch'].includes(action)) ? 24
    : 28;

  const lLegX = isDance && (f === 0 || f === 1) ? 13 : 14;
  const rLegX = isDance && (f === 2 || f === 3) ? 23 : 22;
  const lLegH = isDance && f === 1 ? 6 : 8;
  const rLegH = isDance && f === 3 ? 6 : 8;
  const backHairH = d.hairStyle === 'long' ? 27 : d.hairStyle === 'short' ? 14 : 20;
  const sway = isDance ? (f === 0 ? -1 : f === 2 ? 1 : 0) : 0;
  // 待机时偶尔轻轻瞥一眼左右，更有活人感
  const lookDx = isDance ? (f === 0 ? -1 : f === 2 ? 1 : 0) : (mode === 'idle' && f === 3 ? 1 : 0);

  return `<svg class="dancer-svg" viewBox="0 0 40 52" shape-rendering="crispEdges" aria-hidden="true">
    <!-- 轻柔脚底投影 -->
    ${R(11, 48, 18, 2, '#000000', '.36')}${R(13, 47, 14, 1, d.color, isDance ? '.65' : '.32')}

    <!-- 背后专属像素道具 -->
    ${renderBackProp40(d, f, mode)}

    <!-- 柔和圆润后发（同色暗边，无黑硬线） -->
    ${R(10 + sway, 10 + dy, 20, backHairH, d.hairShade)}
    ${R(11 + sway, 9 + dy, 18, backHairH - 1, d.hair)}
    ${d.hairStyle === 'long' ? R(9 + sway, 24 + dy, 2, 11, d.hairShade) + R(29 + sway, 24 + dy, 2, 11, d.hairShade) : ''}

    <!-- 柔和圆润 Q 版脸型 -->
    ${R(12, 13 + dy, 16, 11, '#fde6d7')}
    ${R(13, 23 + dy, 14, 2, '#f5d2be')}
    ${R(15, 25 + dy, 10, 1, '#e6b8a2')}
    <!-- 额头微阴影与小脖子 -->
    ${R(12, 14 + dy, 16, 2, '#f4d3bf', '.75')}
    ${R(18, 25 + dy, 4, 2, '#ecc2ab')}

    <!-- 角色专属神态眼睛与嘴 -->
    ${renderEyes40(d, dy, { closed: blink || isSleep, lookDx, isDance, isMunch, f })}

    <!-- 角色专属前刘海 -->
    ${renderBangs40(d, dy)}

    <!-- 角色专属头饰 -->
    ${renderHeadgear40(d, dy, f, mode, action)}

    <!-- 双腿、过膝袜与小鞋 -->
    ${R(lLegX, 41 + dy, 4, lLegH, '#fde6d7')}
    ${R(lLegX, 41 + Math.max(1, lLegH - 5) + dy, 4, 3, d.sock || '#f7f7fb')}
    ${R(lLegX, 41 + lLegH - 3 + dy, 4, 3, d.shoe || d.outfitDark)}
    ${R(lLegX, 41 + lLegH - 2 + dy, 2, 1, d.accent)}

    ${R(rLegX, 41 + dy, 4, rLegH, '#fde6d7')}
    ${R(rLegX, 41 + Math.max(1, rLegH - 5) + dy, 4, 3, d.sock || '#f7f7fb')}
    ${R(rLegX, 41 + rLegH - 3 + dy, 4, 3, d.shoe || d.outfitDark)}
    ${R(rLegX + 2, 41 + rLegH - 2 + dy, 2, 1, d.accent)}

    <!-- 柔和褶皱服装 -->
    ${renderOutfit40(d, dy)}

    <!-- 灵动摆动双臂与袖口 -->
    ${R(9, lArmY + dy, 5, 5, d.outfit2)}${R(9, lArmY + 4 + dy, 5, 1, d.accent)}${R(10, lArmY + 5 + dy, 4, 2, '#fde6d7')}
    ${R(26, rArmY + dy, 5, 5, d.outfit2)}${R(26, rArmY + 4 + dy, 5, 1, d.accent)}${R(26, rArmY + 5 + dy, 4, 2, '#fde6d7')}

    <!-- 舞蹈道具与发呆彩蛋 -->
    ${isDance ? renderDanceAccent40(d, f, dy) : ''}
    ${mode === 'easter' ? renderEasterOverlay40(d, action, f, dy) : ''}
  </svg>`;
}
