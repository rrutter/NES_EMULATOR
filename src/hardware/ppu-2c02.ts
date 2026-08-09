import palette from '../data/palette.json';
import { Cartridge, Mirroring } from '../interfaces/cartridge';
import { Logger } from "../util/logger";

export class Ppu2C02 {
    private cartridge: Cartridge;
    private onNmi: () => void;
    private logger: Logger;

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

    // Framebuffer: RGBA, 256x240
    private frameBuffer: Uint8ClampedArray = new Uint8ClampedArray(256 * 240 * 4);

    constructor(cartridge: Cartridge, onNmi: () => void) {
        this.cartridge = cartridge;
        this.onNmi = onNmi;
        this.logger = new Logger('PPU', 1); // Create internal Logger with PPU prefix
        this.reset();
    }

    getFrameCount(): number {
        return this.frame;
    }

    private getMirroring(): Mirroring {
        return this.cartridge.getMirroring();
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
            this.latchedVramAddr = this.tempAddr; // Latch at frame start
            this.latchedFineX = this.fineX;
            this.frame++;
            this.logger.log(1, `Frame ${this.frame}: latchedVramAddr=0x${this.latchedVramAddr.toString(16)}, fineX=${this.latchedFineX}`);
        }

        const currentScanline = Math.floor((this.cycles % totalPpuCyclesPerFrame) / 341);
        if (currentScanline !== this.scanline) {
            this.scanline = currentScanline;
            this.logger.log(2, `Scanline changed to ${this.scanline}`);
            if (this.scanline === 241 && !this.isVBlank) {
                this.isVBlank = true;
                this.ppustatus |= 0x80; // Set VBlank flag
                this.logger.log(1, `VBlank started at frame ${this.frame}, scanline ${this.scanline}`);
                if (this.ppuctrl & 0x80) {
                    this.onNmi();
                    this.logger.log(1, `NMI triggered at frame ${this.frame}`);
                }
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
        this.logger.log(3, `PPU Write 0x${(0x2000 + address).toString(16)}: value=0x${value.toString(16)}`);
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
                this.oam[this.oamaddr] = value;
                this.oamaddr = (this.oamaddr + 1) & 0xFF; // Increment and wrap
                this.logger.log(3, `OAM Write Frame ${this.frame}: addr=0x${this.oamaddr.toString(16)}, value=0x${value.toString(16)}`);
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
                this.logger.log(3, `PPUSCROLL Frame ${this.frame}: fineX=${this.fineX}, tempAddr=0x${this.tempAddr.toString(16)}`);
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
                this.logger.log(3, `PPUADDR: vramAddr=0x${this.vramAddr.toString(16)}`);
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
            return this.cartridge.ppuRead(address);
        } else if (address >= 0x3F00) {
            const palIndex = address & 0x1F;
            if (palIndex >= 0x10 && (palIndex % 4 === 0)) {
                return this.palette[palIndex - 0x10]; // Mirror palette entries
            }
            return this.palette[palIndex];
        } else if (address >= 0x2000 && address < 0x3000) {
            return this.vram[this.getMirroredNametableAddress(address)];
        }
        return 0;
    }

    private writeVram(address: number, value: number): void {
        address &= 0x3FFF;
        if (address < 0x2000) {
            this.cartridge.ppuWrite(address, value); // CHR-RAM when present
            return;
        } else if (address >= 0x3F00) {
            const palIndex = address & 0x1F;
            if (palIndex >= 0x10 && (palIndex % 4 === 0)) {
                this.palette[palIndex - 0x10] = value; // Mirror palette entries
            }
            this.palette[palIndex] = value;
            this.logger.log(3, `Palette write Frame ${this.frame}: addr=0x${address.toString(16)}, value=0x${value.toString(16)}`);
        } else if (address >= 0x2000 && address < 0x3000) {
            this.vram[this.getMirroredNametableAddress(address)] = value;
            this.logger.log(3, `VRAM write Frame ${this.frame}: addr=0x${address.toString(16)}, value=0x${value.toString(16)}`);
        }
    }

    private getMirroredNametableAddress(address: number): number {
        const baseAddress = address - 0x2000;
        const tableIndex = Math.floor(baseAddress / 0x400);
        let mirroredTable: number;
        if (this.getMirroring() === 'vertical') {
            mirroredTable = [0, 0, 1, 1][tableIndex]; // 2000/2800 -> 0, 2400/2C00 -> 1
        } else { // horizontal
            mirroredTable = [0, 1, 0, 1][tableIndex]; // 2000/2400 -> 0, 2800/2C00 -> 1
        }
        const offset = baseAddress % 0x400;
        return 0x2000 + (mirroredTable * 0x400) + offset;
    }

