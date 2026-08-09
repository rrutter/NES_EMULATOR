import { Emulator } from './emulator';
import { createCartridge } from './game/cartridge';
// input-agent imports (part of the marked input-agent section)
import { StandardController } from './hardware/input/standard-controller';
import { InputMux } from './hardware/input/input-mux';
import { KeyboardAdapter } from './hardware/input/keyboard';
import { GamepadAdapter } from './hardware/input/gamepad';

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
    private inputController: StandardController | null = null;
    private inputMux: InputMux | null = null;
    private keyboardAdapter: KeyboardAdapter | null = null;
    private gamepadAdapter: GamepadAdapter | null = null;

    public attachInput() {
        // One controller persists across ROM reloads; each new Nes instance
        // gets it re-registered on port 1 ($4016).
        if (!this.inputController) {
            this.inputController = new StandardController();
            this.inputMux = new InputMux(this.inputController);
            this.keyboardAdapter = new KeyboardAdapter(this.inputMux, window);
            this.gamepadAdapter = new GamepadAdapter(this.inputMux);
            const pollGamepad = () => {
                this.gamepadAdapter!.update();
                requestAnimationFrame(pollGamepad);
            };
            requestAnimationFrame(pollGamepad);
        }
        this.emulator.getNes().setController(0, this.inputController);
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
