// HARMONIA AI 专业音乐制作 Skill 技能生态 2.0
// 内置 12 套大师级编曲/调音/混音 SOP 技能包 + 用户自定义 .md 技能加载 + 持久化审美偏好记忆。

export const AI_SKILLS = [
  {
    id: 'auto-composer',
    name: '全自动编曲导演',
    short: '编曲SOP',
    category: 'director',
    desc: '五阶段制作闭环：立蓝图 → 写核心灵魂动机 → 展多轨对位与段落弧线 → Pro-Q/Soundgoodizer/BOSS 混音 → 声学+乐理双维审听精修',
    match: /创作|写一首|编一首|整首|完整|纯音乐|自动|帮我做|生成一首|compose|song|arrange/i,
    prompt: `[Skill:五阶段全自动编曲导演 SOP]
严格按制作团队流程连续执行工具，绝不敷衍：
1. 【立蓝图】先调用 set_song_blueprint 锁定曲风、BPM、调性、和弦进行、段落表与配器，并调用 set_section_markers 写段落标记轨。
2. 【核心灵魂动机】先调用 write_motif_notes 用紧凑乐谱写一段有记忆点的 2-4 小节核心主旋律 Motif（带 developAcrossBars），再展开多轨伴奏（和弦/贝斯/鼓组/对位副旋律 generate_counter_melody）。
3. 【段落反差】确保 Intro 留白、Pre-Chorus 推升、Chorus 全员叠厚、Outro 收束，必要时用 write_automation 写淡入淡出。
4. 【旗舰混音】调用 configure_proq_eq（去低频浑浊/提亮空气感）、configure_soundgoodizer（主奏/总线上 A/B/C/D 润色）、configure_effects（BOSS单块与空间混响）及 update_track 做立体声声像与增益分层。
5. 【双维审听】收尾前必须调用 analyze_mix_audio + audit_musical_quality；若综合分 < 85 或存在频段冲突/削波，立刻针对性修完再总结并可 play_preview。`
  },
  {
    id: 'touhou-zun',
    name: '东方 Project / ZUN 弹幕风',
    short: '东方/ZUN',
    category: 'style',
    desc: '154–176 BPM 小调/弗里吉亚、震撼 ZUN 号主奏、16 分急促钢琴琶音、疾走双踩鼓与英雄动机',
    match: /东方|touhou|zun|神主|幻想乡|八云|咲夜|琪露诺|铃仙|弹幕|红魔|妖妖梦|永夜抄|风神录|地灵殿/i,
    prompt: `[Skill:东方Project / ZUN弹幕编曲 DNA]
核心听感公式：
- 速度与调性：BPM 156~174，优先 minor 或 phrygian，进行用 "i-bVI-bVII-i-bIII-bVII-bVI-V7"。
- 招牌配器：主奏必选 ZUN号 (instrumentId:"zun-trumpet") + 可叠小提琴 (violin) 对位；伴奏用大钢琴 (grand-piano, pattern:"touhou-arp") 弹高速 16 分巴洛克分解和弦；低音用指弹/拨片贝斯 (pattern:"touhou-gallop")；鼓组必用 style:"touhou"。
- 动机写法：用 write_motif_notes 写高昂跳跃、带三连/切分感的小调英雄动机（音域 G4–A5），副歌升八度爆发。
- 效果链：ZUN号挂大厅混响 (reverbModel:"hall", reverbSend:0.32) + Soundgoodizer 模式 C (amount:0.42) + Pro-Q "air" 提亮；钢琴去低频浑浊 (deMud)。`
  },
  {
    id: 'vocaloid-deco27',
    name: '术力口 / DECO*27 疾走摇滚',
    short: 'DECO*27',
    category: 'style',
    desc: '140–175 BPM 疾走摇滚、失真吉他强力和弦、AI 歌声轨填词 + DECO*27 调音预设与人声通透链',
    match: /deco|术力口|vocaloid|初音|miku|teto|重音|洛天依|言和|chiaki|歌声|主唱|填词|唱歌|人声|翻调/i,
    prompt: `[Skill:术力口 / DECO*27 疾走流行摇滚 DNA]
核心配方：
- 速度与进行：BPM 142~172，王道/小调疾走 "vi-IV-V-I-vi-IV-V-iii"。
- 人声主角：调用 create_vocal_track 创建主唱轨并写入自然日语/中文歌词，调用 configure_vocal_tuning(preset:"deco27", autoScoop:true, breathiness:0.22)。
- 乐队骨架：失真吉他 (distortion-guitar, pattern:"power-chords", pan:±0.38 双轨)、拨片贝斯 (picked-bass, pattern:"touhou-gallop")、高速鼓组 (style:"deco27")、点缀方波/锯齿合成副旋律。
- 人声混音：主唱轨挂 Pro-Q "vocal" + Soundgoodizer 模式 B (amount:0.38) + 板式混响 (plate, send:0.24)；伴奏吉他中频微凹为歌声让位。`
  },
  {
    id: 'jpop-acg',
    name: '日系 ACG / 治愈抒情',
    short: '日系/ACG',
    category: 'style',
    desc: '王道进行 IVmaj7-V7-iiim7-vim7、钢琴与弦乐对位、细腻呼吸与空间混响',
    match: /日系|二次元|动漫|acg|抒情|治愈|樱花|神椿|v\.?w\.?p|ballad|anime|j-?pop|钢琴曲/i,
    prompt: `[Skill:日系ACG与治愈抒情编曲 DNA]
- 速度与调性：抒情 72~96 BPM，轻快 ACG 118~138 BPM；进行 "IVmaj7-V7-iiim7-vim7-iim7-V7-Imaj7-I7"。
- 配器织体：原声钢琴 (grand-piano, ballad/arpeggio) 写主旋律与右手分解，弦乐合奏 (strings, pad/orchestral) 用 generate_counter_melody 织出温暖副线，指弹贝斯走 ballad 稳底，鼓组用 ballad-soft 或 jpop。
- 空间质感：钢琴 Pro-Q "piano" + hall 混响 (0.34)；弦乐立体声宽度 1.35 + 大混响 (0.44)。`
  },
  {
    id: 'citypop-yoasobi',
    name: 'CityPop / YOASOBI 律动流行',
    short: 'CityPop',
    category: 'style',
    desc: '七九和弦切分钢琴、Slap 贝斯、迪斯科 16 分踩镲与璀璨合成铜管',
    match: /city\s*pop|yoasobi|都市|复古|迪斯科|disco|funk|放克|夜游|夜驱|涩谷/i,
    prompt: `[Skill:CityPop / YOASOBI 都市律动 DNA]
- 速度与和声：108~132 BPM，和声用 "IVmaj7-III7-vim7-Imaj7-iim7-V9-Imaj7-VI7"。
- 律动核心：电钢琴/原声钢琴 (pattern:"syncopated-jpop") + Slap 贝斯 (pattern:"slap-funk") + 鼓组 (style:"citypop") + 清音吉他 (clean-guitar, chorusOn:true, pan:0.35) + 铜管/合成主音点睛。
- 音色抛光：电钢琴挂 BOSS 立体声合唱 (HCE-2)，主总线挂 Soundgoodizer 模式 A (amount:0.32)。`
  },
  {
    id: 'jazz-lofi',
    name: '爵士 / Lo-Fi 咖啡氛围',
    short: '爵士/LoFi',
    category: 'style',
    desc: 'ii-V9-I 延伸和声、Walking Bass、Swing/Lo-Fi 摇摆律动与温暖复古磁带感',
    match: /爵士|jazz|lofi|lo-fi|chill|咖啡|氛围|蓝调|blues|布鲁斯|swing|萨克斯/i,
    prompt: `[Skill:爵士与Lo-Fi氛围编曲 DNA]
- 速度与调性：Lo-Fi 74~88 BPM，Jazz Swing 104~132 BPM；优先 dorian 或 major，进行 "iim7-V9-Imaj7-VI7"。
- 配器：电钢琴 (electric-piano) 铺柔和 7/9 和弦，原声/指弹贝斯走 pattern:"walking"，中音萨克斯 (alto-sax) 或柔和长笛吹主旋律（可用 write_motif_notes 写带蓝调经过音的乐句），鼓组用 style:"jazz" 或 "lofi"。
- 复古质感：电钢琴挂 chorus + delay + room 混响，Pro-Q 选 "warm" 柔化高频。`
  },
  {
    id: 'epic-sawano',
    name: '泽野弘之 / 史诗电影配乐',
    short: '史诗配乐',
    category: 'style',
    desc: '宏大管弦堆叠、史诗大鼓脉动、铜管齐奏与宽阔大厅混响',
    match: /泽野|sawano|史诗|电影|管弦|交响|战歌|boss|宏大|cinematic|epic|orchestra/i,
    prompt: `[Skill:泽野弘之 / 史诗电影配乐 DNA]
- 速度与进行：116~142 BPM，小调英雄进行 "i-bVII-bVI-bVII-i-bIII-bVI-V"。
- 配器：大弦乐合奏 (strings, pattern:"orchestral") + 铜管组/圆号 (brass-section / french-horn) 奏史诗主旋律 + 大钢琴急促琶音 + 史诗鼓组 (style:"cinematic") + 合成低音托底。
- 宏大空间：大厅混响 large (send:0.40~0.50)，副歌用 write_automation 做 4 小节渐强推升，主总线 Soundgoodizer 模式 C (0.40)。`
  },
  {
    id: 'ghibli-hisaishi',
    name: '久石让 / 吉卜力温暖管弦',
    short: '吉卜力',
    category: 'style',
    desc: '澄澈钢琴叙事动机、木管与弦乐呼吸对位、四度与借用和弦色彩',
    match: /久石让|吉卜力|宫崎骏|ghibli|hisaishi|童话|夏夜|天空之城|千与千寻|温柔管弦/i,
    prompt: `[Skill:久石让 / 吉卜力叙事配乐 DNA]
- 速度与和声：80~108 BPM，进行 "IVmaj7-V7-iiim7-vim7-bVI-bVII-Imaj7-I"（善用 bVI-bVII-I 魔法色彩）。
- 配器：原声钢琴叙事主奏 + 长笛/双簧管 (flute/oboe) 呼应副旋律 + 温暖弦乐 (strings) + 轻柔竖琴/吉他分解，不强求重鼓。
- 混音：自然房间/大厅混响，高动态范围（humanize:true），避免重压缩。`
  },
  {
    id: 'rock-edm',
    name: '摇滚 / 电子燃曲',
    short: '摇滚/电音',
    category: 'style',
    desc: '强力失真吉他、Supersaw 电子切分、四四拍 Build-up 与高冲击动态',
    match: /摇滚|金属|rock|metal|燃|电子|edm|synthwave|赛博|电音|舞曲|house|trance|trap|808/i,
    prompt: `[Skill:摇滚与电子燃曲编曲 DNA]
- 摇滚（130~156 BPM）：失真吉他 (power-chords, preset:"crunch"/"lead") + 拨片贝斯 (octave/touhou-gallop) + 摇滚鼓 (style:"rock")。
- 电子/Trap（124~144 BPM）：锯齿/方波合成主奏 (saw-lead / square-lead) + Supersaw 和弦 (edm-stabs) + 808/合成贝斯 (sub-808) + 鼓组 (style:"edm" 或 "trap")。
- 冲击力：主总线 Soundgoodizer C/D，主奏加同步延迟，副歌前写音量/滤波器推升自动化。`
  },
  {
    id: 'vocal-melodyne-producer',
    name: 'SynthV / Melodyne 人声制作人',
    short: '人声调校',
    category: 'specialist',
    desc: '全自动人声填词、SynthV AI / DECO*27 预设、Melodyne 音准/颤音/气声精修与人声混音链',
    match: /melodyne|synthv|调音|修音|颤音|滑音|换气|气声|咬字|人声太干|人声混音/i,
    prompt: `[Skill:SynthV / Melodyne 人声制作人]
1. 先 read_notes 读取歌声轨音符与歌词，检查音域是否舒适（建议 G3–G5）。
2. 调用 configure_vocal_tuning 选择最匹配预设（deco27 / synthv-ai / clear-lead / ballad / rock）并开启自然音前短滑音与适当气声/颤音。
3. 人声处理链：configure_proq_eq(preset:"vocal") 切低频泥浊并提 3.5kHz 临场与 10kHz 空气感 + configure_soundgoodizer(mode:"B", amount:0.35) + configure_effects(reverbModel:"plate", reverbSend:0.24, delayOn:true, delayMix:0.12)。`
  },
  {
    id: 'mix-master',
    name: '混音与单块母带大师',
    short: '混音母带',
    category: 'specialist',
    desc: '先听频谱再动手：Pro-Q 频段让位、立体声声场摆位、BOSS 单块与 Soundgoodizer 母带润色',
    match: /混音|母带|效果器|单块|混响|延迟|失真|压缩|合唱|均衡|太吵|太小|声像|空间感|浑浊|打架|mix|master|reverb|delay|eq|comp|lufs|soundgoodizer|pro-q|boss/i,
    prompt: `[Skill:听觉驱动混音与母带大师]
严禁盲调！按以下 SOP 精准施工：
1. 先调用 analyze_mix_audio 听取当前工程真实 5 频段能量分布、LUFS 响度、True Peak 削波与低中频掩蔽报告。
2. 若需一键建立专业基线可先调用 auto_mix_project，再对重点轨道精修：非低音乐器用 Pro-Q deMud 高通让出 <110Hz 给底鼓与贝斯；主唱/主奏加 Pro-Q vocal/air；吉他按风格配 BOSS 单块 (HN-2/HC-3/HD-1/HCE-2/HDM-2/HRV-6)。
3. 调整 configure_master_bus（Soundgoodizer 适量润色 + 限制器防削波），最后再跑一次 analyze_mix_audio 验证无削波、频段均衡！`
  },
  {
    id: 'strict-critic-master',
    name: '严苛乐评人与质检官',
    short: '严苛质检',
    category: 'specialist',
    desc: '对当前作品做 0–100 分六维硬核审听（记忆度/和声/段落/声场/频谱/风格），低于 85 分直接指出问题并操刀修复',
    match: /检查|质检|评价|打分|改进|优化|哪里不好|听起来|润色|精修|polish|review|audit|fix/i,
    prompt: `[Skill:严苛乐评人与双维质检官]
1. 先调用 audit_musical_quality + analyze_mix_audio + 对主旋律轨调用 read_notes。
2. 逐条对照六维指标：若总分 < 85、存在离调/音区打架/段落单调/频段浑浊/无动态变化/缺主旋律记忆点，直接调用工具逐项修复（补副旋律、调八度、人性化、加自动化起伏、清低频泥浊）。
3. 修复后重跑 audit_musical_quality 确认分数提升并汇报修改前后分数对比。`
  }
];