    /**
     * Decodes a background pixel from pattern table data.
     * @param tileAddrPattern Base address of the tile in the pattern table
     * @param px X position within the tile (0-7)
     * @param py Y position within the tile (0-7)
     * @returns Palette index (0-3)
     */
    private decodeBackgroundPixel(tileAddrPattern: number, px: number, py: number): number {
        const lowByte = this.readVram(tileAddrPattern + py);
        const highByte = this.readVram(tileAddrPattern + py + 8);
        const bitLow = (lowByte >> (7 - px)) & 0x01;
        const bitHigh = (highByte >> (7 - px)) & 0x01;
        return (bitHigh << 1) | bitLow;
    }

    /**
     * Decodes a sprite pixel from pattern table data.
     * @param tileAddr Base address of the sprite tile in the pattern table
     * @param px X position within the sprite (0-7)
     * @param py Y position within the sprite (0-7)
     * @param flipH Whether to flip horizontally
     * @param flipV Whether to flip vertically
     * @returns Palette index (0-3)
     */
    private decodeSpritePixel(tileAddr: number, px: number, py: number, flipH: boolean, flipV: boolean): number {
        const tilePy = flipV ? (7 - py) : py;
        const tilePx = flipH ? (7 - px) : px;
        const lowByte = this.readVram(tileAddr + tilePy);
        const highByte = this.readVram(tileAddr + tilePy + 8);
        const bitLow = (lowByte >> (7 - tilePx)) & 0x01;
        const bitHigh = (highByte >> (7 - tilePx)) & 0x01;
        return (bitHigh << 1) | bitLow;
    }

    /**
     * Sets a pixel's color in the ImageData buffer.
     * @param data ImageData buffer
     * @param screenX X position on screen
     * @param screenY Y position on screen
     * @param colorIdx Palette color index
     */
    private setPixelColor(data: Uint8ClampedArray, screenX: number, screenY: number, colorIdx: number): void {
        const color = this.getColor(colorIdx);
        const idx = (screenY * 256 + screenX) * 4;
        data[idx] = color.r;
        data[idx + 1] = color.g;
        data[idx + 2] = color.b;
        data[idx + 3] = 255;
    }

    /**
     * Renders the background layer of the frame.
     * @param data ImageData buffer
     * @param backgroundPatterns Pattern table base address (0x0000 or 0x1000)
     */
    private renderBackground(data: Uint8ClampedArray, backgroundPatterns: number): void {
        const coarseX = (this.latchedVramAddr & 0x1F); // Bits 0-4
        const coarseY = (this.latchedVramAddr >> 5) & 0x1F; // Bits 5-9
        const fineY = (this.latchedVramAddr >> 12) & 0x7; // Bits 12-14
        const baseNt = (this.latchedVramAddr >> 10) & 0x3; // Bits 10-11
        const ntAddr = 0x2000 | (baseNt << 10);
        const attrAddr = ntAddr + 0x3C0;

        for (let screenY = 0; screenY < 240; screenY++) {
            const totalPixelY = screenY + coarseY * 8 + fineY;
            const tileY = Math.floor(totalPixelY / 8) % 30;
            const py = totalPixelY % 8;
            const ntSelectY = (Math.floor(totalPixelY / 240) % 2) ? (baseNt ^ 0x2) : baseNt; // Toggle nametable vertically

            for (let screenX = 0; screenX < 256; screenX++) {
                const totalPixelX = screenX + coarseX * 8 + this.latchedFineX;
                const tileX = Math.floor(totalPixelX / 8) % 32;
                const px = totalPixelX % 8;
                const ntSelectX = (Math.floor(totalPixelX / 256) % 2) ? (baseNt ^ 0x1) : baseNt; // Toggle nametable horizontally
                const ntSelect = this.getMirroring() === 'vertical' ? ntSelectY : ntSelectX;

                // Fetch tile and attribute
                const tileAddr = (0x2000 | (ntSelect << 10)) + tileY * 32 + tileX;
                const tileIndex = this.readVram(tileAddr);
                if (tileIndex === 0x00 && tileAddr >= 0x2280 && tileAddr <= 0x23BF && this.palette[0] === 0x0F) {
                    this.setPixelColor(data, screenX, screenY, this.palette[0]);
                    continue;
                }

                const tileAddrPattern = backgroundPatterns + tileIndex * 16;
                const attrX = Math.floor(tileX / 4);
                const attrY = Math.floor(tileY / 4);
                const attrByte = this.readVram((0x2000 | (ntSelect << 10)) + 0x3C0 + attrY * 8 + attrX);
                const quadX = (tileX % 4 >= 2) ? 1 : 0;
                const quadY = (tileY % 4 >= 2) ? 1 : 0;
                const attrShift = (quadY * 2 + quadX) * 2;
                const palHigh = (attrByte >> attrShift) & 0x03;

                // Decode and set pixel
                const palIdx = this.decodeBackgroundPixel(tileAddrPattern, px, py);
                const colorIdx = palIdx === 0 ? 0 : (palHigh * 4 + palIdx);
                this.setPixelColor(data, screenX, screenY, this.palette[colorIdx & 0x1F]);

                if ((screenY < 32 || screenY >= 160) && screenX === 0) {
                    this.logger.log(3, `BG Frame ${this.frame}, Y=${screenY}: tileAddr=0x${tileAddr.toString(16)}, tileIndex=0x${tileIndex.toString(16)}, palIdx=${palIdx}, palHigh=${palHigh}, attrAddr=0x${((0x2000 | (ntSelect << 10)) + 0x3C0).toString(16)}, colorIdx=${colorIdx}, coarseX=${coarseX}, fineX=${this.latchedFineX}, coarseY=${coarseY}, fineY=${fineY}`);
                }
            }
        }
    }

