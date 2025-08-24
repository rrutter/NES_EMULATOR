import { Cpu2A03 } from './cpu-2a03';
import palette from '../data/palette.json';

interface MemoryBus {
    read(address: number): number;
    write(address: number, value: number): void;
}

export class Ppu2C02 {
    private bus: MemoryBus;
    private cpu: Cpu2A03;

    // PPU Registers
    private ppuctrl: number = 0; // 0x2000
    private ppumask: number = 0; // Default to 0, let ROM set it
    private ppustatus: number = 0; // 0x2002
    private oamaddr: number = 0; // 0x2003
    private ppuscroll: number = 0; // 0x2005 (write-twice)
    private ppuaddr: number = 0; // 0x2006 (write-twice)
    private ppudata: number = 0; // 0x2007
    private scrollWriteToggle: boolean = false;
    private addrWriteToggle: boolean = false;
    private vramAddr: number = 0;
    private tempAddr: number = 0;
    private fineX: number = 0;

    // Memory
    private vram: Uint8Array = new Uint8Array(0x4000); // 16KB VRAM
    private oam: Uint8Array = new Uint8Array(256); // Sprite OAM
    private palette: Uint8Array = new Uint8Array(32); // Palette RAM

    private readBuffer: number = 0; // PPUDATA read buffer

    // Cycle and frame tracking
    private frame: number = 0;
    private scanline: number = 0;
    private cycles: number = 0; // Total PPU cycles
    private isVBlank: boolean = false;

    constructor(bus: MemoryBus, cpu: Cpu2A03) {
        this.bus = bus;
        this.cpu = cpu;
        this.reset();
    }

    reset() {
        this.ppuctrl = 0;
        this.ppumask = 0;
        this.ppustatus = 0;
        this.oamaddr = 0;
        this.ppuscroll = 0;
        this.ppuaddr = 0;
        this.ppudata = 0;
        this.scrollWriteToggle = false;
        this.addrWriteToggle = false;
        this.vramAddr = 0;
        this.tempAddr = 0;
        this.fineX = 0;
        this.cycles = 0;
        this.scanline = 0;
        this.frame = 0;
        this.isVBlank = false;
        this.vram.fill(0);
        this.oam.fill(0);
        this.palette.fill(0);
    }

    step(cpuCycles: number): void {
        const ppuCycles = cpuCycles * 3; // 3 PPU cycles per CPU cycle
        this.cycles += ppuCycles;
        //console.log(`PPU: Adding ${ppuCycles} cycles, Total Cycles ${this.cycles}`);

        const totalPpuCyclesPerFrame = 89342; // 262 * 341

        if (this.cycles >= totalPpuCyclesPerFrame) {
            this.cycles -= totalPpuCyclesPerFrame;
            this.scanline = 0;
            this.isVBlank = false;
            this.ppustatus &= ~0x80; // Clear VBlank flag at frame start
            this.renderFrame();
            this.frame++;
           // console.log(`PPU: Frame ${this.frame} completed, Remaining Cycles ${this.cycles}, ppumask: 0x${this.ppumask.toString(16)}`);
        }

        // Update scanline based on total cycles
        const currentScanline = Math.floor((this.cycles % totalPpuCyclesPerFrame) / 341);
        if (currentScanline !== this.scanline) {
            this.scanline = currentScanline;
            //console.log(`PPU: Advanced to Scanline ${this.scanline}, Cycles ${this.cycles % 341}, ppumask: 0x${this.ppumask.toString(16)}`);
            if (this.scanline === 241 && !this.isVBlank) {
                this.isVBlank = true;
                this.ppustatus |= 0x80; // Set VBlank flag
             //   console.log(`PPU: VBlank start, Frame ${this.frame}, ppustatus: 0x${this.ppustatus.toString(16)}`);
                if (this.ppuctrl & 0x80) this.cpu.triggerNMI(); // Trigger NMI if enabled
            }
        }
    }

    read(address: number): number {
        address &= 0x7; // Mirror 0x2000–0x3FFF to 0x2000–0x2007
        switch (address) {
            case 0x2: // PPUSTATUS
                const status = this.ppustatus;
                this.ppustatus &= ~0x80; // Clear VBlank flag on read
                this.scrollWriteToggle = false;
                this.addrWriteToggle = false;
               // console.log(`PPU Read: 0x2002 returned 0x${status.toString(16).padStart(2, '0')}`);
                return status;
            case 0x4: // OAMDATA
                return this.oam[this.oamaddr];
            case 0x7: // PPUDATA
                let data = this.readBuffer;
                this.readBuffer = this.readVram(this.vramAddr);
                if (this.vramAddr >= 0x3F00) {
                    data = this.readVram(this.vramAddr); // Direct read for palette
                }
                this.vramAddr += this.getAddrIncrement();
                return data;
            default:
                return 0; // Write-only or open bus
        }
    }

