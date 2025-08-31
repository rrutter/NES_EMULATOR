import { AddressingMode } from "../interfaces/op-code";
import { Cpu2A03 } from "../hardware/cpu-2a03";

export function getAddressingMode(cpu: Cpu2A03, mode: AddressingMode): () => void {
    const addressingMap: { [key in AddressingMode]: () => void } = {
        [AddressingMode.Immediate]: () => {
            cpu.addrResult = { address: cpu.PC++, pageCrossed: false };
        },
        [AddressingMode.ZeroPage]: () => {
            cpu.addrResult = { address: cpu.memory.read(cpu.PC++), pageCrossed: false };
        },
        [AddressingMode.ZeroPageX]: () => {
            cpu.addrResult = { address: (cpu.memory.read(cpu.PC++) + cpu.X) & 0xFF, pageCrossed: false };
        },
        [AddressingMode.ZeroPageY]: () => {
            cpu.addrResult = { address: (cpu.memory.read(cpu.PC++) + cpu.Y) & 0xFF, pageCrossed: false };
        },
        [AddressingMode.Absolute]: () => {
            const addr = cpu.memory.read16(cpu.PC);
            cpu.PC += 2;
            cpu.addrResult = { address: addr, pageCrossed: false };
        },
        [AddressingMode.AbsoluteX]: () => {
            const base = cpu.memory.read16(cpu.PC);
            const addr = (base + cpu.X) & 0xFFFF;
            cpu.PC += 2;
            cpu.addrResult = { address: addr, pageCrossed: (base & 0xFF00) !== (addr & 0xFF00) };
        },
        [AddressingMode.AbsoluteY]: () => {
            const base = cpu.memory.read16(cpu.PC);
            const addr = (base + cpu.Y) & 0xFFFF;
            cpu.PC += 2;
            cpu.addrResult = { address: addr, pageCrossed: (base & 0xFF00) !== (addr & 0xFF00) };
        },
        [AddressingMode.Indirect]: () => {
            const ptr = cpu.memory.read16(cpu.PC);
            cpu.PC += 2;
            const lo = cpu.memory.read(ptr);
            const hi = cpu.memory.read((ptr & 0xFF00) | ((ptr + 1) & 0xFF));
            cpu.addrResult = { address: (hi << 8) | lo, pageCrossed: false };
        },
        [AddressingMode.IndexedIndirect]: () => {
            const ptr = (cpu.memory.read(cpu.PC++) + cpu.X) & 0xFF;
            const lo = cpu.memory.read(ptr);
            const hi = cpu.memory.read((ptr + 1) & 0xFF);
            cpu.addrResult = { address: (hi << 8) | lo, pageCrossed: false };
        },
        [AddressingMode.IndirectIndexed]: () => {
            const ptr = cpu.memory.read(cpu.PC++);
            const lo = cpu.memory.read(ptr);
            const hi = cpu.memory.read((ptr + 1) & 0xFF);
            const base = (hi << 8) | lo;
            const addr = (base + cpu.Y) & 0xFFFF;
            cpu.addrResult = { address: addr, pageCrossed: (base & 0xFF00) !== (addr & 0xFF00) };
        },
        [AddressingMode.Implied]: () => {},
    };

    return addressingMap[mode] || (() => console.error(`Invalid addressing mode: ${mode}`));
}