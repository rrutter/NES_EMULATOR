// Cartridge contract — see AGENTS.md. Do not change without integrator sign-off.
export type Mirroring =
    | 'horizontal'
    | 'vertical'
    | 'four-screen'
    | 'single-screen-0'
    | 'single-screen-1';

export interface Cartridge {
    /** CPU address space: 0x4020–0xFFFF (PRG ROM/RAM, mapper registers). */
    cpuRead(address: number): number;
    cpuWrite(address: number, value: number): void;
    /** PPU address space: 0x0000–0x1FFF (CHR ROM/RAM). */
    ppuRead(address: number): number;
    ppuWrite(address: number, value: number): void;
    /** Current nametable mirroring; may change at runtime (e.g. MMC1). */
    getMirroring(): Mirroring;
    /** Clocked once per rendered scanline by the PPU (MMC3 IRQ counter). */
    notifyScanline?(): void;
    /** Level of the mapper IRQ line (MMC3). */
    irqPending?(): boolean;
}
