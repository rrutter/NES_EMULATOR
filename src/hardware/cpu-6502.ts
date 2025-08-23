export class Cpu6502 {
    A: number = 0;
    X: number = 0;
    Y: number = 0;
    SP: number = 0xFF;
    PC: number = 0x0000;
    SR: number = 0;

    memory: Uint8Array = new Uint8Array(0x10000); // 64KB memory

    // Memory access
    read(address: number): number {
        return this.memory[address];
    }

    write(address: number, value: number) {
        this.memory[address] = value & 0xFF;
    }

    // Stack operations
    push(value: number) {
        this.memory[0x0100 + this.SP] = value;
        this.SP = (this.SP - 1) & 0xFF;
    }

    pull(): number {
        this.SP = (this.SP + 1) & 0xFF;
        return this.memory[0x0100 + this.SP];
    }

    // Flag helpers
    updateZN(value: number) {
        this.SR = (this.SR & ~0x82) | (value === 0 ? 0x02 : 0) | (value & 0x80);
    }

    // Instructions
    NOP() { this.PC += 1; }

    LDA(value: number) {
        this.A = value;
        this.updateZN(this.A);
        this.PC += 2;
    }

    STA(address: number) {
        this.write(address, this.A);
        this.PC += 2;
    }

    ADC(value: number) {
        const carry = this.SR & 0x01;
        const result = this.A + value + carry;
        const overflow = (~(this.A ^ value) & (this.A ^ result)) & 0x80;

        this.A = result & 0xFF;
        this.SR = (this.SR & ~0x01) | (result > 0xFF ? 0x01 : 0); // Carry
        this.SR = (this.SR & ~0x40) | (overflow ? 0x40 : 0);      // Overflow
        this.updateZN(this.A);
        this.PC += 2;
    }

    SBC(value: number) {
        const carry = (this.SR & 0x01) ? 0 : 1;
        const result = this.A - value - carry;
        this.A = result & 0xFF;
        this.updateZN(this.A);
        this.SR = (this.SR & ~0x01) | (result >= 0 ? 0x01 : 0); // Carry
        this.PC += 2;
    }

    INC(address: number) {
        const value = (this.read(address) + 1) & 0xFF;
        this.write(address, value);
        this.updateZN(value);
    }

    DEC(address: number) {
        const value = (this.read(address) - 1) & 0xFF;
        this.write(address, value);
        this.updateZN(value);
    }

    JMP(address: number) {
        this.PC = address;
    }

    branch(condition: boolean, offset: number) {
        if (condition) {
            this.PC += (offset < 0x80 ? offset : offset - 0x100);
        }
    }

    // Branch instructions
    BEQ(offset: number) { this.branch((this.SR & 0x02) !== 0, offset); }
    BNE(offset: number) { this.branch((this.SR & 0x02) === 0, offset); }
    BMI(offset: number) { this.branch((this.SR & 0x80) !== 0, offset); }
    BPL(offset: number) { this.branch((this.SR & 0x80) === 0, offset); }
    BCS(offset: number) { this.branch((this.SR & 0x01) !== 0, offset); }
    BCC(offset: number) { this.branch((this.SR & 0x01) === 0, offset); }
    BVS(offset: number) { this.branch((this.SR & 0x40) !== 0, offset); }
    BVC(offset: number) { this.branch((this.SR & 0x40) === 0, offset); }

    // Stack instructions
    PHA() { this.push(this.A); }
    PLA() { this.A = this.pull(); this.updateZN(this.A); }
    PHP() { this.push(this.SR | 0x30); }
    PLP() { this.SR = this.pull() & 0xEF | 0x20; }

    // Flag instructions
    CLC() { this.SR &= ~0x01; }
    SEC() { this.SR |= 0x01; }
    CLI() { this.SR &= ~0x04; }
    SEI() { this.SR |= 0x04; }
    CLV() { this.SR &= ~0x40; }
    CLD() { this.SR &= ~0x08; }
    SED() { this.SR |= 0x08; }

    // Register transfers
    TAX() { this.X = this.A; this.updateZN(this.X); }
    TXA() { this.A = this.X; this.updateZN(this.A); }
    TAY() { this.Y = this.A; this.updateZN(this.Y); }
    TYA() { this.A = this.Y; this.updateZN(this.A); }
    TSX() { this.X = this.SP; this.updateZN(this.X); }
    TXS() { this.SP = this.X; }

    // Interrupts
    BRK() {
        this.PC++;
        this.push((this.PC >> 8) & 0xFF);
        this.push(this.PC & 0xFF);
        this.push(this.SR | 0x10);
        this.SR |= 0x04;
        this.PC = this.read(0xFFFE) | (this.read(0xFFFF) << 8);
    }

    RTS() {
        const lo = this.pull();
        const hi = this.pull();
        this.PC = ((hi << 8) | lo) + 1;
    }

    RTI() {
        this.SR = this.pull();
        const lo = this.pull();
        const hi = this.pull();
        this.PC = (hi << 8) | lo;
    }

    // Missing loads/stores
    LDX(value: number) { this.X = value; this.updateZN(this.X); this.PC += 2; }
    LDY(value: number) { this.Y = value; this.updateZN(this.Y); this.PC += 2; }
    STX(address: number) { this.write(address, this.X); this.PC += 2; }
    STY(address: number) { this.write(address, this.Y); this.PC += 2; }

    // Comparisons
    CMP(value: number) {
        const result = this.A - value;
        this.SR = (this.SR & ~0x01) | (this.A >= value ? 0x01 : 0);
        this.updateZN(result & 0xFF);
        this.PC += 2;
    }

    CPX(value: number) {
        const result = this.X - value;
        this.SR = (this.SR & ~0x01) | (this.X >= value ? 0x01 : 0);
        this.updateZN(result & 0xFF);
        this.PC += 2;
    }

    CPY(value: number) {
        const result = this.Y - value;
        this.SR = (this.SR & ~0x01) | (this.Y >= value ? 0x01 : 0);
        this.updateZN(result & 0xFF);
        this.PC += 2;
    }
}