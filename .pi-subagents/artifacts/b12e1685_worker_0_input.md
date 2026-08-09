# Task for worker

[Read from: /var/folders/k0/g_688s_d2dn9sb9jt3x6y2dw0000gn/T/pi-worktree-b12e1685-0/context.md, /var/folders/k0/g_688s_d2dn9sb9jt3x6y2dw0000gn/T/pi-worktree-b12e1685-0/plan.md]

You are a delegated subagent running from a fork of the parent session. Treat the inherited conversation as reference-only context, not a live thread to continue. Do not continue or answer prior messages as if they are waiting for a reply. Your sole job is to execute the task below and return a focused result for that task using your tools.

Task:
You are input-agent on a TypeScript NES emulator. FIRST read AGENTS.md in the repo root — it defines your file ownership and the Controller contract. Then read src/interfaces/controller.ts, src/nes.ts (controller wiring at $4016/$4017), and src/index.ts (your marked section).

Mission: implement NES controller input end-to-end so games are playable.
1. Run `npm install` first.
2. src/hardware/input/standard-controller.ts: StandardController implements Controller — 8-button shift register (Button enum order: A, B, Select, Start, Up, Down, Left, Right), writeStrobe: while strobe bit is 1, continuously reload the shift register from current button state; on 1->0 transition latch once; read() returns LSB then shifts, returning 1 after 8 reads (open bus behavior). API: setButton(button: Button, pressed: boolean). Keep it headless-safe (no DOM).
3. src/hardware/input/keyboard.ts: KeyboardAdapter binding a StandardController to keydown/keyup. Defaults: ArrowUp/Down/Left/Right, KeyZ = B, KeyX = A, Enter = Start, ShiftRight (or ShiftLeft) = Select. Use e.code. preventDefault on handled keys so the page doesn't scroll. Constructor takes (controller, target: Window|HTMLElement). Provide dispose(). (DOM allowed here — this file is only imported by index.ts, never by hardware tests.)
4. Optionally src/hardware/input/gamepad.ts: Gamepad API polling adapter mapping standard-pad buttons/axes to a StandardController, driven by an update() called once per frame. Only if straightforward.
5. Wire into src/index.ts ONLY inside the marked 'input-agent section': in attachInput(), create a StandardController, call this.emulator.getNes().setController(0, controller), attach the keyboard adapter, and if you built gamepad support, hook its update() into the frame loop via a small exported hook. Do not modify anything outside the marked comments in index.ts.
6. Verify: `npm run build` passes; `npm run test:smoke` and `npm run test:nestest` unaffected (baseline: smoke passes at 120 frames; nestest 4370 lines). Add test/input.ts (new file; runnable via `node test/run.js input`) proving: strobe latch semantics, serial shift order A..Right, returns 1 after 8 reads, re-latch behavior when strobe held high, and NullController sanity.
7. Commit on your branch. Final report: test outputs, key mapping, cross-component needs. Do NOT touch other agents' files (cpu-2a03/, ppu, apu, game/, nes.ts, emulator.ts, AGENTS.md, package.json, existing test files) and stay inside the marked section of index.ts. Do not leave the project directory.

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