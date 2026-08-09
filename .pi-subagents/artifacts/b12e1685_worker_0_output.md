Done. Final report:

## input-agent — final report

**Branch:** `pi-parallel-b12e1685-0` (commit `b068b56`), worktree clean, nothing staged.

### What was built
- **`src/hardware/input/standard-controller.ts`** — `StandardController` implementing the `Controller` contract: 8-bit shift register, continuous reload while strobe is high, single latch on the 1→0 edge, LSB-first serial reads (A, B, Select, Start, Up, Down, Left, Right), shifts in 1s so reads after the 8 buttons return 1. Headless-safe (no DOM).
- **`src/hardware/input/keyboard.ts`** — `KeyboardAdapter` using `e.code`: Arrows = D-pad, `KeyX` = A, `KeyZ` = B, `Enter` = Start, `ShiftLeft/Right` = Select. `preventDefault()` on handled keys, `dispose()`, and `releaseAll()` on window blur so keys never stick.
- **`src/hardware/input/gamepad.ts`** — `GamepadAdapter` (standard-mapping buttons + left-stick with 0.4 dead zone), polled via `update()` once per frame.
- **`src/hardware/input/input-mux.ts`** — `InputMux` merges keyboard + gamepad masks (OR) so the two sources never clobber each other; `StandardController` structurally satisfies the `ButtonSink` interface, so the mux stays optional.
- **`src/index.ts`** — wired **only inside the marked section**: persistent `StandardController` on port 1 via `setController(0, ...)` (re-registered after ROM reloads), keyboard adapter on `window`, gamepad polled on its own `requestAnimationFrame` loop (started inside `attachInput`, since `runFrame` is integrator-owned and has no hook).
- **`test/input.ts`** — 22 assertions: exact shift order per button, open-bus 1s, strobe-high live reload, latch isolation mid-burst, repeated-strobe safety, `NullController` sanity, mux merge/no-clobber/release.

### Test outputs
- `node test/run.js input` → **PASS** (22/22 assertions)
- `npm run build` → **passed**
- `node test/run.js smoke` → **PASS**, identical to baseline (`fbHash=5bc67098`, 120 frames)
- `node test/run.js nestest` → unchanged baseline (mismatch at golden line 4371, 4370 matched)

### Cross-component needs
- None blocking. Optional: if the integrator later wants gamepad polling driven by the emulator frame loop instead of a separate rAF, `runFrame` would need to call a hook — current self-contained rAF polling works fine as-is.
- Note for apu-agent/integrator: games often read `$4016` several times per frame; the contract returns bit 0 only (nes.ts already masks `& 0x01`), so no open-bus bits 5/6 are set. No commercial game requires them, but it's a known simplification.