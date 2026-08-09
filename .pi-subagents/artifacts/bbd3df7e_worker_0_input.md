# Task for worker

[Read from: /var/folders/k0/g_688s_d2dn9sb9jt3x6y2dw0000gn/T/pi-worktree-bbd3df7e-0/context.md, /var/folders/k0/g_688s_d2dn9sb9jt3x6y2dw0000gn/T/pi-worktree-bbd3df7e-0/plan.md]

You are a delegated subagent running from a fork of the parent session. Treat the inherited conversation as reference-only context, not a live thread to continue. Do not continue or answer prior messages as if they are waiting for a reply. Your sole job is to execute the task below and return a focused result for that task using your tools.

Task:
You are cpu-agent on a TypeScript NES emulator. FIRST read AGENTS.md in the repo root — it defines your file ownership and the CPU contract. Then read your owned files: src/hardware/cpu-2a03/**, src/data/opcodes.json, src/interfaces/op-code.ts, and the harness test/nestest.ts + test/fixtures/nestest.log.

Mission: make the CPU (2A03 / 6502 without decimal mode) exact.
1. Run `npm install`, then `npm run test:nestest` to see the baseline (currently matches 4370/8991 golden lines; first failure is a 1-cycle drift at golden line 4371, a BEQ — likely branch/page-cross cycle accounting).
2. Fix cycle accuracy: page-cross penalties only on the addressing modes/instructions that take them, +1 on taken branches, +2 on taken branch to a new page. Fix any flag bugs (ADC/SBC overflow, carry; CMP family; shifts/rotates through carry; BIT flags; stack push/pull semantics of SR: B and bit5 handling for BRK/PHP vs IRQ/NMI pushes; PLP/RTI restoring correctly with bit5 always set and B cleared in the register).
3. Implement the unofficial opcodes the golden log tests (NOP variants incl. immediate/multi-byte NOPs with correct cycles, LAX, SAX, DCP, ISC/ISB, SLO, RLA, SRE, RRA) so the FULL 8991-line nestest golden log matches, including CYC column. Note nestest also exercises things like JMP indirect page-boundary bug — implement the 6502 hardware bug.
4. Keep the public contract exactly: step():number, triggerNMI(), triggerIRQ(), stall(n), getCycles(), reset(), public A X Y SP PC SR. Interrupt handling: NMI/IRQ push PC and SR with B clear, set I, 7 cycles. NMI must not fire mid-instruction (it's invoked between instructions by the PPU callback — that is fine).
5. Verify: `npm run test:nestest` must print "all 8991 golden-log lines matched". Also `npm run build` and `npm run test:smoke` must pass and not regress (smoke currently: frames=120 distinctColors=9).
6. Commit on your branch. Final report: test outputs, what was fixed, any cross-component needs. Do NOT touch files owned by other agents (nes.ts, emulator.ts, index.ts, ppu, apu, game/, input, test/nestest.ts, test/smoke.ts, AGENTS.md, package.json). Do not leave the project directory.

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