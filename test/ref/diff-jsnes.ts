/**
 * Structural parity check vs jsnes on the deterministic title screen:
 * learn the color mapping between the two palettes, then measure how many
 * pixels differ after mapping (should be ~0 if geometry is identical).
 */
import * as fs from 'fs';
import { Emulator } from '../../src/emulator';
import { createCartridge } from '../../src/game/cartridge';

async function main(): Promise<void> {
    const { NES } = await import('../../../node_modules/jsnes/src/index.js') as any;
    const romStr = Buffer.from(fs.readFileSync('src/game/smb.nes')).toString('latin1');
    let refFrame: number[] | null = null;
    const ref = new NES({ onFrame: (fb: number[]) => { refFrame = fb.slice(); } });
    ref.loadROM(romStr);
    for (let i = 0; i < 300; i++) ref.frame();

    const rom = new Uint8Array(fs.readFileSync('src/game/smb.nes'));
    const emulator = new Emulator(createCartridge(rom));
    for (let i = 0; i < 300; i++) emulator.stepFrame();
    const ours = emulator.getNes().getPpu().getFrameBuffer()!;

    // co-occurrence matrix
    const cooccur = new Map<number, Map<number, number>>();
    for (let i = 0; i < 256 * 240; i++) {
        const t = refFrame![i] & 0xFFFFFF;
        const o = ((ours[i * 4] << 16) | (ours[i * 4 + 1] << 8) | ours[i * 4 + 2]) & 0xFFFFFF;
        let m = cooccur.get(t);
        if (!m) { m = new Map(); cooccur.set(t, m); }
        m.set(o, (m.get(o) || 0) + 1);
    }
    const mapping = new Map<number, number>();
    for (const [t, m] of cooccur) {
        let best = -1, bestC = 0;
        for (const [o, c] of m) if (c > bestC) { bestC = c; best = o; }
        mapping.set(t, best);
        const total = [...m.values()].reduce((a, b) => a + b, 0);
        console.log(`jsnes 0x${t.toString(16).padStart(6, '0')} -> ours 0x${best.toString(16).padStart(6, '0')} (${bestC}/${total} = ${(100 * bestC / total).toFixed(1)}% consistent)`);
    }

    let diff = 0;
    const rowDiff = new Array(240).fill(0);
    for (let y = 0; y < 240; y++) {
        for (let x = 0; x < 256; x++) {
            const i = y * 256 + x;
            const t = mapping.get(refFrame![i] & 0xFFFFFF);
            const o = ((ours[i * 4] << 16) | (ours[i * 4 + 1] << 8) | ours[i * 4 + 2]) & 0xFFFFFF;
            if (t !== o) { diff++; rowDiff[y]++; }
        }
    }
    console.log(`\nafter palette mapping: differing pixels = ${diff} / ${256 * 240} (${(100 * diff / 61440).toFixed(2)}%)`);
    if (diff > 0) {
        console.log('worst rows:', rowDiff.map((d, y) => [d, y]).sort((a, b) => b[0] - a[0]).slice(0, 12)
            .map(([d, y]) => `y=${y}:${d}`).join(' '));
    }
}

main();
