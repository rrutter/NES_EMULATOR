# Task for worker

[Read from: /var/folders/k0/g_688s_d2dn9sb9jt3x6y2dw0000gn/T/pi-worktree-fce0a8c6-0/context.md, /var/folders/k0/g_688s_d2dn9sb9jt3x6y2dw0000gn/T/pi-worktree-fce0a8c6-0/plan.md]

You are a delegated subagent running from a fork of the parent session. Treat the inherited conversation as reference-only context, not a live thread to continue. Do not continue or answer prior messages as if they are waiting for a reply. Your sole job is to execute the task below and return a focused result for that task using your tools.

Task:
You are ppu-agent on a TypeScript NES emulator. FIRST read AGENTS.md in the repo root — it defines your file ownership and the PPU contract. Then read src/hardware/ppu-2c02.ts, src/nes.ts and src/emulator.ts (to understand how you're driven), src/interfaces/cartridge.ts, and test/smoke.ts.

Mission: rewrite the PPU (2C02) so Super Mario Bros. actually plays. The current implementation is frame-at-once with a hacky latched-scroll model — replace internals with proper timing.
1. Run `npm install` first.
2. Implement scanline/dot-accurate-enough timing driven by step(cpuCycles): 262 scanlines × 341 dots, 3 dots per CPU cycle. Full loopy register model: v, t, fine x, write toggle w; $2000/$2005/$2006 writes update t correctly; coarse X increment and Y increment at the right dots; copy horizontal t bits at dot 257 and vertical t bits during dots 280–304 of the pre-render line when rendering enabled.
3. VBlank: set at scanline 241 dot 1, cleared at pre-render line (261) dot 1 along with sprite-0-hit and overflow flags; NMI fired via the onNmi callback when $2000 bit 7 is set, and suppressed correctly if VBlank flag cleared by $2002 read race (flag-clear granularity is acceptable). $2002 read clears w. PPUDATA read buffer behavior (buffered reads below $3F00, direct for palette, increment 1/32 by $2000 bit 2 — increment as a side effect of both reads and writes).
4. Background rendering: correct nametable/attribute/pattern fetches using v; scrolling must be pixel-accurate. PPUMASK left-column clipping (bits 1/2) and greyscale/emphasis can be basic but clipping matters for some games.
5. Sprites: 8×8 and 8×16 (from $2000 bit 5, with correct 8×16 pattern-table selection), horizontal/vertical flip, priority (in-front/behind background), 8-sprite-per-scanline limit with overflow flag, OAMADDR writes, and SPRITE 0 HIT — SMB splits its status bar from the scrolling playfield using sprite 0 hit, so this must be correct at scanline granularity at minimum.
6. Nametable mirroring: read cartridge.getMirroring() at access time (MMC1 changes it). If cartridge.notifyScanline exists, call it once per rendered scanline at the MMC3 A12-rise point (dot ~260 of visible scanlines when rendering enabled) — MMC3 IRQs depend on this.
7. Contract (unchanged): constructor(cartridge, onNmi), step(cpuCycles), read(reg 0-7), write(reg 0-7, value), getFrameBuffer(): Uint8ClampedArray|null (RGBA 256×240×4), getFrameCount(), reset(). No browser APIs (no ImageData/document) — getFrameBuffer returns a plain Uint8ClampedArray.
8. Verify: `npm run build`, `npm run test:smoke` (smb.nes, 120 frames) must pass with a non-blank varied framebuffer; also try `node test/run.js smoke src/game/smb.nes 600` — it must not crash or hang, and the guard in emulator.stepFrame must never trip. `npm run test:nestest` must not regress beyond its baseline (4370 lines — CPU is another agent's job).
9. Commit on your branch. Final report: test outputs incl. smoke hashes at 120/600 frames, what was implemented, known inaccuracies, cross-component needs. Do NOT touch other agents' files (cpu-2a03/, apu, game/, input, nes.ts, emulator.ts, index.ts, AGENTS.md, package.json, test harness files; you may add test/ppu.ts if you want your own checks). Do not leave the project directory.

## Acceptance Contract
Acceptance level: checked
Completion is not accepted from prose alone. End with a structured acceptance report.

Criteria:
- criterion-1: Implement the requested change without widening scope

Required evidence: changed-files, tests-added, commands-run, residual-risks, no-staged-files

Finish with a fenced JSON block tagged `acceptance-report` in this shape:
Use empty arrays when no items apply; array fields contain strings unless object entries are shown.
`criteriaSatisfied[].status` must be exactly one of: satisfied, not-satisfied, not-applicable.
`commandsRun[].result` must be exactly one of: passed, failed, not-run.
`manualNotes` and `notes` are optional strings; an empty string means no note and does not satisfy `manual-notes` evidence.
```acceptance-report
{
  "criteriaSatisfied": [
    {
      "id": "criterion-1",
      "status": "satisfied",
      "evidence": "specific proof"
    }
  ],
  "changedFiles": [
    "src/file.ts"
  ],
  "testsAddedOrUpdated": [
    "test/file.test.ts"
  ],
  "commandsRun": [
    {
      "command": "command",
      "result": "passed",
      "summary": "short result"
    }
  ],
  "validationOutput": [
    "validation output or concise summary"
  ],
  "residualRisks": [
    "none"
  ],
  "noStagedFiles": true,
  "diffSummary": "short description of the diff",
  "reviewFindings": [
    "blocker: file.ts:12 - issue found, or no blockers"
  ],
  "manualNotes": "anything else the parent should know"
}
```