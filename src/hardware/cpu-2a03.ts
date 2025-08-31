import { MemoryBus } from "../interfaces/memory-bus";
import { AddressingMode, Opcode, Flag, Register } from "../interfaces/op-code";
import { getInstructionExecutor } from "../util/cpu-instructions";
import opcodesData from '../data/opcodes.json';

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

            const execFn = getInstructionExecutor(this, instruction);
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

    private read(address: number): number {
        return this.bus.read(address & 0xFFFF);
    }

    private write(address: number, value: number) {
        this.bus.write(address & 0xFFFF, value & 0xFF);
    }

    private read16(address: number): number {
        const lo = this.read(address);
        const hi = this.read((address + 1) & 0xFFFF);
        return (hi << 8) | lo;
    }

    private push(value: number) {
        this.write(0x0100 + this.SP, value);
        this.SP = (this.SP - 1) & 0xFF;
    }

    private pull(): number {
        this.SP = (this.SP + 1) & 0xFF;
        return this.read(0x0100 + this.SP);
    }

    // Flag helpers
    private updateZN(value: number) {
        this.SR = (this.SR & ~0x82) | (value === 0 ? Flag.Zero : 0) | (value & Flag.Negative);
    }

    public setFlag(flag: Flag, value: boolean) {
        this.SR = value ? (this.SR | flag) : (this.SR & ~flag);
    }

    private getFlag(flag: Flag): boolean {
        return (this.SR & flag) !== 0;
    }

    // Instruction utilities
    public load(register: Register) {
        const value = this.read(this.addrResult.address);
        this[register] = value;
        this.updateZN(value);
    }

    public store(register: Register) {
        this.write(this.addrResult.address, this[register]);
    }

    public compare(register: Register) {
        const value = this.read(this.addrResult.address);
        const result = this[register] - value;
        this.setFlag(Flag.Carry, this[register] >= (value & 0xFF));
        this.updateZN(result & 0xFF);
    }

    public transfer(source: Register, dest: Register, updateFlags: boolean = true) {
        this[dest] = this[source];
        if (updateFlags && dest !== Register.SP) {
            this.updateZN(this[dest]);
        }
    }

    public increment(register: Register) {
        this[register] = (this[register] + 1) & 0xFF;
        this.updateZN(this[register]);
    }

    public decrement(register: Register) {
        this[register] = (this[register] - 1) & 0xFF;
        this.updateZN(this[register]);
    }

    public incrementMemory() {
        const addr = this.addrResult.address;
        const value = (this.read(addr) + 1) & 0xFF;
        this.write(addr, value);
        this.updateZN(value);
    }

    public decrementMemory() {
        const addr = this.addrResult.address;
        const value = (this.read(addr) - 1) & 0xFF;
        this.write(addr, value);
        this.updateZN(value);
    }

    public addWithCarry() {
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

    public subtractWithCarry() {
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

    public logicalAnd() {
        this.A &= this.read(this.addrResult.address);
        this.updateZN(this.A);
    }

    public logicalOr() {
        this.A |= this.read(this.addrResult.address);
        this.updateZN(this.A);
    }

    public exclusiveOr() {
        this.A ^= this.read(this.addrResult.address);
        this.updateZN(this.A);
    }

    public arithmeticShiftLeft() {
        const addr = this.addrResult.address;
        let value = addr === -1 ? this.A : this.read(addr);
        this.setFlag(Flag.Carry, (value & 0x80) !== 0);
        value = (value << 1) & 0xFF;
        this.updateZN(value);
        if (addr === -1) this.A = value;
        else this.write(addr, value);
    }

    public logicalShiftRight() {
        const addr = this.addrResult.address;
        let value = addr === -1 ? this.A : this.read(addr);
        this.setFlag(Flag.Carry, (value & 0x01) !== 0);
        value = (value >> 1) & 0xFF;
        this.updateZN(value);
        if (addr === -1) this.A = value;
        else this.write(addr, value);
    }

    public rotateLeft() {
        const addr = this.addrResult.address;
        let value = addr === -1 ? this.A : this.read(addr);
        const carry = this.getFlag(Flag.Carry) ? 1 : 0;
        this.setFlag(Flag.Carry, (value & 0x80) !== 0);
        value = ((value << 1) | carry) & 0xFF;
        this.updateZN(value);
        if (addr === -1) this.A = value;
        else this.write(addr, value);
    }

    public rotateRight() {
        const addr = this.addrResult.address;
        let value = addr === -1 ? this.A : this.read(addr);
        const carry = this.getFlag(Flag.Carry) ? 0x80 : 0;
        this.setFlag(Flag.Carry, (value & 0x01) !== 0);
        value = ((value >> 1) | carry) & 0xFF;
        this.updateZN(value);
        if (addr === -1) this.A = value;
        else this.write(addr, value);
    }

    public bitTest() {
        const value = this.read(this.addrResult.address);
        this.setFlag(Flag.Zero, (this.A & value) === 0);
        this.setFlag(Flag.Negative, (value & 0x80) !== 0);
        this.setFlag(Flag.Overflow, (value & 0x40) !== 0);
    }

    public jump() {
        this.PC = this.addrResult.address;
    }

    public jumpSubroutine() {
        const ret = this.PC - 1;
        this.push((ret >> 8) & 0xFF);
        this.push(ret & 0xFF);
        this.PC = this.addrResult.address;
    }

    public returnSubroutine() {
        const lo = this.pull();
        const hi = this.pull();
        this.PC = ((hi << 8) | lo) + 1;
    }

    public returnInterrupt() {
        this.SR = this.pull() & 0xEF | Flag.Unused;
        const lo = this.pull();
        const hi = this.pull();
        this.PC = (hi << 8) | lo;
    }

    public break() {
        this.PC++;
        this.push((this.PC >> 8) & 0xFF);
        this.push(this.PC & 0xFF);
        this.push(this.SR | Flag.Break | Flag.Unused);
        this.setFlag(Flag.InterruptDisable, true);
        this.PC = this.read16(0xFFFE);
    }

    public noOperation() {
        // No operation
    }

    public branch(flag: Flag, expected: boolean) {
        const offset = this.read(this.PC++);
        if (this.getFlag(flag) === expected) {
            const oldPC = this.PC;
            this.PC = (this.PC + (offset < 0x80 ? offset : offset - 0x100)) & 0xFFFF;
            this.cycles += (oldPC & 0xFF00) !== (this.PC & 0xFF00) ? 2 : 1;
        }
    }

    public pushRegister(register: Register) {
        this.push(this[register]);
    }

    public pullRegister(register: Register) {
        this[register] = this.pull();
        this.updateZN(this[register]);
    }

    public pushStatus() {
        this.push(this.SR | Flag.Break | Flag.Unused);
    }

    public pullStatus() {
        this.SR = this.pull() & 0xEF | Flag.Unused;
    }

    // Unofficial instruction implementations
    public loadAandX() {
        const value = this.read(this.addrResult.address);
        this.A = value;
        this.X = value;
        this.updateZN(value);
    }

    public storeAandX() {
        const value = this.A & this.X;
        this.write(this.addrResult.address, value);
    }

    public decrementAndCompare() {
        const addr = this.addrResult.address;
        const value = (this.read(addr) - 1) & 0xFF;
        this.write(addr, value);
        const result = this.A - value;
        this.setFlag(Flag.Carry, this.A >= value);
        this.updateZN(result & 0xFF);
        this.cycles += this.addrResult.pageCrossed ? 1 : 0;
    }

    public incrementAndSubtract() {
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

    public shiftLeftOr() {
        const addr = this.addrResult.address;
        let value = this.read(addr);
        this.setFlag(Flag.Carry, (value & 0x80) !== 0);
        value = (value << 1) & 0xFF;
        this.write(addr, value);
        this.A |= value;
        this.updateZN(this.A);
        this.cycles += this.addrResult.pageCrossed ? 1 : 0;
    }

    public rotateLeftAnd() {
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

    public rotateRightAdd() {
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

    public andRotateRight() {
        this.A &= this.read(this.addrResult.address);
        this.setFlag(Flag.Carry, (this.A & 0x01) !== 0);
        this.A = (this.A >> 1) | (this.getFlag(Flag.Carry) ? 0x80 : 0);
        this.updateZN(this.A);
    }

    public compareXandA() {
        const value = this.read(this.addrResult.address);
        const temp = (this.A & this.X) - value;
        this.setFlag(Flag.Carry, (this.A & this.X) >= value);
        this.setFlag(Flag.Negative, (temp & 0x80) !== 0);
        this.setFlag(Flag.Zero, (temp & 0xFF) === 0);
        this.X = temp & 0xFF;
    }

    public storeAandXHigh() {
        const addr = this.addrResult.address;
        const high = (addr >> 8) & 0xFF;
        const value = this.A & this.X & (high + 1);
        this.write(addr, value);
    }

    public storeYHigh() {
        const addr = this.addrResult.address;
        const high = (addr >> 8) & 0xFF;
        const value = this.Y & (high + 1);
        this.write(addr, value);
    }

    public storeXHigh() {
        const addr = this.addrResult.address;
        const high = (addr >> 8) & 0xFF;
        const value = this.X & (high + 1);
        this.write(addr, value);
    }

    public transferAandXtoS() {
        const addr = this.addrResult.address;
        const high = (addr >> 8) & 0xFF;
        const value = this.A & this.X & (high + 1);
        this.write(addr, value);
        this.SP = this.A & this.X;
    }

    public loadAandXandS() {
        const value = this.read(this.addrResult.address) & this.SP;
        this.A = value;
        this.X = value;
        this.SP = value;
        this.updateZN(value);
    }

    public andWithCarry() {
        this.A &= this.read(this.addrResult.address);
        this.setFlag(Flag.Carry, (this.A & 0x80) !== 0);
        this.updateZN(this.A);
    }

    public andShiftRight() {
        this.A &= this.read(this.addrResult.address);
        this.setFlag(Flag.Carry, (this.A & 0x01) !== 0);
        this.A = this.A >> 1;
        this.updateZN(this.A);
    }

    public transferXandAnd() {
        this.A = this.X & this.read(this.addrResult.address);
        this.updateZN(this.A);
    }

    public storeXandAHigh() {
        const addr = this.addrResult.address;
        const high = (addr >> 8) & 0xFF;
        const value = this.X & this.A & (high + 1);
        this.write(addr, value);
    }

    public storeYandAHigh() {
        const addr = this.addrResult.address;
        const high = (addr >> 8) & 0xFF;
        const value = this.Y & this.A & (high + 1);
        this.write(addr, value);
    }

    public triggerIRQ() {
        if (!this.getFlag(Flag.InterruptDisable)) {
            this.push((this.PC >> 8) & 0xFF);
            this.push(this.PC & 0xFF);
            this.push(this.SR | Flag.Unused);
            this.setFlag(Flag.InterruptDisable, true);
            this.PC = this.read16(0xFFFE);
            this.cycles += 7;
        }
    }

    public triggerNMI() {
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