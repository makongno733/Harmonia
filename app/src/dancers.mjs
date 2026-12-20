// HARMONIA 高分辨率 32×44 虚拟像素小人伴舞系统
// 收录 13 位角色：东方 Project 5位（八云紫、八云蓝、铃仙·优昙华院·因幡、琪露诺、十六夜咲夜）
// + 虚拟歌姬 3位（洛天依、言和、IA）
// + 神椿工作室 V.W.P 5位（花谱、理芽、春猿火、ヰ世界情绪、幸祜）
// 全像素 crispEdges 绘制，支持 3 帧真实 BPM 踩点律动与实时音频舞台灯效。

export const DANCER_GROUPS = Object.freeze([
  { id: 'touhou', name: '东方 Project' },
  { id: 'vocaloid', name: '虚拟歌姬' },
  { id: 'kamitsubaki', name: '神椿 V.W.P' }
]);

export const DANCERS = Object.freeze([
  // 东方 Project（5位）
  {
    id: 'yukari', name: '八云紫', group: 'touhou', color: '#a864e6',
    hair: '#f5d470', hairHi: '#fff0b3', hairShade: '#c49229', eye: '#8f47d6',
    outfit: '#6d39a6', outfit2: '#f7f4fc', outfitDark: '#472170', accent: '#e0385c',
    hairStyle: 'long', headgear: 'yukari-hat', backProp: 'gap'
  },
  {
    id: 'ran', name: '八云蓝', group: 'touhou', color: '#4c8be0',
    hair: '#f5d26a', hairHi: '#fff2bd', hairShade: '#c49428', eye: '#d99626',
    outfit: '#2957a3', outfit2: '#f7f4ec', outfitDark: '#19376b', accent: '#f2be4b',
    hairStyle: 'medium', headgear: 'fox-hat', backProp: 'tails'
  },
  {
    id: 'reisen', name: '铃仙', fullName: '铃仙·优昙华院·因幡', group: 'touhou', color: '#c87ee6',
    hair: '#cba0eb', hairHi: '#ebd4ff', hairShade: '#8e5bb8', eye: '#e62e49',
    outfit: '#242733', outfit2: '#f5f6fa', outfitDark: '#14161f', accent: '#e63950',
    hairStyle: 'long', headgear: 'rabbit-ears', backProp: 'moon'
  },
  {
    id: 'cirno', name: '琪露诺', group: 'touhou', color: '#5cc8f5',
    hair: '#52baf2', hairHi: '#a8e4ff', hairShade: '#267db8', eye: '#2473d1',
    outfit: '#2b6ec7', outfit2: '#f2f8fc', outfitDark: '#1a478a', accent: '#99ebff',
    hairStyle: 'short', headgear: 'cirno-ribbon', backProp: 'ice-wings'
  },
  {
    id: 'sakuya', name: '十六夜咲夜', group: 'touhou', color: '#8ea8d9',
    hair: '#d2dae8', hairHi: '#f2f6ff', hairShade: '#929eb5', eye: '#4a6eb5',
    outfit: '#284375', outfit2: '#f7f9fc', outfitDark: '#182a4d', accent: '#349969',
    hairStyle: 'braids', headgear: 'maid-band', backProp: 'knives'
  },

  // 虚拟歌姬（3位）
  {
    id: 'luotianyi', name: '洛天依', group: 'vocaloid', color: '#66ccff',
    hair: '#8d96ab', hairHi: '#bcc4d9', hairShade: '#5d6578', eye: '#42c98c',
    outfit: '#f0f7fc', outfit2: '#48b8f0', outfitDark: '#2c84b8', accent: '#66ccff',
    hairStyle: 'medium', headgear: 'tianyi-buns', backProp: 'notes'
  },
  {
    id: 'yanhe', name: '言和', group: 'vocaloid', color: '#99ffff',
    hair: '#e2e8f2', hairHi: '#ffffff', hairShade: '#a6b2c7', eye: '#3ab8c9',
    outfit: '#f2f6fc', outfit2: '#272e3b', outfitDark: '#171b24', accent: '#5ce6e6',
    hairStyle: 'short', headgear: 'yanhe-pin', backProp: 'notes'
  },
  {
    id: 'ia', name: 'IA', group: 'vocaloid', color: '#f0a8c8',
    hair: '#f5dbe7', hairHi: '#fff5fa', hairShade: '#d494b2', eye: '#68a6e8',
    outfit: '#1e212b', outfit2: '#f7f5fa', outfitDark: '#11131a', accent: '#eb598a',
    hairStyle: 'long', headgear: 'ia-braids', backProp: 'stars'
  },

  // 神椿工作室 V.W.P 五人组（5位）
  {
    id: 'kaf', name: '花谱', fullName: '花谱 (KAF)', group: 'kamitsubaki', color: '#f094b8',
    hair: '#f5c6d8', hairHi: '#ffebf2', hairShade: '#c7839f', eye: '#5680c9',
    outfit: '#e6eef7', outfit2: '#2b3547', outfitDark: '#1b2230', accent: '#f07eab',
    hairStyle: 'short', headgear: 'kaf-hood', backProp: 'petals'
  },
  {
    id: 'rim', name: '理芽', fullName: '理芽 (RIM)', group: 'kamitsubaki', color: '#6b7ae6',
    hair: '#29304a', hairHi: '#4a5580', hairShade: '#151929', eye: '#7082f0',
    outfit: '#1e243b', outfit2: '#5462b8', outfitDark: '#111526', accent: '#8c9eff',
    hairStyle: 'long', headgear: 'rim-clip', backProp: 'stars'
  },
  {
    id: 'harusaruhi', name: '春猿火', fullName: '春猿火 (Harusaruhi)', group: 'kamitsubaki', color: '#f06a45',
    hair: '#4a2a28', hairHi: '#754642', hairShade: '#291413', eye: '#f25733',
    outfit: '#db4627', outfit2: '#1f1d24', outfitDark: '#8f2814', accent: '#ffb547',
    hairStyle: 'medium', headgear: 'haru-streak', backProp: 'flame'
  },
  {
    id: 'isekaijoucho', name: 'ヰ世界情绪', fullName: 'ヰ世界情绪 (Isekaijoucho)', group: 'kamitsubaki', color: '#dce6ff',
    hair: '#f0f4fc', hairHi: '#ffffff', hairShade: '#b3c0d9', eye: '#58a0e6',
    outfit: '#f5f8fc', outfit2: '#37486e', outfitDark: '#222e4a', accent: '#de4762',
    hairStyle: 'long', headgear: 'joucho-veil', backProp: 'wings'
  },
  {
    id: 'koko', name: '幸祜', fullName: '幸祜 (KOKO)', group: 'kamitsubaki', color: '#e63e5c',
    hair: '#241e26', hairHi: '#473c4a', hairShade: '#120e14', eye: '#f23a59',
    outfit: '#241922', outfit2: '#bd243e', outfitDark: '#140c12', accent: '#ff6680',
    hairStyle: 'long', headgear: 'koko-streak', backProp: 'flame'
  }
]);

