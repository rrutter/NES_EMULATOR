# AGENTS.md — NES Emulator Project

This document is the source of truth for all agents working on this repository.
Read it fully before writing any code.

## Project goal

A working, browser-based NES emulator written in TypeScript. It must play real
commercial games — the acceptance ROM is **Super Mario Bros.** (`src/game/smb.nes`,
mapper 0 / NROM, vertical mirroring, NES 2.0 header) — plus `nestest.nes` for CPU
verification. It should grow to support the most common mappers so that several
different games are playable.

## Commands

```bash
npm install            # once
npm run build          # esbuild bundle -> dist/ (must succeed before you finish)
npm start              # serve dist/ and play in a browser
npm test               # nestest CPU golden-log diff + smb.nes headless smoke test
npm run test:nestest   # CPU only: diff against test/fixtures/nestest.log (8991 lines)
npm run test:smoke     # headless: node test/run smoke <rom> [frames]  (default smb.nes, 120 frames)
npm run test:unit      # mappers + input + apu + ppu self-tests
npm run test:play      # headless gameplay: boots smb.nes, presses Start, walks Mario right
```

Tests bundle TypeScript with esbuild and run under plain Node — **never use
browser-only APIs (`window`, `document`, `AudioContext`, `ImageData`) in
`src/hardware/**`, `src/game/**`, or `src/interfaces/**`**. Browser glue belongs
in `src/index.ts` and `src/audio/` only.

## Architecture & timing model (NTSC)

- CPU (2A03, Ricoh 6502 without decimal mode): ~1.789773 MHz.
- PPU (2C02): 3 dots per CPU cycle. 262 scanlines × 341 dots per frame
  (89342 PPU dots ≈ 29780.5 CPU cycles). NMI at start of VBlank (scanline 241).
- APU (2A03): clocked per CPU cycle; frame counter ~240 Hz; produces mono samples.
- Master loop (owned by `src/nes.ts` / `src/emulator.ts`, **not yours to change**):
  `cpu.step()` returns elapsed CPU cycles; then `ppu.step(cpuCycles)` and
  `apu.step(cpuCycles)` are called. OAM DMA ($4014) stalls the CPU 513 cycles.

## Component contracts — DO NOT change these public APIs

Other components and the integration layer are coded against these signatures.
If you believe a contract must change, **do not change it** — describe the need in
your final report instead.

### Cartridge (`src/interfaces/cartridge.ts`)
```ts
type Mirroring = 'horizontal' | 'vertical' | 'four-screen' | 'single-screen-0' | 'single-screen-1';
interface Cartridge {
  cpuRead(address: number): number;              // 0x4020–0xFFFF
  cpuWrite(address: number, value: number): void;
  ppuRead(address: number): number;              // 0x0000–0x1FFF (CHR)
  ppuWrite(address: number, value: number): void;// CHR-RAM when present
  getMirroring(): Mirroring;                     // may change at runtime (MMC1)
  notifyScanline?(): void;                       // MMC3 IRQ counter clock
  irqPending?(): boolean;                        // mapper IRQ line level
}
// Factory: parses iNES / NES 2.0 header, returns the right mapper implementation.
function createCartridge(romBytes: Uint8Array): Cartridge;
```

### CPU (`src/hardware/cpu-2a03/cpu.ts`)
`new Cpu(bus: MemoryBus)`; `step(): number` (cycles used, 0 = unknown opcode);
`triggerNMI()`; `triggerIRQ()`; `stall(cycles: number)`; `getCycles(): number`;
`reset()`. Public registers: `A X Y SP PC SR`.

### PPU (`src/hardware/ppu-2c02.ts`)
`new Ppu2C02(cartridge: Cartridge, onNmi: () => void)`;
`step(cpuCycles: number): void`; `read(reg: number): number`;
`write(reg: number, value: number): void` (reg is 0–7, already mirrored);
`getFrameBuffer(): Uint8ClampedArray | null` (RGBA, 256×240×4, null if rendering off);
`getFrameCount(): number`; `reset()`. Mirroring must be read from
`cartridge.getMirroring()` — never cached. If the cartridge implements
`notifyScanline()`, call it once per rendered scanline at the correct dot.

