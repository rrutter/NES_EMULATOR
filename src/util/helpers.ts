import { MemoryBus } from "../interfaces/memory-bus";

export function padHex(value: number, width: number): string {
    const hex = value.toString(16).toUpperCase();
    return '0'.repeat(Math.max(0, width - hex.length)) + hex;
}

export class MemoryAccess {
    private bus: MemoryBus;
    private getSP: () => number;
    private setSP: (value: number) => void;

    constructor(bus: MemoryBus, getSP: () => number, setSP: (value: number) => void) {
        this.bus = bus;
        this.getSP = getSP;
        this.setSP = setSP;
    }

    read(address: number): number {
        return this.bus.read(address & 0xFFFF);
    }

    write(address: number, value: number) {
        this.bus.write(address & 0xFFFF, value & 0xFF);
    }

    read16(address: number): number {
        const lo = this.read(address);
        const hi = this.read((address + 1) & 0xFFFF);
        return (hi << 8) | lo;
    }

    push(value: number) {
        this.write(0x0100 + this.getSP(), value);
        this.setSP((this.getSP() - 1) & 0xFF);
    }

    pull(): number {
        this.setSP((this.getSP() + 1) & 0xFF);
        return this.read(0x0100 + this.getSP());
    }
}