const BY_ID = new Map(DANCERS.map((d) => [d.id, d]));

export function getDancer(id) {
  return BY_ID.get(id) || DANCERS[0];
}

function renderBackPropHi(d, frame) {
  const dy = frame === 2 ? -2 : 0;
  const sway = frame === 1 ? -1 : frame === 2 ? 1 : 0;
  switch (d.backProp) {
    case 'gap':
      return `<rect x="1" y="${8 + dy}" width="6" height="20" fill="#3a125c"/>
        <rect x="2" y="${10 + dy}" width="4" height="16" fill="#5e2094"/>
        <rect x="3" y="${14 + dy}" width="2" height="8" fill="#e0385c"/>
        <rect x="3" y="${17 + dy}" width="2" height="2" fill="#ffffff"/>
        <rect x="0" y="${9 + dy}" width="2" height="2" fill="#e0385c"/><rect x="5" y="${25 + dy}" width="2" height="2" fill="#e0385c"/>`;
    case 'tails':
      return `<rect x="${1 + sway}" y="${22 + dy}" width="7" height="10" fill="#f5d26a"/>
        <rect x="${2 + sway}" y="${23 + dy}" width="4" height="4" fill="#fff5d1"/>
        <rect x="${24 - sway}" y="${22 + dy}" width="7" height="10" fill="#f5d26a"/>
        <rect x="${26 - sway}" y="${23 + dy}" width="4" height="4" fill="#fff5d1"/>
        <rect x="3" y="${28 + dy}" width="5" height="6" fill="#c49428"/><rect x="24" y="${28 + dy}" width="5" height="6" fill="#c49428"/>`;
    case 'ice-wings':
      return `<rect x="0" y="${15 + dy}" width="7" height="4" fill="#99ebff"/><rect x="1" y="${16 + dy}" width="5" height="2" fill="#e0f9ff"/>
        <rect x="2" y="${21 + dy}" width="6" height="4" fill="#52baf2"/><rect x="3" y="${26 + dy}" width="5" height="3" fill="#2b6ec7"/>
        <rect x="25" y="${15 + dy}" width="7" height="4" fill="#99ebff"/><rect x="26" y="${16 + dy}" width="5" height="2" fill="#e0f9ff"/>
        <rect x="24" y="${21 + dy}" width="6" height="4" fill="#52baf2"/><rect x="24" y="${26 + dy}" width="5" height="3" fill="#2b6ec7"/>`;
    case 'knives':
      return `<rect x="1" y="${13 + dy}" width="5" height="2" fill="#e6edf7"/><rect x="0" y="${13 + dy}" width="2" height="2" fill="#ffffff"/>
        <rect x="26" y="${19 + dy}" width="5" height="2" fill="#e6edf7"/><rect x="30" y="${19 + dy}" width="2" height="2" fill="#ffffff"/>
        <rect x="2" y="${25 + dy}" width="4" height="2" fill="#929eb5"/>`;
    case 'wings':
      return `<rect x="1" y="${17 + dy}" width="6" height="9" fill="#eef4ff" opacity=".9"/><rect x="2" y="${19 + dy}" width="4" height="5" fill="#ffffff"/>
        <rect x="25" y="${17 + dy}" width="6" height="9" fill="#eef4ff" opacity=".9"/><rect x="26" y="${19 + dy}" width="4" height="5" fill="#ffffff"/>`;
    case 'flame':
      return `<rect x="2" y="${22 + dy}" width="4" height="8" fill="${d.accent}" opacity=".85"/><rect x="3" y="${24 + dy}" width="2" height="4" fill="#fff0b3"/>
        <rect x="26" y="${20 + dy}" width="4" height="9" fill="${d.accent}" opacity=".85"/><rect x="27" y="${22 + dy}" width="2" height="4" fill="#fff0b3"/>`;
    case 'petals':
      return `<rect x="2" y="${11 + dy}" width="3" height="3" fill="#ffb8d4"/><rect x="27" y="${16 + dy}" width="3" height="3" fill="#9cd8ff"/><rect x="4" y="${26 + dy}" width="2" height="2" fill="#ffd9e8"/>`;
    case 'moon':
      return `<rect x="2" y="${6 + dy}" width="6" height="6" fill="#ffe699" opacity=".85"/><rect x="3" y="${7 + dy}" width="4" height="4" fill="#fff7d6"/>`;
    default:
      return `<rect x="2" y="${10 + dy}" width="3" height="3" fill="${d.accent}" opacity=".85"/><rect x="27" y="${14 + dy}" width="3" height="3" fill="${d.accent}" opacity=".65"/><rect x="4" y="${24 + dy}" width="2" height="2" fill="#ffffff" opacity=".7"/>`;
  }
}