    write(address: number, value: number): void {
        address &= 0x7; // Mirror 0x2000–0x3FFF to 0x2000–0x2007
        value &= 0xFF;
       // console.log(`PPU Write: 0x${(0x2000 + address).toString(16).padStart(4, '0')} = 0x${value.toString(16).padStart(2, '0')}`);
        switch (address) {
            case 0x0: // PPUCTRL
                this.ppuctrl = value;
                this.tempAddr = (this.tempAddr & ~0x0C00) | ((value & 0x3) << 10);
                break;
            case 0x1: // PPUMASK
                this.ppumask = value;
                break;
            case 0x3: // OAMADDR
                this.oamaddr = value;
                break;
            case 0x4: // OAMDATA
                this.oam[this.oamaddr++] = value;
                break;
            case 0x5: // PPUSCROLL
                if (!this.scrollWriteToggle) {
                    this.fineX = value & 0x7;
                    this.tempAddr = (this.tempAddr & ~0x1F) | (value >> 3);
                    this.scrollWriteToggle = true;
                } else {
                    this.tempAddr = (this.tempAddr & ~0x73E0) | ((value & 0x7) << 12) | ((value >> 3) << 5);
                    this.scrollWriteToggle = false;
                }
                break;
            case 0x6: // PPUADDR
                if (!this.addrWriteToggle) {
                    this.tempAddr = (this.tempAddr & 0xFF) | ((value & 0x3F) << 8);
                    this.addrWriteToggle = true;
                } else {
                    this.tempAddr = (this.tempAddr & ~0xFF) | value;
                    this.vramAddr = this.tempAddr;
                    this.addrWriteToggle = false;
                }
                break;
            case 0x7: // PPUDATA
                this.writeVram(this.vramAddr, value);
                this.vramAddr += this.getAddrIncrement();
                break;
        }
    }

    private getAddrIncrement(): number {
        return (this.ppuctrl & 0x04) ? 32 : 1;
    }

    private readVram(address: number): number {
        address &= 0x3FFF;
        if (address >= 0x3F00) {
            return this.palette[address & 0x1F];
        }
        if (address >= 0x2000 && address < 0x3000) {
            address = this.mapNametable(address);
        }
        return this.vram[address];
    }

    private writeVram(address: number, value: number): void {
        address &= 0x3FFF;
        if (address >= 0x3F00) {
            this.palette[address & 0x1F] = value;
        } else if (address >= 0x2000 && address < 0x3000) {
            address = this.mapNametable(address);
        }
        this.vram[address] = value;
    }

    private mapNametable(address: number): number {
        const nametable = (this.ppuctrl & 0x03) << 10;
        return 0x2000 + ((address & 0x3FF) | nametable);
    }

    private renderFrame(): ImageData | null {
        if (!(this.ppumask & 0x18)) {
            this.frame++;
           // console.log(`Frame ${this.frame} completed (no rendering), ppumask: 0x${this.ppumask.toString(16)}`);
            return null;
        }

        const imageData = new ImageData(256, 240);
        const data = imageData.data;
        //console.log(`Rendering Frame ${this.frame}, vramAddr: 0x${this.vramAddr.toString(16).padStart(4, '0')}, palette[0]: ${JSON.stringify(this.getColor(this.palette[0]))}`);

        // Use the nametable at 0x2000 and palette data
        const baseNametableAddr = 0x2000;
        for (let y = 0; y < 30; y++) { // 30 tiles vertically (240 / 8)
            for (let x = 0; x < 32; x++) { // 32 tiles horizontally (256 / 8)
                const tileIndex = this.vram[baseNametableAddr + y * 32 + x] & 0xFF;
                // Simplified: Use the tile index as a palette index for now
                const paletteIndex = this.palette[tileIndex % 32] || 0; // Ensure valid index
                const color = this.getColor(paletteIndex);
                for (let py = 0; py < 8; py++) {
                    for (let px = 0; px < 8; px++) {
                        const pixelIndex = ((y * 8 + py) * 256 + (x * 8 + px)) * 4;
                        data[pixelIndex] = color.r;
                        data[pixelIndex + 1] = color.g;
                        data[pixelIndex + 2] = color.b;
                        data[pixelIndex + 3] = 255;
                    }
                }
            }
        }

        this.frame++;
        //console.log(`Rendered frame: ${this.frame}`);
        return imageData;
    }

    private getColor(index: number): { r: number; g: number; b: number } {
        return palette[index & 0x3F] || { r: 0, g: 0, b: 0 };
    }
}