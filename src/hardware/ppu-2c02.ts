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

    // Latched scroll values
    private latchedVramAddr: number = 0;
    private latchedFineX: number = 0;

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
        this.latchedVramAddr = 0;
        this.latchedFineX = 0;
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

        const totalPpuCyclesPerFrame = 89342; // 262 * 341

        if (this.cycles >= totalPpuCyclesPerFrame) {
            this.cycles -= totalPpuCyclesPerFrame;
            this.scanline = 0;
            this.isVBlank = false;
            this.ppustatus &= ~0x80; // Clear VBlank flag
            // Latch scroll values at frame start
            this.latchedVramAddr = this.vramAddr;
            this.latchedFineX = this.fineX;
            this.frame++;
            // console.log(`PPU: Frame ${this.frame} completed, vramAddr=0x${this.latchedVramAddr.toString(16)}, fineX=${this.latchedFineX}`);
        }

        // Update scanline based on total cycles
        const currentScanline = Math.floor((this.cycles % totalPpuCyclesPerFrame) / 341);
        if (currentScanline !== this.scanline) {
            this.scanline = currentScanline;
            if (this.scanline === 241 && !this.isVBlank) {
                this.isVBlank = true;
                this.ppustatus |= 0x80; // Set VBlank flag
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
        // console.log(`PPU Write 0x${(0x2000 + address).toString(16)}: value=0x${value.toString(16)}`);
        switch (address) {
            case 0x0: // PPUCTRL
                this.ppuctrl = value;
                this.tempAddr = (this.tempAddr & ~0x0C00) | ((value & 0x3) << 10);
                break;
            case 0x1: // PPUMASK
                this.ppumask = value;
                // console.log(`PPUMASK: 0x${this.ppumask.toString(16)}`);
                break;
            case 0x3: // OAMADDR
                this.oamaddr = value;
                break;
            case 0x4: // OAMDATA
                this.oam[this.oamaddr] = value;
                this.oamaddr = (this.oamaddr + 1) & 0xFF; // Increment and wrap
                // console.log(`OAMDATA: addr=0x${this.oamaddr.toString(16)}, value=0x${value.toString(16)}`);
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
                // console.log(`PPUSCROLL: fineX=${this.fineX}, tempAddr=0x${this.tempAddr.toString(16)}`);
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
                // console.log(`PPUADDR: vramAddr=0x${this.vramAddr.toString(16)}`);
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
            return (this.bus as any).cartridge.read(address);
        } else if (address >= 0x3F00) {
            return this.palette[address & 0x1F];
        } else if (address >= 0x2000 && address < 0x3000) {
            return this.vram[this.getMirroredNametableAddress(address)];
        }
        return 0;
    }

    private writeVram(address: number, value: number): void {
        address &= 0x3FFF;
        if (address < 0x2000) {
            return; // Ignore CHR ROM writes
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

    renderFrame(): ImageData | null {
        if (!(this.ppumask & 0x18)) { // Neither background nor sprite rendering enabled
            // console.log(`No rendering: ppumask=0x${this.ppumask.toString(16)}`);
            return null;
        }

        const imageData = new ImageData(256, 240);
        const data = imageData.data;
        const patternBase = (this.ppuctrl & 0x10) ? 0x1000 : 0x0000; // Background pattern table
        const spritePatternBase = (this.ppuctrl & 0x08) ? 0x1000 : 0x0000; // Sprite pattern table
        const spriteHeight = 8; // Force 8x8 sprites for simplicity

        // Background rendering
        if (this.ppumask & 0x08) {
            const fineX = this.latchedFineX;
            const baseNt = (this.latchedVramAddr >> 10) & 0x3; // Bits 10-11
            const ntOffset = baseNt << 10;
            const ntAddr = 0x2000 | ntOffset;
            const attrAddr = ntAddr + 0x3C0;

            for (let screenY = 0; screenY < 240; screenY++) {
                const tileY = Math.floor(screenY / 8); // No vertical scroll
                const py = screenY % 8;

                for (let screenX = 0; screenX < 256; screenX++) {
                    const totalPixelX = (screenX + fineX) % 256; // Horizontal scroll
                    const tileX = Math.floor(totalPixelX / 8) % 32;
                    const px = totalPixelX % 8;

                    // Fetch tile and attribute
                    const tileIndex = this.readVram(ntAddr + tileY * 32 + tileX);
                    const tileAddr = patternBase + tileIndex * 16;
                    const attrX = Math.floor(tileX / 4);
                    const attrY = Math.floor(tileY / 4);
                    const attrByte = this.readVram(attrAddr + attrY * 8 + attrX);
                    const quadX = (tileX % 4 >= 2) ? 1 : 0;
                    const quadY = (tileY % 4 >= 2) ? 1 : 0;
                    const attrShift = (quadY * 2 + quadX) * 2;
                    const palHigh = (attrByte >> attrShift) & 0x03;

                    // Decode pixel
                    const lowByte = this.readVram(tileAddr + py);
                    const highByte = this.readVram(tileAddr + py + 8);
                    const bitLow = (lowByte >> (7 - px)) & 0x01;
                    const bitHigh = (highByte >> (7 - px)) & 0x01;
                    const palIdx = (bitHigh << 1) | bitLow;

                    // Set background pixel
                    const colorIdx = palIdx === 0 ? 0 : (palHigh * 4 + palIdx);
                    const color = this.getColor(this.palette[colorIdx & 0x1F]);
                    const idx = (screenY * 256 + screenX) * 4;
                    data[idx] = color.r;
                    data[idx + 1] = color.g;
                    data[idx + 2] = color.b;
                    data[idx + 3] = 255;
                }
            }
        }

        // Sprite rendering
        if (this.ppumask & 0x10) {
            // console.log(`Sprite rendering enabled, ppumask=0x${this.ppumask.toString(16)}`);
            for (let i = 252; i >= 0; i -= 4) { // Reverse order (sprite 0 on top)
                const spriteY = this.oam[i] + 1; // Standard NES Y offset
                const tileIndex = this.oam[i + 1];
                const attributes = this.oam[i + 2];
                const spriteX = this.oam[i + 3];
                const palHigh = (attributes & 0x03) + 4; // Sprite palettes at 0x10-0x1F
                const flipH = (attributes & 0x40) !== 0;
                const flipV = (attributes & 0x80) !== 0;

                // Log sprite data for first few sprites
                if (i >= 240) {
                    // console.log(`Sprite ${63 - i / 4}: Y=${spriteY}, Tile=${tileIndex}, Attr=0x${attributes.toString(16)}, X=${spriteX}`);
                }

                // Relaxed bounds check
                if (spriteY > 239 || spriteY <= -spriteHeight || spriteX >= 256 || spriteX <= -8) {
                    continue;
                }

                const tileAddr = spritePatternBase + tileIndex * 16;
                for (let py = 0; py < spriteHeight; py++) {
                    const screenY = spriteY + py;
                    if (screenY < 0 || screenY >= 240) continue;

                    const tilePy = flipV ? (spriteHeight - 1 - py) : py;
                    const lowByte = this.readVram(tileAddr + tilePy);
                    const highByte = this.readVram(tileAddr + tilePy + 8);

                    for (let px = 0; px < 8; px++) {
                        const screenX = spriteX + px;
                        if (screenX < 0 || screenX >= 256) continue;

                        const tilePx = flipH ? (7 - px) : px;
                        const bitLow = (lowByte >> (7 - tilePx)) & 0x01;
                        const bitHigh = (highByte >> (7 - tilePx)) & 0x01;
                        const palIdx = (bitHigh << 1) | bitLow;

                        if (palIdx === 0) continue; // Transparent pixel

                        const idx = (screenY * 256 + screenX) * 4;
                        const color = this.getColor(this.palette[(palHigh * 4 + palIdx) & 0x1F]);
                        data[idx] = color.r;
                        data[idx + 1] = color.g;
                        data[idx + 2] = color.b;
                        data[idx + 3] = 255;
                    }
                }
            }
        }

        // console.log(`Rendered frame ${this.frame}, vramAddr=0x${this.latchedVramAddr.toString(16)}, fineX=${this.latchedFineX}, ppumask=0x${this.ppumask.toString(16)}`);
        return imageData;
    }

    private getColor(index: number): { r: number; g: number; b: number } {
        return palette[index & 0x3F] || { r: 0, g: 0, b: 0 };
    }
}