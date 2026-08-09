/**
 * Diagnostic/regression: SMB sprite-0-hit split stability during scrolling.
 *
 * Boots smb.nes, presses Start, enters gameplay, then holds Right to force
 * continuous horizontal scrolling. Every frame it records where the sprite-0
 * hit fired (scanline, dot). SMB's status-bar split relies on the hit landing
 * at a FIXED position; wobble here means the playfield scroll update lands at
 * a different beam position on some frames => visible flicker of clouds /
 * blocks near the top of the playfield.
 */
import * as fs from 'fs';
import * as path from 'path';
import { Emulator } from '../src/emulator';
import { createCartridge } from '../src/game/cartridge';
import { StandardController } from '../src/hardware/input/standard-controller';
import { Button } from '../src/interfaces/controller';

function main(): void {
    const rom = new Uint8Array(fs.readFileSync(path.join(process.cwd(), 'src', 'game', 'smb.nes')));
    const emulator = new Emulator(createCartridge(rom));
    const nes = emulator.getNes();
    const pad = new StandardController();
    nes.setController(0, pad);
    const ppu = nes.getPpu();

    // Boot to title, press Start, run until well inside gameplay.
    for (let i = 0; i < 300; i++) emulator.stepFrame();
    pad.setButton(Button.Start, true);
    for (let i = 0; i < 10; i++) emulator.stepFrame();
    pad.setButton(Button.Start, false);
    for (let i = 0; i < 400; i++) emulator.stepFrame();

    if (nes.read(0x0770) !== 1) {
        console.error('FAIL: not in game mode');
        process.exit(1);
    }

    // Hold Right: continuous scroll.
    pad.setButton(Button.Right, true);

    interface Rec { frame: number; scanline: number; dot: number; v: number; fineX: number; }
    const hits: Rec[] = [];
    let misses = 0;
    const FRAMES = 240;
    for (let f = 0; f < FRAMES; f++) {
        emulator.stepFrame();
        const h = ppu.debugSprite0Hit;
        if (h.frame !== ppu.getFrameCount() - 1 && h.frame !== ppu.getFrameCount()) {
            misses++;
        } else {
            hits.push({ ...h });
        }
    }
    pad.setButton(Button.Right, false);

    const scanlines = new Set(hits.map(h => h.scanline));
    const dots = new Set(hits.map(h => h.dot));
    console.log(`frames sampled: ${FRAMES}, hit recorded: ${hits.length}, frames with NO hit: ${misses}`);
    console.log(`distinct hit scanlines: [${[...scanlines].sort((a, b) => a - b).join(', ')}]`);
    console.log(`distinct hit dots: [${[...dots].sort((a, b) => a - b).join(', ')}]`);
    console.log('first 12 hits:', hits.slice(0, 12).map(h => `f${h.frame}:sl${h.scanline}.d${h.dot}(v=${h.v.toString(16)},fx=${h.fineX})`).join(' '));

    // Verdict: the split is stable iff every frame has exactly one hit and the
    // hit scanline/dot never move.
    if (misses > 0) {
        console.error(`RESULT: UNSTABLE — sprite-0 hit missed on ${misses}/${FRAMES} scrolling frames`);
        process.exit(1);
    }
    if (scanlines.size !== 1 || dots.size !== 1) {
        console.error('RESULT: UNSTABLE — hit position wobbles');
        process.exit(1);
    }
    console.log('RESULT: STABLE — sprite-0 hit lands identically on every scrolling frame');
}

main();
