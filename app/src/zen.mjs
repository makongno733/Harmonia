// 禅定模式：只用“指针定位 + 一个修饰键 + 数字键”完成编辑。
// 这里只放元数据与持久化，具体动作用主界面里的编辑函数实现。
export const ZEN_SLOTS = ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

export const ZEN_ACTIONS = [
  { id: 'write', label: '写入音符', icon: 'pencil', hint: '在指针所在格写入一个音符' },
  { id: 'delete', label: '删除音符', icon: 'trash', hint: '删除指针下的音符；没有则删除选区' },
  { id: 'longer', label: '延长一倍', icon: 'longer', hint: '选区或指针下的音符时值 ×2' },
  { id: 'shorter', label: '缩短一半', icon: 'shorter', hint: '选区或指针下的音符时值 ÷2' },
  { id: 'octave-up', label: '升高八度', icon: 'up', hint: '选中的音符整体 +12 半音' },
  { id: 'octave-down', label: '降低八度', icon: 'down', hint: '选中的音符整体 −12 半音' },
  { id: 'duplicate', label: '复制到下一拍', icon: 'copy', hint: '把选区复制到下一拍，并选中副本' },
  { id: 'quantize', label: '量化', icon: 'magnet', hint: '按当前网格量化选区或整个 Pattern' },
  { id: 'velocity-up', label: '力度 +10', icon: 'louder', hint: '选区力度 +10（最多 127）' },
  { id: 'velocity-down', label: '力度 −10', icon: 'quieter', hint: '选区力度 −10（最少 1）' },
  { id: 'none', label: '不绑定', icon: 'close', hint: '这个键保持空闲' }
];

const ACTION_IDS = new Set(ZEN_ACTIONS.map((action) => action.id));

export const DEFAULT_ZEN_KEYMAP = {
  '`': 'write',
  '1': 'delete',
  '2': 'longer',
  '3': 'shorter',
  '4': 'octave-up',
  '5': 'octave-down',
  '6': 'duplicate',
  '7': 'quantize',
  '8': 'velocity-up',
  '9': 'velocity-down',
  '0': 'none'
};

export const ZEN_STORAGE_KEY = 'kithara.zen.keymap.v1';

export function normalizeZenKeymap(input) {
  const source = input && typeof input === 'object' ? input : {};
  const map = {};
  for (const slot of ZEN_SLOTS) {
    const value = source[slot];
    map[slot] = ACTION_IDS.has(value) ? value : DEFAULT_ZEN_KEYMAP[slot];
  }
  return map;
}

export function loadZenKeymap(storage) {
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return { ...DEFAULT_ZEN_KEYMAP };
  try {
    return normalizeZenKeymap(JSON.parse(store.getItem(ZEN_STORAGE_KEY) || '{}'));
  } catch {
    return { ...DEFAULT_ZEN_KEYMAP };
  }
}

export function saveZenKeymap(map, storage) {
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  const normalized = normalizeZenKeymap(map);
  try {
    store?.setItem(ZEN_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    /* 存不下也不该挡住编辑 */
  }
  return normalized;
}

// ⌘` 与 ⌘⇧`（“~”）都算同一个槽位，避免键盘布局差异导致失效。
export function zenSlotFor(event) {
  if (!event || !(event.metaKey || event.ctrlKey) || event.altKey) return null;
  const key = String(event.key || '');
  if (key === '`' || key === '~') return '`';
  if (/^[0-9]$/.test(key)) return key;
  return null;
}

export function slotLabel(slot) {
  return slot === '`' ? '⌘`' : '⌘' + slot;
}

export function actionLabel(id) {
  return ZEN_ACTIONS.find((action) => action.id === id)?.label || '未绑定';
}

export function actionIcon(id) {
  return ZEN_ACTIONS.find((action) => action.id === id)?.icon || 'close';
}
