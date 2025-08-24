interface MemoryBus {
    read(address: number): number;
    write(address: number, value: number): void;
}

import opcodesData from '../data/opcodes.json';

export class Cpu2A03 {
    A: number = 0; // Accumulator
    X: number = 0; // X register
    Y: number = 0; // Y register
    SP: number = 0xFF; // Stack pointer (0x0100–0x01FF)
    PC: number = 0; // Program counter
    SR: number = 0x34; // Status register (N V 1 B D I Z C), init with I=1, unused=1

    private cycles: number = 0; // Cycle counter for timing
    private addrResult: { address: number; pageCrossed: boolean } = { address: 0, pageCrossed: false };
    private bus: MemoryBus; // NES memory bus
    private opcodes: { [key: number]: { exec: () => void; mode: () => void; bytes: number; cycles: number } } = {};

    private instructionMap: { [key: string]: () => void } = {
        ADC: () => this.ADC(),
        AND: () => this.AND(),
        ASL: () => this.ASL(),
        BCC: () => this.BCC(),
        BCS: () => this.BCS(),
        BEQ: () => this.BEQ(),
        BIT: () => this.BIT(),
        BMI: () => this.BMI(),
        BNE: () => this.BNE(),
        BPL: () => this.BPL(),
        BRK: () => this.BRK(),
        BVC: () => this.BVC(),
        BVS: () => this.BVS(),
        CLC: () => this.CLC(),
        CLD: () => this.CLD(),
        CLI: () => this.CLI(),
        CLV: () => this.CLV(),
        CMP: () => this.CMP(),
        CPX: () => this.CPX(),
        CPY: () => this.CPY(),
        DEC: () => this.DEC(),
        DEX: () => this.DEX(),
        DEY: () => this.DEY(),
        EOR: () => this.EOR(),
        INC: () => this.INC(),
        INX: () => this.INX(),
        INY: () => this.INY(),
        JMP: () => this.JMP(),
        JSR: () => this.JSR(),
        LDA: () => this.LDA(),
        LDX: () => this.LDX(),
        LDY: () => this.LDY(),
        LSR: () => this.LSR(),
        NOP: () => this.NOP(),
        ORA: () => this.ORA(),
        PHA: () => this.PHA(),
        PHP: () => this.PHP(),
        PLA: () => this.PLA(),
        PLP: () => this.PLP(),
        ROL: () => this.ROL(),
        ROR: () => this.ROR(),
        RTI: () => this.RTI(),
        RTS: () => this.RTS(),
        SBC: () => this.SBC(),
        SEC: () => this.SEC(),
        SED: () => this.SED(),
        SEI: () => this.SEI(),
        STA: () => this.STA(),
        STX: () => this.STX(),
        STY: () => this.STY(),
        TAX: () => this.TAX(),
        TAY: () => this.TAY(),
        TSX: () => this.TSX(),
        TXA: () => this.TXA(),
        TXS: () => this.TXS(),
        TYA: () => this.TYA(),
    };

    private addressingModeMap: { [key: string]: () => void } = {
        immediate: () => this.addrImmediate(),
        zeroPage: () => this.addrZeroPage(),
        zeroPageX: () => this.addrZeroPageX(),
        zeroPageY: () => this.addrZeroPageY(),
        absolute: () => this.addrAbsolute(),
        absoluteX: () => this.addrAbsoluteX(),
        absoluteY: () => this.addrAbsoluteY(),
        indirect: () => this.addrIndirect(),
        indexedIndirect: () => this.addrIndexedIndirect(),
        indirectIndexed: () => this.addrIndirectIndexed(),
        implied: () => {}, // No addressing mode needed
    };

    constructor(bus: MemoryBus) {
        this.bus = bus;
        this.initializeOpcodes();
        this.reset();
    }

    private initializeOpcodes() {
        for (const [opcodeStr, data] of Object.entries(opcodesData.opcodes)) {
            const opcode = parseInt(opcodeStr, 16);
            const instruction = data.instruction;
            const mode = data.mode;

            if (!this.instructionMap[instruction]) {
                console.error(`Invalid instruction: ${instruction} for opcode 0x${opcode.toString(16).padStart(2, '0')}`);
                continue;
            }
            if (!this.addressingModeMap[mode]) {
                console.error(`Invalid addressing mode: ${mode} for opcode 0x${opcode.toString(16).padStart(2, '0')}`);
                continue;
            }

            let exec = this.instructionMap[instruction];
            if (['ASL', 'LSR', 'ROL', 'ROR'].includes(instruction) && mode === 'implied') {
                exec = () => {
                    this.addrResult.address = -1;
                    this.instructionMap[instruction]();
                };
            }

            this.opcodes[opcode] = {
                exec,
                mode: this.addressingModeMap[mode],
                bytes: data.bytes,
                cycles: data.cycles,
            };
        }
    }

