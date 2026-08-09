/**
 * APU unit tests (headless, black-box: register writes, $4015 reads,
 * drainSamples, IRQ callback). Run via `node test/run.js apu`.
 */
import { Apu2A03 } from '../src/hardware/apu-2a03';
import { MemoryBus } from '../src/interfaces/memory-bus';

let failures = 0;

function check(name: string, condition: boolean, detail = ''): void {
    if (condition) {
        console.log(`  PASS ${name}`);
    } else {
        failures++;
        console.error(`  FAIL ${name} ${detail}`);
    }
}

function silentBus(): MemoryBus {
    return { read: () => 0, write: () => { /* noop */ } };
}

function peak(samples: Float32Array): number {
    let m = 0;
    for (let i = 0; i < samples.length; i++) m = Math.max(m, samples[i]);
    return m;
}

// 1. Sample rate: 100000 CPU cycles -> ~2464 samples at 44100 Hz
{
    const apu = new Apu2A03(silentBus());
    apu.step(100000);
    const samples = apu.drainSamples();
    check('sample rate ~cpuCycles/40.58', samples.length >= 2400 && samples.length <= 2530,
        `got ${samples.length}`);
    check('drainSamples clears the queue', apu.drainSamples().length === 0);
}

// 2. Length counter clocking + $4015 status bits
{
    const apu = new Apu2A03(silentBus());
    apu.write(0x4015, 0x04); // enable triangle
    apu.write(0x4008, 0x00); // control off (no halt)
    apu.write(0x400A, 0x00);
    apu.write(0x400B, 0x18); // length index 3 -> 2 half-frames
    check('$4015 reports triangle length>0', (apu.read(0x4015) & 0x04) !== 0);
    apu.step(30000); // two half-frames pass (14913, 29829)
    check('triangle length counter clocked to 0', (apu.read(0x4015) & 0x04) === 0);

    // Disabled channel cannot load a length counter
    apu.write(0x4015, 0x00);
    apu.write(0x400B, 0x08); // length index 1 -> 254, but channel disabled
    check('length not loaded while channel disabled', (apu.read(0x4015) & 0x04) === 0);
}

// 3. Envelope decay: amplitude falls over quarter-frames, constant volume does not
{
    const apu = new Apu2A03(silentBus());
    apu.write(0x4015, 0x01);
    apu.write(0x4000, 0x00); // decay envelope, divider period 0 (fastest), no loop
    apu.write(0x4002, 200);
    apu.write(0x4003, 0x08); // length 254, restarts envelope (decay=15)
    apu.step(12000);         // past first quarter-frame (7457) + a full waveform period
    const early = peak(apu.drainSamples());
    apu.step(60000);         // ~8 more quarter-frames, decay ~6-7
    apu.drainSamples();      // discard: peak would catch the window's loud start
    apu.step(8000);
    const late = peak(apu.drainSamples());
    check('envelope produces sound', early > 0, `early peak ${early}`);
    check('envelope decays', late < early, `early=${early.toFixed(4)} late=${late.toFixed(4)}`);

    const apu2 = new Apu2A03(silentBus());
    apu2.write(0x4015, 0x01);
    apu2.write(0x4000, 0x1F); // constant volume 15
    apu2.write(0x4002, 200);
    apu2.write(0x4003, 0x08);
    apu2.step(12000);
    const e1 = peak(apu2.drainSamples());
    apu2.step(60000);
    apu2.drainSamples();
    apu2.step(8000);
    const e2 = peak(apu2.drainSamples());
    check('constant volume does not decay', e1 > 0 && Math.abs(e1 - e2) < 1e-6,
        `e1=${e1.toFixed(4)} e2=${e2.toFixed(4)}`);
}

// 4. Sweep: rising pitch eventually mutes (>0x7FF); tiny timers are muted
{
    const apu = new Apu2A03(silentBus());
    apu.write(0x4015, 0x01);
    apu.write(0x4000, 0x1F);  // constant volume 15
    apu.write(0x4001, 0x81);  // sweep enabled, period 0, shift 1, direction up
    apu.write(0x4002, 0x00);
    apu.write(0x4003, 0x09);  // timer 0x100, length 254
    apu.step(120000);         // 8 half-frames: 0x100 * 1.5^8 -> target > 0x7FF -> muted
    apu.drainSamples();       // discard everything before the mute took effect
    apu.step(3000);
    const silent = peak(apu.drainSamples());
    check('sweep mutes channel when target > 0x7FF', silent === 0, `peak ${silent}`);

    const apu2 = new Apu2A03(silentBus());
    apu2.write(0x4015, 0x01);
    apu2.write(0x4000, 0x1F);
    apu2.write(0x4001, 0x00); // sweep disabled; mute still applies for timer < 8
    apu2.write(0x4002, 0x04);
    apu2.write(0x4003, 0x08);
    apu2.step(20000);
    check('timer period < 8 is muted', peak(apu2.drainSamples()) === 0);
}

// 5. Noise LFSR determinism: identical programs -> identical sample streams
{
    const run = (): Float32Array => {
        const apu = new Apu2A03(silentBus());
        apu.write(0x4015, 0x08);
        apu.write(0x400C, 0x1F); // constant volume 15
        apu.write(0x400E, 0x05); // period index 5
        apu.write(0x400F, 0x08); // length 254
        apu.step(50000);
        return apu.drainSamples();
    };
    const a = run();
    const b = run();
    let identical = a.length === b.length;
    for (let i = 0; identical && i < a.length; i++) identical = a[i] === b[i];
    check('noise LFSR is deterministic', identical);
    check('noise produces sound', peak(a) > 0, `peak ${peak(a)}`);
}

