import sys
data = open('src/game/smb.nes','rb').read()
prg = data[16:16+0x8000]
def b(a): return prg[a-0x8000]
def w(a): return b(a)|(b(a+1)<<8)
ops = {
 0x00:('BRK',1),0x20:('JSR',3),0x40:('RTI',1),0x60:('RTS',1),0x4C:('JMP',3),0x6C:('JMPi',3),
 0x10:('BPL',2),0x30:('BMI',2),0x50:('BVC',2),0x70:('BVS',2),0x90:('BCC',2),0xB0:('BCS',2),0xD0:('BNE',2),0xF0:('BEQ',2),
 0xA9:('LDA#',2),0xA5:('LDAz',2),0xAD:('LDA',3),0xBD:('LDAx',3),0xB9:('LDAy',3),0xA1:('LDAix',2),0xB1:('LDAiy',2),
 0xA2:('LDX#',2),0xA6:('LDXz',2),0xAE:('LDX',3),0xA0:('LDY#',2),0xA4:('LDYz',2),0xAC:('LDY',3),
 0x85:('STAz',2),0x8D:('STA',3),0x9D:('STAx',3),0x99:('STAy',3),0x81:('STAix',2),0x91:('STAiy',2),
 0x86:('STXz',2),0x8E:('STX',3),0x84:('STYz',2),0x8C:('STY',3),
 0x29:('AND#',2),0x25:('ANDz',2),0x2D:('AND',3),0x09:('ORA#',2),0x05:('ORAz',2),0x0D:('ORA',3),
 0x49:('EOR#',2),0x45:('EORz',2),0x4D:('EOR',3),0xC9:('CMP#',2),0xC5:('CMPz',2),0xCD:('CMP',3),
 0xE0:('CPX#',2),0xC0:('CPY#',2),0x69:('ADC#',2),0x65:('ADCz',2),0x6D:('ADC',3),0xE9:('SBC#',2),0xE5:('SBCz',2),0xED:('SBC',3),
 0x0A:('ASL',1),0x06:('ASLz',2),0x0E:('ASL',3),0x4A:('LSR',1),0x46:('LSRz',2),0x4E:('LSR',3),
 0x2A:('ROL',1),0x26:('ROLz',2),0x2E:('ROL',3),0x6A:('ROR',1),0x66:('RORz',2),0x6E:('ROR',3),
 0xE6:('INCz',2),0xEE:('INC',3),0xC6:('DECz',2),0xCE:('DEC',3),0xE8:('INX',1),0xC8:('INY',1),0xCA:('DEX',1),0x88:('DEY',1),
 0xAA:('TAX',1),0x8A:('TXA',1),0xA8:('TAY',1),0x98:('TYA',1),0xBA:('TSX',1),0x9A:('TXS',1),
 0x48:('PHA',1),0x68:('PLA',1),0x08:('PHP',1),0x28:('PLP',1),0xEA:('NOP',1),
 0x18:('CLC',1),0x38:('SEC',1),0x58:('CLI',1),0x78:('SEI',1),0xB8:('CLV',1),0xD8:('CLD',1),0xF8:('SED',1),
 0x24:('BITz',2),0x2C:('BIT',3),
}
def disasm(start, count):
    a = start
    for _ in range(count):
        o = b(a)
        name, ln = ops.get(o, ('???', 1))
        operand = ' '.join(f'{b(a+i):02X}' for i in range(1, ln))
        print(f'{a:04X}: {o:02X} {operand:6s} {name}')
        a += ln

if __name__ == '__main__':
    disasm(int(sys.argv[1], 16), int(sys.argv[2]))
