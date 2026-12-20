// 声库库扫描：只认真的能用的声库（oto.ini 有内容），并且给用户一个能对上来源的名字。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { listVoicebanks } from '../electron/voicebank-library.cjs';

const OTO = (aliases) => aliases.map((alias, index) => `${alias}.wav=${alias},${0},${100 + index},0,${50},${100}`).join('\n') + '\n';

async function makeBank(dir, aliases) {
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, 'oto.ini'), OTO(aliases), 'utf8');
}

test('扫描：认出根目录下面几层的声库，用最上层文件夹名当名字', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'kithara-bank-'));
  await makeBank(path.join(root, 'bank-a', 'C3'), ['a', 'i', 'u']);
  await makeBank(path.join(root, 'bank-b', 'voice', 'oto'), ['a', 'i']);
  const banks = await listVoicebanks([root]);
  assert.equal(banks.length, 2);
  const byName = Object.fromEntries(banks.map((bank) => [bank.name, bank]));
  assert.ok(byName['bank-a'], '应该用最上层文件夹名');
  assert.equal(byName['bank-a'].aliases, 3);
  assert.equal(byName['bank-a'].folder, 'C3');
  assert.ok(byName['bank-b']);
  assert.equal(byName['bank-b'].aliases, 2);
  await fs.rm(root, { recursive: true, force: true });
});

test('扫描：0 字节的占位 oto.ini 不算声库，真正的配置在下一层时仍能找到', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'kithara-bank-'));
  await fs.mkdir(path.join(root, 'outer'), { recursive: true });
  await fs.writeFile(path.join(root, 'outer', 'oto.ini'), '', 'utf8');
  await makeBank(path.join(root, 'outer', 'inner'), ['a', 'i', 'u', 'e']);
  const banks = await listVoicebanks([root]);
  assert.equal(banks.length, 1);
  assert.equal(banks[0].aliases, 4);
  assert.ok(banks[0].path.endsWith(path.join('outer', 'inner')), banks[0].path);
  await fs.rm(root, { recursive: true, force: true });
});

test('扫描：许可文件在声库上一层时也能认出来', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'kithara-bank-'));
  await makeBank(path.join(root, 'pack', 'A4'), ['a', 'i', 'u']);
  await fs.writeFile(path.join(root, 'pack', 'LICENSE.txt'), 'CC BY-SA 4.0'.padEnd(80, ' '), 'utf8');
  const banks = await listVoicebanks([root]);
  assert.equal(banks.length, 1);
  assert.equal(banks[0].license, 'LICENSE.txt');
  assert.equal(banks[0].name, 'pack');
  await fs.rm(root, { recursive: true, force: true });
});

test('扫描：重复根目录只扫一次，不存在的根目录被跳过', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'kithara-bank-'));
  await makeBank(path.join(root, 'one'), ['a', 'i', 'u']);
  const banks = await listVoicebanks([root, root, path.join(root, 'missing')]);
  assert.equal(banks.length, 1);
  await fs.rm(root, { recursive: true, force: true });
});
