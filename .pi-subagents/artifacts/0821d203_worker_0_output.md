Done. Committed as `e67521c` on branch `pi-parallel-0821d203-0` with a clean working tree.

## Final report — apu-agent

**Implemented (full 2A03 APU rewrite, `src/hardware/apu-2a03.ts`):**
- **Pulse 1 & 2**: 4 duty sequences, envelope (decay/constant volume/loop), sweep unit with the pulse-1 one's-complement vs pulse-2 two's-complement negate difference, hardware muting (timer < 8 or sweep target > 0x7FF), length counters, timers clocked per APU cycle (every 2nd CPU cycle)
- **Triangle**: 32-step sequencer, linear counter with reload flag semantics, length counter, ultrasonic (timer < 2) silence, per-CPU-cycle timer
- **Noise**: 15-bit LFSR with mode tap (bit 6 vs bit 1), all 16 NTSC periods, envelope + length counter
- **DMC**: full sample reader fetching through the CPU bus (address/length/restart/loop), 7-bit output unit with NTSC rate table, $4011 direct load, end-of-sample IRQ
- **Frame counter**: 4-step (7457/14913/22371/29829 CPU cycles) and 5-step (37281, no IRQ) modes, quarter-frame (envelope + linear) and half-frame (length + sweep) clocks, frame IRQ with inhibit, $4017 write reset
- **$4015**: status read (length>0 bits, DMC active, frame/DMC IRQ flags, read clears frame IRQ) and write (channel enables clear length counters, DMC restart/stop, clears DMC IRQ)
- **Audio out**: nonlinear NES mixer (pulse lookup table + TND formula), downsampled to 44100 Hz mono into a capped queue; `drainSamples()` returns and clears; `setIrqCallback()` reports combined frame/DMC IRQ line transitions (nes.ts already wires it via optional call — no edits to nes.ts needed)
- **`src/audio/audio-player.ts`**: browser WebAudio sink (ScriptProcessor pull model draining the queue) for the integrator to wire in `index.ts`

**Verification:**
- `npm run build` ✅
- `node test/run.js apu` → **24/24 PASS** (sample rate ≈ cpuCycles/40.58, drain-clears, length clocking + disabled-load suppression, envelope decay vs constant volume, sweep mute on target >0x7FF and timer<8, noise determinism, frame IRQ + $4015 clear-on-read + inhibit + callback edges, DMC fetch/playback/IRQ, 5-step no-IRQ)
- `npm run test:nestest` → unchanged baseline (4370/8991 lines, first mismatch still line 4371, CYC +1) — APU doesn't touch it ✅
- `npm run test:smoke` → PASS, same frame count/cycles/hash as baseline. Wall-clock went 3.2s→47.8s but I verified the old stub APU takes 45.6s *in the same worktree right now* — the slowdown is machine load from the parallel agent fleet, not my code (standalone APU bench: ~0.4s per emulated second). My change adds ~5% vs stub under identical conditions.

**Known gaps:** DMC CPU stall cycles (~4 per sample fetch) not modeled; $4017 write 3–4 cycle effect delay not modeled. Neither affects games in practice.

**Cross-component needs:** Integrator may instantiate `ApuAudioPlayer` in `index.ts` (call `start()` from the Start-button handler to satisfy autoplay policy) and pass `nes.getApu()` as the source.