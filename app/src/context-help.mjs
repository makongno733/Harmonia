// One delegated help surface survives editor re-renders. Only implemented gestures are advertised.
export const HELP = {
  save: ['保存作品', '⌘S · 另存 ⇧⌘S', '下一步：继续编辑，或从“导出”输出音频。'],
  play: ['播放 / 暂停', '空格', '下一步：打开混音台查看电平；停止按钮回到开头。'],
  stop: ['停止并回到开头', '点击停止', '结束当前发声，播放头回到第一小节。'],
  undo: ['撤销', '⌘Z · 重做 ⇧⌘Z', '一次落笔或一次参数拖动作为一条编辑记录。'],
  redo: ['重做', '⇧⌘Z · 撤销 ⌘Z', '恢复最近撤销的编辑。'],
  'note-grid': ['写入音符', '拖动空白：写入并定时值 · Shift 拖动：框选', '触控板定位后，单独按 ⌘ 落笔；Delete 删除指针下的音符。'],
  'velocity-inner': ['演奏表情', '拖动绘制 · 下拉菜单切换通道', '可编辑力度、弯音、踏板和表情；CC1 当前只保存和导出。'],
  'time-ruler': ['定位播放头', '点击标尺', '下一步：在这个位置播放，或编辑对应片段。'],
  'zen-toggle': ['禅定模式', '指针定位 + ⌘`…⌘0 编辑', '打开后只留编排与钢琴窗；左下角会提示每个键的动作。'],
  'toggle-ai': ['智能编曲', '点击展开 / 收起', '描述想要的配器与风格，生成独立新声部。'],
  'zen-config': ['禅定快捷键', '点击自定义', '十一个槽位各配一个动作，可恢复默认。'],
  'toggle-mixer': ['混音台', '点击打开 / 收起', '拖动纵向推子调音量，旋转声像和发送；EQ / C 打开详细处理器。'],
  'tap-tempo': ['点按定速', '连续点击 TAP 或按 T', '按心中的节奏点按多次，软件计算 BPM；长时间停顿后重新计数。'],
  metronome: ['节拍器', '点击开关', '只用于监听，不写入导出音频。'],
  ghost: ['背景声部', '点击开关', '显示其它声部的音符作对照，只读，不参与当前轨道的选择与删除。'],
  zoom: ['钢琴窗缩放', '拖动 · 双击适配整段 · 触控板双指捏合 · ⌘±/⌘0', '缩放以指针为锚点，拍线网格与力度通道同步。'],
  'scale-toggle': ['调式与音阶', '点击展开', '全应用唯一的调号入口；高亮不改音符，“转换”才修改选区。'],
  'tools-toggle': ['编辑工具', '点击展开', '连奏、断奏、量化、和弦与琶音；没有选区时作用于整个 Pattern。'],
  'export-menu': ['导出', '点击选择格式', 'MIDI 保留演奏数据；WAV / FLAC 输出实际声音；分轨可继续混音。'],
  'add-track': ['添加声部', '点击选择类型', '采样乐器用于切片 / 鼓垫，合成器工坊用于设计自己的声音。'],
  'open-synth': ['编辑这条轨道的合成器', '点击打开', '设计随工程保存；也可导出 JSON 作为乐器预设。'],
  'eq-canvas': ['参数均衡器', '单击空白：添加 · 拖手柄：频率 / 增益 · 双击手柄：删除', '在频段列表中精确输入 Q、频率和增益。'],
  'sampler-wave': ['采样切片', '单击加边界 · 右键删除边界', '下一步：按网格 / 瞬态切片，再生成可编辑的 Pattern。'],
};

export function helpFor(element) {
  if (!element?.closest || element.closest('#welcome')) return null;
  if (element.closest('.note-edge')) return ['修改音符时值', '拖动左右边缘', '拖动音符中部移动；Option 拖动复制；⌘Z 撤销。'];
  const note = element.closest('[data-note]');
  if (note) return [note.getAttribute('aria-label') || '音符', '拖中部移动 · 拖边缘改时值 · Option 拖动复制', '右键擦除 · Delete 删除指针下音符 · 方向键微调选区 · Shift + ↑↓ 移八度。'];
  if (element.closest('.note.ghost,.background-note')) return ['背景声部 · 只读', '选择对应轨道后编辑', '背景音符用于对照和声，不会参与当前轨道的删除或框选。'];
  if (element.closest('[data-clip]')) return ['编排片段', '拖动移动 · 拖边缘改长度 · Option 拖动关联复制', '同一 Pattern 的音符编辑会同步到所有关联位置。'];
  const knob = element.closest('.knob');
  if (knob) return [knob.getAttribute('aria-label') || '参数', '上下拖动 · Shift 精细 · 双击 / Home 复位 · 方向键微调', '旁边的数值可直接输入；一次拖动只记录一次撤销。'];
  for (let node = element; node && node !== document.body; node = node.parentElement) {
    if (HELP[node.id]) return HELP[node.id];
    if (node.dataset?.help) return [node.getAttribute('aria-label') || '操作提示', node.dataset.help];
  }
  const control = element.closest('button,input,select,[role="slider"],summary');
  if (!control) return null;
  const title = control.getAttribute('title') || '';
  const label = control.getAttribute('aria-label') || title || control.textContent?.trim();
  if (!label) return null;
  // title 里 “动作 · 快捷键” 的第一段当提示，比通用“点击操作”更有用
  const parts = title.split('·').map((part) => part.trim()).filter(Boolean);
  const shortcut = parts.length > 1 ? parts[1] : '';
  if (control.matches('input[type="number"]')) return [label, '直接输入数值 · ↑↓ 微调', `有效范围：${control.min || '不限'} — ${control.max || '不限'}。`];
  if (control.matches('.fader')) return [label, '上下拖动推子 · 方向键微调', '观察电平表，避免主输出过载；声像和发送使用旁边滑槽。'];
  return [label, control.disabled ? '当前不可用' : shortcut || (control.matches('select') ? '点击选择 · 方向键切换' : '点击操作')];
}

