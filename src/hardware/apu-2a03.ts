interface MemoryBus {
    read(address: number): number;
    write(address: number, value: number): void;
}

export class Apu2A03 {
    private bus: MemoryBus;

    // Pulse channel registers
    private pulse1 = {
        duty: 0, // 0x4000: DDLC NNNN (Duty, Length Counter Halt, Constant Volume, Volume)
        sweep: 0, // 0x4001: EPPP NSSS (Enabled, Period, Negate, Shift)
        timer: 0, // 0x4002–0x4003: Low 8 bits, High 3 bits + Length Counter
        length: 0,
        enabled: false,
        phase: 0, // Current position in waveform
        output: 0, // Current output sample
    };
    private pulse2 = {
        duty: 0, // 0x4004
        sweep: 0, // 0x4005
        timer: 0, // 0x4006–0x4007
        length: 0,
        enabled: false,
        phase: 0,
        output: 0,
    };
    private triangle = {
        control: 0, // 0x4008: CRRR RRRR (Counter Control, Linear Counter)
        timer: 0, // 0x400A–0x400B: Low 8 bits, High 3 bits + Length Counter
        length: 0,
        linearCounter: 0,
        enabled: false,
        phase: 0,
        output: 0,
    };
    // Placeholder for noise and DMC
    private noise = { enabled: false };
    private dmc = { enabled: false };
    private status: number = 0; // 0x4015: DMC, Noise, Triangle, Pulse2, Pulse1

    // Audio context for Web Audio API (browser only)
    private audioContext: AudioContext | null = null;
    private gainNode: GainNode | null = null;
    private sampleRate: number = 44100; // Standard audio sample rate
    private cyclesPerSample: number = 1789773 / 44100; // NTSC CPU clock / sample rate
    private cycles: number = 0; // Total APU cycles

    // Length counter lookup table (based on 0x4011–0x4015 length counter values)
    private lengthTable = [
        10, 254, 20, 2, 40, 4, 80, 6, 160, 8, 60, 10, 14, 12, 26, 14,
        12, 16, 24, 18, 48, 20, 96, 22, 192, 24, 72, 26, 16, 28, 32, 30
    ];

    constructor(bus: MemoryBus) {
        this.bus = bus;
        this.reset();
        if (typeof window !== 'undefined') {
            this.initAudio();
        }
    }

    private initAudio() {
        this.audioContext = new AudioContext({ sampleRate: this.sampleRate });
        this.gainNode = this.audioContext.createGain();
        this.gainNode.gain.setValueAtTime(0.1, this.audioContext.currentTime); // Avoid clipping
        this.gainNode.connect(this.audioContext.destination);
    }

    reset() {
        this.pulse1 = { duty: 0, sweep: 0, timer: 0, length: 0, enabled: false, phase: 0, output: 0 };
        this.pulse2 = { duty: 0, sweep: 0, timer: 0, length: 0, enabled: false, phase: 0, output: 0 };
        this.triangle = { control: 0, timer: 0, length: 0, linearCounter: 0, enabled: false, phase: 0, output: 0 };
        this.noise = { enabled: false };
        this.dmc = { enabled: false };
        this.status = 0;
        this.cycles = 0;
        if (this.audioContext) {
            this.audioContext.suspend().catch(() => {});
        }
    }

    read(address: number): number {
        if (address === 0x4015) {
            // Status: DMC, Noise, Triangle, Pulse2, Pulse1
            const result = (this.dmc.enabled ? 0x10 : 0) |
                (this.noise.enabled ? 0x08 : 0) |
                (this.triangle.enabled ? 0x04 : 0) |
                (this.pulse2.enabled ? 0x02 : 0) |
                (this.pulse1.enabled ? 0x01 : 0);
            // Reading clears DMC interrupt flag (not implemented yet)
            return result;
        }
        return 0; // Other registers are write-only
    }

    write(address: number, value: number): void {
        value &= 0xFF;
        if (address >= 0x4000 && address <= 0x4003) {
            // Pulse 1
            switch (address) {
                case 0x4000:
                    this.pulse1.duty = value;
                    break;
                case 0x4001:
                    this.pulse1.sweep = value;
                    break;
                case 0x4002:
                    this.pulse1.timer = (this.pulse1.timer & 0x700) | value;
                    break;
                case 0x4003:
                    this.pulse1.timer = (this.pulse1.timer & 0xFF) | ((value & 0x07) << 8);
                    this.pulse1.length = this.lengthTable[(value >> 3) & 0x1F];
                    this.pulse1.phase = 0; // Reset phase
                    break;
            }
        } else if (address >= 0x4004 && address <= 0x4007) {
            // Pulse 2
            switch (address) {
                case 0x4004:
                    this.pulse2.duty = value;
                    break;
                case 0x4005:
                    this.pulse2.sweep = value;
                    break;
                case 0x4006:
                    this.pulse2.timer = (this.pulse2.timer & 0x700) | value;
                    break;
                case 0x4007:
                    this.pulse2.timer = (this.pulse2.timer & 0xFF) | ((value & 0x07) << 8);
                    this.pulse2.length = this.lengthTable[(value >> 3) & 0x1F];
                    this.pulse2.phase = 0;
                    break;
            }
        } else if (address >= 0x4008 && address <= 0x400B) {
            // Triangle
            switch (address) {
                case 0x4008:
                    this.triangle.control = value;
                    this.triangle.linearCounter = value & 0x7F;
                    break;
                case 0x400A:
                    this.triangle.timer = (this.triangle.timer & 0x700) | value;
                    break;
                case 0x400B:
                    this.triangle.timer = (this.triangle.timer & 0xFF) | ((value & 0x07) << 8);
                    this.triangle.length = this.lengthTable[(value >> 3) & 0x1F];
                    this.triangle.phase = 0;
                    break;
            }
        } else if (address === 0x4015) {
            // Status: Enable/disable channels
            this.pulse1.enabled = (value & 0x01) !== 0;
            this.pulse2.enabled = (value & 0x02) !== 0;
            this.triangle.enabled = (value & 0x04) !== 0;
            this.noise.enabled = (value & 0x08) !== 0;
            this.dmc.enabled = (value & 0x10) !== 0;
            this.status = value;
            if (!this.pulse1.enabled) this.pulse1.length = 0;
            if (!this.pulse2.enabled) this.pulse2.length = 0;
            if (!this.triangle.enabled) this.triangle.length = 0;
        } else if (address === 0x4017) {
            // Frame counter (not fully implemented)
            // Placeholder for sequencer mode and IRQ control
        }
    }

