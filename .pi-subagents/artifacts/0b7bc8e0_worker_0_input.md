# Task for worker

[Read from: /Users/rrutter81/AI/nes-emu/project/context.md, /Users/rrutter81/AI/nes-emu/project/plan.md]

You are a delegated subagent running from a fork of the parent session. Treat the inherited conversation as reference-only context, not a live thread to continue. Do not continue or answer prior messages as if they are waiting for a reply. Your sole job is to execute the task below and return a focused result for that task using your tools.

Task:
You are audio-fixer on a TypeScript NES emulator (repo root = your cwd). Read AGENTS.md first. NEVER run git commands — leave changes in the working tree.

BUG REPORT: Running in the browser (`npm run build && npm start`), there is ABSOLUTELY NO sound — completely quiet, even though headless measurements show the APU produces healthy audio (during SMB gameplay: ~845 samples/frame drained, RMS 0.34, peak 0.65 — note 845/frame at ~60.1fps implies ~50.8kHz, NOT the intended 44100 Hz, so there is ALSO a sample-rate/drift bug).

Your mission: make audio actually audible in the browser and correctly timed. You own: src/hardware/apu-2a03.ts, src/audio/**, test/apu.ts (or new test/apu-*.ts), and the AUDIO portions of src/index.ts (the audio field + start()/loadNewRom() audio handling — keep the rest of index.ts byte-identical).

Investigate and fix:
1. `npm install` if node_modules missing. Baselines: `npm test` all green — do not regress.
2. Sample rate bug: measure precisely — run exactly 29780.667 CPU cycles worth of stepping (one NTSC frame) and count drained samples; it must be ~733.8 at 44100 Hz. Find why it's ~845 (check where sampleAcc is accumulated — perhaps both step() and a channel timer double-count, or step is fed wrong units). Add a regression assertion in test/apu.ts for exact sample count per known CPU cycles.
3. Browser glue (src/audio/audio-player.ts): harden it — (a) only create/resume AudioContext inside a user gesture and handle the resume() promise; (b) ScriptProcessorNode with 0 input channels does not fire onaudioprocess in Safari — use createScriptProcessor(2048, 1, 1) and ignore the input, or switch to AudioWorklet if you prefer (must work when bundled by esbuild as iife — note: AudioWorklet needs a separate module file or a Blob URL; ScriptProcessor is simpler and acceptable); (c) handle queue underrun/overrun gracefully (if queue grows unbounded because emu outpaces audio clock, drop oldest; if empty, output silence or hold last sample); (d) sanity: audio latency should stay < ~100ms.
4. Also check src/index.ts wiring: audio must attach to the CURRENT Apu2A03 instance (after loadNewRom the old APU is discarded — make sure the player follows the new instance), and start() must retry resume on every click.
5. Verify headless: test/apu.ts extended with exact-rate check passes; `npm test` green; a new quick check that drains during smb gameplay shows RMS>0.05 and sample count within 1% of theoretical. Since you cannot click in a browser here, verify the glue by code review + a jsdom-free structural check (e.g., ensure no exceptions when window is undefined — the module must import cleanly in Node).
6. Final report: root causes, fixes, measurements, exact files touched. Do NOT touch files outside your ownership list. Do not leave the project directory.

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