// HARMONIA · VOCALOID5/6 (.vpr) 双向工程编译器与中文 X-SAMPA 音素引擎
// 完全遵循 VOCALOID5/6 公开 .vpr（ZIP + Project/sequence.json）工程容器格式，
// 支持直接绑定本机已授权的洛天依（婉 / 凝 / 萌）及任意 VOCALOID5/6 声库 compID。

import { stripTones } from './phonemes.mjs';

export const KNOWN_VOCALOID_VOICES = Object.freeze({
  BL8CEAM5N4XN3LFK: { compID: 'BL8CEAM5N4XN3LFK', fileStem: 'Luo_Tianyi_Wan', displayName: '洛天依 · 婉', styleTag: '温婉清甜 · V5 中文', langID: 4, language: 'zh', accent: '#66ccff' },
  BD79E492NWWK3DDF: { compID: 'BD79E492NWWK3DDF', fileStem: 'Luo_Tianyi_Ning', displayName: '洛天依 · 凝', styleTag: '清亮张力 · V5 中文', langID: 4, language: 'zh', accent: '#4ea8ff' },
  BP8CDDH5M7XN2PED: { compID: 'BP8CDDH5M7XN2PED', fileStem: 'Luo_Tianyi_Meng', displayName: '洛天依 · 萌', styleTag: '元气甜萌 · V5 中文', langID: 4, language: 'zh', accent: '#ff7eb6' },
  BLKEA452HDSKXLD7: { compID: 'BLKEA452HDSKXLD7', fileStem: 'asa', displayName: 'asa (VOCALOID:AI)', styleTag: '多语 AI 声库', langID: 4, language: 'zh', accent: '#9b8cff' }
});

