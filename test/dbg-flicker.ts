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
const ppu = nes.getPpu();

for (let i = 0; i < 300; i++) emulator.stepFrame();
pad.setButton(Button.Start, true);
for (let i = 0; i < 10; i++) emulator.stepFrame();
pad.setButton(Button.Start, false);
for (let i = 0; i < 400; i++) emulator.stepFrame();
pad.setButton(Button.Right, true);

function grab(): Uint32Array {
    const fb = ppu.getFrameBuffer()!;
    const u32 = new Uint32Array(256 * 240);
    for (let i = 0; i < 256 * 240; i++) u32[i] = (fb[i * 4] << 16) | (fb[i * 4 + 1] << 8) | fb[i * 4 + 2];
    return u32;
}

// During smooth 1px/frame scrolling, frame N's playfield ≈ frame N-1 shifted
// left by the scroll delta (except the newly revealed right edge and sprites).
// A wobbling PPU would show mismatches all over instead of at the seam.
let prev: Uint32Array | null = null;
let prevScroll = 0;
let jumpingFrames = 0;
let scrolledPairs = 0;
for (let f = 0; f < 180; f++) {
    emulator.stepFrame();
    const cur = grab();
    const scroll = nes.read(0x073F);
    if (prev) {
        const dx = (scroll - prevScroll + 256) % 256; // fine scroll delta (wraps at 256)
        if (dx > 0 && dx < 8) {
            scrolledPairs++;
            // sample playfield rows 40-230, cols 0-247
            let mismatch = 0, total = 0;
            for (let y = 40; y < 230; y += 2) {
                for (let x = 0; x < 256 - 8 - dx; x += 2) {
                    total++;
                    if (cur[y * 256 + x] !== prev[y * 256 + x + dx]) mismatch++;
                }
            }
            const ratio = mismatch / total;
            if (ratio > 0.35) jumpingFrames++;
            if (f % 20 === 0 || ratio > 0.35) {
                console.log(`f${ppu.getFrameCount()} dx=${dx} shift-mismatch=${(ratio * 100).toFixed(1)}%`);
            }
        }
    }
    prev = cur;
    prevScroll = scroll;
}
pad.setButton(Button.Right, false);
console.log(`scrolled frame pairs: ${scrolledPairs}, frames with jumpy playfield: ${jumpingFrames}`);
