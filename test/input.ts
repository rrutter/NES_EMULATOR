/**
 * Headless input tests. Run via: node test/run.js input
 *
 * Proves StandardController's shift-register semantics against the contract
 * in src/interfaces/controller.ts:
 *   1. Serial shift order: A, B, Select, Start, Up, Down, Left, Right
 *   2. Reads return 1 after the 8 buttons (open bus)
 *   3. Strobe held high continuously re-latches live button state
 *   4. 1->0 strobe transition latches once; later button changes don't leak in
 *   5. NullController sanity (always reads 0 (disconnected port), strobe ignored)
 */
import { Button, NullController } from '../src/interfaces/controller';
import { StandardController } from '../src/hardware/input/standard-controller';
import { InputMux } from '../src/hardware/input/input-mux';

let failures = 0;

function check(name: string, cond: boolean): void {
    if (cond) {
        console.log(`  ok: ${name}`);
    } else {
        console.error(`  FAIL: ${name}`);
        failures++;
    }
}

function readN(c: StandardController, n: number): number[] {
    const bits: number[] = [];
    for (let i = 0; i < n; i++) bits.push(c.read());
    return bits;
}

/** Latch via strobe 1->0 and read all 8 buttons + a couple of extra bits. */
function readAll(c: StandardController, extra = 2): number[] {
    c.writeStrobe(1);
    c.writeStrobe(0);
    return readN(c, 8 + extra);
}

function main(): void {
    console.log('input: StandardController');

    // 1. Shift order A, B, Select, Start, Up, Down, Left, Right
    const c1 = new StandardController();
    c1.setButton(Button.A, true);
    c1.setButton(Button.Start, true);
    c1.setButton(Button.Right, true);
    const bits = readAll(c1);
    check('shift order A..Right', bits.slice(0, 8).join(',') === '1,0,0,1,0,0,0,1');
    check('returns 1 after 8 reads', bits[8] === 1 && bits[9] === 1);

    // Each individual button lands on its own read index
    for (let b = 0; b < 8; b++) {
        const c = new StandardController();
        c.setButton(b as Button, true);
        const got = readAll(c, 0);
        const want = [0, 0, 0, 0, 0, 0, 0, 0];
        want[b] = 1;
        check(`button ${Button[b]} is read #${b + 1}`, got.join(',') === want.join(','));
    }

    // 2. Strobe held high: continuously reloads live state (reads = button A)
    const c2 = new StandardController();
    c2.setButton(Button.A, false);
    c2.writeStrobe(1);
    check('strobe high: read returns live A (0)', c2.read() === 0);
    c2.setButton(Button.A, true);
    check('strobe high: read returns live A (1)', c2.read() === 1);
    c2.setButton(Button.B, true);
    check('strobe high: still reports A, not B', c2.read() === 1 && c2.read() === 1);

    // 3. Latch on falling edge; mid-sequence changes don't leak into this read burst
    const c3 = new StandardController();
    c3.setButton(Button.A, true);
    c3.setButton(Button.B, false);
    c3.writeStrobe(1);
    c3.writeStrobe(0);
    check('latched A', c3.read() === 1);
    c3.setButton(Button.B, true); // pressed after latch
    check('B change not visible until re-latch', c3.read() === 0);
    const afterRelatch = readAll(c3);
    check('re-latch picks up new B', afterRelatch[0] === 1 && afterRelatch[1] === 1);

    // 4. Strobe written repeatedly high then low still latches correctly
    const c4 = new StandardController();
    c4.setButton(Button.Up, true);
    c4.writeStrobe(1);
    c4.writeStrobe(1);
    c4.writeStrobe(0);
    const upBits = readN(c4, 8);
    check('repeated strobe high harmless', upBits.join(',') === '0,0,0,0,1,0,0,0');

    // 5. NullController sanity
    const nc = new NullController();
    nc.writeStrobe(1);
    nc.writeStrobe(0);
    check('NullController always reads 0 (disconnected port)', nc.read() === 0 && nc.read() === 0);

    // 6. InputMux merges sources without clobbering
    console.log('input: InputMux');
    const pad = new StandardController();
    const mux = new InputMux(pad);
    mux.setButton(Button.A, true);        // "keyboard" A
    mux.setGamepadMask(1 << Button.Left); // "gamepad" Left
    const muxBits = readAll(pad, 0);
    check('mux merges keyboard+gamepad', muxBits.join(',') === '1,0,0,0,0,0,1,0');
    mux.setGamepadMask(0); // gamepad released; keyboard A still held
    const muxBits2 = readAll(pad, 0);
    check('gamepad release does not clobber keyboard', muxBits2[0] === 1 && muxBits2[6] === 0);
    mux.setButton(Button.A, false);
    check('mux release propagates', readAll(pad, 0).every(b => b === 0));

    if (failures > 0) {
        console.error(`input: ${failures} failure(s)`);
        process.exit(1);
    }
    console.log('input: PASS');
}

main();
