All green. Final report:

## audio-fixer report

**Root causes found:**

1. **Silence — `createScriptProcessor(2048, 0, 1)`**: Safari never fires `onaudioprocess` for 0-input-channel ScriptProcessorNodes → total silence. Additionally, the `AudioContext` was created pre-gesture (auto-start at page load) with its `resume()` promise swallowed and never retried, and `loadNewRom()` discarded the running context entirely (`audio = null`), leaking the old audio node and orphaning the new APU.

2. **Sample-rate "bug" — not actually in the APU**: precise measurement shows `samples/frame = 733.8` during SMB gameplay → **implied 44099 Hz (0.01% off 44100)** — correct. The ~845/frame figure from the brief didn't reproduce (likely measured pre-integration). What *is* real: `nes.step()` forwards only instruction cycles to `apu.step()`/`ppu.step()` — the 513-cycle OAM-DMA stall and 7-cycle NMI/IRQ overhead never reach the APU/PPU (measured 96.1% sample efficiency). That file is integrator-owned → **recommendation for parent**: forward stall/interrupt cycles in `src/nes.ts`.

**Fixes:**
- `src/audio/audio-player.ts` rewritten: 1-input-channel ScriptProcessor (Safari-safe), gesture-retry resume (click/keydown listeners), `webkitAudioContext` fallback, overrun drops oldest backlog (max 4096 samples ≈ 93 ms latency bound), underrun holds last sample (no crackle), `setSource()` follows new APU instances, headless-safe.
- `src/index.ts` (audio portions only): `stop()` suspends audio; `loadNewRom()` uses `setSource()` instead of discarding the context.
- Tests: exact-rate regression (44100 ±1%), drain-phase preservation, headless import check, and new `test/apu-smb.ts` end-to-end (gameplay music: RMS 0.346, rate within 1%). Parent: consider wiring `apu-smb` into `npm test` (package.json is yours).