export function installContextHelp({ format = (text) => text } = {}) {
  const tip = document.createElement('div'); tip.id = 'context-help'; tip.role = 'tooltip'; tip.hidden = true;
  let timer, target, owner, oldDescription, keyboard = false, lastX = NaN, lastY = NaN;
  const hide = () => {
    clearTimeout(timer); tip.hidden = true; setHint('');
    if (owner?.isConnected) { if (oldDescription === null) owner.removeAttribute('aria-describedby'); else owner.setAttribute('aria-describedby', oldDescription); }
    owner = null;
  };
  const hintLine = () => document.getElementById('tool-hint');
  const setHint = (text) => { const line = hintLine(); if (!line) return; line.textContent = text; line.classList.toggle('active', Boolean(text)); };
  const show = (element, focus = false) => {
    const found = helpFor(element); if (!found) { hide(); return; }
    const info = found.map(format);
    hide(); target = element;
    const inDialog = Boolean(element.closest('dialog[open]'));
    // 主窗口：描述统一落在左下角状态栏；只有对话框里才浮在指针旁，避免两处同时出现。
    if (!inDialog) {
      setHint([info[0], info[1]].filter(Boolean).join(' · '));
      owner = element.closest('button,input,select,[tabindex]');
      if (owner) { oldDescription = owner.getAttribute('aria-describedby'); owner.setAttribute('aria-describedby', 'tool-hint'); }
      return;
    }
    timer = setTimeout(() => {
      if (!element.isConnected) return;
      tip.replaceChildren(...info.map((text, i) => { const part = document.createElement(i === 0 ? 'strong' : 'span'); part.textContent = text; return part; }));
      const dialog = element.closest('dialog[open]'); (dialog || document.body).append(tip);
      tip.hidden = false;
      // 贴着指针显示：远离窗口边缘，并且不要让提示盖住正在悬停的控件或顶部走带。
      const rect = tip.getBoundingClientRect();
      const gap = 14;
      const margin = 10;
      const chrome = document.querySelector('.transport')?.getBoundingClientRect().bottom || 0;
      const minTop = Math.max(margin, Math.min(chrome + 6, innerHeight * 0.35));
      const pointerX = Number.isFinite(lastX) ? lastX : element.getBoundingClientRect().left + 20;
      const pointerY = Number.isFinite(lastY) ? lastY : element.getBoundingClientRect().top + 20;
      let left = pointerX + gap;
      if (left + rect.width > innerWidth - margin) left = pointerX - rect.width - gap;
      left = Math.max(margin, Math.min(innerWidth - rect.width - margin, left));
      let top = pointerY + gap;
      if (top + rect.height > innerHeight - margin) top = pointerY - rect.height - gap;
      top = Math.max(minTop, Math.min(innerHeight - rect.height - margin, top));
      const box = element.getBoundingClientRect();
      const overlaps = !(left + rect.width < box.left || left > box.right || top + rect.height < box.top || top > box.bottom);
      if (overlaps) {
        const below = box.bottom + gap;
        top = below + rect.height <= innerHeight - margin ? below : Math.max(minTop, box.top - rect.height - gap);
      }
      tip.style.left = left + 'px';
      tip.style.top = top + 'px';
      owner = element.closest('button,input,select,[tabindex]');
      if (owner) { oldDescription = owner.getAttribute('aria-describedby'); owner.setAttribute('aria-describedby', [oldDescription, tip.id].filter(Boolean).join(' ')); }
    }, focus ? 100 : 550);
  };
  document.addEventListener('pointermove', e => { lastX = e.clientX; lastY = e.clientY; }, { passive: true });
  document.addEventListener('pointerover', e => { lastX = e.clientX; lastY = e.clientY; if (e.buttons || e.target.closest?.('#context-help')) return; const next = e.target.closest?.('button,input,select,.knob,.note,.note-edge,[data-clip],canvas,summary'); if (next && next !== target) show(next); });
  document.addEventListener('pointerout', e => { if (target && !target.contains(e.relatedTarget)) { hide(); target = null; } });
  document.addEventListener('keydown', e => { keyboard = e.key === 'Tab'; if (e.key === 'Escape') hide(); }, true);
  document.addEventListener('focusin', e => { if (keyboard) show(e.target, true); });
  for (const event of ['pointerdown', 'scroll', 'focusout']) document.addEventListener(event, hide, true);
  window.addEventListener('blur', hide);
}
