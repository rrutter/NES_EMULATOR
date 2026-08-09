/**
 * WebAudio sink for the APU sample queue. Browser-only glue — lives outside
 * src/hardware so the APU stays headless-testable. index.ts (integrator)
 * wires this up.
 */
export class ApuAudioPlayer {
    private ctx: AudioContext | null = null;
    private node: ScriptProcessorNode | null = null;
    private gain: GainNode | null = null;

    constructor(
        private readonly source: { drainSamples(): Float32Array },
        private readonly sampleRate: number = 44100,
        volume: number = 0.25,
    ) {
        this.volume = volume;
    }

    private volume: number;

    /** Call from a user gesture (e.g. the Start button) so the AudioContext may run. */
    start(): void {
        if (typeof window === 'undefined') return;
        if (this.ctx) {
            void this.ctx.resume();
            return;
        }
        this.ctx = new AudioContext({ sampleRate: this.sampleRate });
        this.gain = this.ctx.createGain();
        this.gain.gain.value = this.volume;
        this.gain.connect(this.ctx.destination);

        // ScriptProcessorNode is deprecated but universally supported and keeps
        // the pull-model simple: each callback drains the APU's sample queue.
        this.node = this.ctx.createScriptProcessor(2048, 0, 1);
        this.node.onaudioprocess = (event: AudioProcessingEvent) => {
            const out = event.outputBuffer.getChannelData(0);
            const samples = this.source.drainSamples();
            const n = Math.min(out.length, samples.length);
            out.set(samples.subarray(0, n));
            for (let i = n; i < out.length; i++) out[i] = 0; // underrun: silence
        };
        this.node.connect(this.gain);
    }

    stop(): void {
        if (this.node) {
            this.node.disconnect();
            this.node = null;
        }
        if (this.gain) {
            this.gain.disconnect();
            this.gain = null;
        }
        if (this.ctx) {
            void this.ctx.suspend();
        }
    }
}
