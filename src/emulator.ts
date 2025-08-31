import { Nes } from './nes';
import { MemoryBus } from "./interfaces/memory-bus";
import { NromCartridge } from './game/cartridge';

export class Emulator {
    private bus: MemoryBus;

    constructor(prgRom: Uint8Array = new Uint8Array(0x4000), chrRom: Uint8Array = new Uint8Array(0x2000), mirroring: 'horizontal' | 'vertical' = 'horizontal') {
        const cartridge = new NromCartridge(prgRom, chrRom);
        this.bus = new Nes(cartridge, mirroring);
    }

    stepFrame() {
        const frameCycles = 29781; // NTSC frame (~89,343 PPU dots / 3)
        const cpu = (this.bus as Nes).getCpu();
        const ppu = (this.bus as Nes).getPpu();
        const apu = (this.bus as Nes).getApu();
        const endCycles = cpu.getCycles() + frameCycles;
        while (cpu.getCycles() < endCycles) {
            const cpuCycles = cpu.step();
            ppu.step(cpuCycles); // Call the PPU's step method
            apu.step(cpuCycles); // Call the APU's step method
        }
    }
}