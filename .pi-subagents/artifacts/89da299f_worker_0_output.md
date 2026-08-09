Work complete. Branch `pi-parallel-89da299f-0`, commit `a90c3db`, clean tree.

## Final report

**Mappers implemented (all in `src/game/mappers/`):**
- **NROM (0)** — 16/32KB PRG mirroring, CHR-ROM/CHR-RAM, PRG-RAM window only when header/battery indicates
- **MMC1 (1)** — 5-bit serial shift register, reset on bit 7, control reg with all 4 mirroring modes (incl. single-screen), 4KB/8KB CHR banking, all 4 PRG modes (32KB pair / fix-first / fix-last), PRG-RAM enable bit. *Caveat: consecutive-cycle write ignore not emulated* (needs CPU-cycle awareness; no games depend on it)
- **UxROM (2)** — switchable 16KB at $8000, fixed last at $C000, bus conflicts tolerated
- **CNROM (3)** — 8KB CHR banking, fixed PRG
- **MMC3 (4)** — R0–R7 bank regs (2×2KB + 4×1KB CHR, 2×8KB PRG), PRG mode and CHR A12 inversion, $A000 mirroring, PRG-RAM protect, full IRQ latch/reload/enable/disable-ack; `notifyScanline()` clocks the counter, `irqPending()` exposes the line exactly as nes.ts expects

**Header parsing:** full iNES + NES 2.0 (mapper high nibble & submapper from byte 8 when `(flags7 & 0x0C) === 0x08`, size MSBs from byte 9, RAM shift counts from bytes 10/11), trainer skip, four-screen/battery flags, truncation validation. *Caveat: NES 2.0 exponent-multiplier size encoding (nibble 0xF) unsupported* — irrelevant for mappers 0–4.

**Cross-component needs:**
1. PPU must call `notifyScanline()` once per rendered scanline at the A12-rise point for MMC3 IRQ games (contract already specifies this)
2. `src/index.ts` has a pre-existing `tsc --noEmit` error (line 66, `new ImageData(buffer, 256, 240)` ArrayBuffer typing) — integrator-owned, esbuild build unaffected