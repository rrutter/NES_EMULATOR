/**
 * End-to-end audio check: boot Super Mario Bros. into gameplay, then verify
 * the APU actually emits music — correct rate (~44100 Hz against wall-clock
 * frames) and non-trivial amplitude.
 *
 * Run: node test/run.js apu-smb
 */
import * as fs from 'fs';
import * as path from 'path';
import { Emulator } from '../src/emulator';
import { createCartridge } from '../src/game/cartridge';
import { StandardController } from '../src/hardware/input/standard-controller';
import { Button } from '../src/interfaces/controller';

const FRAMES = 120;
const NTSC_FPS = 60.0988;

function main(): void {
    const rom = new Uint8Array(fs.readFileSync(path.join(process.cwd(), 'src', 'game', 'smb.nes')));
    const emulator = new Emulator(createCartridge(rom));
    const nes = emulator.getNes();
    const pad = new StandardController();
    nes.setController(0, pad);

    // Title screen, then start the game.
    for (let i = 0; i < 300; i++) emulator.stepFrame();
    pad.setButton(Button.Start, true);
    for (let i = 0; i < 10; i++) emulator.stepFrame();
    pad.setButton(Button.Start, false);
    for (let i = 0; i < 300; i++) emulator.stepFrame();

    const apu = nes.getApu() as unknown as { drainSamples(): Float32Array };
    apu.drainSamples(); // clear anything queued so far

    let total = 0, sumSq = 0, peak = 0;
    for (let i = 0; i < FRAMES; i++) {
        emulator.stepFrame();
        const s = apu.drainSamples();
        total += s.length;
        for (const v of s) {
            sumSq += v * v;
            if (Math.abs(v) > peak) peak = Math.abs(v);
        }
    }

    const perFrame = total / FRAMES;
    const impliedHz = perFrame * NTSC_FPS;
    const rms = Math.sqrt(sumSq / Math.max(1, total));
    console.log(`apu-smb: samples/frame=${perFrame.toFixed(1)} impliedRate=${impliedHz.toFixed(0)}Hz RMS=${rms.toFixed(3)} peak=${peak.toFixed(3)}`);

    const expectedPerFrame = 44100 / NTSC_FPS; // ~733.8
    if (Math.abs(perFrame - expectedPerFrame) / expectedPerFrame > 0.01) {
        console.error(`FAIL: sample rate off by >1% (got ${perFrame.toFixed(1)}/frame, want ~${expectedPerFrame.toFixed(1)})`);
        process.exit(1);
    }
    if (rms < 0.05) {
        console.error(`FAIL: gameplay audio too quiet (RMS ${rms.toFixed(3)} < 0.05) — APU likely silent`);
        process.exit(1);
    }
    console.log('apu-smb: PASS');
}

main();
