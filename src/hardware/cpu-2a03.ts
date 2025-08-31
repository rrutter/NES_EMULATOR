import { MemoryBus } from "../interfaces/memory-bus";
import {Opcode, AddressingMode, Flag} from "../interfaces/op-code"
import opcodesData from '../data/opcodes.json';

// Define registers for type safety
enum Register {
    A = 'A',
    X = 'X',
    Y = 'Y',
    SP = 'SP',
}

export class Cpu2A03 {
    A: number = 0; // Accumulator
    X: number = 0; // X register
    Y: number = 0; // Y register
    SP: number = 0xFF; // Stack pointer (0x0100–0x01FF)
    PC: number = 0; // Program counter
    SR: number = 0x34; // Status register (N V 1 B D I Z C), init with I=1, unused=1
    private cycles: number = 0; // Cycle counter
    private addrResult: { address: number; pageCrossed: boolean } = { address: 0, pageCrossed: false };
    private bus: MemoryBus;
    private opcodes: { [key: number]: { exec: () => void; mode: () => void; bytes: number; cycles: number } } = {};

    constructor(bus: MemoryBus) {
        this.bus = bus;
        this.initializeOpcodes();
        this.reset();
    }

    private initializeOpcodes() {
        for (const [opcodeStr, data] of Object.entries(opcodesData.opcodes as { [key: string]: Opcode })) {
            const opcode = parseInt(opcodeStr, 16);
            const { instruction, mode, bytes, cycles } = data;

            const execFn = this.getInstructionExecutor(instruction);
            const modeFn = this.getAddressingMode(mode);

            this.opcodes[opcode] = {
                exec: () => {
                    if (['ASL', 'LSR', 'ROL', 'ROR'].includes(instruction) && mode === AddressingMode.Implied) {
                        this.addrResult.address = -1; // Special case for accumulator mode
                    }
                    execFn();
                },
                mode: modeFn,
                bytes,
                cycles,
            };
        }
    }

    // Helper to get instruction executor
    private getInstructionExecutor(instruction: string): () => void {
        switch (instruction) {
            case 'ADC': return () => this.addWithCarry();
            case 'SBC': return () => this.subtractWithCarry();
            case 'AND': return () => this.logicalAnd();
            case 'ASL': return () => this.arithmeticShiftLeft();
            case 'BIT': return () => this.bitTest();
            case 'CMP': return () => this.compare(Register.A);
            case 'CPX': return () => this.compare(Register.X);
            case 'CPY': return () => this.compare(Register.Y);
            case 'DEC': return () => this.decrementMemory();
            case 'EOR': return () => this.exclusiveOr();
            case 'INC': return () => this.incrementMemory();
            case 'LSR': return () => this.logicalShiftRight();
            case 'ORA': return () => this.logicalOr();
            case 'ROL': return () => this.rotateLeft();
            case 'ROR': return () => this.rotateRight();
            case 'LDA': return () => this.load(Register.A);
            case 'LDX': return () => this.load(Register.X);
            case 'LDY': return () => this.load(Register.Y);
            case 'STA': return () => this.store(Register.A);
            case 'STX': return () => this.store(Register.X);
            case 'STY': return () => this.store(Register.Y);
            case 'TAX': return () => this.transfer(Register.A, Register.X);
            case 'TAY': return () => this.transfer(Register.A, Register.Y);
            case 'TSX': return () => this.transfer(Register.SP, Register.X);
            case 'TXA': return () => this.transfer(Register.X, Register.A);
            case 'TXS': return () => this.transfer(Register.X, Register.SP, false);
            case 'TYA': return () => this.transfer(Register.Y, Register.A);
            case 'DEX': return () => this.decrement(Register.X);
            case 'DEY': return () => this.decrement(Register.Y);
            case 'INX': return () => this.increment(Register.X);
            case 'INY': return () => this.increment(Register.Y);
            case 'CLC': return () => this.setFlag(Flag.Carry, false);
            case 'CLD': return () => this.setFlag(Flag.Decimal, false);
            case 'CLI': return () => this.setFlag(Flag.InterruptDisable, false);
            case 'CLV': return () => this.setFlag(Flag.Overflow, false);
            case 'SEC': return () => this.setFlag(Flag.Carry, true);
            case 'SED': return () => this.setFlag(Flag.Decimal, true);
            case 'SEI': return () => this.setFlag(Flag.InterruptDisable, true);
            case 'JMP': return () => this.jump();
            case 'JSR': return () => this.jumpSubroutine();
            case 'RTS': return () => this.returnSubroutine();
            case 'RTI': return () => this.returnInterrupt();
            case 'BRK': return () => this.break();
            case 'NOP': return () => this.noOperation();
            case 'BCC': return () => this.branch(Flag.Carry, false);
            case 'BCS': return () => this.branch(Flag.Carry, true);
            case 'BEQ': return () => this.branch(Flag.Zero, true);
            case 'BMI': return () => this.branch(Flag.Negative, true);
            case 'BNE': return () => this.branch(Flag.Zero, false);
            case 'BPL': return () => this.branch(Flag.Negative, false);
            case 'BVC': return () => this.branch(Flag.Overflow, false);
            case 'BVS': return () => this.branch(Flag.Overflow, true);
            case 'PHA': return () => this.pushRegister(Register.A);
            case 'PLA': return () => this.pullRegister(Register.A);
            case 'PHP': return () => this.pushStatus();
            case 'PLP': return () => this.pullStatus();
            // Unofficial opcodes
            case 'LAX': return () => this.loadAandX();
            case 'SAX': return () => this.storeAandX();
            case 'DCP': return () => this.decrementAndCompare();
            case 'ISC': return () => this.incrementAndSubtract();
            case 'SLO': return () => this.shiftLeftOr();
            case 'RLA': return () => this.rotateLeftAnd();
            case 'RRA': return () => this.rotateRightAdd();
            case 'ARR': return () => this.andRotateRight();
            case 'AXS': return () => this.compareXandA();
            case 'AHX': return () => this.storeAandXHigh();
            case 'SHY': return () => this.storeYHigh();
            case 'SHX': return () => this.storeXHigh();
            case 'TAS': return () => this.transferAandXtoS();
            case 'LAS': return () => this.loadAandXandS();
            case 'ANC': return () => this.andWithCarry();
            case 'ALR': return () => this.andShiftRight();
            case 'XAA': return () => this.transferXandAnd();
            case 'SXA': return () => this.storeXandAHigh();
            case 'SYA': return () => this.storeYandAHigh();
            default:
                console.error(`Invalid instruction: ${instruction}`);
                return () => {};
        }
    }