const USER_SKILLS_KEY = 'harmonia.ai.customSkills.v1';
const AGENT_MEMORY_KEY = 'harmonia.ai.userMemory.v1';

/** 读取用户自定义扩展技能（支持 Markdown/纯文本 Skill 定义） */
export function loadUserSkills() {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(USER_SKILLS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((s) => s && s.id && s.prompt) : [];
  } catch {
    return [];
  }
}

/** 保存/更新一条用户自定义 Skill */
export function saveUserSkill({ id, name, short, desc, keywords, prompt }) {
  const cleanId = String(id || `custom-${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48);
  const entry = {
    id: cleanId,
    name: String(name || '自定义技能').slice(0, 40),
    short: String(short || name || '自定义').slice(0, 12),
    category: 'custom',
    desc: String(desc || '用户自定义编曲/混音规则').slice(0, 120),
    keywords: String(keywords || '').slice(0, 160),
    prompt: String(prompt || '').slice(0, 2000)
  };
  const list = loadUserSkills().filter((s) => s.id !== cleanId);
  list.push(entry);
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(USER_SKILLS_KEY, JSON.stringify(list.slice(-16)));
  } catch {}
  return entry;
}

export function deleteUserSkill(id) {
  const list = loadUserSkills().filter((s) => s.id !== id);
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(USER_SKILLS_KEY, JSON.stringify(list));
  } catch {}
  return list;
}

export function getAllSkills() {
  const custom = loadUserSkills().map((s) => ({
    ...s,
    match: s.keywords ? new RegExp(s.keywords.split(/[,，\s]+/).filter(Boolean).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i') : /$^/
  }));
  return [...AI_SKILLS, ...custom];
}

/** 读取跨工程用户审美记忆（常用曲风、乐器偏好、习惯调音预设） */
export function loadAgentMemory() {
  try {
    if (typeof localStorage === 'undefined') return { preferences: [], recentStyles: [] };
    const raw = localStorage.getItem(AGENT_MEMORY_KEY);
    if (!raw) return { preferences: [], recentStyles: [] };
    const parsed = JSON.parse(raw);
    return {
      preferences: Array.isArray(parsed?.preferences) ? parsed.preferences.slice(0, 12) : [],
      recentStyles: Array.isArray(parsed?.recentStyles) ? parsed.recentStyles.slice(0, 6) : []
    };
  } catch {
    return { preferences: [], recentStyles: [] };
  }
}

export function recordAgentPreference(note, style = '') {
  const mem = loadAgentMemory();
  if (note) {
    const clean = String(note).trim().slice(0, 80);
    if (clean && !mem.preferences.includes(clean)) {
      mem.preferences = [clean, ...mem.preferences].slice(0, 10);
    }
  }
  if (style) {
    const st = String(style).trim().slice(0, 32);
    if (st) mem.recentStyles = [st, ...mem.recentStyles.filter((x) => x !== st)].slice(0, 6);
  }
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(AGENT_MEMORY_KEY, JSON.stringify(mem));
  } catch {}
  return mem;
}

/**
 * 根据用户输入、当前模式与用户手动固定的技能，动态装配高价值 Skill 提示块与审美记忆。
 */
export function resolveActiveSkills(prompt = '', mode = 'chat', pinnedIds = []) {
  const q = String(prompt || '');
  const pinned = new Set(Array.isArray(pinnedIds) ? pinnedIds : [...(pinnedIds || [])]);
  const catalog = getAllSkills();
  const picked = [];
  const seen = new Set();

  const add = (skill) => {
    if (!skill || seen.has(skill.id)) return;
    seen.add(skill.id);
    picked.push(skill);
  };

  for (const s of catalog) {
    if (pinned.has(s.id)) add(s);
  }
  if (mode === 'auto') {
    add(catalog.find((s) => s.id === 'auto-composer'));
  }
  let autoCount = 0;
  for (const s of catalog) {
    if (seen.has(s.id)) continue;
    if (s.match && s.match.test(q)) {
      add(s);
      autoCount += 1;
      if (autoCount >= 2) break;
    }
  }
  if (!picked.length && q.trim().length > 4) {
    add(catalog.find((s) => s.id === 'auto-composer'));
  }

  const mem = loadAgentMemory();
  const memBlock = mem.preferences.length
    ? `[用户审美记忆] ${mem.preferences.slice(0, 5).join('；')}`
    : '';
  const promptBlock = [...picked.map((s) => s.prompt), memBlock].filter(Boolean).join('\n\n');
  return { skills: picked, promptBlock };
}
