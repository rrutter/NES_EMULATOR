## ppu-agent final report

**Branch:** `pi-parallel-fce0a8c6-0` — commit `ac3788c` (clean working tree)

### What was implemented
Full rewrite of `src/hardware/ppu-2c02.ts` (frame-at-once hack → dot/scanline-timed 2C02):

- **Timing:** 262 scanlines × 341 dots, 3 dots/CPU cycle driven by `step(cpuCycles)`; odd-frame skip on pre-render line when rendering enabled.
- **Loopy registers:** full v/t/fine-x/w model; coarse-X increment in fetch pipeline, Y increment at dot 256, horizontal copy at 257, vertical copy dots 280–304 of pre-render line; `$2000/$2005/$2006` writes update t correctly; `$2002` read clears w.
- **VBlank/NMI:** VBlank set at 241:1, cleared at pre-render dot 1 (with sprite-0/overflow flags); NMI edge-triggered on `vblank && ctrl.7`, including immediate fire when NMI enabled during VBlank; `$2002` read clears the flag (flag-clear granularity race behavior).
- **Background:** shifter-based pipeline (NT/AT/pattern fetches), pixel-accurate scrolling, left-column clipping, greyscale mask, backdrop + "v-points-at-palette" behavior when rendering off.
- **Sprites:** 8×8 and 8×16 (correct pattern-table select), H/V flip, front/behind priority, 8-per-scanline limit + overflow flag, OAMADDR/OAMDATA, and **sprite-0 hit at per-pixel granularity** with x<255 and left-clip suppression — SMB's status-bar split works.
- **Memory:** PPUDATA read buffer (buffered below $3F00, direct palette with nametable "underneath" loaded into buffer), +1/+32 increment on read *and* write, palette mirrors ($3F10/14/18/1C), nametable mirroring read live from `cartridge.getMirroring()` (horizontal/vertical/four-screen/single-screen), `notifyScanline()` clocked at dot 260 of rendered lines for MMC3.
- **Perf:** sprite pixels precomputed per scanline into flat arrays (no per-pixel allocation).
- Contract signatures unchanged; no browser APIs; `(this.bus as any).cartridge` hack removed.

### Verification
- `npm run build` — **passed**
- `npm run test:smoke` (smb.nes, 120f) — **PASS**: `distinctColors=11 fbHash=91c9141a`
- `node test/run.js smoke src/game/smb.nes 600` — **PASS**: 600 frames, no crash/hang/guard trip, hash `57f9a996` ≠ 120f hash (game advancing to attract mode)
- `node test/run.js ppu` — **all 10 checks passed** (register semantics + VBlank/sprite-0-hit observed in situ)
- `npm run test:nestest` — unchanged from baseline: mismatch at line 4371 (4370 matched; CPU is cpu-agent's job, not regressed)
- **Visual proof:** dumped frame 120 to PNG — pixel-perfect SMB title screen (status bar, logo, menu, scenery).

### Known inaccuracies
- Sprite overflow flag is the non-buggy approximation (hardware has the diagonal-evaluation bug).
- MMC3 scanline clock is the dot-260 A12 approximation; real A12 rises depend on pattern-table selection.
- $2002/$2007 open-bus decay modeled as a simple latch; emphasis bits ignored.

### Cross-component needs (for integrator/cpu-agent)
1. **Perf blocker for real-time browser play:** ~85% of frame time is CPU-side eager `padHex`/template-string log building in `cpu.ts`/`helpers.ts` (Logger filters but strings are still constructed). Suggest lazy message lambdas or compile-time gating. Not PPU territory, so left untouched.
2. **Shared-stash race (infrastructure):** `git stash` is repo-global across worktrees — cpu-agent and I collided (I popped their WIP; they popped mine). Fully recovered both (their files rescued to `/tmp/cpu-agent-rescue/` and restored; mine restored). Recommend banning `git stash` in agent rules.