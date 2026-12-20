# Third-party components

- Electron 45.5.0 — MIT; desktop runtime. The packaged runtime includes its own Electron and Chromium notices.
- @tonejs/midi 2.0.28 — MIT; MIDI parsing and encoding. https://github.com/Tonejs/Midi
- @electron/packager 20.3.1 — BSD-2-Clause; development/build tool. https://github.com/electron/packager
- esbuild 0.28.2 — MIT; development/build tool. https://github.com/evanw/esbuild

Exact dependency versions and transitive dependencies are recorded in package-lock.json. The original license files remain in the installed dependencies and packaged runtime as applicable.

## Bundled instruments

- `assets/portraits/everface.png` — EverFace 1.0 by Efilheim, 18 generic pixel portraits, CC0 1.0 Universal. Source: https://efilheim.itch.io/everface . The app picks one by voicebank name; it is not an official likeness. License details are in `assets/portraits/LICENSE.md`.

- `assets/soundfonts/museline-core.sf2` — derived subset of **MuseScore_General.sf2** (MIT): FluidR3 by Frank Wen, mono conversion by Michael Cowgill, adaptation by S. Christian Collins. 128 bank-0 GM presets and the standard kit were selected and re-packed by `scripts/build-soundfont.mjs`; attribution is kept in `assets/soundfonts/LICENSE`. The font is distributed with the app.
- Loudness trims for each preset were measured locally with `npm run gain:check`; they are numbers, not third-party assets.

## Sample workstation — candidate evaluation (0.10.0)

The sampler, slicer and drum-pad engine are implemented inside Museline (`src/sampler.mjs`, `electron/sample-library.cjs`) instead of importing a third-party engine. Reasons per candidate, checked 2026-11-29:

| Candidate | License | Decision / reason |
|---|---|---|
| [Signalsmith Stretch](https://github.com/Signalsmith-Audio/signalsmith-stretch) | MIT | Not integrated yet. It is a C++ library that needs an emscripten/WASM build step; this machine has no macOS SDK or emscripten toolchain. Reserved for the future time-stretch/pitch-shift phase. |
| [smplr](https://github.com/danigb/smplr) | **none** | Rejected: a repository without a license grants no reuse rights. |
| [wavesurfer.js](https://github.com/katspaugh/wavesurfer.js) | BSD-3-Clause | Not imported: it is a waveform UI player; the slicing/marker needs are small and already covered by a plain canvas renderer, so adding the library would not pay for itself. |
| [sfizz-webaudio](https://github.com/sfztools/sfizz-webaudio) | MIT | Not integrated: requires building sfizz to WASM (same toolchain problem). SF2 playback already works through the in-house parser. |
| [SampleForge](https://github.com/tpj67/sampleforge) | **none** | Rejected: no license and unverified code quality; only used as an interaction reference. |

Interaction references: Cakewalk Smart Tool documentation, FL-style linked patterns, and conventional linear DAW arrangement. The editor, project model, audio synthesis and visual assets in this app are newly implemented in this workspace.
