import { Emulator } from './emulator';

async function loadRom(url: string): Promise<{ prgRom: Uint8Array; chrRom: Uint8Array; mirroring: 'horizontal' | 'vertical' }> {
    const response = await fetch(url);
    const buffer = await response.arrayBuffer();
    const file = new Uint8Array(buffer);
    const prgSize = file[4] * 0x4000; // PRG ROM size
    const chrSize = file[5] * 0x2000; // CHR ROM size
    const prgRom = file.slice(16, 16 + prgSize);
    const chrRom = chrSize ? file.slice(16 + prgSize, 16 + prgSize + chrSize) : new Uint8Array(0x2000);
    const flags6 = file[6];
    const mirroring = (flags6 & 0x01) ? 'vertical' : 'horizontal';
    return { prgRom, chrRom, mirroring };
}

class NesEmulator {
    private emulator: Emulator;
    private canvas: HTMLCanvasElement;
    private ctx: CanvasRenderingContext2D;
    private running: boolean = false;
    private animationFrameId: number | null = null;

    constructor(prgRom: Uint8Array, chrRom: Uint8Array, mirroring: 'horizontal' | 'vertical', canvasId: string) {
        this.emulator = new Emulator(prgRom, chrRom, mirroring);
        this.canvas = document.getElementById(canvasId) as HTMLCanvasElement;
        this.ctx = this.canvas.getContext('2d')!;
        this.ctx.imageSmoothingEnabled = false; // Pixelated rendering
    }

    start() {
        if (!this.running) {
            this.running = true;
            this.runFrame();
        }
    }

    stop() {
        this.running = false;
        if (this.animationFrameId !== null) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }
    }

    stepFrame() {
        this.emulator.stepFrame();
        this.renderFrame();
    }

    loadNewRom(prgRom: Uint8Array, chrRom: Uint8Array, mirroring: 'horizontal' | 'vertical') {
        this.stop();
        this.emulator = new Emulator(prgRom, chrRom, mirroring);
    }

    private runFrame() {
        if (!this.running) return;
        this.emulator.stepFrame();
        this.renderFrame();
        this.animationFrameId = requestAnimationFrame(() => this.runFrame());
    }

    private renderFrame() {
        const ppu = (this.emulator as any).bus.getPpu();
        const imageData = ppu.renderFrame();
        if (imageData) {
          //  console.log('Applying ImageData to canvas');
            this.ctx.putImageData(imageData, 0, 0);
        } else {
         //   console.log('No ImageData to render, clearing canvas');
            this.ctx.fillStyle = 'black';
            this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        }
    }
}

async function main() {
    const { prgRom, chrRom, mirroring } = await loadRom('roms/nestest.nes');
    const emulator = new NesEmulator(prgRom, chrRom, mirroring, 'nes-screen');

    // Setup controls
    document.getElementById('start')!.addEventListener('click', () => emulator.start());
    document.getElementById('stop')!.addEventListener('click', () => emulator.stop());
    document.getElementById('step-frame')!.addEventListener('click', () => emulator.stepFrame());

    // File input for other ROMs
    document.getElementById('rom-input')!.addEventListener('change', async (event) => {
        const input = event.target as HTMLInputElement;
        if (input.files && input.files[0]) {
            const file = input.files[0];
            const buffer = await file.arrayBuffer();
            const { prgRom, chrRom, mirroring } = await loadRom(URL.createObjectURL(file));
            emulator.loadNewRom(prgRom, chrRom, mirroring);
        }
    });
}

main().catch(console.error);