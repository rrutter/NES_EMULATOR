import { Emulator } from './emulator';
import { createCartridge } from './game/cartridge';

// Integration-owned browser entry point — see AGENTS.md.

async function fetchRomBytes(url: string): Promise<Uint8Array> {
    const response = await fetch(url);
    return new Uint8Array(await response.arrayBuffer());
}

class NesEmulator {
    private emulator: Emulator;
    private canvas: HTMLCanvasElement;
    private ctx: CanvasRenderingContext2D;
    private running: boolean = false;
    private animationFrameId: number | null = null;

    constructor(romBytes: Uint8Array, canvasId: string) {
        this.emulator = new Emulator(createCartridge(romBytes));
        this.canvas = document.getElementById(canvasId) as HTMLCanvasElement;
        this.ctx = this.canvas.getContext('2d')!;
        this.ctx.imageSmoothingEnabled = false; // Pixelated rendering
        this.attachInput();
    }

    getEmulator(): Emulator {
        return this.emulator;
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

    loadNewRom(romBytes: Uint8Array) {
        this.stop();
        this.emulator = new Emulator(createCartridge(romBytes));
        this.attachInput();
    }

    private runFrame() {
        if (!this.running) return;
        this.emulator.stepFrame();
        this.renderFrame();
        this.animationFrameId = requestAnimationFrame(() => this.runFrame());
    }

    private renderFrame() {
        const buffer = this.emulator.getNes().getPpu().getFrameBuffer();
        if (buffer) {
            this.ctx.putImageData(new ImageData(buffer, 256, 240), 0, 0);
        } else {
            this.ctx.fillStyle = 'black';
            this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        }
    }

    /* ===== BEGIN input-agent section (keyboard/gamepad wiring) =====
     * input-agent may replace the body of attachInput() and add imports from
     * src/hardware/input/**. Everything else in this file is integrator-owned.
     */
    public attachInput() {
        // TODO(input-agent): create StandardController, register it via
        // this.emulator.getNes().setController(0, controller), and bind
        // keyboard (and optionally gamepad) events to it.
    }
    /* ===== END input-agent section ===== */
}

async function main() {
    const romBytes = await fetchRomBytes('game/smb.nes');
    const emulator = new NesEmulator(romBytes, 'nes-screen');

    document.getElementById('start')!.addEventListener('click', () => emulator.start());
    document.getElementById('stop')!.addEventListener('click', () => emulator.stop());
    document.getElementById('step-frame')!.addEventListener('click', () => emulator.stepFrame());

    document.getElementById('rom-input')!.addEventListener('change', async (event) => {
        const input = event.target as HTMLInputElement;
        if (input.files && input.files[0]) {
            const romBytes = new Uint8Array(await input.files[0].arrayBuffer());
            emulator.loadNewRom(romBytes);
        }
    });

    emulator.start();
}

main().catch(console.error);
