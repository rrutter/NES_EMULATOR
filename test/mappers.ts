/**
 * Mapper unit tests (headless): builds synthetic ROM images whose PRG/CHR
 * banks carry bank-number signatures, then drives mapper registers and
 * asserts which bank shows up where.
 *
 * Run: node test/run.js mappers   (or: npm run test:unit)
 */
import * as fs from 'fs';
import * as path from 'path';
import { createCartridge } from '../src/game/cartridge';
import { Cartridge, Mirroring } from '../src/interfaces/cartridge';
import { Mmc3Cartridge } from '../src/game/mappers/mmc3';

let failures = 0;
function check(name: string, cond: boolean): void {
    if (cond) {
        console.log(`  ok: ${name}`);
    } else {
        console.error(`  FAIL: ${name}`);
        failures++;
    }
}

/** Build an iNES image; every byte of 16KB PRG bank i = i, of 8KB CHR bank j = 0x40 + j. */
function buildRom(mapper: number, prgBanks16k: number, chrBanks8k: number, flags6Extra = 0): Uint8Array {
    const header = new Uint8Array(16);
    header.set([0x4E, 0x45, 0x53, 0x1A, prgBanks16k, chrBanks8k,
        ((mapper & 0x0F) << 4) | flags6Extra, mapper & 0xF0], 0);
    const prg = new Uint8Array(prgBanks16k * 0x4000);
    for (let b = 0; b < prgBanks16k; b++) prg.fill(b, b * 0x4000, (b + 1) * 0x4000);
    const chr = new Uint8Array(chrBanks8k * 0x2000);
    for (let b = 0; b < chrBanks8k; b++) chr.fill(0x40 + b, b * 0x2000, (b + 1) * 0x2000);
    const rom = new Uint8Array(16 + prg.length + chr.length);
    rom.set(header, 0); rom.set(prg, 16); rom.set(chr, 16 + prg.length);
    return rom;
}

/** MMC1 serial register write: 5 bits, LSB first. */
function mmc1Write(cart: Cartridge, address: number, value: number): void {
    for (let i = 0; i < 5; i++) {
        cart.cpuWrite(address, (value >> i) & 1);
    }
}

function testNrom(): void {
    console.log('NROM (mapper 0)');
    const c32 = createCartridge(buildRom(0, 2, 1));
    check('32KB: 0x8000 reads bank 0', c32.cpuRead(0x8000) === 0);
    check('32KB: 0xC000 reads bank 1', c32.cpuRead(0xC000) === 1);
    check('CHR reads bank 0', c32.ppuRead(0x0123) === 0x40);
    check('CHR ROM ignores writes', (c32.ppuWrite(0x0123, 0xFF), c32.ppuRead(0x0123) === 0x40));

    const c16 = createCartridge(buildRom(0, 1, 0));
    check('16KB: 0xC000 mirrors bank 0', c16.cpuRead(0xC000) === 0);
    check('CHR-RAM writable', (c16.ppuWrite(0x0010, 0xAB), c16.ppuRead(0x0010) === 0xAB));

    const cBattery = createCartridge(buildRom(0, 1, 1, 0x02));
    check('battery flag gives PRG-RAM window', (cBattery.cpuWrite(0x6000, 0x5A), cBattery.cpuRead(0x6000) === 0x5A));
}

function testUxrom(): void {
    console.log('UxROM (mapper 2)');
    const c = createCartridge(buildRom(2, 8, 0));
    check('0x8000 starts at bank 0', c.cpuRead(0x8000) === 0);
    check('0xC000 fixed at last bank', c.cpuRead(0xC000) === 7);
    c.cpuWrite(0x8000, 3);
    check('bank 3 at 0x8000 after write', c.cpuRead(0x8000) === 3);
    check('0xC000 still last bank', c.cpuRead(0xC000) === 7);
    c.cpuWrite(0x8000, 0xFF);
    check('bank wraps (0x0F mask -> 7... uses 3 bits over 8 banks)', c.cpuRead(0x8000) === 7);
    check('CHR-RAM present and writable', (c.ppuWrite(0x0200, 0x11), c.ppuRead(0x0200) === 0x11));
}