// 扩充常用歌词汉字 → 标准无声调拼音映射（用于 .vpr 自动歌词与音素转换）
export const VPR_HANZI_PINYIN = Object.freeze({
  你:'ni',我:'wo',他:'ta',她:'ta',它:'ta',的:'de',了:'le',是:'shi',在:'zai',有:'you',不:'bu',这:'zhe',那:'na',人:'ren',
  一:'yi',二:'er',三:'san',四:'si',五:'wu',六:'liu',七:'qi',八:'ba',九:'jiu',十:'shi',百:'bai',千:'qian',万:'wan',爱:'ai',
  梦:'meng',风:'feng',月:'yue',星:'xing',光:'guang',海:'hai',天:'tian',空:'kong',夜:'ye',云:'yun',雨:'yu',雪:'xue',花:'hua',心:'xin',
  手:'shou',眼:'yan',泪:'lei',声:'sheng',音:'yin',歌:'ge',唱:'chang',笑:'xiao',哭:'ku',走:'zou',来:'lai',去:'qu',回:'hui',到:'dao',
  想:'xiang',念:'nian',忘:'wang',记:'ji',永:'yong',远:'yuan',时:'shi',间:'jian',年:'nian',岁:'sui',春:'chun',夏:'xia',秋:'qiu',冬:'dong',
  黑:'hei',白:'bai',红:'hong',蓝:'lan',青:'qing',紫:'zi',金:'jin',银:'yin',世:'shi',界:'jie',未:'wei',希:'xi',望:'wang',自:'zi',
  由:'you',孤:'gu',独:'du',温:'wen',柔:'rou',美:'mei',丽:'li',快:'kuai',乐:'le',悲:'bei',伤:'shang',忆:'yi',相:'xiang',遇:'yu',
  离:'li',开:'kai',等:'deng',待:'dai',守:'shou',护:'hu',奇:'qi',迹:'ji',魔:'mo',法:'fa',闪:'shan',耀:'yao',燃:'ran',烧:'shao',
  飞:'fei',翔:'xiang',好:'hao',吗:'ma',吧:'ba',呢:'ne',啊:'a',呀:'ya',哦:'o',嗯:'en',啦:'la',哈:'ha',再:'zai',见:'jian',
  说:'shuo',听:'ting',看:'kan',知:'zhi',道:'dao',明:'ming',日:'ri',今:'jin',昨:'zuo',早:'zao',晚:'wan',晨:'chen',暮:'mu',阳:'yang',
  影:'ying',火:'huo',水:'shui',山:'shan',河:'he',路:'lu',门:'men',窗:'chuang',灯:'deng',城:'cheng',街:'jie',落:'luo',吹:'chui',起:'qi',
  停:'ting',住:'zhu',下:'xia',上:'shang',前:'qian',后:'hou',左:'zuo',右:'you',中:'zhong',里:'li',外:'wai',边:'bian',头:'tou',尾:'wei',
  谁:'shei',什:'shen',么:'me',为:'wei',何:'he',如:'ru',果:'guo',就:'jiu',也:'ye',都:'dou',还:'hai',会:'hui',能:'neng',要:'yao',
  愿:'yuan',给:'gei',把:'ba',被:'bei',让:'rang',和:'he',与:'yu',同:'tong',共:'gong',只:'zhi',因:'yin',向:'xiang',着:'zhe',过:'guo',
  完:'wan',全:'quan',真:'zhen',很:'hen',太:'tai',最:'zui',更:'geng',多:'duo',少:'shao',大:'da',小:'xiao',长:'chang',短:'duan',高:'gao',
  低:'di',深:'shen',浅:'qian',轻:'qing',重:'zhong',冷:'leng',暖:'nuan',甜:'tian',苦:'ku',酸:'suan',痛:'tong',醉:'zui',醒:'xing',睡:'shui',
  幻:'huan',灵:'ling',魂:'hun',命:'ming',运:'yun',神:'shen',仙:'xian',樱:'ying',蝶:'die',羽:'yu',翼:'yi',剑:'jian',琴:'qin',弦:'xian',
  律:'lv',调:'diao',拍:'pai',舞:'wu',平:'ping',凡:'fan',依:'yi',洛:'luo',尘:'chen',埃:'ai',微:'wei',清:'qing',流:'liu',浪:'lang',
  方:'fang',奔:'ben',跑:'pao',追:'zhui',逐:'zhu',盛:'sheng',放:'fang',绽:'zhan',灿:'can',烂:'lan',静:'jing',默:'mo',闻:'wen',思:'si',
  绪:'xu',飘:'piao',散:'san',聚:'ju',合:'he',初:'chu',终:'zhong',旧:'jiu',新:'xin',颜:'yan',色:'se',彩:'cai',晴:'qing',阴:'yin',
  雾:'wu',霜:'shuang',露:'lu',雷:'lei',电:'dian',虹:'hong',霞:'xia',涛:'tao',潮:'chao',汐:'xi',岸:'an',岛:'dao',舟:'zhou',帆:'fan',
  桥:'qiao',塔:'ta',楼:'lou',阁:'ge',院:'yuan',庭:'ting',园:'yuan',林:'lin',树:'shu',叶:'ye',草:'cao',枝:'zhi',芽:'ya',香:'xiang',
  芬:'fen',芳:'fang',鸟:'niao',雀:'que',燕:'yan',鹤:'he',鱼:'yu',鲸:'jing',猫:'mao',狐:'hu',龙:'long',凤:'feng',身:'shen',眸:'mou',
  眉:'mei',唇:'chun',颊:'jia',肩:'jian',背:'bei',指:'zhi',掌:'zhang',抱:'bao',拥:'yong',吻:'wen',触:'chu',碰:'peng',牵:'qian',拉:'la',
  推:'tui',藏:'cang',寻:'xun',找:'zhao',问:'wen',答:'da',呼:'hu',唤:'huan',喊:'han',语:'yu',言:'yan',词:'ci',句:'ju',诗:'shi',
  篇:'pian',章:'zhang',页:'ye',书:'shu',信:'xin',纸:'zhi',笔:'bi',墨:'mo',画:'hua',卷:'juan',图:'tu',镜:'jing',像:'xiang',照:'zhao',
  映:'ying',烁:'shuo',亮:'liang',暗:'an',灰:'hui',翠:'cui',碧:'bi',绯:'fei',丹:'dan',玄:'xuan',素:'su',纯:'chun',洁:'jie',净:'jing',
  澈:'che',透:'tou',绵:'mian',软:'ruan',硬:'ying',脆:'cui',烈:'lie',狂:'kuang',野:'ye',安:'an',宁:'ning',婉:'wan',凝:'ning',萌:'meng',
  蜜:'mi',糖:'tang',茶:'cha',酒:'jiu',杯:'bei',盏:'zhan',钟:'zhong',鼓:'gu',笛:'di',萧:'xiao',筝:'zheng',瑟:'se',曲:'qu',谱:'pu',
  韵:'yun',节:'jie',奏:'zou',响:'xiang',鸣:'ming',荡:'dang',漫:'man',步:'bu',踏:'ta',跨:'kua',越:'yue',穿:'chuan',渡:'du',游:'you',
  摇:'yao',曳:'ye',旋:'xuan',转:'zhuan',倾:'qing',倒:'dao',坠:'zhui',升:'sheng',浮:'fu',沉:'chen',融:'rong',化:'hua',结:'jie',碎:'sui',
  裂:'lie',破:'po',晓:'xiao',昏:'hun',宵:'xiao',昼:'zhou',季:'ji',寒:'han',暑:'shu',凉:'liang',热:'re',冰:'bing',冻:'dong',炎:'yan',
  炽:'chi',灼:'zhuo',烬:'jin',烟:'yan',沙:'sha',土:'tu',石:'shi',玉:'yu',珠:'zhu',宝:'bao',冠:'guan',衣:'yi',裙:'qun',袖:'xiu',
  带:'dai',履:'lv',伞:'san',扇:'shan',烛:'zhu',话:'hua',亭:'ting',机:'ji',车:'che',站:'zhan',轨:'gui',铁:'tie',线:'xian',网:'wang',
  域:'yu',国:'guo',家:'jia',乡:'xiang',村:'cun',镇:'zhen',市:'shi',巷:'xiang',弄:'nong',房:'fang',室:'shi',厅:'ting'
});

