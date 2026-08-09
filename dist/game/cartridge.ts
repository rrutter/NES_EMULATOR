import { Cartridge, Mirroring } from '../interfaces/cartridge';

/**
 * Mapper 0 (NROM). Baseline implementation — cartridge-agent extends this
 * module with the full mapper suite; keep `createCartridge` as the entry point.
 */
export class NromCartridge implements Cartridge {
    private prgRom: Uint8Array;
    private chr: Uint8Array; // CHR ROM or CHR RAM
    private chrIsRam: boolean;
    private mirroring: Mirroring;

    constructor(prgRom: Uint8Array, chrRom: Uint8Array | null, mirroring: Mirroring) {
        this.prgRom = prgRom;
        this.chrIsRam = !chrRom || chrRom.length === 0;
        this.chr = this.chrIsRam ? new Uint8Array(0x2000) : chrRom!;
        this.mirroring = mirroring;
    }

    cpuRead(address: number): number {
        if (address >= 0x8000) {
            // 16KB or 32KB PRG ROM; 16KB mirrored at 0xC000.
            return this.prgRom[(address - 0x8000) % this.prgRom.length];
        }
        return 0; // No PRG RAM on plain NROM
    }

    cpuWrite(_address: number, _value: number): void {
        // NROM has no writable registers
    }

    ppuRead(address: number): number {
        return this.chr[address & 0x1FFF];
    }

    ppuWrite(address: number, value: number): void {
        if (this.chrIsRam) {
            this.chr[address & 0x1FFF] = value;
        }
    }

    getMirroring(): Mirroring {
        return this.mirroring;
    }
}

/**
 * Parse an iNES / NES 2.0 ROM image and build the right cartridge.
 * Currently only mapper 0 (NROM); cartridge-agent adds mappers 1, 2, 3, 4.
 */
export function createCartridge(romBytes: Uint8Array): Cartridge {
    if (romBytes.length < 16 ||
        romBytes[0] !== 0x4E || romBytes[1] !== 0x45 || romBytes[2] !== 0x53 || romBytes[3] !== 0x1A) {
        throw new Error('Not an iNES ROM (bad magic)');
    }
    const prgBanks = romBytes[4];
    const chrBanks = romBytes[5];
    const flags6 = romBytes[6];
    const flags7 = romBytes[7];
    const mapper = (flags6 >> 4) | (flags7 & 0xF0);
    const hasTrainer = (flags6 & 0x04) !== 0;
    const mirroring: Mirroring = (flags6 & 0x08) ? 'four-screen'
        : (flags6 & 0x01) ? 'vertical' : 'horizontal';

    let offset = 16 + (hasTrainer ? 512 : 0);
    const prgSize = prgBanks * 0x4000;
    const chrSize = chrBanks * 0x2000;
    const prgRom = romBytes.slice(offset, offset + prgSize);
    offset += prgSize;
    const chrRom = chrSize ? romBytes.slice(offset, offset + chrSize) : null;

    switch (mapper) {
        case 0:
            return new NromCartridge(prgRom, chrRom, mirroring);
        default:
            throw new Error(`Unsupported mapper ${mapper} (only NROM/0 so far)`);
    }
}
