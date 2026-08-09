Mission complete. Summary of what was done:

## cpu-agent final report

**Result: `nestest: all 8991 golden-log lines matched`** (baseline was 4370/8991). Branch `pi-parallel-bbd3df7e-0`, commit `23d68d7`.

### Bugs found & fixed
1. **Cycle accounting (the line-4371 drift):** `step()` added +1 on page-cross for *every* opcode — including stores and read-modify-write ops which never take it — and ADC/SBC/DCP/ISC/SLO/RLA/RRA *also* added it inside their executors (double-count). Now a `pageCross` flag in `opcodes.json` marks exactly the read-type opcodes that take the penalty, applied once in `step()`.
2. **7 opcodes mislabeled:** 0x43/47/4F/53/57/5B/5F were labeled `SLO` but are **SRE** (LSR+EOR). Fixed in JSON + added `shiftRightEor()` + executor mapping.
3. **Missing 0xAB** (LAX immediate) added.
4. **ARR** fixed to standard binary behavior (C = bit6, V = bit6⊕bit5).
5. Verified all 256 base cycle counts against the canonical 6502 table programmatically — all others were already correct, including branch +1/+2 handling, JMP-indirect page-boundary bug, and interrupt push semantics (B clear, bit5 set, 7 cycles).

### Cross-component notes for the integrator
- **Worktree collision:** my run shared worktree `bbd3df7e-0` with ppu-agent for a while (their WIP appeared in my tree, a git stash of mine was consumed by their git activity). My commit landed cleanly on `pi-parallel-bbd3df7e-0` anyway. Cartridge-agent's worktree was already reaped (commit `a90c3db` on `pi-parallel-89da299f-0`); ppu-agent is now active in `fce0a8c6-0`, apu-agent in `0821d203-0`. Parent: merge branches, don't trust worktree paths.
- Pre-existing `tsc --noEmit` error in integrator-owned `src/index.ts:66` (`new ImageData(buffer, 256, 240)` — TS 5.5 `ImageDataArray` typing). esbuild build is unaffected.