# Task for worker

[Read from: /var/folders/k0/g_688s_d2dn9sb9jt3x6y2dw0000gn/T/pi-worktree-0821d203-0/context.md, /var/folders/k0/g_688s_d2dn9sb9jt3x6y2dw0000gn/T/pi-worktree-0821d203-0/plan.md]

You are a delegated subagent running from a fork of the parent session. Treat the inherited conversation as reference-only context, not a live thread to continue. Do not continue or answer prior messages as if they are waiting for a reply. Your sole job is to execute the task below and return a focused result for that task using your tools.

Task:
You are apu-agent on a TypeScript NES emulator. FIRST read AGENTS.md in the repo root — it defines your file ownership and the APU contract. Then read src/hardware/apu-2a03.ts and src/nes.ts (how you're driven and wired).

Mission: implement the 2A03 APU properly.
1. Run `npm install` first.
2. Channels: pulse 1 & 2 (4 duty sequences, length counter, envelope with loop/constant, sweep unit with negate behavior — pulse 1 vs pulse 2 negate difference — and timer with muting of periods < 8), triangle (linear counter + length counter + 32-step sequence, ultrasonic silence), noise (15-bit LFSR, mode bit, 16 period table entries, envelope + length), DMC (memory reader via the bus for sample playback at the NTSC rate table, IRQ flag; direct load $4011 7-bit). If full DMC sample fetching is risky, a safe minimal DMC that doesn't hang or spam IRQs is acceptable — note it in your report.
3. Frame counter: 4-step and 5-step modes ($4017), quarter-frame (envelope + triangle linear) and half-frame (length counters + sweep) clocks, frame IRQ with inhibit bit, and $4015 status read (channel length>0 bits, frame/DMC IRQ flags, reading clears frame IRQ) and write (channel enables, clearing length counters).
4. Audio output: clock at CPU rate 1789773 Hz, downsample to ~44100 Hz mono into an internal queue using the standard NES nonlinear mixer (pulse_out / tnd_out lookup tables). Expose drainSamples(): Float32Array (returns and clears). Also setIrqCallback(cb) called whenever the APU IRQ line (frame IRQ or DMC IRQ) changes asserted state — nes.ts already wires this to cpu.triggerIRQ via optional call; implement the method (no need to edit nes.ts).
5. Contract (unchanged): constructor(bus), step(cpuCycles), read(address), write(address, value), setIrqCallback(cb), drainSamples(). NO browser APIs inside src/hardware/**. You MAY add src/audio/** with a WebAudio player class that index.ts can use later (AudioContext/AudioWorklet or ScriptProcessor — your choice; keep it isolated).
6. Verify: `npm run build` passes; `npm run test:nestest` does not regress (baseline 4370 lines matched; APU shouldn't affect it); `npm run test:smoke` passes and does not get dramatically slower. Add test/apu.ts (new file; runnable via `node test/run.js apu`) that exercises: length counter clocking, envelope decay, sweep, noise LFSR determinism, $4015 semantics, and that drainSamples() yields roughly cpuCycles/40.58 samples.
7. Commit on your branch. Final report: test outputs, implemented features, known gaps, cross-component needs. Do NOT touch other agents' files (cpu-2a03/, ppu, game/, input, nes.ts, emulator.ts, index.ts, AGENTS.md, package.json, existing test files). Do not leave the project directory.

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