import * as fs from 'fs';
import { Emulator } from '../src/emulator';
import { createCartridge } from '../src/game/cartridge';
import { StandardController } from '../src/hardware/input/standard-controller';
import { Button } from '../src/interfaces/controller';

const rom = new Uint8Array(fs.readFileSync(process.cwd() + '/src/game/smb.nes'));
const emulator = new Emulator(createCartridge(rom));
const nes = emulator.getNes();
const pad = new StandardController();
nes.setController(0, pad);

for (let i = 0; i < 300; i++) emulator.stepFrame();
pad.setButton(Button.Start, true);
for (let i = 0; i < 10; i++) emulator.stepFrame();
pad.setButton(Button.Start, false);
for (let i = 0; i < 300; i++) emulator.stepFrame();

const apu = nes.getApu() as unknown as { drainSamples(): Float32Array };
let total = 0, sumSq = 0, peak = 0;
for (let i = 0; i < 120; i++) {
    emulator.stepFrame();
    const s = apu.drainSamples();
    total += s.length;
    for (const v of s) { sumSq += v * v; if (Math.abs(v) > peak) peak = Math.abs(v); }
}
console.log('samples drained per 120 frames:', total, '(~', total / 120, '/frame, expect ~735)');
console.log('RMS:', Math.sqrt(sumSq / Math.max(1, total)), 'peak:', peak);