function testCnrom(): void {
    console.log('CNROM (mapper 3)');
    const c = createCartridge(buildRom(3, 2, 4));
    check('CHR bank 0 initially', c.ppuRead(0x0000) === 0x40);
    c.cpuWrite(0x8000, 2);
    check('CHR bank 2 after write', c.ppuRead(0x0000) === 0x42);
    c.cpuWrite(0x8000, 1);
    check('CHR bank 1 after write', c.ppuRead(0x0000) === 0x41);
    check('PRG unaffected by CHR writes', c.cpuRead(0x8000) === 0 && c.cpuRead(0xC000) === 1);
}

function testMmc1(): void {
    console.log('MMC1 (mapper 1)');
    const c = createCartridge(buildRom(1, 8, 4));
    // Default control 0x0C: PRG mode 3 -> switch 0x8000, fix last at 0xC000
    check('default: 0x8000 bank 0', c.cpuRead(0x8000) === 0);
    check('default: 0xC000 last bank (7)', c.cpuRead(0xC000) === 7);

    // PRG bank 5
    mmc1Write(c, 0xE000, 5);
    check('PRG bank 5 at 0x8000', c.cpuRead(0x8000) === 5);
    check('0xC000 still last bank', c.cpuRead(0xC000) === 7);

    // PRG mode 2: fix first at 0x8000, switch 0xC000 (control = 0b01000 | 2 = 0x0A... bits: MM=00 PP=10 C=0 -> 0x08)
    mmc1Write(c, 0x8000, 0x08 | 0x00); // mirroring 0 (single0), prg mode 2, chr 8KB
    check('mode 2: 0x8000 fixed first bank', c.cpuRead(0x8000) === 0);
    check('mode 2: 0xC000 switch bank 5', c.cpuRead(0xC000) === 5);
    check('mode 2: mirroring single-screen-0', c.getMirroring() === 'single-screen-0');

    // Mirroring modes
    mmc1Write(c, 0x8000, 0x08 | 0x02); // MM=2 -> vertical
    check('mirroring vertical', c.getMirroring() === 'vertical');
    mmc1Write(c, 0x8000, 0x08 | 0x03); // MM=3 -> horizontal
    check('mirroring horizontal', c.getMirroring() === 'horizontal');

    // 32KB PRG mode (PP=00): control = 0x03 (horizontal)
    mmc1Write(c, 0x8000, 0x03);
    mmc1Write(c, 0xE000, 4); // 32KB pair = banks 4,5
    check('32KB mode: 0x8000 bank 4', c.cpuRead(0x8000) === 4);
    check('32KB mode: 0xC000 bank 5', c.cpuRead(0xC000) === 5);

    // CHR 4KB mode: control bit4 = 1 -> 0x13
    mmc1Write(c, 0x8000, 0x13);
    mmc1Write(c, 0xA000, 4); // 4KB bank 4 -> offset 0x4000 (8KB bank 2)
    mmc1Write(c, 0xC000, 6); // 4KB bank 6 -> offset 0x6000 (8KB bank 3)
    check('CHR 4KB mode: bank 4 at 0x0000', c.ppuRead(0x0000) === 0x42);
    check('CHR 4KB mode: bank 6 at 0x1000', c.ppuRead(0x1000) === 0x43);

    // 8KB CHR mode: control bit4 = 0, chrBank0 = 3 -> 8KB bank 1 (3>>1)
    mmc1Write(c, 0x8000, 0x03);
    mmc1Write(c, 0xA000, 3);
    check('CHR 8KB mode: bank0=3 -> 8KB bank 1', c.ppuRead(0x0000) === 0x41 && c.ppuRead(0x1000) === 0x41);

    // Shift register reset via bit 7
    c.cpuWrite(0x8000, 0x80);
    mmc1Write(c, 0xE000, 2);
    check('after reset: PRG bank 2', c.cpuRead(0x8000) === 2 || c.cpuRead(0xC000) === 2);
}