// VOCALOID5/6 标准中文（Mandarin langID=4）声母与韵母 X-SAMPA 映射表
const V_INIT = Object.freeze({
  b: 'p', p: 'p_h', m: 'm', f: 'f',
  d: 't', t: 't_h', n: 'n', l: 'l',
  g: 'k', k: 'k_h', h: 'x',
  j: 'ts\\', q: 'ts\\_h', x: 's\\',
  zh: 'ts`', ch: 'ts`_h', sh: 's`', r: 'z`',
  z: 'ts', c: 'ts_h', s: 's',
  y: '', w: ''
});

const V_FINAL = Object.freeze({
  a: 'a', o: 'o', e: '7', ai: 'a_i', ei: 'e_i', ao: 'A_U', ou: '@_U',
  an: 'a_n', en: '@_n', ang: 'A N', eng: '@ N', ong: 'U N', er: '@`',
  i: 'i', ia: 'i a', ie: 'i E_r', iao: 'i A_U', iu: 'i @_U', iou: 'i @_U',
  ian: 'i E_n', in: 'i_n', iang: 'i A N', ing: 'iN', iong: 'i U N',
  u: 'u', ua: 'u a', uo: 'u o', uai: 'u a_i', ui: 'u e_i', uei: 'u e_i',
  uan: 'u a_n', un: 'u @_n', uen: 'u @_n', uang: 'u A N', ueng: 'u @ N',
  v: 'y', ve: 'y E_r', ue: 'y E_r', van: 'y E_n', vn: 'y_n'
});

const PINYIN_INITS = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w'];

/** 将单个汉字或拼音规范化为无声调拼音。 */
export function lyricToPinyin(lyric) {
  const raw = String(lyric || '').trim();
  if (!raw) return 'a';
  const ch = Array.from(raw)[0];
  if (VPR_HANZI_PINYIN[ch]) return VPR_HANZI_PINYIN[ch];
  const ascii = stripTones(raw).toLowerCase().replace(/[^a-zv]/g, '');
  if (ascii) return ascii;
  return 'a';
}