function renderHeadgearHi(d, dy) {
  switch (d.headgear) {
    case 'yukari-hat':
      return `<rect x="8" y="${2 + dy}" width="16" height="4" fill="#f7f4fc"/><rect x="10" y="${1 + dy}" width="12" height="2" fill="#ffffff"/>
        <rect x="9" y="${5 + dy}" width="14" height="2" fill="#e0385c"/><rect x="22" y="${5 + dy}" width="3" height="3" fill="#e0385c"/>`;
    case 'fox-hat':
      return `<rect x="8" y="${0 + dy}" width="4" height="6" fill="#f5d26a"/><rect x="9" y="${2 + dy}" width="2" height="3" fill="#f7c8b8"/>
        <rect x="20" y="${0 + dy}" width="4" height="6" fill="#f5d26a"/><rect x="21" y="${2 + dy}" width="2" height="3" fill="#f7c8b8"/>
        <rect x="9" y="${4 + dy}" width="14" height="4" fill="#f7f4ec"/><rect x="14" y="${4 + dy}" width="4" height="2" fill="#d93848"/>`;
    case 'rabbit-ears':
      return `<rect x="10" y="${0 + dy}" width="4" height="8" fill="#f5f6fa"/><rect x="11" y="${2 + dy}" width="2" height="5" fill="#f2a8c0"/>
        <rect x="18" y="${0 + dy}" width="4" height="8" fill="#f5f6fa"/><rect x="19" y="${2 + dy}" width="2" height="5" fill="#f2a8c0"/>`;
    case 'cirno-ribbon':
      return `<rect x="6" y="${3 + dy}" width="6" height="4" fill="#2b6ec7"/><rect x="20" y="${3 + dy}" width="6" height="4" fill="#2b6ec7"/>
        <rect x="12" y="${4 + dy}" width="8" height="2" fill="#99ebff"/>`;
    case 'maid-band':
      return `<rect x="8" y="${4 + dy}" width="16" height="3" fill="#f7f9fc"/><rect x="10" y="${3 + dy}" width="12" height="1" fill="#ffffff"/>
        <rect x="10" y="${6 + dy}" width="12" height="1" fill="#349969"/>`;
    case 'tianyi-buns':
      return `<rect x="5" y="${4 + dy}" width="4" height="5" fill="#8d96ab"/><rect x="23" y="${4 + dy}" width="4" height="5" fill="#8d96ab"/>
        <rect x="5" y="${8 + dy}" width="4" height="2" fill="#66ccff"/><rect x="23" y="${8 + dy}" width="4" height="2" fill="#66ccff"/>`;
    case 'haru-streak':
    case 'koko-streak':
      return `<rect x="19" y="${8 + dy}" width="3" height="8" fill="${d.accent}"/>`;
    case 'joucho-veil':
      return `<rect x="8" y="${3 + dy}" width="16" height="3" fill="#ffffff"/><rect x="21" y="${4 + dy}" width="4" height="4" fill="#de4762"/>`;
    case 'kaf-hood':
      return `<rect x="8" y="${3 + dy}" width="16" height="3" fill="#f07eab" opacity=".9"/>`;
    case 'ia-braids':
      return `<rect x="7" y="${14 + dy}" width="2" height="10" fill="#eb598a" opacity=".75"/><rect x="23" y="${14 + dy}" width="2" height="10" fill="#eb598a" opacity=".75"/>`;
    default:
      return `<rect x="20" y="${6 + dy}" width="3" height="2" fill="${d.accent}"/>`;
  }
}

