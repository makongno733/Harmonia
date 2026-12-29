// AI 对话消息清洗与窗口裁剪：
// 1. 严格保留当前活跃轮次的起始 user 消息，绝不因单轮多步工具调用超过 maxMessages 而清空上下文。
// 2. 以完整的 [assistant(tool_calls), ...matching tool] 为原子单元裁剪，绝不在 tool_calls 与 tool 之间切断。
// 3. 合并连续同角色纯文本消息，严格兼容 OpenAI / DeepSeek / Ollama Jinja 聊天模板。

function sanitizeChatMessages(rawMessages, { stripTools = false, mergeSystemToUser = false, maxMessages = 24 } = {}) {
  const list = Array.isArray(rawMessages) ? rawMessages : [];
  const sysParts = [];
  const body = [];

  for (const m of list) {
    if (!m || typeof m !== 'object') continue;
    const role = String(m.role || '');
    if (role === 'system') {
      const txt = String(m.content ?? '').trim();
      if (txt) sysParts.push(txt);
      continue;
    }
    if (role === 'tool') {
      if (stripTools) {
        const txt = String(m.content ?? '').trim();
        if (txt) body.push({ role: 'user', content: `[工具执行结果] ${txt.slice(0, 500)}` });
      } else {
        body.push({ role: 'tool', tool_call_id: String(m.tool_call_id || 'call_0'), content: String(m.content ?? '') });
      }
      continue;
    }
    if (role === 'assistant') {
      const hasCalls = !stripTools && Array.isArray(m.tool_calls) && m.tool_calls.length > 0;
      if (hasCalls) {
        body.push({
          role: 'assistant',
          content: m.content == null ? '' : String(m.content),
          tool_calls: m.tool_calls.map((c, idx) => ({
            id: String(c.id || `call_${idx}`),
            type: 'function',
            function: {
              name: String(c.function?.name || ''),
              arguments: typeof c.function?.arguments === 'string'
                ? c.function.arguments
                : JSON.stringify(c.function?.arguments || {})
            }
          }))
        });
      } else {
        let txt = String(m.content ?? '').trim();
        if (stripTools && Array.isArray(m.tool_calls) && m.tool_calls.length) {
          const callsText = m.tool_calls.map((c) => `${c.function?.name || 'tool'}(${c.function?.arguments || '{}'})`).join('; ');
          txt = txt ? `${txt}\n[已调用工具: ${callsText}]` : `[已调用工具: ${callsText}]`;
        }
        if (txt) body.push({ role: 'assistant', content: txt });
      }
      continue;
    }
    if (role === 'user') {
      const txt = String(m.content ?? '').trim();
      if (txt) body.push({ role: 'user', content: txt });
    }
  }

  // 丢弃开头残留的孤立 assistant/tool，并把剩余消息拆成原子单元：
  // - [user]
  // - [assistant(tool_calls), ...紧跟其后的 tool]
  // - [assistant]
  const firstUser = body.findIndex((m) => m.role === 'user');
  const cleanBody = firstUser >= 0 ? body.slice(firstUser) : [];
  const units = [];
  for (let i = 0; i < cleanBody.length; ) {
    const cur = cleanBody[i];
    if (cur.role === 'user') {
      units.push({ kind: 'user', messages: [cur] });
      i += 1;
      continue;
    }
    if (cur.role === 'assistant' && Array.isArray(cur.tool_calls) && cur.tool_calls.length) {
      const group = [cur];
      i += 1;
      while (i < cleanBody.length && cleanBody[i].role === 'tool') {
        group.push(cleanBody[i]);
        i += 1;
      }
      units.push({ kind: 'tool-turn', messages: group });
      continue;
    }
    if (cur.role === 'assistant') {
      units.push({ kind: 'assistant', messages: [cur] });
      i += 1;
      continue;
    }
    // 孤立的 tool（前面没有 assistant(tool_calls)）：直接忽略
    i += 1;
  }

  const limit = Math.max(2, Number(maxMessages) || 24);
  const countUnits = (arr) => arr.reduce((sum, u) => sum + u.messages.length, 0);

  let selectedUnits = units;
  if (countUnits(selectedUnits) > limit) {
    // 先按完整 user 轮次从最旧开始淘汰
    const userIndices = [];
    for (let i = 0; i < selectedUnits.length; i += 1) {
      if (selectedUnits[i].kind === 'user') userIndices.push(i);
    }
    let startIdx = 0;
    for (let k = 1; k < userIndices.length && countUnits(selectedUnits.slice(startIdx)) > limit; k += 1) {
      startIdx = userIndices[k];
    }
    selectedUnits = selectedUnits.slice(startIdx);

    // 若单个活跃 user 轮次内的多步工具调用仍然超过 limit：
    // 必须保留起始 user 提示词，再从最新步骤向前贪心保留完整的工具调用单元（至少保留最新 1 组）。
    if (countUnits(selectedUnits) > limit && selectedUnits.length > 1 && selectedUnits[0].kind === 'user') {
      const headUser = selectedUnits[0];
      const tail = [];
      let used = headUser.messages.length;
      for (let i = selectedUnits.length - 1; i >= 1; i -= 1) {
        const unit = selectedUnits[i];
        if (tail.length === 0 || used + unit.messages.length <= limit) {
          tail.push(unit);
          used += unit.messages.length;
        } else {
          break;
        }
      }
      tail.reverse();
      selectedUnits = [headUser, ...tail];
    }
  }

  // 展平并合并连续同角色纯文本消息（严格兼容 Jinja 聊天模板）
  const normalized = [];
  for (const unit of selectedUnits) {
    for (const m of unit.messages) {
      if (!normalized.length && m.role !== 'user') continue;
      if (m.role === 'tool') {
        const prev = normalized[normalized.length - 1];
        if (!prev || (prev.role !== 'tool' && !(prev.role === 'assistant' && Array.isArray(prev.tool_calls) && prev.tool_calls.length))) {
          continue;
        }
        normalized.push({ ...m });
        continue;
      }
      const prev = normalized[normalized.length - 1];
      if (prev && prev.role === m.role && !prev.tool_calls && !m.tool_calls) {
        prev.content = `${prev.content}\n${m.content}`.trim();
      } else {
        normalized.push({ ...m });
      }
    }
  }

  const sysText = sysParts.join('\n\n').trim();
  if (mergeSystemToUser) {
    if (sysText) {
      if (normalized.length && normalized[0].role === 'user') {
        normalized[0] = { role: 'user', content: `${sysText}\n\n---\n${normalized[0].content}` };
      } else {
        normalized.unshift({ role: 'user', content: sysText });
      }
    }
    return normalized;
  }
  return sysText ? [{ role: 'system', content: sysText }, ...normalized] : normalized;
}

module.exports = { sanitizeChatMessages };
