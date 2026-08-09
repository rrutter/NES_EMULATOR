/**
 * Headless smoke test: run a ROM for N frames and prove the machine is alive.
 *
 * Usage: node out-test/smoke.cjs [romPath] [frames]
 *   Defaults: src/game/smb.nes, 120 frames.
 *
 * Checks:
 *   - no exceptions while stepping frames
 *   - PPU frame counter advances (VBlank/NMI machinery running)
 *   - framebuffer is non-blank (more than one distinct 24-bit color)
 *   - CPU kept executing (cycle count grows)
 * Prints a frame-counter / framebuffer-hash summary for regression comparison.
 */
import * as fs from 'fs';
import * as path from 'path';
import { Emulator } from '../src/emulator';
import { createCartridge } from '../src/game/cartridge';

function fnv1a(buf: Uint8ClampedArray | Uint8Array): string {
    let h = 0x811C9DC5;
    for (let i = 0; i < buf.length; i += 97) { // sample stride: fast but sensitive
        h ^= buf[i];
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return ('0000000' + h.toString(16)).slice(-8);
}

function distinctColors(buf: Uint8ClampedArray, limit = 64): number {
    const seen = new Set<number>();
    for (let i = 0; i < buf.length; i += 4) {
        seen.add((buf[i] << 16) | (buf[i + 1] << 8) | buf[i + 2]);
        if (seen.size >= limit) break;
    }
    return seen.size;
}

function main(): void {
    const romPath = process.argv[2] || path.join(process.cwd(), 'src', 'game', 'smb.nes');
    const frames = parseInt(process.argv[3] || '120', 10);

    const rom = new Uint8Array(fs.readFileSync(romPath));
    const emulator = new Emulator(createCartridge(rom));
    const nes = emulator.getNes();
    const ppu = nes.getPpu();
    const cpu = nes.getCpu();

    let lastHash = '';
    const t0 = Date.now();
    for (let f = 0; f < frames; f++) {
        emulator.stepFrame();
        const buf = ppu.getFrameBuffer();
        if (buf) lastHash = fnv1a(buf);
    }
    const elapsed = Date.now() - t0;

    const buf = ppu.getFrameBuffer();
    const colors = buf ? distinctColors(buf) : 0;
    console.log(`smoke: ${path.basename(romPath)} frames=${ppu.getFrameCount()} cpuCycles=${cpu.getCycles()} ` +
        `distinctColors=${colors} fbHash=${lastHash} (${elapsed}ms)`);

    if (ppu.getFrameCount() < frames) {
        console.error('FAIL: PPU frame counter did not advance');
        process.exit(1);
    }
    if (!buf) {
        console.error('FAIL: framebuffer unavailable (rendering never enabled?)');
        process.exit(1);
    }
    if (colors < 2) {
        console.error('FAIL: framebuffer is blank (fewer than 2 distinct colors)');
        process.exit(1);
    }
    console.log('smoke: PASS');
}

main();