/** 将标准中文拼音转换为 VOCALOID5/6 Mandarin X-SAMPA 音素串（如 ping -> "p_h iN", fan -> "f a_n", de -> "t 7"）。 */
export function pinyinToVocaloidMandarin(pinyin) {
  const plain = stripTones(pinyin).toLowerCase().replace(/[^a-zv]/g, '');
  if (!plain) return 'a';
  if (plain === 'er') return '@`';
  // 整体认读音节
  if (plain === 'zhi') return 'ts` i`';
  if (plain === 'chi') return 'ts`_h i`';
  if (plain === 'shi') return 's` i`';
  if (plain === 'ri') return 'z` i`';
  if (plain === 'zi') return 'ts i\\';
  if (plain === 'ci') return 'ts_h i\\';
  if (plain === 'si') return 's i\\';
  if (plain === 'yi') return 'i';
  if (plain === 'wu') return 'u';
  if (plain === 'yu') return 'y';
  if (plain === 'ye') return 'i E_r';
  if (plain === 'yue') return 'y E_r';
  if (plain === 'yuan') return 'y E_n';
  if (plain === 'yin') return 'i_n';
  if (plain === 'yun') return 'y_n';
  if (plain === 'ying') return 'iN';

  const init = PINYIN_INITS.find((item) => plain.startsWith(item)) || '';
  let fin = plain.slice(init.length);

  // y / w 零声母还原
  if (init === 'y') {
    if (fin.startsWith('u')) fin = 'v' + fin.slice(1);
    else if (!fin.startsWith('i')) fin = 'i' + fin;
  } else if (init === 'w') {
    if (!fin.startsWith('u')) fin = 'u' + fin;
  }
  // j/q/x 后 u 实际为 ü (v)
  if (['j', 'q', 'x'].includes(init) && fin.startsWith('u')) {
    fin = 'v' + fin.slice(1);
  }
  // bo/po/mo/fo 实际为 uo
  if (['b', 'p', 'm', 'f'].includes(init) && fin === 'o') {
    fin = 'uo';
  }

  const initPh = V_INIT[init] || '';
  const finPh = V_FINAL[fin] || V_FINAL[fin[0]] || 'a';
  return initPh ? `${initPh} ${finPh}` : finPh;
}

// ── 极简标准 ZIP（Store 模式，零外部依赖）读写，用于生成/读取 .vpr 容器 ──

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function packZipStore(entries) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data instanceof Uint8Array ? entry.data : encoder.encode(String(entry.data || ''));
    const crc = crc32(data);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true);      // method: STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x5421, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    localParts.push(local, data);
    centralParts.push(central);
    offset += local.length + data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const total = offset + centralSize + eocd.length;
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}

/**
 * 将 Harmonia 歌声轨道编译为标准的 VOCALOID5/6 `.vpr` 工程文件字节（含 Project/sequence.json）。
 */
