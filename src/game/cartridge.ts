export class NromCartridge {
    private prgRom: Uint8Array;
    private chrRom: Uint8Array;

    constructor(prgRom: Uint8Array, chrRom: Uint8Array) {
        this.prgRom = prgRom;
        this.chrRom = chrRom;
    }

    read(address: number): number {
        if (address >= 0x8000 && address < 0x10000) {
            // PRG ROM: 16KB or 32KB, mirrored if 16KB
            return this.prgRom[address & (this.prgRom.length - 1)];
        } else if (address < 0x2000) {
            // CHR ROM: 8KB
            return this.chrRom[address & 0x1FFF];
        }
        return 0;
    }

    write(address: number, value: number): void {
        // NROM has no writable registers
    }
}