# Task for worker

[Read from: /var/folders/k0/g_688s_d2dn9sb9jt3x6y2dw0000gn/T/pi-worktree-89da299f-0/context.md, /var/folders/k0/g_688s_d2dn9sb9jt3x6y2dw0000gn/T/pi-worktree-89da299f-0/plan.md]

You are a delegated subagent running from a fork of the parent session. Treat the inherited conversation as reference-only context, not a live thread to continue. Do not continue or answer prior messages as if they are waiting for a reply. Your sole job is to execute the task below and return a focused result for that task using your tools.

Task:
You are cartridge-agent on a TypeScript NES emulator. FIRST read AGENTS.md in the repo root — it defines your file ownership and the Cartridge contract. Then read src/game/cartridge.ts, src/interfaces/cartridge.ts, and test/smoke.ts.

Mission: turn the ROM loader into a real multi-mapper cartridge layer so many different games play.
1. Run `npm install` first.
2. createCartridge(romBytes: Uint8Array): full iNES + NES 2.0 parsing — magic, PRG/CHR bank counts, flags6/flags7 mapper nibbles plus NES 2.0 mapper high bits (byte 8) when the NES 2.0 indicator (flags7 & 0x0C) == 0x08, submapper, trainer skip, four-screen vs horizontal/vertical from flags6, battery flag (track it; PRG-RAM persistence itself is out of scope), PRG-RAM presence. CHR size 0 => 8KB CHR-RAM (writable via ppuWrite).
3. Mappers, each in src/game/mappers/ with a clean common base where sensible:
   - 0 NROM (move/keep existing behavior; PRG-RAM at 0x6000-0x7FFF when present).
   - 1 MMC1: 5-bit serial shift register (write bit0, reset on bit7), control (mirroring modes incl. single-screen, PRG/CHR modes), CHR bank 0/1 (4KB granularity), PRG bank (16KB granularity, fix first/last modes). Consecutive-cycle write ignore is optional — note if skipped.
   - 2 UxROM: 16KB switchable bank at 0x8000, fixed last bank at 0xC000, bus conflicts tolerated.
   - 3 CNROM: 8KB CHR bank select.
   - 4 MMC3 (TxROM): bank select $8000 + bank data $8001 (R0-R7, 2×2KB CHR banks, 2×8KB + mode-dependent PRG banks), PRG modes, CHR A12 inversion mode, mirroring register $A000, PRG-RAM protect $A001, IRQ latch/reload/reload-enable/enable registers $C000-$E001. IRQ counter clocked via notifyScanline() (called by the PPU once per rendered scanline at the A12-rise point); irqPending() returns the asserted IRQ line — nes.ts already polls it each instruction and calls cpu.triggerIRQ().
4. Keep the Cartridge contract EXACTLY (src/interfaces/cartridge.ts — do not edit). getMirroring() must reflect runtime changes (MMC1/MMC3).
5. Verify: `npm run build` passes; `npm run test:smoke` (smb.nes = mapper 0) passes unchanged; `npm run test:nestest` unaffected (baseline: 4370 lines). Add test/mappers.ts (new file; runnable via `node test/run.js mappers`) that builds synthetic ROM images per mapper and asserts bank switching: e.g. fill PRG banks with bank-number signatures, switch banks via register writes, read expected signature bytes; MMC1 serial writes; MMC3 IRQ counter decrementing per notifyScanline and irqPending assertion at 0.
6. Commit on your branch. Final report: test outputs, mappers implemented + caveats, cross-component needs. Do NOT touch other agents' files (cpu-2a03/, ppu, apu, input, nes.ts, emulator.ts, index.ts, AGENTS.md, package.json, existing test files) or the ROM binaries in src/game/. Do not leave the project directory.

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