function testMmc3(): void {
    console.log('MMC3 (mapper 4)');
    const rom = buildRom(4, 16, 16);
    const c = createCartridge(rom);
    const c3 = c as Mmc3Cartridge;

    // PRG mode 0: R6 at 0x8000, R7 at 0xA000, second-last at 0xC000, last at 0xE000
    c.cpuWrite(0x8000, 6); // select R6
    c.cpuWrite(0x8001, 4); // 8KB bank 4 = 16KB bank 2 lower half
    check('R6=4: 0x8000 reads 8KB bank 4', c.cpuRead(0x8000) === 2); // 16KB bank 2 fill = 2
    c.cpuWrite(0x8000, 7);
    c.cpuWrite(0x8001, 2); // 8KB bank 2 = 16KB bank 1 lower half
    check('R7=2: 0xA000 reads 8KB bank 2', c.cpuRead(0xA000) === 1);
    // Fixed slots are 8KB-granular: second-last 8KB bank (30) and last (31)
    // both live inside 16KB bank 15, whose fill value is 15.
    check('0xC000 fixed second-last 8KB bank', c.cpuRead(0xC000) === 15);
    check('0xE000 fixed last 8KB bank', c.cpuRead(0xE000) === 15);

    // PRG mode 1 (bit 6 of bank select)
    c.cpuWrite(0x8000, 0x40 | 6);
    c.cpuWrite(0x8001, 0); // R6 = 8KB bank 0
    check('mode 1: 0xC000 reads R6', c.cpuRead(0xC000) === 0);
    check('mode 1: 0x8000 fixed second-last', c.cpuRead(0x8000) === 15);
    c.cpuWrite(0x8000, 6); // back to mode 0

    // CHR: R0 (2KB) at 0x0000, R2 (1KB) at 0x1000
    c.cpuWrite(0x8000, 0);
    c.cpuWrite(0x8001, 4); // R0 = 1KB bank 4 (2KB pair 4,5) -> CHR byte value 0x40 + bank/4
    c.cpuWrite(0x8000, 2);
    c.cpuWrite(0x8001, 8); // R2 = 1KB bank 8
    check('CHR R0 pair at 0x0000', c.ppuRead(0x0000) === 0x40); // 1KB bank 4 = 8KB bank 0 upper half
    check('CHR R2 at 0x1000', c.ppuRead(0x1000) === 0x41); // 1KB bank 8 = 8KB bank 1

    // CHR A12 inversion (bit 7)
    c.cpuWrite(0x8000, 0x80 | 0);
    check('inverted: R2 now at 0x0000', c.ppuRead(0x0000) === 0x41);
    check('inverted: R0 pair now at 0x1000', c.ppuRead(0x1000) === 0x40);
    c.cpuWrite(0x8000, 0);

    // Mirroring register
    check('header mirroring is horizontal', c.getMirroring() === 'horizontal');
    c.cpuWrite(0xA000, 0);
    check('0xA000=0 -> vertical', c.getMirroring() === 'vertical');
    c.cpuWrite(0xA000, 1);
    check('0xA000=1 -> horizontal', c.getMirroring() === 'horizontal');

    // IRQ counter: latch 3, reload, enable -> IRQ after 4 clocks
    check('irqPending false initially', c3.irqPending() === false);
    c.cpuWrite(0xC000, 3);
    c.cpuWrite(0xC001, 0); // reload
    c.cpuWrite(0xE001, 0); // enable
    for (let i = 0; i < 3; i++) c3.notifyScanline();
    check('no IRQ before counter hits 0', c3.irqPending() === false);
    c3.notifyScanline();
    check('IRQ asserted when counter reaches 0', c3.irqPending() === true);
    c.cpuWrite(0xE000, 0); // disable + acknowledge
    check('IRQ acknowledged by 0xE000', c3.irqPending() === false);
}

function main(): void {
    testNrom();
    testUxrom();
    testCnrom();
    testMmc1();
    testMmc3();

    // Header-level checks
    console.log('Header parsing');
    const fourScreen = buildRom(2, 2, 0, 0x08);
    check('four-screen flag honored', (createCartridge(fourScreen).getMirroring() as Mirroring) === 'four-screen');
    const vert = buildRom(0, 2, 1, 0x01);
    check('vertical flag honored', createCartridge(vert).getMirroring() === 'vertical');
    const trainer = buildRom(0, 1, 1, 0x04);
    const withTrainer = new Uint8Array(trainer.length + 512);
    withTrainer.set(trainer.slice(0, 16), 0);
    withTrainer.fill(0xEE, 16, 16 + 512);
    withTrainer.set(trainer.slice(16), 16 + 512);
    check('trainer bytes skipped', createCartridge(withTrainer).cpuRead(0x8000) === 0);
    const smb = new Uint8Array(fs.readFileSync(path.join(process.cwd(), 'src', 'game', 'smb.nes')));
    check('smb.nes parses as mapper 0 (NES 2.0 header)', createCartridge(smb).cpuRead(0x8000) === smb[16]);

    if (failures > 0) {
        console.error(`mappers: ${failures} FAILURES`);
        process.exit(1);
    }
    console.log('mappers: all checks passed.');
}

main();
