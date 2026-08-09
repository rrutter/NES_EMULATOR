# Task for worker

[Read from: /Users/rrutter81/AI/nes-emu/project/context.md, /Users/rrutter81/AI/nes-emu/project/plan.md]

You are a delegated subagent running from a fork of the parent session. Treat the inherited conversation as reference-only context, not a live thread to continue. Do not continue or answer prior messages as if they are waiting for a reply. Your sole job is to execute the task below and return a focused result for that task using your tools.

Task:
You are ppu-fixer on a TypeScript NES emulator (repo root = your cwd). Read AGENTS.md first. NEVER run git commands (no commit, no stash, no status spam) — leave changes in the working tree.

BUG REPORT: In Super Mario Bros. (src/game/smb.nes), clouds and coin blocks FLICKER during horizontal scrolling. Analysis so far: clouds are sprites near the top of the playfield; SMB splits the screen with a sprite-0 hit (status bar above, scrolling playfield below). Both sprites (clouds) and background tiles (coin blocks) near the top flicker during scroll — consistent with the sprite-0-hit split point landing on slightly different dots/scanlines on some frames, so the mid-frame scroll update wobbles.

Your mission: find and fix the root cause in src/hardware/ppu-2c02.ts (you may also touch test/ppu.ts or add test files under test/ named ppu-*).

Investigate concretely:
1. `npm install` if node_modules missing. Baselines: `npm run test:nestest` = 8991 lines matched; `npm test` all green; `node test/run.js play-smb` PASS. Do not regress these.
2. Write a headless diagnostic under test/ (e.g. test/ppu-split.ts): boot smb.nes ~300 frames, press Start (see test/play-smb.ts for the pattern with StandardController), enter gameplay, hold Right to force continuous scrolling, and instrument the PPU to record WHICH scanline+dot sprite-0 hit fires on each frame, and the effective scroll (v register) at the split. Quantify the wobble (it should be rock stable; SMB's timed delay after the hit expects a fixed hit dot).
3. Suspects to check in the PPU: sprite-0 hit x-coordinate/dot timing (must account for fine-x and the actual pixel pipeline position, hit at x<255, suppressed under left-column clipping), whether sprite 0 hit uses the CORRECT background pixel at the same x (pipeline depth), secondary OAM evaluation timing, sprite pattern fetch timing, and whether PPUMASK/$2000 mid-frame writes take effect at the right dot. Also verify sprite-0 hit flag is cleared at pre-render line dot 1 and set only during visible rendering.
4. Compare against nesdev.org/wiki/PPU_scrolling, /PPU_sprite_evaluation, and /PPU_rendering (dot-by-dot). The classic bug: sprite-0 hit detection using pre-pipeline coordinates instead of actual rendered pixel positions, causing hit dot drift as fine-x changes during scrolling.
5. Fix it so the diagnostic shows a stable split point across hundreds of scrolling frames, and confirm visually-ish via framebuffer hashes: during smooth scroll, consecutive frames should differ smoothly (no periodic full-playfield jumps). Add your diagnostic as a permanent regression test.
6. Final report: root cause, fix, diagnostic numbers before/after, test outputs. Only touch: src/hardware/ppu-2c02.ts, src/data/palette.json (if needed), test/ppu*.ts. Do NOT touch any other file. Do not leave the project directory.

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