    // Helper to pad hex strings
    private padHex(value: number, width: number): string {
        const hex = value.toString(16).toUpperCase();
        return '0'.repeat(Math.max(0, width - hex.length)) + hex;
    }

    reset() {
        this.PC = this.read16(0xFFFC); // Reset vector
        console.log(`CPU Reset: PC set to 0x${this.PC.toString(16).padStart(4, '0')}`);
        this.SP = 0xFF;
        this.A = this.X = this.Y = 0;
        this.SR = 0x34; // I=1, unused bit 5=1
        this.cycles = 7;
    }

    read(address: number): number {
        return this.bus.read(address & 0xFFFF);
    }

    write(address: number, value: number) {
        this.bus.write(address & 0xFFFF, value & 0xFF);
    }

    read16(address: number): number {
        const lo = this.read(address);
        const hi = this.read((address + 1) & 0xFFFF);
        return (hi << 8) | lo;
    }

    push(value: number) {
        this.write(0x0100 + this.SP, value);
        this.SP = (this.SP - 1) & 0xFF;
    }

    pull(): number {
        this.SP = (this.SP + 1) & 0xFF;
        return this.read(0x0100 + this.SP);
    }

    // Flag helpers
    private updateZN(value: number) {
        this.SR = (this.SR & ~0x82) | (value === 0 ? 0x02 : 0) | (value & 0x80);
    }

    private setFlag(flag: number, value: boolean) {
        this.SR = value ? (this.SR | flag) : (this.SR & ~flag);
    }

    private getFlag(flag: number): boolean {
        return (this.SR & flag) !== 0;
    }

    // Addressing modes
    private addrImmediate(): void {
        this.addrResult = { address: this.PC++, pageCrossed: false };
    }

    private addrZeroPage(): void {
        this.addrResult = { address: this.read(this.PC++), pageCrossed: false };
    }

    private addrZeroPageX(): void {
        this.addrResult = { address: (this.read(this.PC++) + this.X) & 0xFF, pageCrossed: false };
    }

    private addrZeroPageY(): void {
        this.addrResult = { address: (this.read(this.PC++) + this.Y) & 0xFF, pageCrossed: false };
    }

    private addrAbsolute(): void {
        const addr = this.read16(this.PC);
        this.PC += 2;
        this.addrResult = { address: addr, pageCrossed: false };
    }

    private addrAbsoluteX(): void {
        const base = this.read16(this.PC);
        const addr = (base + this.X) & 0xFFFF;
        this.PC += 2;
        this.addrResult = { address: addr, pageCrossed: (base & 0xFF00) !== (addr & 0xFF00) };
    }

    private addrAbsoluteY(): void {
        const base = this.read16(this.PC);
        const addr = (base + this.Y) & 0xFFFF;
        this.PC += 2;
        this.addrResult = { address: addr, pageCrossed: (base & 0xFF00) !== (addr & 0xFF00) };
    }

    private addrIndirect(): void {
        const ptr = this.read16(this.PC);
        this.PC += 2;
        const lo = this.read(ptr);
        const hi = this.read((ptr & 0xFF00) | ((ptr + 1) & 0xFF));
        this.addrResult = { address: (hi << 8) | lo, pageCrossed: false };
    }

    private addrIndexedIndirect(): void {
        const ptr = (this.read(this.PC++) + this.X) & 0xFF;
        const lo = this.read(ptr);
        const hi = this.read((ptr + 1) & 0xFF);
        this.addrResult = { address: (hi << 8) | lo, pageCrossed: false };
    }

    private addrIndirectIndexed(): void {
        const ptr = this.read(this.PC++);
        const lo = this.read(ptr);
        const hi = this.read((ptr + 1) & 0xFF);
        const base = (hi << 8) | lo;
        const addr = (base + this.Y) & 0xFFFF;
        this.addrResult = { address: addr, pageCrossed: (base & 0xFF00) !== (addr & 0xFF00) };
    }

    // Instruction implementations
    private ADC() {
        if (this.getFlag(0x08)) console.warn("Decimal mode set but ignored (NES)");
        const value = this.read(this.addrResult.address);
        const carry = this.getFlag(0x01) ? 1 : 0;
        const sum = this.A + value + carry;
        const overflow = ((this.A ^ sum) & (value ^ sum) & 0x80) !== 0;
        this.A = sum & 0xFF;
        this.setFlag(0x01, sum > 0xFF);
        this.setFlag(0x40, overflow);
        this.updateZN(this.A);
        this.cycles += this.addrResult.pageCrossed ? 1 : 0;
    }

