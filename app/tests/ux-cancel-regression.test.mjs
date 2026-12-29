import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');

test('Loop interaction supports pull-out resize, drag-to-same-spot cancel, toggle-off clear, and piano ruler sync', async () => {
  const mainSrc = await fs.readFile(path.join(APP_ROOT, 'src', 'main.mjs'), 'utf8');
  assert.match(mainSrc, /resolveLoopDrag,\s*resolveLoopEdgeResize,\s*resolveLoopMove/);
  assert.match(mainSrc, /function clearLoopRange\(/);
  assert.match(mainSrc, /id="loop-bar"/);
  assert.match(mainSrc, /data-loop-handle="left"/);
  assert.match(mainSrc, /data-loop-handle="right"/);
  assert.match(mainSrc, /id="loop-clear-btn"/);
  assert.match(mainSrc, /id="piano-loop-bar"/);
  assert.match(mainSrc, /if\(audio\.loop\)\{clearLoopRange\(\{turnOffLoop:true/);
  assert.match(mainSrc, /function pianoRulerPointerDown\(/);
});

test('Popovers, recording, row selection, controller lanes, mute sync, and sampler trim all support clean cancellation', async () => {
  const mainSrc = await fs.readFile(path.join(APP_ROOT, 'src', 'main.mjs'), 'utf8');
  const samplerSrc = await fs.readFile(path.join(APP_ROOT, 'src', 'sampler-studio.mjs'), 'utf8');

  // All popovers close on outside click & Escape & sibling mutual exclusion
  assert.match(mainSrc, /function closeAllPopovers\(/);
  assert.match(mainSrc, /state\.harmonyOpen&&!event\.target\.closest\('\.harmony-menu'\)/);
  assert.match(mainSrc, /state\.toolsOpen&&!event\.target\.closest\('\.tools-panel'\)/);
  assert.match(mainSrc, /state\.dancerPickerOpen&&!event\.target\.closest\('\.companion-picker'\)/);
  assert.match(mainSrc, /if\(closeAllPopovers\(\)\)\{event\.preventDefault\(\);return;\}/);

  // Recording cancel button + top #record button stops audio recording / count-in + Escape cancels recording
  assert.match(mainSrc, /id="cancel-recording"/);
  assert.match(mainSrc, /function cancelRecording\(\)/);
  assert.match(mainSrc, /if\(state\.recordingAudio\|\|state\.recCountInText\)\{toggleRecordAudio\(\);return;\}/);
  assert.match(mainSrc, /if\(cancelRecording\(\)\)\{event\.preventDefault\(\);return;\}/);
  assert.match(mainSrc, /id="rec-clear-armed"/);

  // Track row & pitch row selection toggle off on re-click
  assert.match(mainSrc, /已取消全选「\$\{t\.name\}」行/);
  assert.match(mainSrc, /const alreadyRowOnly=!e\.shiftKey&&state\.notes\.size===hits\.length/);

  // Track header mute toggles .is-muted (not .muted) and syncs aria-pressed
  assert.doesNotMatch(mainSrc, /classList\.toggle\('muted',t\.mute\)/);
  assert.match(mainSrc, /classList\.toggle\('is-muted',t\.mute\)/);

  // Controller lane right-click erase + clear button & automation clear button
  assert.match(mainSrc, /function eraseLaneNear\(/);
  assert.match(mainSrc, /id="lane-clear"/);
  assert.match(mainSrc, /id="clear-automation"/);

  // Mixer Pro-Q slot passes track.id string (not track object)
  assert.match(mainSrc, /if\(key==='proq'\)openEqEditor\(track\.id\);/);

  // Sampler studio reset trim + pointercancel cleanup
  assert.match(samplerSrc, /id="smp-reset-trim"/);
  assert.match(samplerSrc, /window\.addEventListener\('pointercancel', onUp\)/);
});