    /**
     * Renders the sprite layer of the frame.
     * @param data ImageData buffer
     * @param spritePatterns Sprite pattern table base address (0x0000 or 0x1000)
     */
    private renderSprites(data: Uint8ClampedArray, spritePatterns: number): void {
        const spriteHeight = 8; // Hardcoded 8x8 sprites

        for (let i = 252; i >= 0; i -= 4) { // Reverse order (sprite 0 on top)
            const spriteY = this.oam[i] + 1; // Standard NES Y offset
            const tileIndex = this.oam[i + 1];
            const attributes = this.oam[i + 2];
            const spriteX = this.oam[i + 3];
            const palHigh = (attributes & 0x03) + 4; // Sprite palettes at 0x10-0x1F
            const flipH = (attributes & 0x40) !== 0;
            const flipV = (attributes & 0x80) !== 0;

            if (spriteY > 239 || spriteY <= -spriteHeight || spriteX >= 256 || spriteX <= -8) {
                continue;
            }

            const tileAddr = spritePatterns + tileIndex * 16;
            for (let py = 0; py < spriteHeight; py++) {
                const screenY = spriteY + py;
                if (screenY < 0 || screenY >= 240) continue;

                for (let px = 0; px < 8; px++) {
                    const screenX = spriteX + px;
                    if (screenX < 0 || screenX >= 256) continue;

                    const palIdx = this.decodeSpritePixel(tileAddr, px, py, flipH, flipV);
                    if (palIdx === 0) continue; // Transparent pixel

                    const colorIdx = (palHigh * 4 + palIdx) & 0x1F;
                    this.setPixelColor(data, screenX, screenY, this.palette[colorIdx]);

                    if (spriteY >= 160) {
                        this.logger.log(3, `Sprite ${i / 4}, Y=${spriteY}, py=${py}, screenY=${screenY}, tileIndex=0x${tileIndex.toString(16)}, attr=0x${attributes.toString(16)}, X=${spriteX}`);
                    }
                }
            }
        }
    }

    /**
     * Renders a single frame (background and sprites).
     * @returns ImageData containing the rendered frame, or null if rendering is disabled
     */
    /**
     * Renders a single frame (background and sprites) into the RGBA framebuffer.
     * @returns the framebuffer (256x240x4), or null if rendering is disabled
     */
    getFrameBuffer(): Uint8ClampedArray | null {
        if (!(this.ppumask & 0x18)) { // Neither background nor sprite rendering enabled
            return null;
        }

        const data = this.frameBuffer;
        const backgroundPatterns = (this.ppuctrl & 0x10) ? 0x1000 : 0x0000; // Background pattern table
        const spritePatterns = (this.ppuctrl & 0x08) ? 0x1000 : 0x0000; // Sprite pattern table

        // Render background if enabled
        if (this.ppumask & 0x08) {
            this.renderBackground(data, backgroundPatterns);
        }

        // Render sprites if enabled
        if (this.ppumask & 0x10) {
            this.renderSprites(data, spritePatterns);
        }

        return data;
    }

    private getColor(index: number): { r: number; g: number; b: number } {
        return palette[index & 0x3F] || { r: 0, g: 0, b: 0 };
    }
}