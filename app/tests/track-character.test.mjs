import test from 'node:test';
import assert from 'node:assert/strict';
import {
  trackFamily,
  characterPixelMotif,
  characterEnergyMarkup,
  trackSlotArtMarkup,
  drumRowInfo,
  drumPieceIcon,
  familyRollMeta
} from '../src/track-character.mjs';
import {
  PEDAL_THEMES,
  trackInstrumentArtId,
  trackSlotInstrumentSvg,
  pixelPatchCableSvg,
  stompFootswitchSvg
} from '../src/pixel-art.mjs';
import { pedalboardMarkup } from '../src/pedalboard.mjs';

test('trackFamily classifies all MIDI & audio track types accurately including winds', () => {
  assert.equal(trackFamily({ instrument: 'keys' }), 'piano');
  assert.equal(trackFamily({ instrument: 'bass' }), 'bass');
  assert.equal(trackFamily({ instrument: 'drums' }), 'drums');
  assert.equal(trackFamily({ instrument: 'keys', synth: { name: 'Lead' } }), 'synth');
  assert.equal(trackFamily({ kind: 'vocal' }), 'vocal');
  assert.equal(trackFamily({ kind: 'sampler' }), 'sampler');
  assert.equal(trackFamily({ voice: { instrumentId: 'clean-guitar' } }), 'guitar');
  assert.equal(trackFamily({ voice: { instrumentId: 'violin' } }), 'strings');
  assert.equal(trackFamily({ voice: { instrumentId: 'trumpet' } }), 'wind');
  assert.equal(trackFamily({ voice: { instrumentId: 'alto-sax' } }), 'wind');
  assert.equal(trackFamily({ voice: { instrumentId: 'flute' } }), 'wind');
});

test('characterPixelMotif returns crisp pixel SVG for every family', () => {
  for (const fam of ['piano', 'bass', 'guitar', 'synth', 'drums', 'strings', 'wind', 'vocal', 'sampler', 'audio']) {
    const svg = characterPixelMotif(fam);
    assert.ok(svg.includes('shape-rendering="crispEdges"'), `${fam} motif should use crispEdges`);
    assert.ok(familyRollMeta(fam).label.length > 0);
  }
});

test('characterEnergyMarkup reflects real track.gain, zeroes when muted, and includes live meter slot', () => {
  const normal = characterEnergyMarkup({ id: 't1', gain: 0.75, mute: false });
  assert.ok(normal.includes('width:75%'));
  assert.ok(normal.includes('data-track-meter="t1"'));
  const muted = characterEnergyMarkup({ id: 't1', gain: 0.75, mute: true });
  assert.ok(muted.includes('width:0%'));
});

test('trackSlotArtMarkup renders integrated pixel-art instrument inside track slot for each MIDI instrument', () => {
  const cases = [
    [{ voice: { instrumentId: 'grand-piano' }, gain: 0.8 }, 'grand-piano'],
    [{ voice: { instrumentId: 'electric-piano' }, gain: 0.8 }, 'electric-piano'],
    [{ voice: { instrumentId: 'fingered-bass' }, gain: 0.75 }, 'bass'],
    [{ voice: { instrumentId: 'standard-kit' }, instrument: 'drums', gain: 0.9 }, 'drums'],
    [{ voice: { instrumentId: 'violin' }, gain: 0.7 }, 'violin'],
    [{ voice: { instrumentId: 'nylon-guitar' }, gain: 0.7 }, 'acoustic-guitar'],
    [{ voice: { instrumentId: 'distortion-guitar' }, gain: 0.7 }, 'electric-guitar'],
    [{ voice: { instrumentId: 'trumpet' }, gain: 0.7 }, 'trumpet'],
    [{ voice: { instrumentId: 'alto-sax' }, gain: 0.7 }, 'sax'],
    [{ voice: { instrumentId: 'flute' }, gain: 0.7 }, 'flute'],
    [{ kind: 'vocal', gain: 0.8 }, 'vocal'],
    [{ kind: 'sampler', gain: 0.8 }, 'sampler'],
    [{ kind: 'audio', gain: 0.8 }, 'audio']
  ];
  for (const [track, expectedArt] of cases) {
    assert.equal(trackInstrumentArtId(track, trackFamily(track)), expectedArt);
    const html = trackSlotArtMarkup(track, '测试乐器');
    assert.ok(html.includes('track-slot-stage'));
    assert.ok(html.includes(`data-art="${expectedArt}"`));
    assert.ok(html.includes('shape-rendering="crispEdges"'));
    assert.ok(!html.includes('inspector-scene-card'));
    assert.ok(trackSlotInstrumentSvg(track, trackFamily(track)).includes('track-slot-art-svg'));
  }
});

test('pedalboardMarkup renders BOSS-inspired Harmonia pixel stompboxes, patch cables, and IN/OUT terminals', () => {
  const html = pedalboardMarkup({ id: 't1', name: '电吉他', instrument: 'guitar', mix: { compRatio: 3, send: 0.2 } }, (k) => `<svg data-i="${k}"></svg>`, { model: 'plate', size: 'medium' });
  assert.ok(html.includes('pedal-jack-terminal in'));
  assert.ok(html.includes('pedal-jack-terminal out'));
  assert.ok(html.includes('stomp-cable-svg'));
  assert.ok(html.includes('stomp-treadle-svg'));
  for (const id of Object.keys(PEDAL_THEMES)) {
    assert.ok(html.includes(`data-pedal="${id}"`), `missing stompbox ${id}`);
  }
  assert.ok(pixelPatchCableSvg(true).includes('crispEdges'));
  assert.ok(stompFootswitchSvg('amp', true).includes('crispEdges'));
});

test('drumRowInfo maps standard GM percussion pitches with icons and preserves MIDI numbers', () => {
  const kick = drumRowInfo(36);
  assert.equal(kick.piece, 'kick');
  assert.equal(kick.short, '底鼓');
  assert.equal(kick.known, true);

  const snare = drumRowInfo(38);
  assert.equal(snare.piece, 'snare');
  assert.equal(snare.short, '军鼓');

  const closedHat = drumRowInfo(42);
  assert.equal(closedHat.piece, 'hat');
  assert.equal(closedHat.short, '闭镲');

  const crash = drumRowInfo(49);
  assert.equal(crash.piece, 'crash');

  const unknown = drumRowInfo(100);
  assert.equal(unknown.known, false);
  assert.equal(unknown.pitch, 100);
  assert.ok(drumPieceIcon('kick').includes('<svg'));
  assert.ok(drumPieceIcon('snare').includes('<svg'));
});