    // Unified addressing mode handler
    private getAddressingMode(mode: AddressingMode): () => void {
        switch (mode) {
            case AddressingMode.Immediate:
                return () => {
                    this.addrResult = { address: this.PC++, pageCrossed: false };
                };
            case AddressingMode.ZeroPage:
                return () => {
                    this.addrResult = { address: this.read(this.PC++), pageCrossed: false };
                };
            case AddressingMode.ZeroPageX:
                return () => {
                    this.addrResult = { address: (this.read(this.PC++) + this.X) & 0xFF, pageCrossed: false };
                };
            case AddressingMode.ZeroPageY:
                return () => {
                    this.addrResult = { address: (this.read(this.PC++) + this.Y) & 0xFF, pageCrossed: false };
                };
            case AddressingMode.Absolute:
                return () => {
                    const addr = this.read16(this.PC);
                    this.PC += 2;
                    this.addrResult = { address: addr, pageCrossed: false };
                };
            case AddressingMode.AbsoluteX:
                return () => {
                    const base = this.read16(this.PC);
                    const addr = (base + this.X) & 0xFFFF;
                    this.PC += 2;
                    this.addrResult = { address: addr, pageCrossed: (base & 0xFF00) !== (addr & 0xFF00) };
                };
            case AddressingMode.AbsoluteY:
                return () => {
                    const base = this.read16(this.PC);
                    const addr = (base + this.Y) & 0xFFFF;
                    this.PC += 2;
                    this.addrResult = { address: addr, pageCrossed: (base & 0xFF00) !== (addr & 0xFF00) };
                };
            case AddressingMode.Indirect:
                return () => {
                    const ptr = this.read16(this.PC);
                    this.PC += 2;
                    const lo = this.read(ptr);
                    const hi = this.read((ptr & 0xFF00) | ((ptr + 1) & 0xFF));
                    this.addrResult = { address: (hi << 8) | lo, pageCrossed: false };
                };
            case AddressingMode.IndexedIndirect:
                return () => {
                    const ptr = (this.read(this.PC++) + this.X) & 0xFF;
                    const lo = this.read(ptr);
                    const hi = this.read((ptr + 1) & 0xFF);
                    this.addrResult = { address: (hi << 8) | lo, pageCrossed: false };
                };
            case AddressingMode.IndirectIndexed:
                return () => {
                    const ptr = this.read(this.PC++);
                    const lo = this.read(ptr);
                    const hi = this.read((ptr + 1) & 0xFF);
                    const base = (hi << 8) | lo;
                    const addr = (base + this.Y) & 0xFFFF;
                    this.addrResult = { address: addr, pageCrossed: (base & 0xFF00) !== (addr & 0xFF00) };
                };
            case AddressingMode.Implied:
                return () => {};
            default:
                console.error(`Invalid addressing mode: ${mode}`);
                return () => {};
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
        this.SR = (this.SR & ~0x82) | (value === 0 ? Flag.Zero : 0) | (value & Flag.Negative);
    }

    private setFlag(flag: Flag, value: boolean) {
        this.SR = value ? (this.SR | flag) : (this.SR & ~flag);
    }

    private getFlag(flag: Flag): boolean {
        return (this.SR & flag) !== 0;
    }

    // Instruction utilities
    private load(register: Register) {
        const value = this.read(this.addrResult.address);
        this[register] = value;
        this.updateZN(value);
    }

    private store(register: Register) {
        this.write(this.addrResult.address, this[register]);
    }

    private compare(register: Register) {
        const value = this.read(this.addrResult.address);
        const result = this[register] - value;
        this.setFlag(Flag.Carry, this[register] >= (value & 0xFF));
        this.updateZN(result & 0xFF);
    }

    private transfer(source: Register, dest: Register, updateFlags: boolean = true) {
        this[dest] = this[source];
        if (updateFlags && dest !== Register.SP) {
            this.updateZN(this[dest]);
        }
    }

    private increment(register: Register) {
        this[register] = (this[register] + 1) & 0xFF;
        this.updateZN(this[register]);
    }

    private decrement(register: Register) {
        this[register] = (this[register] - 1) & 0xFF;
        this.updateZN(this[register]);
    }

    private incrementMemory() {
        const addr = this.addrResult.address;
        const value = (this.read(addr) + 1) & 0xFF;
        this.write(addr, value);
        this.updateZN(value);
    }

    private decrementMemory() {
        const addr = this.addrResult.address;
        const value = (this.read(addr) - 1) & 0xFF;
        this.write(addr, value);
        this.updateZN(value);
    }

    private addWithCarry() {
        if (this.getFlag(Flag.Decimal)) console.warn("Decimal mode set but ignored (NES)");
        const value = this.read(this.addrResult.address);
        const carry = this.getFlag(Flag.Carry) ? 1 : 0;
        const sum = this.A + value + carry;
        const overflow = ((this.A ^ sum) & (value ^ sum) & 0x80) !== 0;
        this.A = sum & 0xFF;
        this.setFlag(Flag.Carry, sum > 0xFF);
        this.setFlag(Flag.Overflow, overflow);
        this.updateZN(this.A);
        this.cycles += this.addrResult.pageCrossed ? 1 : 0;
    }

    private subtractWithCarry() {
        if (this.getFlag(Flag.Decimal)) console.warn("Decimal mode set but ignored (NES)");
        const value = this.read(this.addrResult.address);
        const oldA = this.A;
        const borrow = this.getFlag(Flag.Carry) ? 0 : 1;
        const result = this.A - value - borrow;
        const overflow = ((oldA ^ value) & (oldA ^ result) & 0x80) !== 0;
        this.A = result & 0xFF;
        this.setFlag(Flag.Carry, result >= 0);
        this.setFlag(Flag.Overflow, overflow);
        this.updateZN(this.A);
        this.cycles += this.addrResult.pageCrossed ? 1 : 0;
    }

    private logicalAnd() {
        this.A &= this.read(this.addrResult.address);
        this.updateZN(this.A);
    }

    private logicalOr() {
        this.A |= this.read(this.addrResult.address);
        this.updateZN(this.A);
    }

    private exclusiveOr() {
        this.A ^= this.read(this.addrResult.address);
        this.updateZN(this.A);
    }

    private arithmeticShiftLeft() {
        const addr = this.addrResult.address;
        let value = addr === -1 ? this.A : this.read(addr);
        this.setFlag(Flag.Carry, (value & 0x80) !== 0);
        value = (value << 1) & 0xFF;
        this.updateZN(value);
        if (addr === -1) this.A = value;
        else this.write(addr, value);
    }

    private logicalShiftRight() {
        const addr = this.addrResult.address;
        let value = addr === -1 ? this.A : this.read(addr);
        this.setFlag(Flag.Carry, (value & 0x01) !== 0);
        value = (value >> 1) & 0xFF;
        this.updateZN(value);
        if (addr === -1) this.A = value;
        else this.write(addr, value);
    }

    private rotateLeft() {
        const addr = this.addrResult.address;
        let value = addr === -1 ? this.A : this.read(addr);
        const carry = this.getFlag(Flag.Carry) ? 1 : 0;
        this.setFlag(Flag.Carry, (value & 0x80) !== 0);
        value = ((value << 1) | carry) & 0xFF;
        this.updateZN(value);
        if (addr === -1) this.A = value;
        else this.write(addr, value);
    }

    private rotateRight() {
        const addr = this.addrResult.address;
        let value = addr === -1 ? this.A : this.read(addr);
        const carry = this.getFlag(Flag.Carry) ? 0x80 : 0;
        this.setFlag(Flag.Carry, (value & 0x01) !== 0);
        value = ((value >> 1) | carry) & 0xFF;
        this.updateZN(value);
        if (addr === -1) this.A = value;
        else this.write(addr, value);
    }

    private bitTest() {
        const value = this.read(this.addrResult.address);
        this.setFlag(Flag.Zero, (this.A & value) === 0);
        this.setFlag(Flag.Negative, (value & 0x80) !== 0);
        this.setFlag(Flag.Overflow, (value & 0x40) !== 0);
    }

    private jump() {
        this.PC = this.addrResult.address;
    }

    private jumpSubroutine() {
        const ret = this.PC - 1;
        this.push((ret >> 8) & 0xFF);
        this.push(ret & 0xFF);
        this.PC = this.addrResult.address;
    }

    private returnSubroutine() {
        const lo = this.pull();
        const hi = this.pull();
        this.PC = ((hi << 8) | lo) + 1;
    }

    private returnInterrupt() {
        this.SR = this.pull() & 0xEF | Flag.Unused;
        const lo = this.pull();
        const hi = this.pull();
        this.PC = (hi << 8) | lo;
    }

    private break() {
        this.PC++;
        this.push((this.PC >> 8) & 0xFF);
        this.push(this.PC & 0xFF);
        this.push(this.SR | Flag.Break | Flag.Unused);
        this.setFlag(Flag.InterruptDisable, true);
        this.PC = this.read16(0xFFFE);
    }

    private noOperation() {
        // No operation
    }

    private branch(flag: Flag, expected: boolean) {
        const offset = this.read(this.PC++);
        if (this.getFlag(flag) === expected) {
            const oldPC = this.PC;
            this.PC = (this.PC + (offset < 0x80 ? offset : offset - 0x100)) & 0xFFFF;
            this.cycles += (oldPC & 0xFF00) !== (this.PC & 0xFF00) ? 2 : 1;
        }
    }

    private pushRegister(register: Register) {
        this.push(this[register]);
    }

    private pullRegister(register: Register) {
        this[register] = this.pull();
        this.updateZN(this[register]);
    }

    private pushStatus() {
        this.push(this.SR | Flag.Break | Flag.Unused);
    }

    private pullStatus() {
        this.SR = this.pull() & 0xEF | Flag.Unused;
    }

    // Unofficial instruction implementations
    private loadAandX() {
        const value = this.read(this.addrResult.address);
        this.A = value;
        this.X = value;
        this.updateZN(value);
    }

    private storeAandX() {
        const value = this.A & this.X;
        this.write(this.addrResult.address, value);
    }

    private decrementAndCompare() {
        const addr = this.addrResult.address;
        const value = (this.read(addr) - 1) & 0xFF;
        this.write(addr, value);
        const result = this.A - value;
        this.setFlag(Flag.Carry, this.A >= value);
        this.updateZN(result & 0xFF);
        this.cycles += this.addrResult.pageCrossed ? 1 : 0;
    }

    private incrementAndSubtract() {
        const addr = this.addrResult.address;
        const value = (this.read(addr) + 1) & 0xFF;
        this.write(addr, value);
        const oldA = this.A;
        const borrow = this.getFlag(Flag.Carry) ? 0 : 1;
        const result = this.A - value - borrow;
        const overflow = ((oldA ^ value) & (oldA ^ result) & 0x80) !== 0;
        this.A = result & 0xFF;
        this.setFlag(Flag.Carry, result >= 0);
        this.setFlag(Flag.Overflow, overflow);
        this.updateZN(this.A);
        this.cycles += this.addrResult.pageCrossed ? 1 : 0;
    }

    private shiftLeftOr() {
        const addr = this.addrResult.address;
        let value = this.read(addr);
        this.setFlag(Flag.Carry, (value & 0x80) !== 0);
        value = (value << 1) & 0xFF;
        this.write(addr, value);
        this.A |= value;
        this.updateZN(this.A);
        this.cycles += this.addrResult.pageCrossed ? 1 : 0;
    }

    private rotateLeftAnd() {
        const addr = this.addrResult.address;
        let value = this.read(addr);
        const carry = this.getFlag(Flag.Carry) ? 1 : 0;
        this.setFlag(Flag.Carry, (value & 0x80) !== 0);
        value = ((value << 1) | carry) & 0xFF;
        this.write(addr, value);
        this.A &= value;
        this.updateZN(this.A);
        this.cycles += this.addrResult.pageCrossed ? 1 : 0;
    }

    private rotateRightAdd() {
        const addr = this.addrResult.address;
        let value = this.read(addr);
        const carry = this.getFlag(Flag.Carry) ? 0x80 : 0;
        this.setFlag(Flag.Carry, (value & 0x01) !== 0);
        value = ((value >> 1) | carry) & 0xFF;
        this.write(addr, value);
        const oldA = this.A;
        const carryIn = this.getFlag(Flag.Carry) ? 1 : 0;
        const sum = this.A + value + carryIn;
        const overflow = ((this.A ^ sum) & (value ^ sum) & 0x80) !== 0;
        this.A = sum & 0xFF;
        this.setFlag(Flag.Carry, sum > 0xFF);
        this.setFlag(Flag.Overflow, overflow);
        this.updateZN(this.A);
        this.cycles += this.addrResult.pageCrossed ? 1 : 0;
    }

    private andRotateRight() {
        this.A &= this.read(this.addrResult.address);
        this.setFlag(Flag.Carry, (this.A & 0x01) !== 0);
        this.A = (this.A >> 1) | (this.getFlag(Flag.Carry) ? 0x80 : 0);
        this.updateZN(this.A);
    }

    private compareXandA() {
        const value = this.read(this.addrResult.address);
        const temp = (this.A & this.X) - value;
        this.setFlag(Flag.Carry, (this.A & this.X) >= value);
        this.setFlag(Flag.Negative, (temp & 0x80) !== 0);
        this.setFlag(Flag.Zero, (temp & 0xFF) === 0);
        this.X = temp & 0xFF;
    }

    private storeAandXHigh() {
        const addr = this.addrResult.address;
        const high = (addr >> 8) & 0xFF;
        const value = this.A & this.X & (high + 1);
        this.write(addr, value);
    }

    private storeYHigh() {
        const addr = this.addrResult.address;
        const high = (addr >> 8) & 0xFF;
        const value = this.Y & (high + 1);
        this.write(addr, value);
    }

    private storeXHigh() {
        const addr = this.addrResult.address;
        const high = (addr >> 8) & 0xFF;
        const value = this.X & (high + 1);
        this.write(addr, value);
    }

    private transferAandXtoS() {
        const addr = this.addrResult.address;
        const high = (addr >> 8) & 0xFF;
        const value = this.A & this.X & (high + 1);
        this.write(addr, value);
        this.SP = this.A & this.X;
    }

    private loadAandXandS() {
        const value = this.read(this.addrResult.address) & this.SP;
        this.A = value;
        this.X = value;
        this.SP = value;
        this.updateZN(value);
    }

    private andWithCarry() {
        this.A &= this.read(this.addrResult.address);
        this.setFlag(Flag.Carry, (this.A & 0x80) !== 0);
        this.updateZN(this.A);
    }

    private andShiftRight() {
        this.A &= this.read(this.addrResult.address);
        this.setFlag(Flag.Carry, (this.A & 0x01) !== 0);
        this.A = this.A >> 1;
        this.updateZN(this.A);
    }

    private transferXandAnd() {
        this.A = this.X & this.read(this.addrResult.address);
        this.updateZN(this.A);
    }

    private storeXandAHigh() {
        const addr = this.addrResult.address;
        const high = (addr >> 8) & 0xFF;
        const value = this.X & this.A & (high + 1);
        this.write(addr, value);
    }

    private storeYandAHigh() {
        const addr = this.addrResult.address;
        const high = (addr >> 8) & 0xFF;
        const value = this.Y & this.A & (high + 1);
        this.write(addr, value);
    }

    triggerIRQ() {
        if (!this.getFlag(Flag.InterruptDisable)) {
            this.push((this.PC >> 8) & 0xFF);
            this.push(this.PC & 0xFF);
            this.push(this.SR | Flag.Unused);
            this.setFlag(Flag.InterruptDisable, true);
            this.PC = this.read16(0xFFFE);
            this.cycles += 7;
        }
    }

    triggerNMI() {
        this.push((this.PC >> 8) & 0xFF);
        this.push(this.PC & 0xFF);
        this.push(this.SR | Flag.Unused);
        this.setFlag(Flag.InterruptDisable, true);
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