/** 绘制高分辨率 32×44 虚拟像素小人（frame: 0=待机, 1=左摆律动, 2=右摆跃起） */
export function dancerSpriteSvg(dancer, frame = 0) {
  const d = typeof dancer === 'string' ? getDancer(dancer) : dancer;
  const dy = frame === 2 ? -2 : 0;
  const lArmY = frame === 1 ? 20 : frame === 2 ? 24 : 23;
  const rArmY = frame === 2 ? 20 : frame === 1 ? 24 : 23;
  const lLegX = frame === 1 ? 10 : 11;
  const rLegX = frame === 2 ? 18 : 17;
  const lLegH = frame === 2 ? 5 : 7;
  const rLegH = frame === 1 ? 5 : 7;
  const backHairH = d.hairStyle === 'long' ? 20 : d.hairStyle === 'short' ? 11 : 15;

  return `<svg class="dancer-svg" viewBox="0 0 32 44" shape-rendering="crispEdges" aria-hidden="true">
    <!-- 脚底舞台投影 -->
    <rect x="8" y="40" width="16" height="3" fill="#000000" opacity=".45"/>
    <rect x="10" y="39" width="12" height="1" fill="${d.color}" opacity=".35"/>
    ${renderBackPropHi(d, frame)}
    <!-- 后发轮廓与层次 -->
    <rect x="7" y="${8 + dy}" width="18" height="${backHairH}" fill="${d.hairShade}"/>
    <rect x="8" y="${9 + dy}" width="16" height="${backHairH - 2}" fill="${d.hair}"/>
    <!-- 头部与脸颊 -->
    <rect x="9" y="${10 + dy}" width="14" height="10" fill="#fde6d7"/>
    <rect x="10" y="${19 + dy}" width="12" height="2" fill="#f5d1be"/>
    <!-- 2×3 精致像素动漫眼 + 白色高光点 -->
    <rect x="11" y="${14 + dy}" width="3" height="3" fill="${d.eye}"/>
    <rect x="11" y="${14 + dy}" width="1" height="1" fill="#ffffff"/>
    <rect x="18" y="${14 + dy}" width="3" height="3" fill="${d.eye}"/>
    <rect x="18" y="${14 + dy}" width="1" height="1" fill="#ffffff"/>
    <!-- 腮红与微笑 -->
    <rect x="10" y="${17 + dy}" width="2" height="1" fill="#f59ab0" opacity=".7"/>
    <rect x="20" y="${17 + dy}" width="2" height="1" fill="#f59ab0" opacity=".7"/>
    <rect x="15" y="${18 + dy}" width="2" height="1" fill="#c97d7d"/>
    <!-- 精细前发刘海与高光带 -->
    <rect x="8" y="${6 + dy}" width="16" height="6" fill="${d.hair}"/>
    <rect x="10" y="${7 + dy}" width="12" height="2" fill="${d.hairHi}"/>
    <rect x="9" y="${11 + dy}" width="3" height="3" fill="${d.hair}"/>
    <rect x="14" y="${11 + dy}" width="4" height="2" fill="${d.hair}"/>
    <rect x="20" y="${11 + dy}" width="3" height="3" fill="${d.hair}"/>
    <!-- 两侧鬓发 -->
    <rect x="7" y="${11 + dy}" width="2" height="10" fill="${d.hair}"/>
    <rect x="23" y="${11 + dy}" width="2" height="10" fill="${d.hair}"/>
    ${renderHeadgearHi(d, dy)}
    <!-- 上衣、领结与演出服细节 -->
    <rect x="10" y="${21 + dy}" width="12" height="7" fill="${d.outfit}"/>
    <rect x="12" y="${21 + dy}" width="8" height="4" fill="${d.outfit2}"/>
    <rect x="14" y="${22 + dy}" width="4" height="4" fill="${d.accent}"/>
    <rect x="15" y="${23 + dy}" width="2" height="1" fill="#ffffff" opacity=".8"/>
    <!-- 分层蓬蓬裙 / 外套下摆 -->
    <rect x="8" y="${28 + dy}" width="16" height="6" fill="${d.outfit}"/>
    <rect x="9" y="${28 + dy}" width="14" height="2" fill="${d.outfitDark}" opacity=".45"/>
    <rect x="7" y="${32 + dy}" width="18" height="2" fill="${d.outfit2}"/>
    <rect x="10" y="${34 + dy}" width="12" height="1" fill="${d.accent}" opacity=".85"/>
    <!-- 律动双臂与袖口 -->
    <rect x="6" y="${lArmY + dy}" width="4" height="6" fill="${d.outfit2}"/>
    <rect x="6" y="${lArmY + 4 + dy}" width="4" height="2" fill="#fde6d7"/>
    <rect x="22" y="${rArmY + dy}" width="4" height="6" fill="${d.outfit2}"/>
    <rect x="22" y="${rArmY + 4 + dy}" width="4" height="2" fill="#fde6d7"/>
    <!-- 踩点双腿与演出鞋 -->
    <rect x="${lLegX}" y="${34 + dy}" width="4" height="${lLegH}" fill="#fde6d7"/>
    <rect x="${lLegX}" y="${34 + lLegH - 3 + dy}" width="4" height="3" fill="${d.outfitDark}"/>
    <rect x="${lLegX}" y="${34 + lLegH - 2 + dy}" width="4" height="1" fill="${d.accent}"/>
    <rect x="${rLegX}" y="${34 + dy}" width="4" height="${rLegH}" fill="#fde6d7"/>
    <rect x="${rLegX}" y="${34 + rLegH - 3 + dy}" width="4" height="3" fill="${d.outfitDark}"/>
    <rect x="${rLegX}" y="${34 + rLegH - 2 + dy}" width="4" height="1" fill="${d.accent}"/>
  </svg>`;
}
