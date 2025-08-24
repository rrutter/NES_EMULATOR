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

    private mirroring: 'horizontal' | 'vertical' = 'horizontal'; // Default; set from ROM header

    constructor(bus: MemoryBus, cpu: Cpu2A03, mirroring: 'horizontal' | 'vertical' = 'horizontal') {
        this.bus = bus;
        this.cpu = cpu;
        this.mirroring = mirroring;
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
                // console.log(`PPU: VBlank start, Frame ${this.frame}, ppustatus: 0x${this.ppustatus.toString(16)}`);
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
        if (address < 0x2000) {
            // Fetch from cartridge CHR ROM (pattern tables)
            return (this.bus as any).cartridge.read(address);
        } else if (address >= 0x3F00) {
            return this.palette[address & 0x1F];
        } else if (address >= 0x2000 && address < 0x3000) {
            // Nametables with mirroring
            return this.vram[this.getMirroredNametableAddress(address)];
        }
        // Mirrors or invalid: return 0
        return 0;
    }

    private writeVram(address: number, value: number): void {
        address &= 0x3FFF;
        if (address < 0x2000) {
            // Ignore writes to CHR ROM (read-only for NROM)
            return;
        } else if (address >= 0x3F00) {
            this.palette[address & 0x1F] = value;
        } else if (address >= 0x2000 && address < 0x3000) {
            this.vram[this.getMirroredNametableAddress(address)] = value;
        }
    }

    private getMirroredNametableAddress(address: number): number {
        const baseAddress = address - 0x2000;
        const tableIndex = Math.floor(baseAddress / 0x400);
        let mirroredTable: number;
        if (this.mirroring === 'vertical') {
            mirroredTable = [0, 0, 1, 1][tableIndex]; // 2000/2800 -> 0, 2400/2C00 -> 1
        } else { // horizontal
            mirroredTable = [0, 1, 0, 1][tableIndex]; // 2000/2400 -> 0, 2800/2C00 -> 1
        }
        const offset = baseAddress % 0x400;
        return 0x2000 + (mirroredTable * 0x400) + offset;
    }

    private renderFrame(): ImageData | null {
        if (!(this.ppumask & 0x18)) { // No background or sprite rendering enabled
            this.frame++;
            // console.log(`Frame ${this.frame} completed (no rendering), ppumask: 0x${this.ppumask.toString(16)}`);
            return null;
        }

        const imageData = new ImageData(256, 240);
        const data = imageData.data;

        // Base nametable from PPUCTRL (bits 0-1)
        const baseNametable = (this.ppuctrl & 0x03) << 10;
        const ntAddr = 0x2000 | baseNametable;
        const attrAddr = ntAddr + 0x3C0; // Attribute table
        const patternBase = (this.ppuctrl & 0x10) ? 0x1000 : 0x0000; // Background pattern table select

        for (let y = 0; y < 30; y++) {
            for (let x = 0; x < 32; x++) {
                const tileIndex = this.readVram(ntAddr + y * 32 + x);
                const tileAddr = patternBase + tileIndex * 16;

                // Get attribute byte for palette high bits
                const attrX = Math.floor(x / 4);
                const attrY = Math.floor(y / 4);
                const attrByte = this.readVram(attrAddr + attrY * 8 + attrX);
                const quadY = (y % 4 >= 2) ? 1 : 0;
                const quadX = (x % 4 >= 2) ? 1 : 0;
                const attrShift = (quadY * 2 + quadX) * 2;
                const palHigh = (attrByte >> attrShift) & 0x03;

                // Decode 8x8 tile
                for (let py = 0; py < 8; py++) {
                    const lowByte = this.readVram(tileAddr + py);
                    const highByte = this.readVram(tileAddr + py + 8);
                    for (let px = 0; px < 8; px++) {
                        const bitLow = (lowByte >> (7 - px)) & 0x01;
                        const bitHigh = (highByte >> (7 - px)) & 0x01;
                        const palIdx = (bitHigh << 1) | bitLow;

                        // Color: 0 is transparent (universal BG), else from palette
                        const colorIdx = (palIdx === 0) ? 0 : (palHigh * 4 + palIdx);
                        const color = this.getColor(this.palette[colorIdx & 0x1F]);

                        // Set pixel
                        const pixelX = x * 8 + px;
                        const pixelY = y * 8 + py;
                        const idx = (pixelY * 256 + pixelX) * 4;
                        data[idx] = color.r;
                        data[idx + 1] = color.g;
                        data[idx + 2] = color.b;
                        data[idx + 3] = 255;
                    }
                }
            }
        }

        this.frame++;
        // console.log(`Rendered frame: ${this.frame}`);
        return imageData;
    }

    private getColor(index: number): { r: number; g: number; b: number } {
        return palette[index & 0x3F] || { r: 0, g: 0, b: 0 };
    }
}