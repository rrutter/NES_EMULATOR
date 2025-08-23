export class Cpu6502 {
    A: number = 0; // Accumulator
    X: number = 0; // X register
    Y: number = 0; // Y register
    SP: number = 0xFF; // Stack pointer (0x0100–0x01FF)
    PC: number = 0; // Program counter
    SR: number = 0x34; // Status register (N V - B D I Z C), init with I=1

    private memory: Uint8Array = new Uint8Array(0x10000); // 64KB memory (placeholder for NES bus)
    private cycles: number = 0; // Cycle counter for timing

    // Addressing mode results
    private addrResult: { address: number; pageCrossed: boolean } = { address: 0, pageCrossed: false };

    constructor() {
        this.reset();
    }

    // Reset: Load PC from vector, set initial state
    reset() {
        this.PC = this.read16(0xFFFC); // Reset vector
        this.SP = 0xFF;
        this.A = this.X = this.Y = 0;
        this.SR = 0x34; // I=1, unused bit 5=1
        this.cycles = 7; // Reset takes 7 cycles
    }

    // Memory access (replace with NES bus later)
    read(address: number): number {
        return this.memory[address & 0xFFFF];
    }

    write(address: number, value: number) {
        this.memory[address & 0xFFFF] = value & 0xFF;
    }

    read16(address: number): number {
        const lo = this.read(address);
        const hi = this.read(address + 1);
        return (hi << 8) | lo;
    }

    // Stack operations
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
        // 6502 bug: if low byte is 0xFF, high byte fetched from same page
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
        const value = this.read(this.addrResult.address);
        const carry = this.getFlag(0x01) ? 1 : 0;
        const sum = this.A + value + carry;
        const overflow = ((this.A ^ sum) & (value ^ sum) & 0x80) !== 0;
        this.A = sum & 0xFF;
        this.setFlag(0x01, sum > 0xFF); // Carry
        this.setFlag(0x40, overflow); // Overflow
        this.updateZN(this.A);
        this.cycles += this.addrResult.pageCrossed ? 1 : 0;
    }

    private SBC() {
        const value = this.read(this.addrResult.address);
        const oldA = this.A;
        const borrow = this.getFlag(0x01) ? 0 : 1;
        const result = this.A - value - borrow;
        const overflow = ((oldA ^ value) & (oldA ^ result) & 0x80) !== 0;
        this.A = result & 0xFF;
        this.setFlag(0x01, result >= 0); // Carry
        this.setFlag(0x40, overflow); // Overflow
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
        this.setFlag(0x02, (this.A & value) === 0); // Zero
        this.setFlag(0x80, value & 0x80); // Negative
        this.setFlag(0x40, value & 0x40); // Overflow
    }

    private CMP() {
        const value = this.read(this.addrResult.address);
        const result = this.A - value;
        this.setFlag(0x01, this.A >= value);
        this.updateZN(result & 0xFF);
    }

    private CPX() {
        const value = this.read(this.addrResult.address);
        const result = this.X - value;
        this.setFlag(0x01, this.X >= value);
        this.updateZN(result & 0xFF);
    }

    private CPY() {
        const value = this.read(this.addrResult.address);
        const result = this.Y - value;
        this.setFlag(0x01, this.Y >= value);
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
        this.setFlag(0x01, value & 0x01);
        value >>= 1;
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
        this.setFlag(0x01, value & 0x01);
        value = (value >> 1) | carry;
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
    private CLD() { this.setFlag(0x08, false); } // No-op in NES
    private CLI() { this.setFlag(0x04, false); }
    private CLV() { this.setFlag(0x40, false); }
    private SEC() { this.setFlag(0x01, true); }
    private SED() { this.setFlag(0x08, true); } // No-op in NES
    private SEI() { this.setFlag(0x04, true); }

    private JMP() {
        this.PC = this.addrResult.address;
    }

    private JSR() {
        const ret = this.PC - 1; // Push PC-1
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
        this.SR = this.pull() & 0xEF | 0x20; // Clear B, set unused bit
        const lo = this.pull();
        const hi = this.pull();
        this.PC = (hi << 8) | lo;
    }

    private BRK() {
        this.PC++;
        this.push((this.PC >> 8) & 0xFF);
        this.push(this.PC & 0xFF);
        this.push(this.SR | 0x30); // Set B and unused bit
        this.setFlag(0x04, true); // Set I
        this.PC = this.read16(0xFFFE);
    }

    private NOP() {
        // No operation
    }

    private branch(flag: number, expected: boolean, offset: number) {
        if (this.getFlag(flag) === expected) {
            const oldPC = this.PC;
            this.PC = (this.PC + (offset < 0x80 ? offset : offset - 0x100)) & 0xFFFF;
            this.cycles += (oldPC & 0xFF00) !== (this.PC & 0xFF00) ? 2 : 1;
        }
    }

    private BEQ() { this.branch(0x02, true, this.read(this.PC++)); }
    private BNE() { this.branch(0x02, false, this.read(this.PC++)); }
    private BCS() { this.branch(0x01, true, this.read(this.PC++)); }
    private BCC() { this.branch(0x01, false, this.read(this.PC++)); }
    private BMI() { this.branch(0x80, true, this.read(this.PC++)); }
    private BPL() { this.branch(0x80, false, this.read(this.PC++)); }
    private BVS() { this.branch(0x40, true, this.read(this.PC++)); }
    private BVC() { this.branch(0x40, false, this.read(this.PC++)); }

    private PHA() { this.push(this.A); }
    private PLA() { this.A = this.pull(); this.updateZN(this.A); }
    private PHP() { this.push(this.SR | 0x30); }
    private PLP() { this.SR = this.pull() & 0xEF | 0x20; }

    // Interrupt handling
    triggerNMI() {
        this.push((this.PC >> 8) & 0xFF);
        this.push(this.PC & 0xFF);
        this.push(this.SR | 0x30);
        this.setFlag(0x04, true);
        this.PC = this.read16(0xFFFA);
        this.cycles += 7;
    }

    triggerIRQ() {
        if (!this.getFlag(0x04)) { // Only if I flag clear
            this.push((this.PC >> 8) & 0xFF);
            this.push(this.PC & 0xFF);
            this.push(this.SR | 0x30);
            this.setFlag(0x04, true);
            this.PC = this.read16(0xFFFE);
            this.cycles += 7;
        }
    }

    // Opcode table (opcode -> { instruction, addressing mode, bytes, base cycles })
    private opcodes: { [opcode: number]: { exec: () => void; mode: () => void; bytes: number; cycles: number } } = {
        // ADC
        0x69: { exec: () => this.ADC(), mode: () => this.addrImmediate(), bytes: 2, cycles: 2 },
        0x65: { exec: () => this.ADC(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 3 },
        0x75: { exec: () => this.ADC(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 4 },
        0x6D: { exec: () => this.ADC(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 4 },
        0x7D: { exec: () => this.ADC(), mode: () => this.addrAbsoluteX(), bytes: 3, cycles: 4 },
        0x79: { exec: () => this.ADC(), mode: () => this.addrAbsoluteY(), bytes: 3, cycles: 4 },
        0x61: { exec: () => this.ADC(), mode: () => this.addrIndexedIndirect(), bytes: 2, cycles: 6 },
        0x71: { exec: () => this.ADC(), mode: () => this.addrIndirectIndexed(), bytes: 2, cycles: 5 },
        // AND
        0x29: { exec: () => this.AND(), mode: () => this.addrImmediate(), bytes: 2, cycles: 2 },
        0x25: { exec: () => this.AND(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 3 },
        0x35: { exec: () => this.AND(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 4 },
        0x2D: { exec: () => this.AND(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 4 },
        0x3D: { exec: () => this.AND(), mode: () => this.addrAbsoluteX(), bytes: 3, cycles: 4 },
        0x39: { exec: () => this.AND(), mode: () => this.addrAbsoluteY(), bytes: 3, cycles: 4 },
        0x21: { exec: () => this.AND(), mode: () => this.addrIndexedIndirect(), bytes: 2, cycles: 6 },
        0x31: { exec: () => this.AND(), mode: () => this.addrIndirectIndexed(), bytes: 2, cycles: 5 },
        // ASL
        0x0A: { exec: () => { this.addrResult.address = -1; this.ASL(); }, mode: () => {}, bytes: 1, cycles: 2 },
        0x06: { exec: () => this.ASL(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 5 },
        0x16: { exec: () => this.ASL(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 6 },
        0x0E: { exec: () => this.ASL(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 6 },
        0x1E: { exec: () => this.ASL(), mode: () => this.addrAbsoluteX(), bytes: 3, cycles: 7 },
        // ... Add remaining opcodes (BIT, branches, CMP, etc.) similarly
        // Example for JMP
        0x4C: { exec: () => this.JMP(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 3 },
        0x6C: { exec: () => this.JMP(), mode: () => this.addrIndirect(), bytes: 3, cycles: 5 },
        // ... Complete table (see reference: https://www.masswerk.at/6502/6502_instruction_set.html)
    };

    // Execution step
    step(): number {
        const opcode = this.read(this.PC++);
        const inst = this.opcodes[opcode];
        if (!inst) throw new Error(`Invalid opcode: 0x${opcode.toString(16).padStart(2, '0')}`);
        this.cycles += inst.cycles;
        inst.mode();
        inst.exec();
        return inst.cycles;
    }

    // Run for a number of cycles (for NES frame timing)
    run(cycles: number): number {
        const endCycles = this.cycles + cycles;
        while (this.cycles < endCycles) {
            this.step();
        }
        return this.cycles;
    }

    // Get current cycle count
    getCycles(): number {
        return this.cycles;
    }
}