    private SBC() {
        if (this.getFlag(0x08)) console.warn("Decimal mode set but ignored (NES)");
        const value = this.read(this.addrResult.address);
        const oldA = this.A;
        const borrow = this.getFlag(0x01) ? 0 : 1;
        const result = this.A - value - borrow;
        const overflow = ((oldA ^ value) & (oldA ^ result) & 0x80) !== 0;
        this.A = result & 0xFF;
        this.setFlag(0x01, result >= 0);
        this.setFlag(0x40, overflow);
        this.updateZN(this.A);
        this.cycles += this.addrResult.pageCrossed ? 1 : 0;
    }

    private AND() {
        this.A &= this.read(this.addrResult.address);
        this.updateZN(this.A);
    }

    private ASL() {
        const addr = this.addrResult.address;
        let value = addr === -1 ? this.A : this.read(addr);
        this.setFlag(0x01, (value & 0x80) !== 0);
        value = (value << 1) & 0xFF;
        this.updateZN(value);
        if (addr === -1) this.A = value;
        else this.write(addr, value);
    }

    private BIT() {
        const value = this.read(this.addrResult.address);
        this.setFlag(0x02, (this.A & value) === 0);
        this.setFlag(0x80, (value & 0x80) !== 0);
        this.setFlag(0x40, (value & 0x40) !== 0);
    }

    private CMP() {
        const value = this.read(this.addrResult.address);
        const result = this.A - value;
        this.setFlag(0x01, this.A >= (value & 0xFF));
        this.updateZN(result & 0xFF);
    }

    private CPX() {
        const value = this.read(this.addrResult.address);
        const result = this.X - value;
        this.setFlag(0x01, this.X >= (value & 0xFF));
        this.updateZN(result & 0xFF);
    }

    private CPY() {
        const value = this.read(this.addrResult.address);
        const result = this.Y - value;
        this.setFlag(0x01, this.Y >= (value & 0xFF));
        this.updateZN(result & 0xFF);
    }

    private DEC() {
        const addr = this.addrResult.address;
        const value = (this.read(addr) - 1) & 0xFF;
        this.write(addr, value);
        this.updateZN(value);
    }

    private EOR() {
        this.A ^= this.read(this.addrResult.address);
        this.updateZN(this.A);
    }

    private INC() {
        const addr = this.addrResult.address;
        const value = (this.read(addr) + 1) & 0xFF;
        this.write(addr, value);
        this.updateZN(value);
    }

    private LSR() {
        const addr = this.addrResult.address;
        let value = addr === -1 ? this.A : this.read(addr);
        this.setFlag(0x01, (value & 0x01) !== 0);
        value = (value >> 1) & 0xFF;
        this.updateZN(value);
        if (addr === -1) this.A = value;
        else this.write(addr, value);
    }

    private ORA() {
        this.A |= this.read(this.addrResult.address);
        this.updateZN(this.A);
    }

    private ROL() {
        const addr = this.addrResult.address;
        let value = addr === -1 ? this.A : this.read(addr);
        const carry = this.getFlag(0x01) ? 1 : 0;
        this.setFlag(0x01, (value & 0x80) !== 0);
        value = ((value << 1) | carry) & 0xFF;
        this.updateZN(value);
        if (addr === -1) this.A = value;
        else this.write(addr, value);
    }

    private ROR() {
        const addr = this.addrResult.address;
        let value = addr === -1 ? this.A : this.read(addr);
        const carry = this.getFlag(0x01) ? 0x80 : 0;
        this.setFlag(0x01, (value & 0x01) !== 0);
        value = ((value >> 1) | carry) & 0xFF;
        this.updateZN(value);
        if (addr === -1) this.A = value;
        else this.write(addr, value);
    }

    private LDA() {
        this.A = this.read(this.addrResult.address);
        this.updateZN(this.A);
    }

    private LDX() {
        this.X = this.read(this.addrResult.address);
        this.updateZN(this.X);
    }

    private LDY() {
        this.Y = this.read(this.addrResult.address);
        this.updateZN(this.Y);
    }

    private STA() {
        this.write(this.addrResult.address, this.A);
    }

    private STX() {
        this.write(this.addrResult.address, this.X);
    }

    private STY() {
        this.write(this.addrResult.address, this.Y);
    }

    private TAX() {
        this.X = this.A;
        this.updateZN(this.X);
    }

    private TAY() {
        this.Y = this.A;
        this.updateZN(this.Y);
    }

    private TSX() {
        this.X = this.SP;
        this.updateZN(this.X);
    }

    private TXA() {
        this.A = this.X;
        this.updateZN(this.A);
    }

    private TXS() {
        this.SP = this.X;
    }

