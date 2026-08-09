/**
 * nestest golden-log diff (headless).
 *
 * Loads src/game/nestest.nes, forces the CPU into the automation entry state
 * (PC=0xC000, A=X=Y=0, P=0x24, SP=0xFD, CYC=7), executes one instruction per
 * golden-log line, and compares PC, opcode bytes, A/X/Y/P/SP and CYC columns
 * against test/fixtures/nestest.log (8991 lines, official + unofficial ops).
 *
 * Exit 0 = all compared lines match. Exit 1 = first mismatch reported.
 */
import * as fs from 'fs';
import * as path from 'path';
import { Nes } from '../src/nes';
import { createCartridge } from '../src/game/cartridge';
import { padHex } from '../src/util/helpers';

const ROOT = process.cwd();
const GOLDEN = path.join(ROOT, 'test', 'fixtures', 'nestest.log');
const ROM = path.join(ROOT, 'src', 'game', 'nestest.nes');

interface GoldenLine {
    pc: string; bytes: string; a: string; x: string; y: string; p: string; sp: string; cyc: number;
}

function parseGolden(line: string): GoldenLine | null {
    const m = line.match(/^([0-9A-F]{4})  ((?:[0-9A-F]{2} |   ){3}).*A:([0-9A-F]{2}) X:([0-9A-F]{2}) Y:([0-9A-F]{2}) P:([0-9A-F]{2}) SP:([0-9A-F]{2}).*CYC:(\d+)/);
    if (!m) return null;
    return { pc: m[1], bytes: m[2].replace(/ /g, '').length ? m[2] : '', a: m[3], x: m[4], y: m[5], p: m[6], sp: m[7], cyc: parseInt(m[8], 10) };
}

function main(): void {
    const rom = new Uint8Array(fs.readFileSync(ROM));
    const nes = new Nes(createCartridge(rom));
    const cpu = nes.getCpu();

    // Automation entry state
    cpu.PC = 0xC000;
    cpu.SP = 0xFD;
    cpu.SR = 0x24;
    cpu.A = cpu.X = cpu.Y = 0;

    const golden = fs.readFileSync(GOLDEN, 'utf8').split('\n').filter(l => l.trim().length > 0);
    let matched = 0;

    for (let i = 0; i < golden.length; i++) {
        const g = parseGolden(golden[i]);
        if (!g) continue;

        // Golden lines show CPU state BEFORE the instruction executes.
        const got = {
            pc: padHex(cpu.PC, 4),
            bytes: [padHex(nes.read(cpu.PC), 2),
                    padHex(nes.read((cpu.PC + 1) & 0xFFFF), 2),
                    padHex(nes.read((cpu.PC + 2) & 0xFFFF), 2)].join(' '),
            a: padHex(cpu.A, 2), x: padHex(cpu.X, 2), y: padHex(cpu.Y, 2),
            p: padHex(cpu.SR, 2), sp: padHex(cpu.SP, 2),
            cyc: cpu.getCycles(),
        };

        cpu.step();

        const goldenBytes = g.bytes.replace(/\s+/g, ' ').trim();
        const gotBytes = got.bytes.slice(0, goldenBytes.length); // compare only the bytes the op uses
        const mismatches: string[] = [];
        if (got.pc !== g.pc) mismatches.push(`PC got=${got.pc} want=${g.pc}`);
        if (gotBytes !== goldenBytes) mismatches.push(`bytes got="${gotBytes}" want="${goldenBytes}"`);
        if (got.a !== g.a) mismatches.push(`A got=${got.a} want=${g.a}`);
        if (got.x !== g.x) mismatches.push(`X got=${got.x} want=${g.x}`);
        if (got.y !== g.y) mismatches.push(`Y got=${got.y} want=${g.y}`);
        if (got.p !== g.p) mismatches.push(`P got=${got.p} want=${g.p}`);
        if (got.sp !== g.sp) mismatches.push(`SP got=${got.sp} want=${g.sp}`);
        if (got.cyc !== g.cyc) mismatches.push(`CYC got=${got.cyc} want=${g.cyc}`);

        if (mismatches.length > 0) {
            console.error(`MISMATCH at golden line ${i + 1} after ${matched} matching instructions`);
            console.error(`  golden: ${golden[i]}`);
            console.error(`  state : PC=${got.pc} bytes=[${got.bytes}] A=${got.a} X=${got.x} Y=${got.y} P=${got.p} SP=${got.sp} CYC=${got.cyc}`);
            for (const mm of mismatches) console.error(`    ${mm}`);
            if (i + 1 < golden.length) console.error(`  next expected: ${golden[i + 1]}`);
            process.exit(1);
        }
        matched++;
    }

    console.log(`nestest: all ${matched} golden-log lines matched.`);
}

main();
