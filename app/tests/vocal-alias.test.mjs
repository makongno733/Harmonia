// 带前缀的别名（作者写成「- あ」或「a あ」）也应该能用普通假名命中。
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAlias } from '../src/vocal/oto.mjs';

test('别名带「- 」前缀时，普通假名仍能命中', () => {
  const entries = [{ alias: '- あ' }, { alias: '- い' }, { alias: '- か' }];
  assert.equal(resolveAlias('あ', entries)?.alias, '- あ');
  assert.equal(resolveAlias('い', entries)?.alias, '- い');
});

test('CVVC 的「a か」形式按最后一段匹配', () => {
  const entries = [{ alias: 'a ka' }, { alias: 'a か' }];
  assert.equal(resolveAlias('か', entries)?.alias, 'a か');
});

test('字面完全一致的别名优先于规范化匹配', () => {
  const entries = [{ alias: '- あ' }, { alias: 'あ' }];
  assert.equal(resolveAlias('あ', entries)?.alias, 'あ');
});
