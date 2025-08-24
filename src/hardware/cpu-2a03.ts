interface MemoryBus {
    read(address: number): number;
    write(address: number, value: number): void;
}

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

    constructor(bus: MemoryBus) {
        this.bus = bus;
        this.reset();
    }

    // Helper to pad hex strings (replaces padStart)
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
    private CLD() { this.setFlag(0x08, false); } // Sets flag but no effect in NES
    private CLI() { this.setFlag(0x04, false); }
    private CLV() { this.setFlag(0x40, false); }
    private SEC() { this.setFlag(0x01, true); }
    private SED() { this.setFlag(0x08, true); } // Sets flag but no effect in NES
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
        this.push(this.SR | 0x30); // Set B=1 and unused bit=1
        this.setFlag(0x04, true); // Set I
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
            this.push(this.SR | 0x20); // B=0, unused=1
            this.setFlag(0x04, true);
            this.PC = this.read16(0xFFFE);
            this.cycles += 7;
        }
    }

    // Opcode table
    private opcodes: { [key: number]: { exec: () => void; mode: () => void; bytes: number; cycles: number } } = {
        0x00: { exec: () => this.BRK(), mode: () => {}, bytes: 1, cycles: 7 },
        0x01: { exec: () => this.ORA(), mode: () => this.addrIndexedIndirect(), bytes: 2, cycles: 6 },
        0x05: { exec: () => this.ORA(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 3 },
        0x06: { exec: () => this.ASL(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 5 },
        0x08: { exec: () => this.PHP(), mode: () => {}, bytes: 1, cycles: 3 },
        0x09: { exec: () => this.ORA(), mode: () => this.addrImmediate(), bytes: 2, cycles: 2 },
        0x0A: { exec: () => { this.addrResult.address = -1; this.ASL(); }, mode: () => {}, bytes: 1, cycles: 2 },
        0x0D: { exec: () => this.ORA(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 4 },
        0x0E: { exec: () => this.ASL(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 6 },
        0x10: { exec: () => this.BPL(), mode: () => {}, bytes: 2, cycles: 2 },
        0x11: { exec: () => this.ORA(), mode: () => this.addrIndirectIndexed(), bytes: 2, cycles: 5 },
        0x15: { exec: () => this.ORA(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 4 },
        0x16: { exec: () => this.ASL(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 6 },
        0x18: { exec: () => this.CLC(), mode: () => {}, bytes: 1, cycles: 2 },
        0x19: { exec: () => this.ORA(), mode: () => this.addrAbsoluteY(), bytes: 3, cycles: 4 },
        0x1D: { exec: () => this.ORA(), mode: () => this.addrAbsoluteX(), bytes: 3, cycles: 4 },
        0x1E: { exec: () => this.ASL(), mode: () => this.addrAbsoluteX(), bytes: 3, cycles: 7 },
        0x20: { exec: () => this.JSR(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 6 },
        0x21: { exec: () => this.AND(), mode: () => this.addrIndexedIndirect(), bytes: 2, cycles: 6 },
        0x24: { exec: () => this.BIT(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 3 },
        0x25: { exec: () => this.AND(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 3 },
        0x26: { exec: () => this.ROL(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 5 },
        0x28: { exec: () => this.PLP(), mode: () => {}, bytes: 1, cycles: 4 },
        0x29: { exec: () => this.AND(), mode: () => this.addrImmediate(), bytes: 2, cycles: 2 },
        0x2A: { exec: () => { this.addrResult.address = -1; this.ROL(); }, mode: () => {}, bytes: 1, cycles: 2 },
        0x2C: { exec: () => this.BIT(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 4 },
        0x2D: { exec: () => this.AND(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 4 },
        0x2E: { exec: () => this.ROL(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 6 },
        0x30: { exec: () => this.BMI(), mode: () => {}, bytes: 2, cycles: 2 },
        0x31: { exec: () => this.AND(), mode: () => this.addrIndirectIndexed(), bytes: 2, cycles: 5 },
        0x35: { exec: () => this.AND(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 4 },
        0x36: { exec: () => this.ROL(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 6 },
        0x38: { exec: () => this.SEC(), mode: () => {}, bytes: 1, cycles: 2 },
        0x39: { exec: () => this.AND(), mode: () => this.addrAbsoluteY(), bytes: 3, cycles: 4 },
        0x3D: { exec: () => this.AND(), mode: () => this.addrAbsoluteX(), bytes: 3, cycles: 4 },
        0x3E: { exec: () => this.ROL(), mode: () => this.addrAbsoluteX(), bytes: 3, cycles: 7 },
        0x40: { exec: () => this.RTI(), mode: () => {}, bytes: 1, cycles: 6 },
        0x41: { exec: () => this.EOR(), mode: () => this.addrIndexedIndirect(), bytes: 2, cycles: 6 },
        0x45: { exec: () => this.EOR(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 3 },
        0x46: { exec: () => this.LSR(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 5 },
        0x48: { exec: () => this.PHA(), mode: () => {}, bytes: 1, cycles: 3 },
        0x49: { exec: () => this.EOR(), mode: () => this.addrImmediate(), bytes: 2, cycles: 2 },
        0x4A: { exec: () => { this.addrResult.address = -1; this.LSR(); }, mode: () => {}, bytes: 1, cycles: 2 },
        0x4C: { exec: () => this.JMP(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 3 },
        0x4D: { exec: () => this.EOR(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 4 },
        0x4E: { exec: () => this.LSR(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 6 },
        0x50: { exec: () => this.BVC(), mode: () => {}, bytes: 2, cycles: 2 },
        0x51: { exec: () => this.EOR(), mode: () => this.addrIndirectIndexed(), bytes: 2, cycles: 5 },
        0x55: { exec: () => this.EOR(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 4 },
        0x56: { exec: () => this.LSR(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 6 },
        0x58: { exec: () => this.CLI(), mode: () => {}, bytes: 1, cycles: 2 },
        0x59: { exec: () => this.EOR(), mode: () => this.addrAbsoluteY(), bytes: 3, cycles: 4 },
        0x5D: { exec: () => this.EOR(), mode: () => this.addrAbsoluteX(), bytes: 3, cycles: 4 },
        0x5E: { exec: () => this.LSR(), mode: () => this.addrAbsoluteX(), bytes: 3, cycles: 7 },
        0x60: { exec: () => this.RTS(), mode: () => {}, bytes: 1, cycles: 6 },
        0x61: { exec: () => this.ADC(), mode: () => this.addrIndexedIndirect(), bytes: 2, cycles: 6 },
        0x65: { exec: () => this.ADC(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 3 },
        0x66: { exec: () => this.ROR(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 5 },
        0x68: { exec: () => this.PLA(), mode: () => {}, bytes: 1, cycles: 4 },
        0x69: { exec: () => this.ADC(), mode: () => this.addrImmediate(), bytes: 2, cycles: 2 },
        0x6A: { exec: () => { this.addrResult.address = -1; this.ROR(); }, mode: () => {}, bytes: 1, cycles: 2 },
        0x6C: { exec: () => this.JMP(), mode: () => this.addrIndirect(), bytes: 3, cycles: 5 },
        0x6D: { exec: () => this.ADC(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 4 },
        0x6E: { exec: () => this.ROR(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 6 },
        0x70: { exec: () => this.BVS(), mode: () => {}, bytes: 2, cycles: 2 },
        0x71: { exec: () => this.ADC(), mode: () => this.addrIndirectIndexed(), bytes: 2, cycles: 5 },
        0x75: { exec: () => this.ADC(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 4 },
        0x76: { exec: () => this.ROR(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 6 },
        0x78: { exec: () => this.SEI(), mode: () => {}, bytes: 1, cycles: 2 },
        0x79: { exec: () => this.ADC(), mode: () => this.addrAbsoluteY(), bytes: 3, cycles: 4 },
        0x7D: { exec: () => this.ADC(), mode: () => this.addrAbsoluteX(), bytes: 3, cycles: 4 },
        0x7E: { exec: () => this.ROR(), mode: () => this.addrAbsoluteX(), bytes: 3, cycles: 7 },
        0x81: { exec: () => this.STA(), mode: () => this.addrIndexedIndirect(), bytes: 2, cycles: 6 },
        0x84: { exec: () => this.STY(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 3 },
        0x85: { exec: () => this.STA(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 3 },
        0x86: { exec: () => this.STX(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 3 },
        0x88: { exec: () => this.DEY(), mode: () => {}, bytes: 1, cycles: 2 },
        0x8A: { exec: () => this.TXA(), mode: () => {}, bytes: 1, cycles: 2 },
        0x8C: { exec: () => this.STY(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 4 },
        0x8D: { exec: () => this.STA(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 4 },
        0x8E: { exec: () => this.STX(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 4 },
        0x90: { exec: () => this.BCC(), mode: () => {}, bytes: 2, cycles: 2 },
        0x91: { exec: () => this.STA(), mode: () => this.addrIndirectIndexed(), bytes: 2, cycles: 6 },
        0x94: { exec: () => this.STY(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 4 },
        0x95: { exec: () => this.STA(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 4 },
        0x96: { exec: () => this.STX(), mode: () => this.addrZeroPageY(), bytes: 2, cycles: 4 },
        0x98: { exec: () => this.TYA(), mode: () => {}, bytes: 1, cycles: 2 },
        0x99: { exec: () => this.STA(), mode: () => this.addrAbsoluteY(), bytes: 3, cycles: 5 },
        0x9A: { exec: () => this.TXS(), mode: () => {}, bytes: 1, cycles: 2 },
        0x9D: { exec: () => this.STA(), mode: () => this.addrAbsoluteX(), bytes: 3, cycles: 5 },
        0xA0: { exec: () => this.LDY(), mode: () => this.addrImmediate(), bytes: 2, cycles: 2 },
        0xA1: { exec: () => this.LDA(), mode: () => this.addrIndexedIndirect(), bytes: 2, cycles: 6 },
        0xA2: { exec: () => this.LDX(), mode: () => this.addrImmediate(), bytes: 2, cycles: 2 },
        0xA4: { exec: () => this.LDY(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 3 },
        0xA5: { exec: () => this.LDA(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 3 },
        0xA6: { exec: () => this.LDX(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 3 },
        0xA8: { exec: () => this.TAY(), mode: () => {}, bytes: 1, cycles: 2 },
        0xA9: { exec: () => this.LDA(), mode: () => this.addrImmediate(), bytes: 2, cycles: 2 },
        0xAA: { exec: () => this.TAX(), mode: () => {}, bytes: 1, cycles: 2 },
        0xAC: { exec: () => this.LDY(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 4 },
        0xAD: { exec: () => this.LDA(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 4 },
        0xAE: { exec: () => this.LDX(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 4 },
        0xB0: { exec: () => this.BCS(), mode: () => {}, bytes: 2, cycles: 2 },
        0xB1: { exec: () => this.LDA(), mode: () => this.addrIndirectIndexed(), bytes: 2, cycles: 5 },
        0xB4: { exec: () => this.LDY(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 4 },
        0xB5: { exec: () => this.LDA(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 4 },
        0xB6: { exec: () => this.LDX(), mode: () => this.addrZeroPageY(), bytes: 2, cycles: 4 },
        0xB8: { exec: () => this.CLV(), mode: () => {}, bytes: 1, cycles: 2 },
        0xB9: { exec: () => this.LDA(), mode: () => this.addrAbsoluteY(), bytes: 3, cycles: 4 },
        0xBA: { exec: () => this.TSX(), mode: () => {}, bytes: 1, cycles: 2 },
        0xBC: { exec: () => this.LDY(), mode: () => this.addrAbsoluteX(), bytes: 3, cycles: 4 },
        0xBD: { exec: () => this.LDA(), mode: () => this.addrAbsoluteX(), bytes: 3, cycles: 4 },
        0xBE: { exec: () => this.LDX(), mode: () => this.addrAbsoluteY(), bytes: 3, cycles: 4 },
        0xC0: { exec: () => this.CPY(), mode: () => this.addrImmediate(), bytes: 2, cycles: 2 },
        0xC1: { exec: () => this.CMP(), mode: () => this.addrIndexedIndirect(), bytes: 2, cycles: 6 },
        0xC4: { exec: () => this.CPY(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 3 },
        0xC5: { exec: () => this.CMP(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 3 },
        0xC6: { exec: () => this.DEC(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 5 },
        0xC8: { exec: () => this.INY(), mode: () => {}, bytes: 1, cycles: 2 },
        0xC9: { exec: () => this.CMP(), mode: () => this.addrImmediate(), bytes: 2, cycles: 2 },
        0xCA: { exec: () => this.DEX(), mode: () => {}, bytes: 1, cycles: 2 },
        0xCC: { exec: () => this.CPY(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 4 },
        0xCD: { exec: () => this.CMP(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 4 },
        0xCE: { exec: () => this.DEC(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 6 },
        0xD0: { exec: () => this.BNE(), mode: () => {}, bytes: 2, cycles: 2 },
        0xD1: { exec: () => this.CMP(), mode: () => this.addrIndirectIndexed(), bytes: 2, cycles: 5 },
        0xD5: { exec: () => this.CMP(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 4 },
        0xD6: { exec: () => this.DEC(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 6 },
        0xD8: { exec: () => this.CLD(), mode: () => {}, bytes: 1, cycles: 2 },
        0xD9: { exec: () => this.CMP(), mode: () => this.addrAbsoluteY(), bytes: 3, cycles: 4 },
        0xDD: { exec: () => this.CMP(), mode: () => this.addrAbsoluteX(), bytes: 3, cycles: 4 },
        0xDE: { exec: () => this.DEC(), mode: () => this.addrAbsoluteX(), bytes: 3, cycles: 7 },
        0xE0: { exec: () => this.CPX(), mode: () => this.addrImmediate(), bytes: 2, cycles: 2 },
        0xE1: { exec: () => this.SBC(), mode: () => this.addrIndexedIndirect(), bytes: 2, cycles: 6 },
        0xE4: { exec: () => this.CPX(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 3 },
        0xE5: { exec: () => this.SBC(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 3 },
        0xE6: { exec: () => this.INC(), mode: () => this.addrZeroPage(), bytes: 2, cycles: 5 },
        0xE8: { exec: () => this.INX(), mode: () => {}, bytes: 1, cycles: 2 },
        0xE9: { exec: () => this.SBC(), mode: () => this.addrImmediate(), bytes: 2, cycles: 2 },
        0xEA: { exec: () => this.NOP(), mode: () => {}, bytes: 1, cycles: 2 },
        0xEC: { exec: () => this.CPX(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 4 },
        0xED: { exec: () => this.SBC(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 4 },
        0xEE: { exec: () => this.INC(), mode: () => this.addrAbsolute(), bytes: 3, cycles: 6 },
        0xF0: { exec: () => this.BEQ(), mode: () => {}, bytes: 2, cycles: 2 },
        0xF1: { exec: () => this.SBC(), mode: () => this.addrIndirectIndexed(), bytes: 2, cycles: 5 },
        0xF5: { exec: () => this.SBC(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 4 },
        0xF6: { exec: () => this.INC(), mode: () => this.addrZeroPageX(), bytes: 2, cycles: 6 },
        0xF8: { exec: () => this.SED(), mode: () => {}, bytes: 1, cycles: 2 },
        0xF9: { exec: () => this.SBC(), mode: () => this.addrAbsoluteY(), bytes: 3, cycles: 4 },
        0xFD: { exec: () => this.SBC(), mode: () => this.addrAbsoluteX(), bytes: 3, cycles: 4 },
        0xFE: { exec: () => this.INC(), mode: () => this.addrAbsoluteX(), bytes: 3, cycles: 7 },
    };

    triggerNMI() {
      //  console.log('NMI triggered at PC=0x' + this.PC.toString(16).padStart(4, '0'));
        this.push((this.PC >> 8) & 0xFF);
        this.push(this.PC & 0xFF);
        this.push(this.SR | 0x20); // Set B=0, unused=1
        this.setFlag(0x04, true); // Set I flag
        this.PC = this.read16(0xFFFA); // NMI vector
        this.cycles += 7;
    }

    step(): number {
        const startPC = this.PC;
        const opcode = this.read(this.PC++);
        const inst = this.opcodes[opcode];
        if (!inst) {
            console.log(`Unhandled opcode: 0x${opcode.toString(16).padStart(2, '0')} at 0x${startPC.toString(16).padStart(4, '0')}`);
        } else {
            //console.log(`Executing: 0x${opcode.toString(16).padStart(2, '0')} at 0x${startPC.toString(16).padStart(4, '0')}`);
        }
        inst.mode();
        inst.exec();
        const usedCycles = inst.cycles + (this.addrResult.pageCrossed ? 1 : 0);
        this.cycles += usedCycles;
        return usedCycles;
    }

    // Run for a number of cycles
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

    // Debugging
    toString(): string {
        return `PC:$${this.padHex(this.PC, 4)} A:$${this.padHex(this.A, 2)} ` +
            `X:$${this.padHex(this.X, 2)} Y:$${this.padHex(this.Y, 2)} ` +
            `SP:$${this.padHex(this.SP, 2)} SR:$${this.padHex(this.SR, 2)} ` +
            `Cycles:${this.cycles}`;
    }
}