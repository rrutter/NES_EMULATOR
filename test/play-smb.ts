/**
 * End-to-end gameplay proof (headless): boot Super Mario Bros., wait for the
 * title screen, press Start on controller 1, and verify the game leaves the
 * title screen and starts rendering gameplay.
 *
 * Signals used:
 *   - SMB RAM $0770 (OperMode): 0 = title screen, 1 = game mode
 *   - framebuffer hash changes meaningfully between title and gameplay
 */
import * as fs from 'fs';
import * as path from 'path';
import { Emulator } from '../src/emulator';
import { createCartridge } from '../src/game/cartridge';
import { StandardController } from '../src/hardware/input/standard-controller';
import { Button } from '../src/interfaces/controller';

function fnv1a(buf: Uint8ClampedArray): string {
    let h = 0x811C9DC5;
    for (let i = 0; i < buf.length; i += 37) {
        h ^= buf[i];
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return ('0000000' + h.toString(16)).slice(-8);
}

function main(): void {
    const rom = new Uint8Array(fs.readFileSync(path.join(process.cwd(), 'src', 'game', 'smb.nes')));
    const emulator = new Emulator(createCartridge(rom));
    const nes = emulator.getNes();
    const pad = new StandardController();
    nes.setController(0, pad);

    // Let the game boot to the title screen.
    for (let i = 0; i < 300; i++) emulator.stepFrame();
    const titleHash = fnv1a(nes.getPpu().getFrameBuffer()!);
    const titleMode = nes.read(0x0770);
    console.log(`title: mode=${titleMode} hash=${titleHash}`);

    // Press Start for ~1/4 second, then release.
    pad.setButton(Button.Start, true);
    for (let i = 0; i < 15; i++) emulator.stepFrame();
    pad.setButton(Button.Start, false);

    // Run into gameplay (level loads, Mario lands).
    for (let i = 0; i < 400; i++) emulator.stepFrame();
    const gameHash = fnv1a(nes.getPpu().getFrameBuffer()!);
    const gameMode = nes.read(0x0770);
    console.log(`after start: mode=${gameMode} hash=${gameHash} frames=${nes.getPpu().getFrameCount()}`);

    if (gameMode !== 1) {
        console.error(`FAIL: game did not enter game mode (OperMode=${gameMode}, want 1)`);
        process.exit(1);
    }
    if (gameHash === titleHash) {
        console.error('FAIL: framebuffer identical to title screen after pressing Start');
        process.exit(1);
    }

    // Hold Right — Mario should move (Player_PageLoc $006D : Player_X_Position $0086).
    const xBefore = nes.read(0x006D) * 256 + nes.read(0x0086);
    pad.setButton(Button.Right, true);
    for (let i = 0; i < 240; i++) emulator.stepFrame();
    const xAfter = nes.read(0x006D) * 256 + nes.read(0x0086);
    pad.setButton(Button.Right, false);
    console.log(`mario moved: x ${xBefore} -> ${xAfter}, scrollX=${nes.read(0x073F)}`);

    if (xAfter <= xBefore) {
        console.error('FAIL: Mario did not move right while Right was held');
        process.exit(1);
    }
    console.log('play-smb: PASS — title screen, start button, gameplay, and movement all work');
}

main();
