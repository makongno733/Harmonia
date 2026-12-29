// Windows 兼容性中不依赖 Electron 的部分：工程文件名、路径识别与格式往返。
import test from 'node:test';
import assert from 'node:assert';
import { PROJECT_EXTENSION, PROJECT_EXTENSIONS, isProjectPath, projectFilename } from '../src/project-file.mjs';
import { newProject, validateProject } from '../src/model.mjs';

test('新工程后缀是 .teamo，便携包 .harmonia 与旧 .museline 均被识别', () => {
  assert.equal(PROJECT_EXTENSION, 'teamo');
  assert.deepEqual([...PROJECT_EXTENSIONS], ['teamo', 'harmonia', 'museline']);
  assert.equal(isProjectPath('C:\\Users\\张三\\Documents\\作品.teamo'), true);
  assert.equal(isProjectPath('C:\\Users\\张三\\Documents\\便携包.harmonia'), true);
  assert.equal(isProjectPath('C:\\Users\\张三\\Documents\\旧作品.MUSELINE'), true);
  assert.equal(isProjectPath('C:\\Users\\张三\\Documents\\作品.txt'), false);
});

test('另存文件名会去掉 Windows 非法字符与结尾的点/空格', () => {
  const name = projectFilename('灵感: 第一首*草稿?<>|/\\  ');
  assert.ok(name.endsWith('.teamo'));
  assert.ok(!/[\\/:*?"<>|]/.test(name));
  assert.ok(!/\.teamo\.teamo$/.test(name), '已有后缀不能重复追加');
  assert.equal(projectFilename('旧作品.museline'), '旧作品.teamo');
  assert.ok(projectFilename('   ').endsWith('.teamo'));
});

test('工程 JSON 的 format 保持 museline，另存扩展名不影响内部格式', () => {
  const project = newProject();
  assert.equal(project.format, 'museline');
  const saved = JSON.stringify(project);
  const reopened = validateProject(JSON.parse(saved));
  assert.equal(reopened.format, 'museline');
  assert.equal(reopened.id, project.id);
  assert.equal(reopened.name, project.name);
});