### APU (`src/hardware/apu-2a03.ts`)
`new Apu2A03(bus: MemoryBus)`; `step(cpuCycles: number): void`;
`read(address: number): number`; `write(address: number, value: number): void`;
`setIrqCallback(cb: (asserted: boolean) => void): void`;
`drainSamples(): Float32Array` (mono, ~44100 Hz, returns and clears pending samples).

### Controller (`src/interfaces/controller.ts`)
`writeStrobe(value: number): void`; `read(): number` (next serial bit, 0 or 1;
a connected pad returns 1 after the 8 standard buttons). `Button` enum: A, B,
Select, Start, Up, Down, Left, Right (shift order A first). `NullController`
(disconnected port, the default) must return **0** — returning 1 makes an
unplugged port 2 look fully pressed and breaks games (SMB compares
`pad1|pad2` to exact values on its title screen).

## Agent roster

Each agent works on a separate git worktree/branch and owns only the files
listed. **Never edit files owned by another agent or by the integrator.**
You may ADD new files inside your own directories and (optionally) one new
self-test file under `test/` named after your component.

| Agent | Owns | Mission |
|---|---|---|
| **cpu-agent** | `src/hardware/cpu-2a03/**`, `src/data/opcodes.json`, `src/interfaces/op-code.ts` | Make the CPU exact. All 151 official opcodes cycle-accurate (incl. page-cross penalties, branch penalties), correct flags, plus the common unofficial opcodes (LAX, SAX, DCP, ISC/ISB, SLO, RLA, SRE, RRA, and the NOP variants) so `npm run test:nestest` matches all 8991 golden lines. NMI/IRQ must remain correct (B flag handling on push: IRQ/BRK push with B set semantics per 6502; NMI pushes with B clear). `triggerNMI`/`triggerIRQ` must not fire mid-instruction incorrectly and must keep cycle counts right. |
| **ppu-agent** | `src/hardware/ppu-2c02.ts` (may split into `src/hardware/ppu-2c02/**`), `src/data/palette.json` | Rewrite the PPU properly. Scanline/dot timing (or better), full loopy register behavior (v, t, x, w with correct increment/copy dots), background rendering with fine/coarse scrolling, 8×8 and 8×16 sprites with correct priority, sprite 0 hit (SMB's status-bar split depends on it), sprite overflow flag, VBlank/NMI timing, $2002 read race behaviors at least at flag-clear granularity, PPUDATA read buffer, palette mirroring, OAM. Remove hacks like `(this.bus as any).cartridge`. Done = `npm run test:smoke` on `smb.nes` runs 120+ frames, NMI-driven game loop advances, framebuffer is non-blank and varied, sprite-0 hit occurs. |
| **apu-agent** | `src/hardware/apu-2a03.ts` (may split into `src/hardware/apu-2a03/**`), `src/audio/**` | Implement the 2A03 APU: pulse 1/2 (duty, envelope, sweep, length, timers), triangle (linear counter), noise (LFSR, mode), DMC (sample playback + IRQ can be basic but must not hang games), frame counter (4/5-step modes, quarter/half-frame clocks, IRQ inhibit), $4015 status read/write semantics. Sample generation into an internal queue exposed via `drainSamples()` at ~44100 Hz using the standard NES mixer tables. Optionally add `src/audio/` WebAudio player for `index.ts`. No browser APIs inside `src/hardware/**`. |
| **cartridge-agent** | `src/game/cartridge.ts`, `src/game/mappers/**` (new) | Implement `createCartridge(bytes)`: full iNES + NES 2.0 header parsing (mapper number incl. high nibble & NES 2.0 bits, submapper, PRG/CHR sizes, trainer, battery, mirroring incl. four-screen). Mappers: 0 NROM, 1 MMC1 (serial port, PRG/CHR banking, mirroring control), 2 UNROM/UxROM, 3 CNROM, 4 MMC3 (banking + scanline IRQ counter via `notifyScanline()`/`irqPending()`). CHR-RAM when the header says 0 CHR banks. Add `test/mappers.ts` exercising bank switching of each mapper with synthetic ROMs. `smb.nes` and `nestest.nes` must keep working. |
| **input-agent** | `src/hardware/input/**` (new), `src/index.ts` **keyboard section only** (marked by comments) | Implement `StandardController` per the Controller contract (strobe + serial shift, returns 1 after 8 reads), a keyboard adapter (arrow keys + Z/X/A/S/Enter/Shift or similar sane defaults), and optional Gamepad API support. Wire port 1 into the emulator in the marked section of `src/index.ts`. Add `test/input.ts` proving strobe/shift order. |

### Integrator (parent session) owns
`src/nes.ts`, `src/emulator.ts`, `src/index.ts` (except the marked keyboard
section), `src/util/**`, `src/interfaces/memory-bus.ts`, `src/interfaces/controller.ts`,
`test/run.js`, `test/nestest.ts`, `test/smoke.ts`, `test/play-smb.ts`,
`build.js`, `package.json`, this file.

## Known issues

- **SMB clouds / coin blocks flicker during scrolling (OPEN, user-visible).**
  Investigation state (2026-08-09):
  - PPU core exonerated by oracle: frame output is numerically identical to
    jsnes given identical inputs; sprite-0 hit is stable at scanline 30/dot 91
    every frame during forced scrolling (see `test/ppu-split.ts`); no jumpy
    frames in 132 scrolling frame-pairs.
  - Frame pacing was fixed (wall-clock 60.0988 fps in `index.ts`) — improved
    smoothness but the user reports the flicker persists, so the root cause is
    still open.
  - Remaining suspects for next pass: (a) the split *write* dots drift ±20 dots
    frame-to-frame (jsnes is scanline-granular and cannot model this, so the
    oracle parity argument has a hole here — our dot-accurate timing may expose
    a real mid-frame-write race that jsnes hides); (b) the browser presentation
    path (`putImageData` vs rAF cadence, canvas scaling); (c) a subtle PPU
    pipeline-depth detail in sprite-0 hit x-position as fine-x changes.
  - Diagnostics available: `node test/run.js ppu-split`, `test/ref/` jsnes
    oracle scripts.

## Rules

1. **Read this file first.** Then read the files you own and the contracts you touch.
2. Stay inside your owned files. Cross-component needs go in your final report.
3. `npm run build` must succeed and `npm test` must not regress when you finish.
   Report the exact test output (first mismatch line for nestest, frame/hash
   summary for smoke).
4. TypeScript strict mode. No `any` casts to reach into other components —
   that pattern (`(this.bus as any).cartridge`) is exactly what we are removing.
5. Keep the `Logger` utility pattern already in use; default log level must
   remain quiet (0–1) so tests stay fast.
6. Reference: <https://www.nesdev.org/wiki/> (CPU, PPU, APU, mappers, and the
   nestest ROM). The golden CPU log is `test/fixtures/nestest.log`.
7. Don't commit `node_modules`, `dist`, or `out-test`. Commit your source
   changes on your branch with clear messages.
8. Do not modify, move, or delete the ROM files in `src/game/`.
9. Do not leave the project directory for any reason without explicit consent
   from the user.
10. NEVER run `git stash` / `git stash pop` — the stash stack is repo-global
    and races with other agents' worktrees. Commit WIP on your branch instead.
11. Logging: `logger.log(level, () => \`...\`)` — always pass a lazy lambda so
    disabled log levels cost nothing (eager template strings made frames ~4×
    slower).
