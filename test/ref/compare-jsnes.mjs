// Run smb.nes under jsnes (reference) with the same inputs as our harness,
// and produce the same per-scanline A-B-A-B flicker signature.
import fs from 'fs';
import { NES, Controller } from '../../node_modules/jsnes/src/index.js';

const romBytes = fs.readFileSync('src/game/smb.nes');
const romStr = Buffer.from(romBytes).toString('latin1');

let frameBuf = null;
const nes = new NES({ onFrame: (fb) => { frameBuf = fb.slice ? fb.slice() : fb; } });
nes.loadROM(romStr);

for (let i = 0; i < 300; i++) nes.frame();
nes.buttonDown(1, Controller.BUTTON_START);
for (let i = 0; i < 10; i++) nes.frame();
nes.buttonUp(1, Controller.BUTTON_START);
for (let i = 0; i < 400; i++) nes.frame();

nes.buttonDown(1, Controller.BUTTON_RIGHT);

const history = [];
const flicker = new Array(240).fill(0);
for (let f = 0; f < 120; f++) {
    nes.frame();
    const u32 = new Uint32Array(256 * 240);
    for (let i = 0; i < 256 * 240; i++) u32[i] = frameBuf[i] & 0xFFFFFF;
    history.push(u32);
    if (history.length > 4) history.shift();
    if (history.length === 4) {
        const [f0, f1, f2, f3] = history;
        for (let y = 0; y < 240; y++) {
            let c = 0;
            for (let x = 0; x < 256; x++) {
                const i = y * 256 + x;
                if (f0[i] === f2[i] && f1[i] === f3[i] && f0[i] !== f1[i]) c++;
            }
            if (c) flicker[y] += c;
        }
    }
}
console.log('jsnes flicker scanlines (y: count):');
let any = false;
for (let y = 0; y < 240; y++) if (flicker[y] > 0) { console.log(`  y=${y}: ${flicker[y]}`); any = true; }
if (!any) console.log('  (none)');
