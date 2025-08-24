import { Cpu2A03 } from './hardware/cpu-2a03';
import { Ppu2C02 } from './hardware/ppu-2c02';
import { Apu2A03 } from './hardware/apu-2a03';
import { NromCartridge } from './hardware/cartridge';

export interface MemoryBus {
    read(address: number): number;
    write(address: number, value: number): void;
}

export class Nes implements MemoryBus {
    private ram: Uint8Array = new Uint8Array(0x0800); // 2KB RAM
    private cpu: Cpu2A03;
    private ppu: Ppu2C02;
    private apu: Apu2A03;
    private cartridge: NromCartridge;

    constructor(cartridge: NromCartridge, mirroring: 'horizontal' | 'vertical') {
        this.cartridge = cartridge;
        this.cpu = new Cpu2A03(this);
        this.ppu = new Ppu2C02(this, this.cpu, mirroring);
        this.apu = new Apu2A03(this);
    }

    read(address: number): number {
        address &= 0xFFFF;
        if (address < 0x2000) {
            return this.ram[address & 0x07FF];
        } else if (address < 0x4000) {
            return this.ppu.read(address & 0x2007);
        } else if (address >= 0x4000 && address <= 0x4017) {
            return this.apu.read(address);
        } else if (address >= 0x8000) {
            return this.cartridge.read(address);
        }
        return 0; // Open bus
    }

    write(address: number, value: number): void {
        address &= 0xFFFF;
        value &= 0xFF;
        if (address < 0x2000) {
            this.ram[address & 0x07FF] = value;
        } else if (address < 0x4000) {
            this.ppu.write(address & 0x2007, value);
        } else if (address === 0x4014) {
            // OAM DMA
            const startAddr = value << 8; // CPU address (value * 256)
            for (let i = 0; i < 256; i++) {
                this.ppu.write(0x2004, this.read(startAddr + i));
            }
            // console.log(`OAMDMA: Transferred 256 bytes from 0x${startAddr.toString(16)} to OAM`);
        } else if (address >= 0x4000 && address <= 0x4017) {
            this.apu.write(address, value);
        } else if (address >= 0x8000) {
            this.cartridge.write(address, value);
        }
    }

    getCpu(): Cpu2A03 {
        return this.cpu;
    }

    getPpu(): Ppu2C02 {
        return this.ppu;
    }

    getApu(): Apu2A03 {
        return this.apu;
    }
}