    step(cycles: number) {
        this.cycles += cycles; // 1 APU cycle = 1 CPU cycle
        if (this.cycles >= this.cyclesPerSample) {
            this.cycles -= this.cyclesPerSample;
            this.updateChannels();
            this.outputSample();
        }

        // Update length counters (every 1/240s, ~14915 CPU cycles)
        if (this.cycles % 14915 === 0) {
            if (this.pulse1.length > 0 && !(this.pulse1.duty & 0x20)) this.pulse1.length--;
            if (this.pulse2.length > 0 && !(this.pulse2.duty & 0x20)) this.pulse2.length--;
            if (this.triangle.length > 0 && !(this.triangle.control & 0x80)) this.triangle.length--;
            if (this.triangle.linearCounter > 0) this.triangle.linearCounter--;
        }
    }

    private updateChannels() {
        // Pulse 1
        if (this.pulse1.enabled && this.pulse1.length > 0) {
            const dutyCycle = (this.pulse1.duty >> 6) & 0x3;
            const dutyTable = [
                [0, 0, 0, 0, 0, 0, 0, 1], // 12.5%
                [0, 0, 0, 0, 0, 0, 1, 1], // 25%
                [0, 0, 0, 0, 1, 1, 1, 1], // 50%
                [1, 1, 1, 1, 1, 1, 0, 0], // 25% negated
            ];
            const period = this.pulse1.timer + 1;
            this.pulse1.phase = (this.pulse1.phase + 1 / (period / 1789773)) % 1;
            const dutyIndex = Math.floor(this.pulse1.phase * 8);
            this.pulse1.output = dutyTable[dutyCycle][dutyIndex] * (this.pulse1.duty & 0x0F);
        } else {
            this.pulse1.output = 0;
        }

        // Pulse 2
        if (this.pulse2.enabled && this.pulse2.length > 0) {
            const dutyCycle = (this.pulse2.duty >> 6) & 0x3;
            const dutyTable = [
                [0, 0, 0, 0, 0, 0, 0, 1],
                [0, 0, 0, 0, 0, 0, 1, 1],
                [0, 0, 0, 0, 1, 1, 1, 1],
                [1, 1, 1, 1, 1, 1, 0, 0],
            ];
            const period = this.pulse2.timer + 1;
            this.pulse2.phase = (this.pulse2.phase + 1 / (period / 1789773)) % 1;
            const dutyIndex = Math.floor(this.pulse2.phase * 8);
            this.pulse2.output = dutyTable[dutyCycle][dutyIndex] * (this.pulse2.duty & 0x0F);
        } else {
            this.pulse2.output = 0;
        }

        // Triangle
        if (this.triangle.enabled && this.triangle.length > 0 && this.triangle.linearCounter > 0) {
            const period = this.triangle.timer + 1;
            this.triangle.phase = (this.triangle.phase + 1 / (period / 1789773)) % 1;
            const triangleWave = [
                15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0,
                0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15
            ];
            const index = Math.floor(this.triangle.phase * 32);
            this.triangle.output = triangleWave[index];
        } else {
            this.triangle.output = 0;
        }
    }

    private outputSample() {
        // Simple mixing: sum pulse and triangle outputs
        const pulseOut = (this.pulse1.output + this.pulse2.output) * 0.00752; // NES mixing formula
        const triangleOut = this.triangle.output * 0.00851;
        const sample = pulseOut + triangleOut;

        if (this.audioContext && this.gainNode && sample > 0) {
            const buffer = this.audioContext.createBuffer(1, 1, this.sampleRate);
            const data = buffer.getChannelData(0);
            data[0] = sample;
            const source = this.audioContext.createBufferSource();
            source.buffer = buffer;
            source.connect(this.gainNode);
            source.start();
        } else {
            // Log for Node.js or debugging
            if (sample > 0) {
               // console.log(`APU Sample: ${sample.toFixed(4)} (Pulse1: ${this.pulse1.output}, Pulse2: ${this.pulse2.output}, Triangle: ${this.triangle.output})`);
            }
        }
    }

    toString(): string {
        return `APU: Pulse1:${this.pulse1.enabled ? this.pulse1.output : 'Off'} ` +
            `Pulse2:${this.pulse2.enabled ? this.pulse2.output : 'Off'} ` +
            `Triangle:${this.triangle.enabled ? this.triangle.output : 'Off'} ` +
            `Cycles:${this.cycles}`;
    }
}