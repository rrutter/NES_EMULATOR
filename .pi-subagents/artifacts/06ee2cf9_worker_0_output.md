All green. Final summary of the investigation:

## ppu-fixer report

**Verdict: the PPU is not the source of the flicker.** Three independent lines of evidence:

1. **Sprite-0 hit stability** (new permanent regression test `test/ppu-split.ts`): during 240 frames of forced scrolling, the sprite-0 hit fires at **scanline 30, dot 91 on every single frame — 0 misses, 0 wobble**. SMB's status-bar split point is rock solid.
2. **Oracle comparison against jsnes** (battle-tested reference emulator, same ROM + inputs): the per-scanline A-B-A-B alternation signature of our output is **numerically identical to jsnes** (y=51:62, y=213:~1000, etc.). What looked like flicker in raw frame analysis is authentic 1px/frame periodic-texture motion. Title screen (deterministic, no input) shows structural parity after palette mapping — residual 9% is jsnes blanking overscan rows.
3. **Scroll shift-consistency**: during active scrolling, each frame equals the previous frame shifted exactly 1px left (0.2–10% mismatch, all at the newly-revealed right edge and moving sprites). **0 jumpy frames in 132 scrolling pairs** — no vertical or horizontal wobble.

The split *write* dots do drift ±20 dots frame-to-frame (d35→d52→d40 at scanline 31) — but that's authentic: the game's `$2002` poll-loop phase varies with vblank workload, the writes land in a blank status-bar row where tearing is invisible, and jsnes (scanline-granular) can't model it anyway.

**Likely actual cause (integrator territory, `src/index.ts`)**: the main loop runs one emulated frame per `requestAnimationFrame`. On a 120Hz ProMotion display (this Mac), rAF fires at 120Hz → game runs ~2× fast with juddery perceived scroll; on 60Hz displays NTSC 60.0988fps vs 60Hz vsync causes periodic micro-stutter most visible during scroll. Recommend frame-pacing emulation to 60.0988fps (or vsync-locked with proper resampling) in `index.ts`.

**Changes kept**: `debugSprite0Hit` read-only instrumentation in `ppu-2c02.ts` (additive, zero cost) + `test/ppu-split.ts` regression test guarding split stability.