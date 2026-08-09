/**
 * ppu-agent's focused PPU checks (headless).
 *
 * 1. Register semantics: PPUDATA buffered vs palette reads, $2006 write
 *    toggle and its reset by $2002 reads, address increment 1/32.
 * 2. In-situ behavior on smb.nes: VBlank flag and sprite-0 hit must be
 *    observed (SMB splits its status bar with sprite 0).
 *
 * Internal fields are peeked at runtime (test-only; src code stays clean).
 */
import * as fs from 'fs';
import * as path from 'path';
import { Nes } from '../src/nes';
import { Emulator } from '../src/emulator';
import { createCartridge } from '../src/game/cartridge';

let failures = 0;
function check(name: string, cond: boolean, detail = ''): void {
    if (cond) {
        console.log(`  ok: ${name}`);
    } else {
        failures++;
        console.error(`  FAIL: ${name} ${detail}`);
    }
}

interface PpuInternals { v: number; t: number; w: boolean; status: number; }

function registerTests(): void {
    const rom = new Uint8Array(fs.readFileSync(path.join(process.cwd(), 'src', 'game', 'smb.nes')));
    const nes = new Nes(createCartridge(rom));
    const ppu = nes.getPpu();
    const pi = ppu as unknown as PpuInternals;

    // Palette write then direct (unbuffered) read via $2006/$2007.
    ppu.write(6, 0x3F); ppu.write(6, 0x01); ppu.write(7, 0x21);
    ppu.write(6, 0x3F); ppu.write(6, 0x01);
    check('palette read is immediate', ppu.read(7) === 0x21);

    // Nametable write then buffered read: first read returns stale buffer,
    // second returns the written byte.
    ppu.write(6, 0x20); ppu.write(6, 0x05); ppu.write(7, 0x42);
    ppu.write(6, 0x20); ppu.write(6, 0x05);
    ppu.read(7); // stale buffer
    check('nametable read is buffered', ppu.read(7) === 0x42);

    // $2002 read resets the $2005/$2006 write toggle.
    ppu.write(6, 0x28); // first write (high)
    ppu.read(2);        // resets w
    ppu.write(6, 0x24); // must be treated as first write again
    check('$2002 read resets write toggle', ((pi.t >> 8) & 0x3F) === 0x24, `t=0x${pi.t.toString(16)}`);

    // Two $2006 writes load v.
    ppu.read(2); // ensure write toggle is reset
    ppu.write(6, 0x21); ppu.write(6, 0x23);
    check('$2006 x2 loads v', pi.v === 0x2123, `v=0x${pi.v.toString(16)}`);

    // Increment by 32 when $2000 bit 2 set.
    ppu.write(0, 0x04);
    ppu.read(2);
    ppu.write(6, 0x20); ppu.write(6, 0x00);
    ppu.read(7);
    check('PPUDATA +32 increment', pi.v === 0x2020, `v=0x${pi.v.toString(16)}`);
    ppu.write(0, 0x00);

    // Palette mirroring: $3F10 mirrors $3F00.
    ppu.read(2);
    ppu.write(6, 0x3F); ppu.write(6, 0x00); ppu.write(7, 0x0F);
    ppu.read(2);
    ppu.write(6, 0x3F); ppu.write(6, 0x10);
    check('$3F10 mirrors $3F00', ppu.read(7) === 0x0F);
}

function smbBehaviorTests(): void {
    const rom = new Uint8Array(fs.readFileSync(path.join(process.cwd(), 'src', 'game', 'smb.nes')));
    const emulator = new Emulator(createCartridge(rom));
    const ppu = emulator.getNes().getPpu();
    const pi = ppu as unknown as PpuInternals;

    // Sample flags between instructions: the game polls $2002 (which clears
    // VBlank), so sampling only at frame boundaries can miss it.
    let vblankSeen = false;
    let sprite0Seen = false;
    let renderingEnabled = false;
    for (let f = 0; f < 240; f++) {
        const startFrame = ppu.getFrameCount();
        let guard = 0;
        while (ppu.getFrameCount() === startFrame && guard++ < 40000) {
            emulator.getNes().step();
            if (pi.status & 0x80) vblankSeen = true;
            if (pi.status & 0x40) sprite0Seen = true;
        }
        if (ppu.getFrameBuffer()) renderingEnabled = true;
    }
    check('VBlank flag observed across frames', vblankSeen);
    check('sprite 0 hit observed (SMB status-bar split)', sprite0Seen);
    check('rendering enabled by game', renderingEnabled);
    check('frame counter advanced', ppu.getFrameCount() >= 240, `frames=${ppu.getFrameCount()}`);
}

console.log('ppu register tests:');
registerTests();
console.log('ppu smb.nes behavior tests:');
smbBehaviorTests();
if (failures > 0) {
    console.error(`ppu: ${failures} check(s) failed`);
    process.exit(1);
}
console.log('ppu: all checks passed');
