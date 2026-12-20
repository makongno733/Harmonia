// HARMONIA AI 专业音乐制作 Skill 技能库
// 按用户意图自动路由或由用户手动挂载，为 DeepSeek / OpenAI / 本机模型注入高密度编曲与混音 SOP。

export const AI_SKILLS = [
  {
    id: 'auto-composer',
    name: '全自动编曲',
    short: '编曲SOP',
    desc: '多步连续执行：规划调性/速度 → 搭骨架 → 叠主旋律/副旋律 → 单块效果链 → 立体声混音 → 试听',
    match: /创作|写一首|编一首|整首|完整|纯音乐|自动|帮我做|生成一首|compose|song|arrange/i,
    prompt: `[Skill:全自动编曲导演]
遵循标准多步工作流并连续调用工具直到全部完成，绝不只输出文字计划：
1. 若需完整作品：先调用 compose_full_song 搭建和弦/主旋律/贝斯/鼓组骨架；或先 set_project_settings 设定 BPM/调性/小节数，再分轨 create_track + generate_chords/generate_melody/generate_bass/generate_drums。
2. 丰满编配：按风格补充 1-2 条特色轨（如弦乐铺底 strings、电钢琴 electric-piano、小提琴 violin、ZUN号 zun-trumpet、古筝/二胡等）。
3. 混音与效果：调用 update_track 分配声像（主旋律/贝斯/鼓居中 pan=0，键盘/吉他 ±0.25~0.4，弦乐/Pad ±0.35）和合理音量（0.55~0.85）；对主奏与铺底轨调用 configure_effects 挂载混响/延迟/压缩。
4. 全部写入完成后可调用 play_preview(action:"play")，最后用清晰分点总结每条音轨、调性、BPM 与效果链。`
  },
  {
    id: 'touhou-zun',
    name: '东方 ZUN 风',
    short: '东方/ZUN',
    desc: '高速小调/弗里吉亚、ZUN号主奏、钢琴急促琶音、疾走贝斯与热血鼓组',
    match: /东方|touhou|zun|神主|幻想乡|八云|咲夜|琪露诺|铃仙|弹幕|红魔|妖妖梦|永夜抄|风神录|地灵殿/i,
    prompt: `[Skill:东方Project/ZUN风编曲]
核心特征：
- 速度与调性：BPM 152~174，优先 minor（小调）或 phrygian（弗里吉亚），常见戏剧性进行 "vi-IV-I-V" 或 "i-bVI-bVII-i"。
- 标志性配器：主旋律必须使用 ZUN号 (instrumentId:"zun-trumpet") 或小提琴 (violin)；伴奏用原声钢琴 (grand-piano, pattern:"arpeggio") 做高速分解和弦；低音用指弹/拨片贝斯 (fingered-bass / picked-bass)；鼓组用高能量疾走节奏 (standard-kit, style:"rock" 或 "edm")。
- 效果链：ZUN号挂大厅混响 (reverb mix:0.32, decay:2.2) + 轻合唱 (chorus mix:0.18) + 压缩 (comp)；钢琴挂明快混响。`
  },
  {
    id: 'jpop-acg',
    name: '日系 ACG/抒情',
    short: '日系/ACG',
    desc: '王道进行 IV-V-iii-vi、钢琴与弦乐交织、温暖清澈的日系动漫配乐',
    match: /日系|二次元|动漫|acg|抒情|治愈|樱花|洛天依|神椿|v\.?w\.?p|ballad|anime|j-?pop|钢琴曲/i,
    prompt: `[Skill:日系ACG与抒情编曲]
核心特征：
- 速度与调性：抒情 72~96 BPM，轻快 ACG 118~138 BPM；常用大调王道进行 "IV-V-iii-vi" 或 "I-V-vi-iii-IV-I-ii-V"。
- 配器层次：原声钢琴 (grand-piano, pattern:"ballad" 或 "arpeggio") 为核心，叠弦乐合奏 (strings, pattern:"pad", gain:0.55) 托底，指弹贝斯 (fingered-bass) 走平稳根音，轻柔鼓组 (standard-kit, style:"ballad" 或 "pop")。
- 效果链：钢琴与弦乐挂温暖混响 (reverb mix:0.35~0.48) + 细腻延迟 (delay mix:0.15)。`
  },
  {
    id: 'jazz-lofi',
    name: '爵士 / Lo-Fi',
    short: '爵士/LoFi',
    desc: 'ii-V-I 和声、电钢琴 Rhodes、松弛律动与复古模拟效果器',
    match: /爵士|jazz|lofi|lo-fi|chill|咖啡|氛围|蓝调|blues|布鲁斯|funk|放克|city\s*pop/i,
    prompt: `[Skill:爵士与Lo-Fi氛围编曲]
核心特征：
- 速度与调性：Lo-Fi 74~90 BPM，Swing/CityPop 96~120 BPM；优先 dorian 或 major，常用 "ii-V-I-vi" 或 "I-vi-ii-V" 进行。
- 配器：电钢琴 (electric-piano) 铺柔和和弦，原声/指弹贝斯 (acoustic-bass / fingered-bass) 走 Walking/切分低音，可选萨克斯 (alto-sax) 或小号 (trumpet) 吹主旋律，轻柔鼓组 (style:"lofi" 或 "ballad")。
- 效果链：电钢琴加合唱 (chorus mix:0.28) + 复古延迟 (delay mix:0.22) + 柔和混响 (reverb mix:0.3)。`
  },
  {
    id: 'rock-edm',
    name: '摇滚 / 电子燃曲',
    short: '摇滚/电子',
    desc: '强力失真吉他、合成器 Lead、重击鼓组与高冲击力压缩失真链',
    match: /摇滚|金属|rock|metal|燃|战歌|电子|edm|synthwave|赛博|电音|舞曲|house|trance/i,
    prompt: `[Skill:摇滚与电子燃曲编曲]
核心特征：
- 速度与调性：摇滚 128~152 BPM，电子 124~140 BPM；常用小调 "i-bVI-bIII-bVII" 或 "i-iv-v-i"。
- 配器：摇滚用失真吉他 (distortion-guitar) + 拨片贝斯 (picked-bass) + 摇滚鼓 (style:"rock")；电子用方波/锯齿合成主奏 (square-lead / saw-lead) + 合成贝斯 (synth-bass) + 温暖铺底 (warm-pad) + 电子鼓 (style:"edm")。
- 效果链：吉他/Lead 挂载过载失真 (amp/overdrive) + 压缩 (comp) + 同步延迟 (delay)；鼓组加压缩增强冲击力。`
  },
  {
    id: 'mix-master',
    name: '混音与单块大师',
    short: '混音/效果',
    desc: '专业声场定位、音量增益分层、单块效果链配置与听感优化',
    match: /混音|母带|效果器|单块|混响|延迟|失真|压缩|合唱|均衡|太吵|太小|声像|空间感|mix|master|reverb|delay|eq|comp/i,
    prompt: `[Skill:混音与单块效果链大师]
执行混音/音色优化时：
1. 先检查当前各轨音量/声像与音符数（必要时调用 analyze_track）。
2. 增益分层：主旋律 0.78~0.88，鼓组 0.72~0.82，贝斯 0.68~0.78，和弦/吉他 0.58~0.70，弦乐/Pad 0.48~0.62。
3. 立体声场：贝斯/底鼓/主奏 pan=0；钢琴/吉他分别左右错开 pan=±0.25~0.42；弦乐/铺底 pan=±0.35。
4. 单块配方：用 configure_effects 为不同乐器定制效果，避免所有轨都拉满混响导致浑浊（低音贝斯少混响，主奏适度延迟+混响，铺底可用大混响+合唱）。`
  }
];