    private TYA() {
        this.A = this.Y;
        this.updateZN(this.A);
    }

    private DEX() {
        this.X = (this.X - 1) & 0xFF;
        this.updateZN(this.X);
    }

    private DEY() {
        this.Y = (this.Y - 1) & 0xFF;
        this.updateZN(this.Y);
    }

    private INX() {
        this.X = (this.X + 1) & 0xFF;
        this.updateZN(this.X);
    }

    private INY() {
        this.Y = (this.Y + 1) & 0xFF;
        this.updateZN(this.Y);
    }

    private CLC() { this.setFlag(0x01, false); }
    private CLD() { this.setFlag(0x08, false); }
    private CLI() { this.setFlag(0x04, false); }
    private CLV() { this.setFlag(0x40, false); }
    private SEC() { this.setFlag(0x01, true); }
    private SED() { this.setFlag(0x08, true); }
    private SEI() { this.setFlag(0x04, true); }

    private JMP() {
        this.PC = this.addrResult.address;
    }

    private JSR() {
        const ret = this.PC - 1;
        this.push((ret >> 8) & 0xFF);
        this.push(ret & 0xFF);
        this.PC = this.addrResult.address;
    }

    private RTS() {
        const lo = this.pull();
        const hi = this.pull();
        this.PC = ((hi << 8) | lo) + 1;
    }

    private RTI() {
        this.SR = this.pull() & 0xEF | 0x20;
        const lo = this.pull();
        const hi = this.pull();
        this.PC = (hi << 8) | lo;
    }

    private BRK() {
        this.PC++;
        this.push((this.PC >> 8) & 0xFF);
        this.push(this.PC & 0xFF);
        this.push(this.SR | 0x30);
        this.setFlag(0x04, true);
        this.PC = this.read16(0xFFFE);
    }

    private NOP() {
        // No operation
    }

    private branch(flag: number, expected: boolean) {
        const offset = this.read(this.PC++);
        if (this.getFlag(flag) === expected) {
            const oldPC = this.PC;
            this.PC = (this.PC + (offset < 0x80 ? offset : offset - 0x100)) & 0xFFFF;
            this.cycles += (oldPC & 0xFF00) !== (this.PC & 0xFF00) ? 2 : 1;
        }
    }

    private BCC() { this.branch(0x01, false); }
    private BCS() { this.branch(0x01, true); }
    private BEQ() { this.branch(0x02, true); }
    private BMI() { this.branch(0x80, true); }
    private BNE() { this.branch(0x02, false); }
    private BPL() { this.branch(0x80, false); }
    private BVC() { this.branch(0x40, false); }
    private BVS() { this.branch(0x40, true); }

    private PHA() { this.push(this.A); }
    private PLA() { this.A = this.pull(); this.updateZN(this.A); }
    private PHP() { this.push(this.SR | 0x30); }
    private PLP() { this.SR = this.pull() & 0xEF | 0x20; }

    triggerIRQ() {
        if (!this.getFlag(0x04)) {
            this.push((this.PC >> 8) & 0xFF);
            this.push(this.PC & 0xFF);
            this.push(this.SR | 0x20);
            this.setFlag(0x04, true);
            this.PC = this.read16(0xFFFE);
            this.cycles += 7;
        }
    }

    triggerNMI() {
        this.push((this.PC >> 8) & 0xFF);
        this.push(this.PC & 0xFF);
        this.push(this.SR | 0x20);
        this.setFlag(0x04, true);
        this.PC = this.read16(0xFFFA);
        this.cycles += 7;
    }

    step(): number {
        const startPC = this.PC;
        const opcode = this.read(this.PC++);
        const inst = this.opcodes[opcode];
        if (!inst) {
            console.error(`Unhandled opcode: 0x${opcode.toString(16).padStart(2, '0')} at 0x${startPC.toString(16).padStart(4, '0')}`);
            return 0;
        }
        inst.mode();
        inst.exec();
        const usedCycles = inst.cycles + (this.addrResult.pageCrossed ? 1 : 0);
        this.cycles += usedCycles;
        return usedCycles;
    }

    run(cycles: number): number {
        const endCycles = this.cycles + cycles;
        while (this.cycles < endCycles) {
            this.step();
        }
        return this.cycles;
    }

    getCycles(): number {
        return this.cycles;
    }

    toString(): string {
        return `PC:$${this.padHex(this.PC, 4)} A:$${this.padHex(this.A, 2)} ` +
            `X:$${this.padHex(this.X, 2)} Y:$${this.padHex(this.Y, 2)} ` +
            `SP:$${this.padHex(this.SP, 2)} SR:$${this.padHex(this.SR, 2)} ` +
            `Cycles:${this.cycles}`;
    }
}