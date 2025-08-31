import { MemoryBus } from "../interfaces/memory-bus";
import { AddressingMode, Opcode, Flag, Register } from "../interfaces/op-code";
import { getInstructionExecutor } from "../util/cpu-instructions";
import { getAddressingMode } from "../util/cpu-addressing";
import { padHex, MemoryAccess } from "../util/helpers";
import opcodesData from '../data/opcodes.json';

export class Cpu2A03 {
    A: number = 0; // Accumulator
    X: number = 0; // X register
    Y: number = 0; // Y register
    private SP: number = 0xFF; // Stack pointer (0x0100–0x01FF)
    PC: number = 0; // Program counter
    SR: number = 0x34; // Status register (N V 1 B D I Z C), init with I=1, unused=1
    private cycles: number = 0; // Cycle counter
    addrResult: { address: number; pageCrossed: boolean } = { address: 0, pageCrossed: false }; // Public for cpu-addressing.ts
    public memory: MemoryAccess;
    private opcodes: { [key: number]: { exec: () => void; mode: () => void; bytes: number; cycles: number } } = {};

    constructor(bus: MemoryBus) {
        this.memory = new MemoryAccess(bus, () => this.SP, (value) => this.SP = value);
        this.initializeOpcodes();
        this.reset();
    }

    private initializeOpcodes() {
        for (const [opcodeStr, data] of Object.entries(opcodesData.opcodes as { [key: string]: Opcode })) {
            const opcode = parseInt(opcodeStr, 16);
            const { instruction, mode, bytes, cycles } = data;

            const execFn = getInstructionExecutor(this, instruction);
            const modeFn = getAddressingMode(this, mode);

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

    reset() {
        this.PC = this.memory.read16(0xFFFC); // Reset vector
        console.log(`CPU Reset: PC set to 0x${padHex(this.PC, 4)}`);
        this.SP = 0xFF;
        this.A = this.X = this.Y = 0;
        this.SR = 0x34; // I=1, unused bit 5=1
        this.cycles = 7;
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
        const value = this.memory.read(this.addrResult.address);
        this[register] = value;
        this.updateZN(value);
    }

    public store(register: Register) {
        this.memory.write(this.addrResult.address, this[register]);
    }

    public compare(register: Register) {
        const value = this.memory.read(this.addrResult.address);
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
        const value = (this.memory.read(addr) + 1) & 0xFF;
        this.memory.write(addr, value);
        this.updateZN(value);
    }

    public decrementMemory() {
        const addr = this.addrResult.address;
        const value = (this.memory.read(addr) - 1) & 0xFF;
        this.memory.write(addr, value);
        this.updateZN(value);
    }

    public addWithCarry() {
        if (this.getFlag(Flag.Decimal)) console.warn("Decimal mode set but ignored (NES)");
        const value = this.memory.read(this.addrResult.address);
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
        const value = this.memory.read(this.addrResult.address);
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
        this.A &= this.memory.read(this.addrResult.address);
        this.updateZN(this.A);
    }

    public logicalOr() {
        this.A |= this.memory.read(this.addrResult.address);
        this.updateZN(this.A);
    }

    public exclusiveOr() {
        this.A ^= this.memory.read(this.addrResult.address);
        this.updateZN(this.A);
    }

    public arithmeticShiftLeft() {
        const addr = this.addrResult.address;
        let value = addr === -1 ? this.A : this.memory.read(addr);
        this.setFlag(Flag.Carry, (value & 0x80) !== 0);
        value = (value << 1) & 0xFF;
        this.updateZN(value);
        if (addr === -1) this.A = value;
        else this.memory.write(addr, value);
    }

    public logicalShiftRight() {
        const addr = this.addrResult.address;
        let value = addr === -1 ? this.A : this.memory.read(addr);
        this.setFlag(Flag.Carry, (value & 0x01) !== 0);
        value = (value >> 1) & 0xFF;
        this.updateZN(value);
        if (addr === -1) this.A = value;
        else this.memory.write(addr, value);
    }

    public rotateLeft() {
        const addr = this.addrResult.address;
        let value = addr === -1 ? this.A : this.memory.read(addr);
        const carry = this.getFlag(Flag.Carry) ? 1 : 0;
        this.setFlag(Flag.Carry, (value & 0x80) !== 0);
        value = ((value << 1) | carry) & 0xFF;
        this.updateZN(value);
        if (addr === -1) this.A = value;
        else this.memory.write(addr, value);
    }

    public rotateRight() {
        const addr = this.addrResult.address;
        let value = addr === -1 ? this.A : this.memory.read(addr);
        const carry = this.getFlag(Flag.Carry) ? 0x80 : 0;
        this.setFlag(Flag.Carry, (value & 0x01) !== 0);
        value = ((value >> 1) | carry) & 0xFF;
        this.updateZN(value);
        if (addr === -1) this.A = value;
        else this.memory.write(addr, value);
    }

    public bitTest() {
        const value = this.memory.read(this.addrResult.address);
        this.setFlag(Flag.Zero, (this.A & value) === 0);
        this.setFlag(Flag.Negative, (value & 0x80) !== 0);
        this.setFlag(Flag.Overflow, (value & 0x40) !== 0);
    }

    public jump() {
        this.PC = this.addrResult.address;
    }

    public jumpSubroutine() {
        const ret = this.PC - 1;
        this.memory.push((ret >> 8) & 0xFF);
        this.memory.push(ret & 0xFF);
        this.PC = this.addrResult.address;
    }

    public returnSubroutine() {
        const lo = this.memory.pull();
        const hi = this.memory.pull();
        this.PC = ((hi << 8) | lo) + 1;
    }

    public returnInterrupt() {
        this.SR = this.memory.pull() & 0xEF | Flag.Unused;
        const lo = this.memory.pull();
        const hi = this.memory.pull();
        this.PC = (hi << 8) | lo;
    }

    public break() {
        this.PC++;
        this.memory.push((this.PC >> 8) & 0xFF);
        this.memory.push(this.PC & 0xFF);
        this.memory.push(this.SR | Flag.Break | Flag.Unused);
        this.setFlag(Flag.InterruptDisable, true);
        this.PC = this.memory.read16(0xFFFE);
    }

    public noOperation() {
        // No operation
    }

    public branch(flag: Flag, expected: boolean) {
        const offset = this.memory.read(this.PC++);
        if (this.getFlag(flag) === expected) {
            const oldPC = this.PC;
            this.PC = (this.PC + (offset < 0x80 ? offset : offset - 0x100)) & 0xFFFF;
            this.cycles += (oldPC & 0xFF00) !== (this.PC & 0xFF00) ? 2 : 1;
        }
    }

    public pushRegister(register: Register) {
        this.memory.push(this[register]);
    }

    public pullRegister(register: Register) {
        this[register] = this.memory.pull();
        this.updateZN(this[register]);
    }

    public pushStatus() {
        this.memory.push(this.SR | Flag.Break | Flag.Unused);
    }

    public pullStatus() {
        this.SR = this.memory.pull() & 0xEF | Flag.Unused;
    }

    // Unofficial instruction implementations
    public loadAandX() {
        const value = this.memory.read(this.addrResult.address);
        this.A = value;
        this.X = value;
        this.updateZN(value);
    }

    public storeAandX() {
        const value = this.A & this.X;
        this.memory.write(this.addrResult.address, value);
    }

    public decrementAndCompare() {
        const addr = this.addrResult.address;
        const value = (this.memory.read(addr) - 1) & 0xFF;
        this.memory.write(addr, value);
        const result = this.A - value;
        this.setFlag(Flag.Carry, this.A >= value);
        this.updateZN(result & 0xFF);
        this.cycles += this.addrResult.pageCrossed ? 1 : 0;
    }

    public incrementAndSubtract() {
        const addr = this.addrResult.address;
        const value = (this.memory.read(addr) + 1) & 0xFF;
        this.memory.write(addr, value);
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
        let value = this.memory.read(addr);
        this.setFlag(Flag.Carry, (value & 0x80) !== 0);
        value = (value << 1) & 0xFF;
        this.memory.write(addr, value);
        this.A |= value;
        this.updateZN(this.A);
        this.cycles += this.addrResult.pageCrossed ? 1 : 0;
    }

    public rotateLeftAnd() {
        const addr = this.addrResult.address;
        let value = this.memory.read(addr);
        const carry = this.getFlag(Flag.Carry) ? 1 : 0;
        this.setFlag(Flag.Carry, (value & 0x80) !== 0);
        value = ((value << 1) | carry) & 0xFF;
        this.memory.write(addr, value);
        this.A &= value;
        this.updateZN(this.A);
        this.cycles += this.addrResult.pageCrossed ? 1 : 0;
    }

    public rotateRightAdd() {
        const addr = this.addrResult.address;
        let value = this.memory.read(addr);
        const carry = this.getFlag(Flag.Carry) ? 0x80 : 0;
        this.setFlag(Flag.Carry, (value & 0x01) !== 0);
        value = ((value >> 1) | carry) & 0xFF;
        this.memory.write(addr, value);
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
        this.A &= this.memory.read(this.addrResult.address);
        this.setFlag(Flag.Carry, (this.A & 0x01) !== 0);
        this.A = (this.A >> 1) | (this.getFlag(Flag.Carry) ? 0x80 : 0);
        this.updateZN(this.A);
    }

    public compareXandA() {
        const value = this.memory.read(this.addrResult.address);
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
        this.memory.write(addr, value);
    }

    public storeYHigh() {
        const addr = this.addrResult.address;
        const high = (addr >> 8) & 0xFF;
        const value = this.Y & (high + 1);
        this.memory.write(addr, value);
    }

    public storeXHigh() {
        const addr = this.addrResult.address;
        const high = (addr >> 8) & 0xFF;
        const value = this.X & (high + 1);
        this.memory.write(addr, value);
    }

    public transferAandXtoS() {
        const addr = this.addrResult.address;
        const high = (addr >> 8) & 0xFF;
        const value = this.A & this.X & (high + 1);
        this.memory.write(addr, value);
        this.SP = this.A & this.X;
    }

    public loadAandXandS() {
        const value = this.memory.read(this.addrResult.address) & this.SP;
        this.A = value;
        this.X = value;
        this.SP = value;
        this.updateZN(value);
    }

    public andWithCarry() {
        this.A &= this.memory.read(this.addrResult.address);
        this.setFlag(Flag.Carry, (this.A & 0x80) !== 0);
        this.updateZN(this.A);
    }

    public andShiftRight() {
        this.A &= this.memory.read(this.addrResult.address);
        this.setFlag(Flag.Carry, (this.A & 0x01) !== 0);
        this.A = this.A >> 1;
        this.updateZN(this.A);
    }

    public transferXandAnd() {
        this.A = this.X & this.memory.read(this.addrResult.address);
        this.updateZN(this.A);
    }

    public storeXandAHigh() {
        const addr = this.addrResult.address;
        const high = (addr >> 8) & 0xFF;
        const value = this.X & this.A & (high + 1);
        this.memory.write(addr, value);
    }

    public storeYandAHigh() {
        const addr = this.addrResult.address;
        const high = (addr >> 8) & 0xFF;
        const value = this.Y & this.A & (high + 1);
        this.memory.write(addr, value);
    }

    public triggerIRQ() {
        if (!this.getFlag(Flag.InterruptDisable)) {
            this.memory.push((this.PC >> 8) & 0xFF);
            this.memory.push(this.PC & 0xFF);
            this.memory.push(this.SR | Flag.Unused);
            this.setFlag(Flag.InterruptDisable, true);
            this.PC = this.memory.read16(0xFFFE);
            this.cycles += 7;
        }
    }

    public triggerNMI() {
        this.memory.push((this.PC >> 8) & 0xFF);
        this.memory.push(this.PC & 0xFF);
        this.memory.push(this.SR | Flag.Unused);
        this.setFlag(Flag.InterruptDisable, true);
        this.PC = this.memory.read16(0xFFFA);
        this.cycles += 7;
    }

    step(): number {
        const startPC = this.PC;
        const opcode = this.memory.read(this.PC++);
        const inst = this.opcodes[opcode];
        if (!inst) {
            console.error(`Unhandled opcode: 0x${padHex(opcode, 2)} at 0x${padHex(startPC, 4)}`);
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
        return `PC:$${padHex(this.PC, 4)} A:$${padHex(this.A, 2)} ` +
            `X:$${padHex(this.X, 2)} Y:$${padHex(this.Y, 2)} ` +
            `SP:$${padHex(this.SP, 2)} SR:$${padHex(this.SR, 2)} ` +
            `Cycles:${this.cycles}`;
    }
}