/**
 * 根据用户输入、当前模式与用户手动固定的技能，动态装配高价值 Skill 提示块。
 */
export function resolveActiveSkills(prompt = '', mode = 'chat', pinnedIds = []) {
  const q = String(prompt || '');
  const pinned = new Set(Array.isArray(pinnedIds) ? pinnedIds : [...(pinnedIds || [])]);
  const picked = [];
  const seen = new Set();

  const add = (skill) => {
    if (!skill || seen.has(skill.id)) return;
    seen.add(skill.id);
    picked.push(skill);
  };

  // 1. 用户手动开启的 Skill 优先挂载
  for (const s of AI_SKILLS) {
    if (pinned.has(s.id)) add(s);
  }
  // 2. 自动创作模式默认挂载全自动编曲导演
  if (mode === 'auto') {
    add(AI_SKILLS.find((s) => s.id === 'auto-composer'));
  }
  // 3. 按关键词自动路由匹配的专业 Skill（最多额外挂载 2 个以控制 Token）
  let autoCount = 0;
  for (const s of AI_SKILLS) {
    if (seen.has(s.id)) continue;
    if (s.match.test(q)) {
      add(s);
      autoCount += 1;
      if (autoCount >= 2) break;
    }
  }
  // 4. 若仍为空且是一般编曲请求，默认挂载全自动编曲 SOP
  if (!picked.length && q.trim().length > 4) {
    add(AI_SKILLS.find((s) => s.id === 'auto-composer'));
  }

  const promptBlock = picked.map((s) => s.prompt).join('\n\n');
  return { skills: picked, promptBlock };
}