// 6. Frame IRQ, $4015 read semantics, IRQ inhibit, IRQ callback
{
    const apu = new Apu2A03(silentBus());
    const events: boolean[] = [];
    apu.setIrqCallback(a => events.push(a));
    apu.step(30000); // 4-step sequence completes at 29829 -> frame IRQ
    check('frame IRQ asserted via callback', events.length === 1 && events[0] === true,
        `events=${events.join(',')}`);
    check('$4015 bit 6 set', (apu.read(0x4015) & 0x40) !== 0);
    check('reading $4015 clears frame IRQ', (apu.read(0x4015) & 0x40) === 0);
    check('IRQ callback deasserted after read', events[events.length - 1] === false);

    const apu2 = new Apu2A03(silentBus());
    const events2: boolean[] = [];
    apu2.setIrqCallback(a => events2.push(a));
    apu2.write(0x4017, 0x40); // inhibit frame IRQ
    apu2.step(30000);
    check('inhibit bit suppresses frame IRQ', events2.length === 0 &&
        (apu2.read(0x4015) & 0x40) === 0);
}

// 7. DMC: sample fetch via bus, playback, end-of-sample IRQ
{
    const bus: MemoryBus = {
        read: (addr: number) => (addr >= 0xC000 && addr < 0xC011) ? 0xFF : 0,
        write: () => { /* noop */ },
    };
    const apu = new Apu2A03(bus);
    const events: boolean[] = [];
    apu.setIrqCallback(a => events.push(a));
    apu.write(0x4012, 0x00); // sample address 0xC000
    apu.write(0x4013, 0x00); // length 17 bytes
    apu.write(0x4010, 0x8F); // IRQ enabled, rate index 15 (54 cycles/bit)
    apu.write(0x4011, 0x00); // start at output level 0
    apu.write(0x4015, 0x10); // enable DMC -> starts playback
    check('$4015 bit 4 set while playing', (apu.read(0x4015) & 0x10) !== 0);
    apu.step(10000); // 17 fetches: 16*8*54 = 6912 cycles to last fetch
    const status = apu.read(0x4015);
    check('DMC finished (bit 4 clear)', (status & 0x10) === 0, `status=${status.toString(16)}`);
    check('DMC IRQ flag set (bit 7)', (status & 0x80) !== 0);
    check('DMC IRQ fired callback', events.includes(true));
    // 0xFF bytes push the output level up: audible in the mix
    const samples = apu.drainSamples();
    check('DMC output is audible', peak(samples) > 0, `peak ${peak(samples)}`);

    // writing $4015 clears the DMC IRQ flag
    apu.write(0x4015, 0x00);
    check('$4015 write clears DMC IRQ', (apu.read(0x4015) & 0x80) === 0);
}

// 8. 5-step mode: no frame IRQ ever, half-frames still clocked
{
    const apu = new Apu2A03(silentBus());
    apu.write(0x4017, 0x80); // 5-step, IRQ not inhibited (but 5-step never IRQs)
    apu.step(80000);         // more than two full 5-step sequences (37281 each)
    check('5-step mode never raises frame IRQ', (apu.read(0x4015) & 0x40) === 0);
}

// 9. Exact sample rate: one full second of CPU cycles -> 44100 samples (±1%)
{
    const apu = new Apu2A03(silentBus());
    const CPU_HZ = 1789773;
    let n = 0;
    // Drain in ~50 ms chunks, as a real audio callback would; the queue cap
    // (16K samples) intentionally discards backlog if never drained.
    for (let i = 0; i < 20; i++) {
        apu.step(Math.floor(CPU_HZ / 20));
        n += apu.drainSamples().length;
    }
    check('exact sample rate: 1s of CPU cycles -> 44100 samples ±1%',
        n >= 44100 * 0.99 && n <= 44100 * 1.01, `got ${n}`);
}

// 10. Sample phase is preserved across drains (no drift when draining mid-stream)
{
    const apu = new Apu2A03(silentBus());
    const CPU_HZ = 1789773;
    let total = 0;
    for (let i = 0; i < 10; i++) {
        apu.step(Math.floor(CPU_HZ / 10));
        total += apu.drainSamples().length; // drain every 100ms
    }
    check('10x 100ms drains sum to 44100 ±1%', total >= 44100 * 0.99 && total <= 44100 * 1.01,
        `got ${total}`);
}

// 11. Browser glue must import and construct cleanly in Node (no window)
async function browserGlueCheck(): Promise<void> {
    const mod = await import('../src/audio/audio-player');
    const player = new mod.ApuAudioPlayer({ drainSamples: () => new Float32Array(4) });
    player.start(); // must no-op headless without throwing
    player.stop();
    player.setSource({ drainSamples: () => new Float32Array(0) });
    check('ApuAudioPlayer imports and runs headless without exceptions', true);
}

browserGlueCheck().then(() => {
    if (failures > 0) {
        console.error(`apu: ${failures} test(s) FAILED`);
        process.exit(1);
    }
    console.log('apu: all tests passed.');
}).catch((err) => {
    console.error('apu: browser-glue check threw', err);
    process.exit(1);
});