export function buildVocaloidVpr({
  title = 'Harmonia Vocal',
  bpm = 120,
  bars = 16,
  compID = 'BL8CEAM5N4XN3LFK',
  voiceName = 'Luo_Tianyi_Wan',
  langID = 4,
  notes = []
} = {}) {
  const safeBpm = Math.max(30, Math.min(300, Number(bpm) || 120));
  const tempoVal = Math.round(safeBpm * 100);
  const TICKS_PER_BEAT = 480;

  const sorted = [...(notes || [])]
    .filter((n) => Number.isFinite(n?.start) && Number.isFinite(n?.pitch))
    .sort((a, b) => a.start - b.start || a.pitch - b.pitch);

  const JA_PHONEME = {
    あ: 'a', い: 'i', う: 'M', え: 'e', お: 'o',
    か: 'k a', き: 'k\' i', く: 'k M', け: 'k e', こ: 'k o',
    さ: 's a', し: 'S i', す: 's M', せ: 's e', そ: 's o',
    た: 't a', ち: 'tS i', つ: 'ts M', て: 't e', と: 't o',
    な: 'n a', に: 'J i', ぬ: 'n M', ね: 'n e', の: 'n o',
    は: 'h a', ひ: 'C i', ふ: 'p\\ M', へ: 'h e', ほ: 'h o',
    ま: 'm a', み: 'm\' i', む: 'm M', め: 'm e', も: 'm o',
    や: 'j a', ゆ: 'j M', よ: 'j o',
    ら: '4 a', り: '4\' i', る: '4 M', れ: '4 e', ろ: '4 o',
    わ: 'w a', を: 'o', ん: 'N\\',
    が: 'g a', ぎ: 'g\' i', ぐ: 'g M', げ: 'g e', ご: 'g o',
    ざ: 'dz a', じ: 'dZ i', ず: 'dz M', ぜ: 'dz e', ぞ: 'dz o',
    だ: 'd a', で: 'd e', ど: 'd o',
    ば: 'b a', び: 'b\' i', ぶ: 'b M', べ: 'b e', ぼ: 'b o',
    ぱ: 'p a', ぴ: 'p\' i', ぷ: 'p M', ぺ: 'p e', ぽ: 'p o'
  };

  const vprNotes = sorted.map((n, idx) => {
    const pos = Math.max(0, Math.round(n.start * TICKS_PER_BEAT));
    const nextPos = idx + 1 < sorted.length ? Math.max(0, Math.round(sorted[idx + 1].start * TICKS_PER_BEAT)) : Infinity;
    const rawDuration = Math.max(60, Math.round((n.duration || 0.5) * TICKS_PER_BEAT));
    const duration = nextPos > pos ? Math.min(rawDuration, Math.max(30, nextPos - pos)) : rawDuration;
    const rawLyr = String(n.lyric || (langID === 4 ? '啊' : langID === 0 ? 'あ' : 'la')).trim();
    const py = langID === 4 ? lyricToPinyin(rawLyr || '啊') : (rawLyr || 'a');
    const phoneme = langID === 4
      ? pinyinToVocaloidMandarin(py)
      : (langID === 0 ? (JA_PHONEME[py] || '') : '');
    return {
      lyric: py,
      ...(phoneme ? { phoneme } : {}),
      langID,
      isProtected: false,
      isAiVibratoEnabled: true,
      pos,
      duration,
      number: Math.max(24, Math.min(108, Math.round(n.pitch))),
      velocity: Math.max(1, Math.min(127, Math.round((n.velocity ?? 0.72) * 127))),
      exp: { accent: 50, decay: 50, bendDepth: 0, bendLength: 0, opening: 80 },
      aiExp: {
        pitchFine: 0.5, pitchDriftStart: 0.5, pitchDriftEnd: 0.5,
        pitchScalingCenter: 0.5, pitchScalingOrigin: 0.5,
        pitchTransitionStart: 0.5, pitchTransitionEnd: 0.5,
        amplitudeWhole: 0.5, amplitudeStart: 0.5, amplitudeEnd: 0.5,
        vibratoLeadingDepth: 0.5, vibratoFollowingDepth: 0.5
      },
      singingSkill: { duration: Math.min(160, Math.round(duration / 3)), weight: { pre: 64, post: 64 } },
      vibrato: { type: 0, duration: 0 }
    };
  });

  const lastTick = vprNotes.reduce((m, n) => Math.max(m, n.pos + n.duration), 0);
  const partDuration = Math.max(Math.max(4, bars) * 4 * TICKS_PER_BEAT, Math.ceil((lastTick + 1920) / 1920) * 1920);

  const sequence = {
    version: { major: 6, minor: 5, revision: 1 },
    vender: 'Yamaha Corporation',
    title: String(title || 'Harmonia Vocal'),
    masterTrack: {
      samplingRate: 44100,
      mainTuning: 440.0,
      loop: { isEnabled: false, begin: 0, end: partDuration },
      tempo: {
        isFolded: false,
        height: 0.0,
        global: { isEnabled: false, value: tempoVal },
        ara: { isEnabled: false },
        events: [{ pos: 0, value: tempoVal }]
      },
      timeSig: {
        isFolded: false,
        events: [{ bar: 0, numer: 4, denom: 4 }]
      },
      volume: {
        isFolded: false,
        height: 20.0,
        events: [{ pos: 0, value: 0 }]
      }
    },
    voices: [{ compID, name: voiceName }],
    tracks: [
      {
        type: 0,
        name: String(title || '洛天依主唱'),
        color: 0,
        busNo: 0,
        isFolded: false,
        height: 20.0,
        volume: { isFolded: true, height: 20.0, events: [{ pos: 0, value: 0 }] },
        panpot: { isFolded: true, height: 20.0, events: [{ pos: 0, value: 0 }] },
        isMuted: false,
        isSoloMode: false,
        lastScrollPositionNoteNumber: 72,
        parts: [
          {
            pos: 0,
            duration: partDuration,
            styleName: 'No Effect',
            stylePresetID: '0c29827a-4289-495d-94d2-e23602d346c6',
            voice: { compID, langID },
            midiEffects: [],
            notes: vprNotes
          }
        ]
      }
    ]
  };

  const jsonStr = JSON.stringify(sequence, null, 2);
  const zipBytes = packZipStore([{ name: 'Project/sequence.json', data: jsonStr }]);
  return { zipBytes, sequence, noteCount: vprNotes.length };
}
