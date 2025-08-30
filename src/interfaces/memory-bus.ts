export interface MemoryBus {
    read(address: number): number;
    write(address: number, value: number): void;
}