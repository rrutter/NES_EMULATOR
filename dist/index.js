"use strict";
(() => {
  // src/interfaces/op-code.ts
  var Flag = /* @__PURE__ */ ((Flag2) => {
    Flag2[Flag2["Carry"] = 1] = "Carry";
    Flag2[Flag2["Zero"] = 2] = "Zero";
    Flag2[Flag2["InterruptDisable"] = 4] = "InterruptDisable";
    Flag2[Flag2["Decimal"] = 8] = "Decimal";
    Flag2[Flag2["Break"] = 16] = "Break";
    Flag2[Flag2["Unused"] = 32] = "Unused";
    Flag2[Flag2["Overflow"] = 64] = "Overflow";
    Flag2[Flag2["Negative"] = 128] = "Negative";
    return Flag2;
  })(Flag || {});

  // src/util/logger.ts
  var Logger = class {
    logLevel;
    moduleName;
    constructor(moduleName, logLevel = 0) {
      this.moduleName = moduleName;
      this.logLevel = Math.max(0, Math.min(3, logLevel));
    }
    /**
     * Sets the logging level.
     * @param level 0 = none, 1 = high-level, 2 = mid-level, 3 = detailed
     */
    setLogLevel(level) {
      this.logLevel = Math.max(0, Math.min(3, level));
    }
    getLogLevel() {
      return this.logLevel;
    }
    /**
     * Logs a message if the specified level is at or below the current log level.
     * @param level The log level for this message
     * @param message The message to log
     */
    log(level, message) {
      if (this.logLevel >= level) {
        const prefix = `[${this.moduleName}]`;
        let color;
        switch (level) {
          case 1:
            color = "color: black";
            break;
          case 2:
            color = "color: green";
            break;
          case 3:
            color = "color: orange";
            break;
          default:
            color = "color: black";
        }
        console.log(`%c${prefix} ${message}`, color);
      }
    }
    /**
     * Logs an error message in red.
     * @param message The error message to log
     */
    error(message) {
      console.error(`%c[${this.moduleName}] ${message}`, "color: red");
    }
  };

  // src/hardware/cpu-2a03/instructions.ts
  var logger = new Logger("INS", 0);
  function getInstructionExecutor(cpu, instruction) {
    logger.log(1, `Mapping instruction: ${instruction}`);
    const instructionMap = {
      ADC: () => cpu.addWithCarry(),
      SBC: () => cpu.subtractWithCarry(),
      AND: () => cpu.logicalOperation((a, b) => a & b),
      ASL: () => cpu.arithmeticShiftLeft(),
      BIT: () => cpu.bitTest(),
      CMP: () => cpu.compare("A" /* A */),
      CPX: () => cpu.compare("X" /* X */),
      CPY: () => cpu.compare("Y" /* Y */),
      DEC: () => cpu.decrementMemory(),
      EOR: () => cpu.logicalOperation((a, b) => a ^ b),
      INC: () => cpu.incrementMemory(),
      LSR: () => cpu.logicalShiftRight(),
      ORA: () => cpu.logicalOperation((a, b) => a | b),
      ROL: () => cpu.rotateLeft(),
      ROR: () => cpu.rotateRight(),
      LDA: () => cpu.load("A" /* A */),
      LDX: () => cpu.load("X" /* X */),
      LDY: () => cpu.load("Y" /* Y */),
      STA: () => cpu.store("A" /* A */),
      STX: () => cpu.store("X" /* X */),
      STY: () => cpu.store("Y" /* Y */),
      TAX: () => cpu.transfer("A" /* A */, "X" /* X */),
      TAY: () => cpu.transfer("A" /* A */, "Y" /* Y */),
      TSX: () => cpu.transfer("SP" /* SP */, "X" /* X */),
      TXA: () => cpu.transfer("X" /* X */, "A" /* A */),
      TXS: () => cpu.transfer("X" /* X */, "SP" /* SP */, false),
      TYA: () => cpu.transfer("Y" /* Y */, "A" /* A */),
      DEX: () => cpu.decrement("X" /* X */),
      DEY: () => cpu.decrement("Y" /* Y */),
      INX: () => cpu.increment("X" /* X */),
      INY: () => cpu.increment("Y" /* Y */),
      CLC: () => cpu.setFlag(1 /* Carry */, false),
      CLD: () => cpu.setFlag(8 /* Decimal */, false),
      CLI: () => cpu.setFlag(4 /* InterruptDisable */, false),
      CLV: () => cpu.setFlag(64 /* Overflow */, false),
      SEC: () => cpu.setFlag(1 /* Carry */, true),
      SED: () => cpu.setFlag(8 /* Decimal */, true),
      SEI: () => cpu.setFlag(4 /* InterruptDisable */, true),
      JMP: () => cpu.jump(),
      JSR: () => cpu.jumpSubroutine(),
      RTS: () => cpu.returnSubroutine(),
      RTI: () => cpu.returnInterrupt(),
      BRK: () => cpu.break(),
      NOP: () => cpu.noOperation(),
      BCC: () => cpu.branch(1 /* Carry */, false),
      BCS: () => cpu.branch(1 /* Carry */, true),
      BEQ: () => cpu.branch(2 /* Zero */, true),
      BMI: () => cpu.branch(128 /* Negative */, true),
      BNE: () => cpu.branch(2 /* Zero */, false),
      BPL: () => cpu.branch(128 /* Negative */, false),
      BVC: () => cpu.branch(64 /* Overflow */, false),
      BVS: () => cpu.branch(64 /* Overflow */, true),
      PHA: () => cpu.pushRegister("A" /* A */),
      PLA: () => cpu.pullRegister("A" /* A */),
      PHP: () => cpu.pushStatus(),
      PLP: () => cpu.pullStatus(),
      // Unofficial opcodes
      LAX: () => cpu.loadAandX(),
      SAX: () => cpu.storeAandX(),
      DCP: () => cpu.decrementAndCompare(),
      ISC: () => cpu.incrementAndSubtract(),
      SLO: () => cpu.shiftLeftOr(),
      RLA: () => cpu.rotateLeftAnd(),
      RRA: () => cpu.rotateRightAdd(),
      ARR: () => cpu.andRotateRight(),
      AXS: () => cpu.compareXandA(),
      AHX: () => cpu.storeAandXHigh(),
      SHY: () => cpu.storeYHigh(),
      SHX: () => cpu.storeXHigh(),
      TAS: () => cpu.transferAandXtoS(),
      LAS: () => cpu.loadAandXandS(),
      ANC: () => cpu.andWithCarry(),
      ALR: () => cpu.andShiftRight(),
      XAA: () => cpu.transferXandAnd(),
      SXA: () => cpu.storeXandAHigh(),
      SYA: () => cpu.storeYandAHigh()
    };
    const fn = instructionMap[instruction];
    if (!fn) {
      logger.log(1, `Invalid instruction: ${instruction}`);
      return () => logger.log(1, `Attempted to execute invalid instruction: ${instruction}`);
    }
    logger.log(3, `Mapped ${instruction} to CPU method`);
    return fn;
  }

  // src/util/helpers.ts
  function padHex(value, width) {
    const hex = value.toString(16).toUpperCase();
    return "0".repeat(Math.max(0, width - hex.length)) + hex;
  }
  var MemoryAccess = class {
    bus;
    getSP;
    setSP;
    logger;
    constructor(bus, getSP, setSP, logLevel = 0) {
      this.bus = bus;
      this.getSP = getSP;
      this.setSP = setSP;
      this.logger = new Logger("MEM", logLevel);
    }
    setLogLevel(level) {
      this.logger.setLogLevel(level);
    }
    read(address) {
      const addr = address & 65535;
      const value = this.bus.read(addr);
      this.logger.log(3, `Read 0x${padHex(value, 2)} from address 0x${padHex(addr, 4)}`);
      return value;
    }
    write(address, value) {
      const addr = address & 65535;
      const val = value & 255;
      this.bus.write(addr, val);
      this.logger.log(3, `Write 0x${padHex(val, 2)} to address 0x${padHex(addr, 4)}`);
    }
    read16(address) {
      const lo = this.read(address);
      const hi = this.read(address + 1 & 65535);
      const value = hi << 8 | lo;
      this.logger.log(3, `Read16 0x${padHex(value, 4)} from address 0x${padHex(address & 65535, 4)}`);
      return value;
    }
    push(value) {
      const stackAddr = 256 + this.getSP();
      this.write(stackAddr, value);
      this.logger.log(3, `Push 0x${padHex(value, 2)} to stack at 0x${padHex(stackAddr, 4)}`);
      this.setSP(this.getSP() - 1 & 255);
    }
    pull() {
      this.setSP(this.getSP() + 1 & 255);
      const stackAddr = 256 + this.getSP();
      const value = this.read(stackAddr);
      this.logger.log(3, `Pull 0x${padHex(value, 2)} from stack at 0x${padHex(stackAddr, 4)}`);
      return value;
    }
  };

  // src/hardware/cpu-2a03/addressing.ts
  function getAddressingMode(cpu, mode) {
    const logger2 = new Logger("ADDR", 0);
    const addressingMap = {
      ["immediate" /* Immediate */]: () => {
        const addr = cpu.PC++;
        cpu.addrResult = { address: addr, pageCrossed: false };
        logger2.log(3, `Immediate: address=0x${padHex(addr, 4)}`);
      },
      ["zeroPage" /* ZeroPage */]: () => {
        const addr = cpu.getMemory().read(cpu.PC++);
        cpu.addrResult = { address: addr, pageCrossed: false };
        logger2.log(3, `ZeroPage: address=0x${padHex(addr, 2)} from PC=0x${padHex(cpu.PC - 1, 4)}`);
      },
      ["zeroPageX" /* ZeroPageX */]: () => {
        const base = cpu.getMemory().read(cpu.PC++);
        const addr = base + cpu.X & 255;
        cpu.addrResult = { address: addr, pageCrossed: false };
        logger2.log(3, `ZeroPageX: base=0x${padHex(base, 2)}, X=0x${padHex(cpu.X, 2)}, address=0x${padHex(addr, 2)}`);
      },
      ["zeroPageY" /* ZeroPageY */]: () => {
        const base = cpu.getMemory().read(cpu.PC++);
        const addr = base + cpu.Y & 255;
        cpu.addrResult = { address: addr, pageCrossed: false };
        logger2.log(3, `ZeroPageY: base=0x${padHex(base, 2)}, Y=0x${padHex(cpu.Y, 2)}, address=0x${padHex(addr, 2)}`);
      },
      ["absolute" /* Absolute */]: () => {
        const addr = cpu.getMemory().read16(cpu.PC);
        cpu.PC += 2;
        cpu.addrResult = { address: addr, pageCrossed: false };
        logger2.log(3, `Absolute: address=0x${padHex(addr, 4)} from PC=0x${padHex(cpu.PC - 2, 4)}`);
      },
      ["absoluteX" /* AbsoluteX */]: () => {
        const base = cpu.getMemory().read16(cpu.PC);
        const addr = base + cpu.X & 65535;
        cpu.PC += 2;
        cpu.addrResult = { address: addr, pageCrossed: (base & 65280) !== (addr & 65280) };
        logger2.log(3, `AbsoluteX: base=0x${padHex(base, 4)}, X=0x${padHex(cpu.X, 2)}, address=0x${padHex(addr, 4)}, pageCrossed=${cpu.addrResult.pageCrossed}`);
      },
      ["absoluteY" /* AbsoluteY */]: () => {
        const base = cpu.getMemory().read16(cpu.PC);
        const addr = base + cpu.Y & 65535;
        cpu.PC += 2;
        cpu.addrResult = { address: addr, pageCrossed: (base & 65280) !== (addr & 65280) };
        logger2.log(3, `AbsoluteY: base=0x${padHex(base, 4)}, Y=0x${padHex(cpu.Y, 2)}, address=0x${padHex(addr, 4)}, pageCrossed=${cpu.addrResult.pageCrossed}`);
      },
      ["indirect" /* Indirect */]: () => {
        const ptr = cpu.getMemory().read16(cpu.PC);
        cpu.PC += 2;
        const lo = cpu.getMemory().read(ptr);
        const hi = cpu.getMemory().read(ptr & 65280 | ptr + 1 & 255);
        const addr = hi << 8 | lo;
        cpu.addrResult = { address: addr, pageCrossed: false };
        logger2.log(3, `Indirect: ptr=0x${padHex(ptr, 4)}, address=0x${padHex(addr, 4)}`);
      },
      ["indexedIndirect" /* IndexedIndirect */]: () => {
        const ptr = cpu.getMemory().read(cpu.PC++) + cpu.X & 255;
        const lo = cpu.getMemory().read(ptr);
        const hi = cpu.getMemory().read(ptr + 1 & 255);
        const addr = hi << 8 | lo;
        cpu.addrResult = { address: addr, pageCrossed: false };
        logger2.log(3, `IndexedIndirect: ptr=0x${padHex(ptr, 2)}, X=0x${padHex(cpu.X, 2)}, address=0x${padHex(addr, 4)}`);
      },
      ["indirectIndexed" /* IndirectIndexed */]: () => {
        const ptr = cpu.getMemory().read(cpu.PC++);
        const lo = cpu.getMemory().read(ptr);
        const hi = cpu.getMemory().read(ptr + 1 & 255);
        const base = hi << 8 | lo;
        const addr = base + cpu.Y & 65535;
        cpu.addrResult = { address: addr, pageCrossed: (base & 65280) !== (addr & 65280) };
        logger2.log(3, `IndirectIndexed: ptr=0x${padHex(ptr, 2)}, base=0x${padHex(base, 4)}, Y=0x${padHex(cpu.Y, 2)}, address=0x${padHex(addr, 4)}, pageCrossed=${cpu.addrResult.pageCrossed}`);
      },
      ["implied" /* Implied */]: () => {
        logger2.log(3, `Implied: no address calculation`);
      }
    };
    return addressingMap[mode] || (() => {
      logger2.error(`Invalid addressing mode: ${mode}`);
    });
  }

  // src/data/opcodes.json
  var opcodes_default = {
    opcodes: {
      "0x00": { instruction: "BRK", mode: "implied", bytes: 1, cycles: 7 },
      "0x01": { instruction: "ORA", mode: "indexedIndirect", bytes: 2, cycles: 6 },
      "0x02": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0x03": { instruction: "SLO", mode: "indexedIndirect", bytes: 2, cycles: 8 },
      "0x04": { instruction: "NOP", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0x05": { instruction: "ORA", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0x06": { instruction: "ASL", mode: "zeroPage", bytes: 2, cycles: 5 },
      "0x07": { instruction: "SLO", mode: "zeroPage", bytes: 2, cycles: 5 },
      "0x08": { instruction: "PHP", mode: "implied", bytes: 1, cycles: 3 },
      "0x09": { instruction: "ORA", mode: "immediate", bytes: 2, cycles: 2 },
      "0x0A": { instruction: "ASL", mode: "implied", bytes: 1, cycles: 2 },
      "0x0B": { instruction: "ANC", mode: "immediate", bytes: 2, cycles: 2 },
      "0x0C": { instruction: "NOP", mode: "absolute", bytes: 3, cycles: 4 },
      "0x0D": { instruction: "ORA", mode: "absolute", bytes: 3, cycles: 4 },
      "0x0E": { instruction: "ASL", mode: "absolute", bytes: 3, cycles: 6 },
      "0x0F": { instruction: "SLO", mode: "absolute", bytes: 3, cycles: 6 },
      "0x10": { instruction: "BPL", mode: "implied", bytes: 2, cycles: 2 },
      "0x11": { instruction: "ORA", mode: "indirectIndexed", bytes: 2, cycles: 5 },
      "0x12": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0x13": { instruction: "SLO", mode: "indirectIndexed", bytes: 2, cycles: 8 },
      "0x14": { instruction: "NOP", mode: "zeroPageX", bytes: 2, cycles: 4 },
      "0x15": { instruction: "ORA", mode: "zeroPageX", bytes: 2, cycles: 4 },
      "0x16": { instruction: "ASL", mode: "zeroPageX", bytes: 2, cycles: 6 },
      "0x17": { instruction: "SLO", mode: "zeroPageX", bytes: 2, cycles: 6 },
      "0x18": { instruction: "CLC", mode: "implied", bytes: 1, cycles: 2 },
      "0x19": { instruction: "ORA", mode: "absoluteY", bytes: 3, cycles: 4 },
      "0x1A": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0x1B": { instruction: "SLO", mode: "absoluteY", bytes: 3, cycles: 7 },
      "0x1C": { instruction: "NOP", mode: "absoluteX", bytes: 3, cycles: 4 },
      "0x1D": { instruction: "ORA", mode: "absoluteX", bytes: 3, cycles: 4 },
      "0x1E": { instruction: "ASL", mode: "absoluteX", bytes: 3, cycles: 7 },
      "0x1F": { instruction: "SLO", mode: "absoluteX", bytes: 3, cycles: 7 },
      "0x20": { instruction: "JSR", mode: "absolute", bytes: 3, cycles: 6 },
      "0x21": { instruction: "AND", mode: "indexedIndirect", bytes: 2, cycles: 6 },
      "0x22": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0x23": { instruction: "RLA", mode: "indexedIndirect", bytes: 2, cycles: 8 },
      "0x24": { instruction: "BIT", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0x25": { instruction: "AND", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0x26": { instruction: "ROL", mode: "zeroPage", bytes: 2, cycles: 5 },
      "0x27": { instruction: "RLA", mode: "zeroPage", bytes: 2, cycles: 5 },
      "0x28": { instruction: "PLP", mode: "implied", bytes: 1, cycles: 4 },
      "0x29": { instruction: "AND", mode: "immediate", bytes: 2, cycles: 2 },
      "0x2A": { instruction: "ROL", mode: "implied", bytes: 1, cycles: 2 },
      "0x2B": { instruction: "ANC", mode: "immediate", bytes: 2, cycles: 2 },
      "0x2C": { instruction: "BIT", mode: "absolute", bytes: 3, cycles: 4 },
      "0x2D": { instruction: "AND", mode: "absolute", bytes: 3, cycles: 4 },
      "0x2E": { instruction: "ROL", mode: "absolute", bytes: 3, cycles: 6 },
      "0x2F": { instruction: "RLA", mode: "absolute", bytes: 3, cycles: 6 },
      "0x30": { instruction: "BMI", mode: "implied", bytes: 2, cycles: 2 },
      "0x31": { instruction: "AND", mode: "indirectIndexed", bytes: 2, cycles: 5 },
      "0x32": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0x33": { instruction: "RLA", mode: "indirectIndexed", bytes: 2, cycles: 8 },
      "0x34": { instruction: "NOP", mode: "zeroPageX", bytes: 2, cycles: 4 },
      "0x35": { instruction: "AND", mode: "zeroPageX", bytes: 2, cycles: 4 },
      "0x36": { instruction: "ROL", mode: "zeroPageX", bytes: 2, cycles: 6 },
      "0x37": { instruction: "RLA", mode: "zeroPageX", bytes: 2, cycles: 6 },
      "0x38": { instruction: "SEC", mode: "implied", bytes: 1, cycles: 2 },
      "0x39": { instruction: "AND", mode: "absoluteY", bytes: 3, cycles: 4 },
      "0x3A": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0x3B": { instruction: "RLA", mode: "absoluteY", bytes: 3, cycles: 7 },
      "0x3C": { instruction: "NOP", mode: "absoluteX", bytes: 3, cycles: 4 },
      "0x3D": { instruction: "AND", mode: "absoluteX", bytes: 3, cycles: 4 },
      "0x3E": { instruction: "ROL", mode: "absoluteX", bytes: 3, cycles: 7 },
      "0x3F": { instruction: "RLA", mode: "absoluteX", bytes: 3, cycles: 7 },
      "0x40": { instruction: "RTI", mode: "implied", bytes: 1, cycles: 6 },
      "0x41": { instruction: "EOR", mode: "indexedIndirect", bytes: 2, cycles: 6 },
      "0x42": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0x43": { instruction: "SLO", mode: "indexedIndirect", bytes: 2, cycles: 8 },
      "0x44": { instruction: "NOP", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0x45": { instruction: "EOR", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0x46": { instruction: "LSR", mode: "zeroPage", bytes: 2, cycles: 5 },
      "0x47": { instruction: "SLO", mode: "zeroPage", bytes: 2, cycles: 5 },
      "0x48": { instruction: "PHA", mode: "implied", bytes: 1, cycles: 3 },
      "0x49": { instruction: "EOR", mode: "immediate", bytes: 2, cycles: 2 },
      "0x4A": { instruction: "LSR", mode: "implied", bytes: 1, cycles: 2 },
      "0x4B": { instruction: "ALR", mode: "immediate", bytes: 2, cycles: 2 },
      "0x4C": { instruction: "JMP", mode: "absolute", bytes: 3, cycles: 3 },
      "0x4D": { instruction: "EOR", mode: "absolute", bytes: 3, cycles: 4 },
      "0x4E": { instruction: "LSR", mode: "absolute", bytes: 3, cycles: 6 },
      "0x4F": { instruction: "SLO", mode: "absolute", bytes: 3, cycles: 6 },
      "0x50": { instruction: "BVC", mode: "implied", bytes: 2, cycles: 2 },
      "0x51": { instruction: "EOR", mode: "indirectIndexed", bytes: 2, cycles: 5 },
      "0x52": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0x53": { instruction: "SLO", mode: "indirectIndexed", bytes: 2, cycles: 8 },
      "0x54": { instruction: "NOP", mode: "zeroPageX", bytes: 2, cycles: 4 },
      "0x55": { instruction: "EOR", mode: "zeroPageX", bytes: 2, cycles: 4 },
      "0x56": { instruction: "LSR", mode: "zeroPageX", bytes: 2, cycles: 6 },
      "0x57": { instruction: "SLO", mode: "zeroPageX", bytes: 2, cycles: 6 },
      "0x58": { instruction: "CLI", mode: "implied", bytes: 1, cycles: 2 },
      "0x59": { instruction: "EOR", mode: "absoluteY", bytes: 3, cycles: 4 },
      "0x5A": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0x5B": { instruction: "SLO", mode: "absoluteY", bytes: 3, cycles: 7 },
      "0x5C": { instruction: "NOP", mode: "absoluteX", bytes: 3, cycles: 4 },
      "0x5D": { instruction: "EOR", mode: "absoluteX", bytes: 3, cycles: 4 },
      "0x5E": { instruction: "LSR", mode: "absoluteX", bytes: 3, cycles: 7 },
      "0x5F": { instruction: "SLO", mode: "absoluteX", bytes: 3, cycles: 7 },
      "0x60": { instruction: "RTS", mode: "implied", bytes: 1, cycles: 6 },
      "0x61": { instruction: "ADC", mode: "indexedIndirect", bytes: 2, cycles: 6 },
      "0x62": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0x63": { instruction: "RRA", mode: "indexedIndirect", bytes: 2, cycles: 8 },
      "0x64": { instruction: "NOP", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0x65": { instruction: "ADC", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0x66": { instruction: "ROR", mode: "zeroPage", bytes: 2, cycles: 5 },
      "0x67": { instruction: "RRA", mode: "zeroPage", bytes: 2, cycles: 5 },
      "0x68": { instruction: "PLA", mode: "implied", bytes: 1, cycles: 4 },
      "0x69": { instruction: "ADC", mode: "immediate", bytes: 2, cycles: 2 },
      "0x6A": { instruction: "ROR", mode: "implied", bytes: 1, cycles: 2 },
      "0x6B": { instruction: "ARR", mode: "immediate", bytes: 2, cycles: 2 },
      "0x6C": { instruction: "JMP", mode: "indirect", bytes: 3, cycles: 5 },
      "0x6D": { instruction: "ADC", mode: "absolute", bytes: 3, cycles: 4 },
      "0x6E": { instruction: "ROR", mode: "absolute", bytes: 3, cycles: 6 },
      "0x6F": { instruction: "RRA", mode: "absolute", bytes: 3, cycles: 6 },
      "0x70": { instruction: "BVS", mode: "implied", bytes: 2, cycles: 2 },
      "0x71": { instruction: "ADC", mode: "indirectIndexed", bytes: 2, cycles: 5 },
      "0x72": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0x73": { instruction: "RRA", mode: "indirectIndexed", bytes: 2, cycles: 8 },
      "0x74": { instruction: "NOP", mode: "zeroPageX", bytes: 2, cycles: 4 },
      "0x75": { instruction: "ADC", mode: "zeroPageX", bytes: 2, cycles: 4 },
      "0x76": { instruction: "ROR", mode: "zeroPageX", bytes: 2, cycles: 6 },
      "0x77": { instruction: "RRA", mode: "zeroPageX", bytes: 2, cycles: 6 },
      "0x78": { instruction: "SEI", mode: "implied", bytes: 1, cycles: 2 },
      "0x79": { instruction: "ADC", mode: "absoluteY", bytes: 3, cycles: 4 },
      "0x7A": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0x7B": { instruction: "RRA", mode: "absoluteY", bytes: 3, cycles: 7 },
      "0x7C": { instruction: "NOP", mode: "absoluteX", bytes: 3, cycles: 4 },
      "0x7D": { instruction: "ADC", mode: "absoluteX", bytes: 3, cycles: 4 },
      "0x7E": { instruction: "ROR", mode: "absoluteX", bytes: 3, cycles: 7 },
      "0x7F": { instruction: "RRA", mode: "absoluteX", bytes: 3, cycles: 7 },
      "0x80": { instruction: "NOP", mode: "immediate", bytes: 2, cycles: 2 },
      "0x81": { instruction: "STA", mode: "indexedIndirect", bytes: 2, cycles: 6 },
      "0x82": { instruction: "NOP", mode: "immediate", bytes: 2, cycles: 2 },
      "0x83": { instruction: "SAX", mode: "indexedIndirect", bytes: 2, cycles: 6 },
      "0x84": { instruction: "STY", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0x85": { instruction: "STA", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0x86": { instruction: "STX", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0x87": { instruction: "SAX", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0x88": { instruction: "DEY", mode: "implied", bytes: 1, cycles: 2 },
      "0x89": { instruction: "NOP", mode: "immediate", bytes: 2, cycles: 2 },
      "0x8A": { instruction: "TXA", mode: "implied", bytes: 1, cycles: 2 },
      "0x8B": { instruction: "XAA", mode: "immediate", bytes: 2, cycles: 2 },
      "0x8C": { instruction: "STY", mode: "absolute", bytes: 3, cycles: 4 },
      "0x8D": { instruction: "STA", mode: "absolute", bytes: 3, cycles: 4 },
      "0x8E": { instruction: "STX", mode: "absolute", bytes: 3, cycles: 4 },
      "0x8F": { instruction: "SAX", mode: "absolute", bytes: 3, cycles: 4 },
      "0x90": { instruction: "BCC", mode: "implied", bytes: 2, cycles: 2 },
      "0x91": { instruction: "STA", mode: "indirectIndexed", bytes: 2, cycles: 6 },
      "0x92": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0x93": { instruction: "AHX", mode: "indirectIndexed", bytes: 2, cycles: 6 },
      "0x94": { instruction: "STY", mode: "zeroPageX", bytes: 2, cycles: 4 },
      "0x95": { instruction: "STA", mode: "zeroPageX", bytes: 2, cycles: 4 },
      "0x96": { instruction: "STX", mode: "zeroPageY", bytes: 2, cycles: 4 },
      "0x97": { instruction: "SAX", mode: "zeroPageY", bytes: 2, cycles: 4 },
      "0x98": { instruction: "TYA", mode: "implied", bytes: 1, cycles: 2 },
      "0x99": { instruction: "STA", mode: "absoluteY", bytes: 3, cycles: 5 },
      "0x9A": { instruction: "TXS", mode: "implied", bytes: 1, cycles: 2 },
      "0x9B": { instruction: "TAS", mode: "absoluteY", bytes: 3, cycles: 5 },
      "0x9C": { instruction: "SHY", mode: "absoluteX", bytes: 3, cycles: 5 },
      "0x9D": { instruction: "STA", mode: "absoluteX", bytes: 3, cycles: 5 },
      "0x9E": { instruction: "SHX", mode: "absoluteY", bytes: 3, cycles: 5 },
      "0x9F": { instruction: "AHX", mode: "absoluteY", bytes: 3, cycles: 5 },
      "0xA0": { instruction: "LDY", mode: "immediate", bytes: 2, cycles: 2 },
      "0xA1": { instruction: "LDA", mode: "indexedIndirect", bytes: 2, cycles: 6 },
      "0xA2": { instruction: "LDX", mode: "immediate", bytes: 2, cycles: 2 },
      "0xA3": { instruction: "LAX", mode: "indexedIndirect", bytes: 2, cycles: 6 },
      "0xA4": { instruction: "LDY", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0xA5": { instruction: "LDA", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0xA6": { instruction: "LDX", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0xA7": { instruction: "LAX", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0xA8": { instruction: "TAY", mode: "implied", bytes: 1, cycles: 2 },
      "0xA9": { instruction: "LDA", mode: "immediate", bytes: 2, cycles: 2 },
      "0xAA": { instruction: "TAX", mode: "implied", bytes: 1, cycles: 2 },
      "0xAB": { instruction: "LAX", mode: "immediate", bytes: 2, cycles: 2 },
      "0xAC": { instruction: "LDY", mode: "absolute", bytes: 3, cycles: 4 },
      "0xAD": { instruction: "LDA", mode: "absolute", bytes: 3, cycles: 4 },
      "0xAE": { instruction: "LDX", mode: "absolute", bytes: 3, cycles: 4 },
      "0xAF": { instruction: "LAX", mode: "absolute", bytes: 3, cycles: 4 },
      "0xB0": { instruction: "BCS", mode: "implied", bytes: 2, cycles: 2 },
      "0xB1": { instruction: "LDA", mode: "indirectIndexed", bytes: 2, cycles: 5 },
      "0xB2": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0xB3": { instruction: "LAX", mode: "indirectIndexed", bytes: 2, cycles: 5 },
      "0xB4": { instruction: "LDY", mode: "zeroPageX", bytes: 2, cycles: 4 },
      "0xB5": { instruction: "LDA", mode: "zeroPageX", bytes: 2, cycles: 4 },
      "0xB6": { instruction: "LDX", mode: "zeroPageY", bytes: 2, cycles: 4 },
      "0xB7": { instruction: "LAX", mode: "zeroPageY", bytes: 2, cycles: 4 },
      "0xB8": { instruction: "CLV", mode: "implied", bytes: 1, cycles: 2 },
      "0xB9": { instruction: "LDA", mode: "absoluteY", bytes: 3, cycles: 4 },
      "0xBA": { instruction: "TSX", mode: "implied", bytes: 1, cycles: 2 },
      "0xBB": { instruction: "LAS", mode: "absoluteY", bytes: 3, cycles: 4 },
      "0xBC": { instruction: "LDY", mode: "absoluteX", bytes: 3, cycles: 4 },
      "0xBD": { instruction: "LDA", mode: "absoluteX", bytes: 3, cycles: 4 },
      "0xBE": { instruction: "LDX", mode: "absoluteY", bytes: 3, cycles: 4 },
      "0xBF": { instruction: "LAX", mode: "absoluteY", bytes: 3, cycles: 4 },
      "0xC0": { instruction: "CPY", mode: "immediate", bytes: 2, cycles: 2 },
      "0xC1": { instruction: "CMP", mode: "indexedIndirect", bytes: 2, cycles: 6 },
      "0xC2": { instruction: "NOP", mode: "immediate", bytes: 2, cycles: 2 },
      "0xC3": { instruction: "DCP", mode: "indexedIndirect", bytes: 2, cycles: 8 },
      "0xC4": { instruction: "CPY", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0xC5": { instruction: "CMP", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0xC6": { instruction: "DEC", mode: "zeroPage", bytes: 2, cycles: 5 },
      "0xC7": { instruction: "DCP", mode: "zeroPage", bytes: 2, cycles: 5 },
      "0xC8": { instruction: "INY", mode: "implied", bytes: 1, cycles: 2 },
      "0xC9": { instruction: "CMP", mode: "immediate", bytes: 2, cycles: 2 },
      "0xCA": { instruction: "DEX", mode: "implied", bytes: 1, cycles: 2 },
      "0xCB": { instruction: "AXS", mode: "immediate", bytes: 2, cycles: 2 },
      "0xCC": { instruction: "CPY", mode: "absolute", bytes: 3, cycles: 4 },
      "0xCD": { instruction: "CMP", mode: "absolute", bytes: 3, cycles: 4 },
      "0xCE": { instruction: "DEC", mode: "absolute", bytes: 3, cycles: 6 },
      "0xCF": { instruction: "DCP", mode: "absolute", bytes: 3, cycles: 6 },
      "0xD0": { instruction: "BNE", mode: "implied", bytes: 2, cycles: 2 },
      "0xD1": { instruction: "CMP", mode: "indirectIndexed", bytes: 2, cycles: 5 },
      "0xD2": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0xD3": { instruction: "DCP", mode: "indirectIndexed", bytes: 2, cycles: 8 },
      "0xD4": { instruction: "NOP", mode: "zeroPageX", bytes: 2, cycles: 4 },
      "0xD5": { instruction: "CMP", mode: "zeroPageX", bytes: 2, cycles: 4 },
      "0xD6": { instruction: "DEC", mode: "zeroPageX", bytes: 2, cycles: 6 },
      "0xD7": { instruction: "DCP", mode: "zeroPageX", bytes: 2, cycles: 6 },
      "0xD8": { instruction: "CLD", mode: "implied", bytes: 1, cycles: 2 },
      "0xD9": { instruction: "CMP", mode: "absoluteY", bytes: 3, cycles: 4 },
      "0xDA": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0xDB": { instruction: "DCP", mode: "absoluteY", bytes: 3, cycles: 7 },
      "0xDC": { instruction: "NOP", mode: "absoluteX", bytes: 3, cycles: 4 },
      "0xDD": { instruction: "CMP", mode: "absoluteX", bytes: 3, cycles: 4 },
      "0xDE": { instruction: "DEC", mode: "absoluteX", bytes: 3, cycles: 7 },
      "0xDF": { instruction: "DCP", mode: "absoluteX", bytes: 3, cycles: 7 },
      "0xE0": { instruction: "CPX", mode: "immediate", bytes: 2, cycles: 2 },
      "0xE1": { instruction: "SBC", mode: "indexedIndirect", bytes: 2, cycles: 6 },
      "0xE2": { instruction: "NOP", mode: "immediate", bytes: 2, cycles: 2 },
      "0xE3": { instruction: "ISC", mode: "indexedIndirect", bytes: 2, cycles: 8 },
      "0xE4": { instruction: "CPX", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0xE5": { instruction: "SBC", mode: "zeroPage", bytes: 2, cycles: 3 },
      "0xE6": { instruction: "INC", mode: "zeroPage", bytes: 2, cycles: 5 },
      "0xE7": { instruction: "ISC", mode: "zeroPage", bytes: 2, cycles: 5 },
      "0xE8": { instruction: "INX", mode: "implied", bytes: 1, cycles: 2 },
      "0xE9": { instruction: "SBC", mode: "immediate", bytes: 2, cycles: 2 },
      "0xEA": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0xEB": { instruction: "SBC", mode: "immediate", bytes: 2, cycles: 2 },
      "0xEC": { instruction: "CPX", mode: "absolute", bytes: 3, cycles: 4 },
      "0xED": { instruction: "SBC", mode: "absolute", bytes: 3, cycles: 4 },
      "0xEE": { instruction: "INC", mode: "absolute", bytes: 3, cycles: 6 },
      "0xEF": { instruction: "ISC", mode: "absolute", bytes: 3, cycles: 6 },
      "0xF0": { instruction: "BEQ", mode: "implied", bytes: 2, cycles: 2 },
      "0xF1": { instruction: "SBC", mode: "indirectIndexed", bytes: 2, cycles: 5 },
      "0xF2": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0xF3": { instruction: "ISC", mode: "indirectIndexed", bytes: 2, cycles: 8 },
      "0xF4": { instruction: "NOP", mode: "zeroPageX", bytes: 2, cycles: 4 },
      "0xF5": { instruction: "SBC", mode: "zeroPageX", bytes: 2, cycles: 4 },
      "0xF6": { instruction: "INC", mode: "zeroPageX", bytes: 2, cycles: 6 },
      "0xF7": { instruction: "ISC", mode: "zeroPageX", bytes: 2, cycles: 6 },
      "0xF8": { instruction: "SED", mode: "implied", bytes: 1, cycles: 2 },
      "0xF9": { instruction: "SBC", mode: "absoluteY", bytes: 3, cycles: 4 },
      "0xFA": { instruction: "NOP", mode: "implied", bytes: 1, cycles: 2 },
      "0xFB": { instruction: "ISC", mode: "absoluteY", bytes: 3, cycles: 7 },
      "0xFC": { instruction: "NOP", mode: "absoluteX", bytes: 3, cycles: 4 },
      "0xFD": { instruction: "SBC", mode: "absoluteX", bytes: 3, cycles: 4 },
      "0xFE": { instruction: "INC", mode: "absoluteX", bytes: 3, cycles: 7 },
      "0xFF": { instruction: "ISC", mode: "absoluteX", bytes: 3, cycles: 7 }
    }
  };

  // src/hardware/cpu-2a03/cpu.ts
  var Cpu = class {
    A = 0;
    // Accumulator
    X = 0;
    // X register
    Y = 0;
    // Y register
    SP = 255;
    // Stack pointer (0x0100–0x01FF)
    PC = 0;
    // Program counter
    SR = 52;
    // Status register (N V 1 B D I Z C), init with I=1, unused=1
    cycles = 0;
    // Cycle counter
    addrResult = { address: 0, pageCrossed: false };
    // Public for addressing.ts
    memory;
    opcodes = {};
    logger;
    constructor(bus) {
      this.memory = new MemoryAccess(bus, () => this.SP, (value) => this.SP = value);
      this.logger = new Logger("CPU", 0);
      this.initializeOpcodes();
      this.reset();
    }
    getMemory() {
      return this.memory;
    }
    initializeOpcodes() {
      for (const [opcodeStr, data] of Object.entries(opcodes_default.opcodes)) {
        const opcode = parseInt(opcodeStr, 16);
        const { instruction, mode, bytes, cycles } = data;
        const execFn = getInstructionExecutor(this, instruction);
        const modeFn = getAddressingMode(this, mode);
        this.opcodes[opcode] = {
          exec: () => {
            if (["ASL", "LSR", "ROL", "ROR"].includes(instruction) && mode === "implied" /* Implied */) {
              this.addrResult.address = -1;
              this.logger.log(3, `Set accumulator mode for ${instruction}: addr=-1`);
            }
            this.logger.log(2, `Executing opcode 0x${padHex(opcode, 2)} (${instruction}, ${mode}) at PC=0x${padHex(this.PC, 4)}`);
            execFn();
          },
          mode: () => {
            modeFn();
            this.logger.log(3, `Addressing mode ${mode} for opcode 0x${padHex(opcode, 2)}, result address=0x${padHex(this.addrResult.address, 4)}, pageCrossed=${this.addrResult.pageCrossed}`);
          },
          bytes,
          cycles
        };
        this.logger.log(3, `Initialized opcode 0x${padHex(opcode, 2)}: ${instruction}, mode=${mode}, bytes=${bytes}, cycles=${cycles}`);
      }
    }
    reset() {
      this.PC = this.memory.read16(65532);
      this.logger.log(1, `CPU Reset: PC=0x${padHex(this.PC, 4)}, SP=0x${padHex(this.SP, 2)}, SR=0x${padHex(this.SR, 2)}`);
      this.SP = 255;
      this.A = this.X = this.Y = 0;
      this.SR = 52;
      this.cycles = 7;
    }
    // Flag helpers
    updateZN(value) {
      const oldSR = this.SR;
      this.SR = this.SR & ~130 | (value === 0 ? 2 /* Zero */ : 0) | value & 128 /* Negative */;
      this.logger.log(3, `Update ZN flags: value=0x${padHex(value, 2)}, SR=0x${padHex(oldSR, 2)} -> 0x${padHex(this.SR, 2)}`);
    }
    setFlag(flag, value) {
      const oldSR = this.SR;
      this.SR = value ? this.SR | flag : this.SR & ~flag;
      this.logger.log(3, `Set flag ${Flag[flag]} to ${value}: SR=0x${padHex(oldSR, 2)} -> 0x${padHex(this.SR, 2)}`);
    }
    getFlag(flag) {
      const result = (this.SR & flag) !== 0;
      this.logger.log(3, `Get flag ${Flag[flag]}: ${result}`);
      return result;
    }
    // Instruction utilities
    load(register) {
      const value = this.memory.read(this.addrResult.address);
      this.logger.log(3, `Load ${register}: addr=0x${padHex(this.addrResult.address, 4)}, value=0x${padHex(value, 2)}`);
      this[register] = value;
      this.logger.log(2, `${register}=0x${padHex(this[register], 2)}`);
      this.updateZN(value);
    }
    store(register) {
      this.logger.log(3, `Store ${register}: addr=0x${padHex(this.addrResult.address, 4)}, value=0x${padHex(this[register], 2)}`);
      this.memory.write(this.addrResult.address, this[register]);
    }
    compare(register) {
      const value = this.memory.read(this.addrResult.address);
      const result = this[register] - value;
      this.logger.log(3, `Compare ${register}: addr=0x${padHex(this.addrResult.address, 4)}, value=0x${padHex(value, 2)}, result=0x${padHex(result & 255, 2)}`);
      this.setFlag(1 /* Carry */, this[register] >= (value & 255));
      this.updateZN(result & 255);
    }
    transfer(source, dest, updateFlags = true) {
      this[dest] = this[source];
      this.logger.log(2, `Transfer ${source} to ${dest}: value=0x${padHex(this[dest], 2)}`);
      if (updateFlags && dest !== "SP" /* SP */) {
        this.updateZN(this[dest]);
      }
    }
    increment(register) {
      const oldValue = this[register];
      this[register] = this[register] + 1 & 255;
      this.logger.log(2, `Increment ${register}: 0x${padHex(oldValue, 2)} -> 0x${padHex(this[register], 2)}`);
      this.updateZN(this[register]);
    }
    decrement(register) {
      const oldValue = this[register];
      this[register] = this[register] - 1 & 255;
      this.logger.log(2, `Decrement ${register}: 0x${padHex(oldValue, 2)} -> 0x${padHex(this[register], 2)}`);
      this.updateZN(this[register]);
    }
    incrementMemory() {
      const addr = this.addrResult.address;
      const oldValue = this.memory.read(addr);
      const value = oldValue + 1 & 255;
      this.logger.log(3, `Increment memory: addr=0x${padHex(addr, 4)}, value=0x${padHex(oldValue, 2)} -> 0x${padHex(value, 2)}`);
      this.memory.write(addr, value);
      this.updateZN(value);
    }
    decrementMemory() {
      const addr = this.addrResult.address;
      const oldValue = this.memory.read(addr);
      const value = oldValue - 1 & 255;
      this.logger.log(3, `Decrement memory: addr=0x${padHex(addr, 4)}, value=0x${padHex(oldValue, 2)} -> 0x${padHex(value, 2)}`);
      this.memory.write(addr, value);
      this.updateZN(value);
    }
    addWithCarry() {
      if (this.getFlag(8 /* Decimal */)) this.logger.log(2, "Decimal mode set but ignored (NES)");
      const value = this.memory.read(this.addrResult.address);
      const carry = this.getFlag(1 /* Carry */) ? 1 : 0;
      const sum = this.A + value + carry;
      const overflow = ((this.A ^ sum) & (value ^ sum) & 128) !== 0;
      this.logger.log(3, `ADC: A=0x${padHex(this.A, 2)}, value=0x${padHex(value, 2)}, carry=${carry}, sum=0x${padHex(sum & 255, 2)}`);
      this.A = sum & 255;
      this.setFlag(1 /* Carry */, sum > 255);
      this.setFlag(64 /* Overflow */, overflow);
      this.updateZN(this.A);
      this.cycles += this.addrResult.pageCrossed ? 1 : 0;
      this.logger.log(2, `ADC result: A=0x${padHex(this.A, 2)}, cycles=${this.cycles}`);
    }
    subtractWithCarry() {
      if (this.getFlag(8 /* Decimal */)) this.logger.log(2, "Decimal mode set but ignored (NES)");
      const value = this.memory.read(this.addrResult.address);
      const oldA = this.A;
      const borrow = this.getFlag(1 /* Carry */) ? 0 : 1;
      const result = this.A - value - borrow;
      const overflow = ((oldA ^ value) & (oldA ^ result) & 128) !== 0;
      this.logger.log(3, `SBC: A=0x${padHex(this.A, 2)}, value=0x${padHex(value, 2)}, borrow=${borrow}, result=0x${padHex(result & 255, 2)}`);
      this.A = result & 255;
      this.setFlag(1 /* Carry */, result >= 0);
      this.setFlag(64 /* Overflow */, overflow);
      this.updateZN(this.A);
      this.cycles += this.addrResult.pageCrossed ? 1 : 0;
      this.logger.log(2, `SBC result: A=0x${padHex(this.A, 2)}, cycles=${this.cycles}`);
    }
    logicalOperation(operator) {
      const value = this.memory.read(this.addrResult.address);
      this.logger.log(3, `Logical op: A=0x${padHex(this.A, 2)}, value=0x${padHex(value, 2)}`);
      this.A = operator(this.A, value) & 255;
      this.updateZN(this.A);
      this.logger.log(2, `Logical op result: A=0x${padHex(this.A, 2)}`);
    }
    arithmeticShiftLeft() {
      const addr = this.addrResult.address;
      let value = addr === -1 ? this.A : this.memory.read(addr);
      this.logger.log(3, `ASL: addr=0x${padHex(addr, 4)}, value=0x${padHex(value, 2)}`);
      this.setFlag(1 /* Carry */, (value & 128) !== 0);
      value = value << 1 & 255;
      this.updateZN(value);
      if (addr === -1) {
        this.A = value;
        this.logger.log(2, `ASL (accumulator): A=0x${padHex(this.A, 2)}`);
      } else {
        this.memory.write(addr, value);
        this.logger.log(3, `ASL memory: addr=0x${padHex(addr, 4)}, value=0x${padHex(value, 2)}`);
      }
    }
    logicalShiftRight() {
      const addr = this.addrResult.address;
      let value = addr === -1 ? this.A : this.memory.read(addr);
      this.logger.log(3, `LSR: addr=0x${padHex(addr, 4)}, value=0x${padHex(value, 2)}`);
      this.setFlag(1 /* Carry */, (value & 1) !== 0);
      value = value >> 1 & 255;
      this.updateZN(value);
      if (addr === -1) {
        this.A = value;
        this.logger.log(2, `LSR (accumulator): A=0x${padHex(this.A, 2)}`);
      } else {
        this.memory.write(addr, value);
        this.logger.log(3, `LSR memory: addr=0x${padHex(addr, 4)}, value=0x${padHex(value, 2)}`);
      }
    }
    rotateLeft() {
      const addr = this.addrResult.address;
      let value = addr === -1 ? this.A : this.memory.read(addr);
      const carry = this.getFlag(1 /* Carry */) ? 1 : 0;
      this.logger.log(3, `ROL: addr=0x${padHex(addr, 4)}, value=0x${padHex(value, 2)}, carry=${carry}`);
      this.setFlag(1 /* Carry */, (value & 128) !== 0);
      value = (value << 1 | carry) & 255;
      this.updateZN(value);
      if (addr === -1) {
        this.A = value;
        this.logger.log(2, `ROL (accumulator): A=0x${padHex(this.A, 2)}`);
      } else {
        this.memory.write(addr, value);
        this.logger.log(3, `ROL memory: addr=0x${padHex(addr, 4)}, value=0x${padHex(value, 2)}`);
      }
    }
    rotateRight() {
      const addr = this.addrResult.address;
      let value = addr === -1 ? this.A : this.memory.read(addr);
      const carry = this.getFlag(1 /* Carry */) ? 128 : 0;
      this.logger.log(3, `ROR: addr=0x${padHex(addr, 4)}, value=0x${padHex(value, 2)}, carry=${carry}`);
      this.setFlag(1 /* Carry */, (value & 1) !== 0);
      value = (value >> 1 | carry) & 255;
      this.updateZN(value);
      if (addr === -1) {
        this.A = value;
        this.logger.log(2, `ROR (accumulator): A=0x${padHex(this.A, 2)}`);
      } else {
        this.memory.write(addr, value);
        this.logger.log(3, `ROR memory: addr=0x${padHex(addr, 4)}, value=0x${padHex(value, 2)}`);
      }
    }
    bitTest() {
      const value = this.memory.read(this.addrResult.address);
      this.logger.log(3, `BIT: addr=0x${padHex(this.addrResult.address, 4)}, value=0x${padHex(value, 2)}`);
      this.setFlag(2 /* Zero */, (this.A & value) === 0);
      this.setFlag(128 /* Negative */, (value & 128) !== 0);
      this.setFlag(64 /* Overflow */, (value & 64) !== 0);
    }
    jump() {
      this.logger.log(2, `JMP: PC=0x${padHex(this.PC, 4)} -> 0x${padHex(this.addrResult.address, 4)}`);
      this.PC = this.addrResult.address;
    }
    jumpSubroutine() {
      const ret = this.PC - 1;
      this.logger.log(2, `JSR: Pushing return addr=0x${padHex(ret, 4)}, jumping to 0x${padHex(this.addrResult.address, 4)}`);
      this.memory.push(ret >> 8 & 255);
      this.memory.push(ret & 255);
      this.PC = this.addrResult.address;
    }
    returnSubroutine() {
      const lo = this.memory.pull();
      const hi = this.memory.pull();
      this.PC = (hi << 8 | lo) + 1;
      this.logger.log(2, `RTS: PC=0x${padHex(this.PC, 4)}`);
    }
    returnInterrupt() {
      const oldSR = this.SR;
      this.SR = this.memory.pull() & 239 | 32 /* Unused */;
      const lo = this.memory.pull();
      const hi = this.memory.pull();
      this.PC = hi << 8 | lo;
      this.logger.log(2, `RTI: SR=0x${padHex(oldSR, 2)} -> 0x${padHex(this.SR, 2)}, PC=0x${padHex(this.PC, 4)}`);
    }
    break() {
      this.PC++;
      this.memory.push(this.PC >> 8 & 255);
      this.memory.push(this.PC & 255);
      this.memory.push(this.SR | 16 /* Break */ | 32 /* Unused */);
      this.setFlag(4 /* InterruptDisable */, true);
      this.PC = this.memory.read16(65534);
      this.logger.log(1, `BRK: Pushed PC=0x${padHex(this.PC - 1, 4)}, SR=0x${padHex(this.SR, 2)}, new PC=0x${padHex(this.PC, 4)}`);
    }
    noOperation() {
      this.logger.log(2, `NOP`);
    }
    branch(flag, expected) {
      const offset = this.memory.read(this.PC++);
      this.logger.log(3, `Branch: flag=${Flag[flag]}, expected=${expected}, offset=0x${padHex(offset, 2)}`);
      if (this.getFlag(flag) === expected) {
        const oldPC = this.PC;
        this.PC = this.PC + (offset < 128 ? offset : offset - 256) & 65535;
        this.cycles += (oldPC & 65280) !== (this.PC & 65280) ? 2 : 1;
        this.logger.log(2, `Branch taken: PC=0x${padHex(oldPC, 4)} -> 0x${padHex(this.PC, 4)}, cycles=${this.cycles}`);
      } else {
        this.logger.log(2, `Branch not taken: PC=0x${padHex(this.PC, 4)}`);
      }
    }
    pushRegister(register) {
      this.logger.log(3, `Push ${register}: value=0x${padHex(this[register], 2)}`);
      this.memory.push(this[register]);
    }
    pullRegister(register) {
      this[register] = this.memory.pull();
      this.logger.log(3, `Pull ${register}: value=0x${padHex(this[register], 2)}`);
      this.updateZN(this[register]);
      this.logger.log(2, `${register}=0x${padHex(this[register], 2)}`);
    }
    pushStatus() {
      this.logger.log(3, `Push SR: value=0x${padHex(this.SR | 16 /* Break */ | 32 /* Unused */, 2)}`);
      this.memory.push(this.SR | 16 /* Break */ | 32 /* Unused */);
    }
    pullStatus() {
      const oldSR = this.SR;
      this.SR = this.memory.pull() & 239 | 32 /* Unused */;
      this.logger.log(2, `Pull SR: 0x${padHex(oldSR, 2)} -> 0x${padHex(this.SR, 2)}`);
    }
    // Unofficial instruction implementations
    loadAandX() {
      const value = this.memory.read(this.addrResult.address);
      this.logger.log(3, `LAX: addr=0x${padHex(this.addrResult.address, 4)}, value=0x${padHex(value, 2)}`);
      this.A = value;
      this.X = value;
      this.updateZN(value);
      this.logger.log(2, `LAX: A=0x${padHex(this.A, 2)}, X=0x${padHex(this.X, 2)}`);
    }
    storeAandX() {
      const value = this.A & this.X;
      this.logger.log(3, `SAX: addr=0x${padHex(this.addrResult.address, 4)}, value=0x${padHex(value, 2)}`);
      this.memory.write(this.addrResult.address, value);
    }
    decrementAndCompare() {
      const addr = this.addrResult.address;
      const oldValue = this.memory.read(addr);
      const value = oldValue - 1 & 255;
      this.logger.log(3, `DCP: addr=0x${padHex(addr, 4)}, value=0x${padHex(oldValue, 2)} -> 0x${padHex(value, 2)}`);
      this.memory.write(addr, value);
      const result = this.A - value;
      this.setFlag(1 /* Carry */, this.A >= value);
      this.updateZN(result & 255);
      this.cycles += this.addrResult.pageCrossed ? 1 : 0;
      this.logger.log(2, `DCP: A=0x${padHex(this.A, 2)}, result=0x${padHex(result & 255, 2)}, cycles=${this.cycles}`);
    }
    incrementAndSubtract() {
      const addr = this.addrResult.address;
      const oldValue = this.memory.read(addr);
      const value = oldValue + 1 & 255;
      this.logger.log(3, `ISB: addr=0x${padHex(addr, 4)}, value=0x${padHex(oldValue, 2)} -> 0x${padHex(value, 2)}`);
      this.memory.write(addr, value);
      const oldA = this.A;
      const borrow = this.getFlag(1 /* Carry */) ? 0 : 1;
      const result = this.A - value - borrow;
      const overflow = ((oldA ^ value) & (oldA ^ result) & 128) !== 0;
      this.A = result & 255;
      this.setFlag(1 /* Carry */, result >= 0);
      this.setFlag(64 /* Overflow */, overflow);
      this.updateZN(this.A);
      this.cycles += this.addrResult.pageCrossed ? 1 : 0;
      this.logger.log(2, `ISB: A=0x${padHex(oldA, 2)} -> 0x${padHex(this.A, 2)}, cycles=${this.cycles}`);
    }
    shiftLeftOr() {
      const addr = this.addrResult.address;
      let value = this.memory.read(addr);
      this.logger.log(3, `SLO: addr=0x${padHex(addr, 4)}, value=0x${padHex(value, 2)}`);
      this.setFlag(1 /* Carry */, (value & 128) !== 0);
      value = value << 1 & 255;
      this.memory.write(addr, value);
      this.A |= value;
      this.updateZN(this.A);
      this.cycles += this.addrResult.pageCrossed ? 1 : 0;
      this.logger.log(2, `SLO: A=0x${padHex(this.A, 2)}, memory=0x${padHex(value, 2)}, cycles=${this.cycles}`);
    }
    rotateLeftAnd() {
      const addr = this.addrResult.address;
      let value = this.memory.read(addr);
      const carry = this.getFlag(1 /* Carry */) ? 1 : 0;
      this.logger.log(3, `RLA: addr=0x${padHex(addr, 4)}, value=0x${padHex(value, 2)}, carry=${carry}`);
      this.setFlag(1 /* Carry */, (value & 128) !== 0);
      value = (value << 1 | carry) & 255;
      this.memory.write(addr, value);
      this.A &= value;
      this.updateZN(this.A);
      this.cycles += this.addrResult.pageCrossed ? 1 : 0;
      this.logger.log(2, `RLA: A=0x${padHex(this.A, 2)}, memory=0x${padHex(value, 2)}, cycles=${this.cycles}`);
    }
    rotateRightAdd() {
      const addr = this.addrResult.address;
      let value = this.memory.read(addr);
      const carry = this.getFlag(1 /* Carry */) ? 128 : 0;
      this.logger.log(3, `RRA: addr=0x${padHex(addr, 4)}, value=0x${padHex(value, 2)}, carry=${carry}`);
      this.setFlag(1 /* Carry */, (value & 1) !== 0);
      value = (value >> 1 | carry) & 255;
      this.memory.write(addr, value);
      const oldA = this.A;
      const carryIn = this.getFlag(1 /* Carry */) ? 1 : 0;
      const sum = this.A + value + carryIn;
      const overflow = ((this.A ^ sum) & (value ^ sum) & 128) !== 0;
      this.A = sum & 255;
      this.setFlag(1 /* Carry */, sum > 255);
      this.setFlag(64 /* Overflow */, overflow);
      this.updateZN(this.A);
      this.cycles += this.addrResult.pageCrossed ? 1 : 0;
      this.logger.log(2, `RRA: A=0x${padHex(oldA, 2)} -> 0x${padHex(this.A, 2)}, memory=0x${padHex(value, 2)}, cycles=${this.cycles}`);
    }
    andRotateRight() {
      const value = this.memory.read(this.addrResult.address);
      this.logger.log(3, `ARR: addr=0x${padHex(this.addrResult.address, 4)}, value=0x${padHex(value, 2)}`);
      this.A &= value;
      this.setFlag(1 /* Carry */, (this.A & 1) !== 0);
      this.A = this.A >> 1 | (this.getFlag(1 /* Carry */) ? 128 : 0);
      this.updateZN(this.A);
      this.logger.log(2, `ARR: A=0x${padHex(this.A, 2)}`);
    }
    compareXandA() {
      const value = this.memory.read(this.addrResult.address);
      const temp = (this.A & this.X) - value;
      this.logger.log(3, `AXS: addr=0x${padHex(this.addrResult.address, 4)}, value=0x${padHex(value, 2)}, A&X=0x${padHex(this.A & this.X, 2)}`);
      this.setFlag(1 /* Carry */, (this.A & this.X) >= value);
      this.setFlag(128 /* Negative */, (temp & 128) !== 0);
      this.setFlag(2 /* Zero */, (temp & 255) === 0);
      this.X = temp & 255;
      this.logger.log(2, `AXS: X=0x${padHex(this.X, 2)}`);
    }
    storeAandXHigh() {
      const addr = this.addrResult.address;
      const high = addr >> 8 & 255;
      const value = this.A & this.X & high + 1;
      this.logger.log(3, `AHX: addr=0x${padHex(addr, 4)}, value=0x${padHex(value, 2)}`);
      this.memory.write(addr, value);
    }
    storeYHigh() {
      const addr = this.addrResult.address;
      const high = addr >> 8 & 255;
      const value = this.Y & high + 1;
      this.logger.log(3, `SHY: addr=0x${padHex(addr, 4)}, value=0x${padHex(value, 2)}`);
      this.memory.write(addr, value);
    }
    storeXHigh() {
      const addr = this.addrResult.address;
      const high = addr >> 8 & 255;
      const value = this.X & high + 1;
      this.logger.log(3, `SHX: addr=0x${padHex(addr, 4)}, value=0x${padHex(value, 2)}`);
      this.memory.write(addr, value);
    }
    transferAandXtoS() {
      const addr = this.addrResult.address;
      const high = addr >> 8 & 255;
      const value = this.A & this.X & high + 1;
      this.logger.log(3, `TAS: addr=0x${padHex(addr, 4)}, value=0x${padHex(value, 2)}`);
      this.memory.write(addr, value);
      this.SP = this.A & this.X;
      this.logger.log(2, `TAS: SP=0x${padHex(this.SP, 2)}`);
    }
    loadAandXandS() {
      const value = this.memory.read(this.addrResult.address) & this.SP;
      this.logger.log(3, `LAS: addr=0x${padHex(this.addrResult.address, 4)}, value=0x${padHex(value, 2)}`);
      this.A = value;
      this.X = value;
      this.SP = value;
      this.updateZN(value);
      this.logger.log(2, `LAS: A=0x${padHex(this.A, 2)}, X=0x${padHex(this.X, 2)}, SP=0x${padHex(this.SP, 2)}`);
    }
    andWithCarry() {
      const value = this.memory.read(this.addrResult.address);
      this.logger.log(3, `ANC: addr=0x${padHex(this.addrResult.address, 4)}, value=0x${padHex(value, 2)}`);
      this.A &= value;
      this.setFlag(1 /* Carry */, (this.A & 128) !== 0);
      this.updateZN(this.A);
      this.logger.log(2, `ANC: A=0x${padHex(this.A, 2)}`);
    }
    andShiftRight() {
      const value = this.memory.read(this.addrResult.address);
      this.logger.log(3, `ASR: addr=0x${padHex(this.addrResult.address, 4)}, value=0x${padHex(value, 2)}`);
      this.A &= value;
      this.setFlag(1 /* Carry */, (this.A & 1) !== 0);
      this.A = this.A >> 1;
      this.updateZN(this.A);
      this.logger.log(2, `ASR: A=0x${padHex(this.A, 2)}`);
    }
    transferXandAnd() {
      const value = this.memory.read(this.addrResult.address);
      this.logger.log(3, `XAA: addr=0x${padHex(this.addrResult.address, 4)}, value=0x${padHex(value, 2)}`);
      this.A = this.X & value;
      this.updateZN(this.A);
      this.logger.log(2, `XAA: A=0x${padHex(this.A, 2)}`);
    }
    storeXandAHigh() {
      const addr = this.addrResult.address;
      const high = addr >> 8 & 255;
      const value = this.X & this.A & high + 1;
      this.logger.log(3, `XAS: addr=0x${padHex(addr, 4)}, value=0x${padHex(value, 2)}`);
      this.memory.write(addr, value);
    }
    storeYandAHigh() {
      const addr = this.addrResult.address;
      const high = addr >> 8 & 255;
      const value = this.Y & this.A & high + 1;
      this.logger.log(3, `YAS: addr=0x${padHex(addr, 4)}, value=0x${padHex(value, 2)}`);
      this.memory.write(addr, value);
    }
    triggerIRQ() {
      if (!this.getFlag(4 /* InterruptDisable */)) {
        this.memory.push(this.PC >> 8 & 255);
        this.memory.push(this.PC & 255);
        this.memory.push(this.SR | 32 /* Unused */);
        this.setFlag(4 /* InterruptDisable */, true);
        this.PC = this.memory.read16(65534);
        this.cycles += 7;
        this.logger.log(1, `IRQ triggered: PC=0x${padHex(this.PC, 4)}, cycles=${this.cycles}`);
      } else {
        this.logger.log(2, `IRQ ignored: InterruptDisable set`);
      }
    }
    triggerNMI() {
      this.memory.push(this.PC >> 8 & 255);
      this.memory.push(this.PC & 255);
      this.memory.push(this.SR | 32 /* Unused */);
      this.setFlag(4 /* InterruptDisable */, true);
      this.PC = this.memory.read16(65530);
      this.cycles += 7;
      this.logger.log(1, `NMI triggered: PC=0x${padHex(this.PC, 4)}, cycles=${this.cycles}`);
    }
    step() {
      const startPC = this.PC;
      const opcode = this.memory.read(this.PC++);
      this.logger.log(3, `Fetch opcode: PC=0x${padHex(startPC, 4)}, opcode=0x${padHex(opcode, 2)}`);
      const inst = this.opcodes[opcode];
      if (!inst) {
        this.logger.log(1, `Unhandled opcode: 0x${padHex(opcode, 2)} at PC=0x${padHex(startPC, 4)}`);
        return 0;
      }
      this.logger.log(1, `Step: opcode=0x${padHex(opcode, 2)} at PC=0x${padHex(startPC, 4)}, cycles=${this.cycles}`);
      inst.mode();
      inst.exec();
      const usedCycles = inst.cycles + (this.addrResult.pageCrossed ? 1 : 0);
      this.cycles += usedCycles;
      this.logger.log(2, `Step completed: cycles used=${usedCycles}, total cycles=${this.cycles}, state=${this.toString()}`);
      return usedCycles;
    }
    run(cycles) {
      const endCycles = this.cycles + cycles;
      this.logger.log(1, `Running for ${cycles} cycles, target=${endCycles}`);
      while (this.cycles < endCycles) {
        this.step();
      }
      this.logger.log(1, `Run completed: total cycles=${this.cycles}`);
      return this.cycles;
    }
    /** Add wait cycles (e.g. OAM DMA stall). */
    stall(cycles) {
      this.cycles += cycles;
    }
    getCycles() {
      this.logger.log(3, `Get cycles: ${this.cycles}`);
      return this.cycles;
    }
    toString() {
      const state = `PC:$${padHex(this.PC, 4)} A:$${padHex(this.A, 2)} X:$${padHex(this.X, 2)} Y:$${padHex(this.Y, 2)} SP:$${padHex(this.SP, 2)} SR:$${padHex(this.SR, 2)} Cycles:${this.cycles}`;
      this.logger.log(3, `State: ${state}`);
      return state;
    }
  };

  // src/data/palette.json
  var palette_default = [
    { r: 84, g: 84, b: 84 },
    { r: 0, g: 30, b: 116 },
    { r: 8, g: 16, b: 144 },
    { r: 48, g: 0, b: 136 },
    { r: 68, g: 0, b: 100 },
    { r: 92, g: 0, b: 48 },
    { r: 84, g: 4, b: 0 },
    { r: 60, g: 24, b: 0 },
    { r: 32, g: 42, b: 0 },
    { r: 8, g: 58, b: 0 },
    { r: 0, g: 64, b: 0 },
    { r: 0, g: 60, b: 0 },
    { r: 0, g: 50, b: 60 },
    { r: 0, g: 0, b: 0 },
    { r: 0, g: 0, b: 0 },
    { r: 0, g: 0, b: 0 },
    { r: 152, g: 150, b: 152 },
    { r: 8, g: 76, b: 196 },
    { r: 48, g: 50, b: 236 },
    { r: 92, g: 30, b: 228 },
    { r: 136, g: 20, b: 176 },
    { r: 160, g: 20, b: 100 },
    { r: 152, g: 34, b: 32 },
    { r: 120, g: 60, b: 0 },
    { r: 84, g: 90, b: 0 },
    { r: 40, g: 114, b: 0 },
    { r: 8, g: 124, b: 0 },
    { r: 0, g: 118, b: 40 },
    { r: 0, g: 102, b: 120 },
    { r: 0, g: 0, b: 0 },
    { r: 0, g: 0, b: 0 },
    { r: 0, g: 0, b: 0 },
    { r: 236, g: 238, b: 236 },
    { r: 76, g: 154, b: 236 },
    { r: 120, g: 124, b: 236 },
    { r: 176, g: 98, b: 236 },
    { r: 228, g: 84, b: 236 },
    { r: 236, g: 88, b: 180 },
    { r: 236, g: 106, b: 100 },
    { r: 212, g: 136, b: 32 },
    { r: 160, g: 170, b: 0 },
    { r: 116, g: 196, b: 0 },
    { r: 76, g: 208, b: 32 },
    { r: 56, g: 204, b: 108 },
    { r: 56, g: 180, b: 204 },
    { r: 60, g: 60, b: 60 },
    { r: 0, g: 0, b: 0 },
    { r: 0, g: 0, b: 0 },
    { r: 236, g: 238, b: 236 },
    { r: 168, g: 204, b: 236 },
    { r: 188, g: 188, b: 236 },
    { r: 212, g: 178, b: 236 },
    { r: 236, g: 174, b: 236 },
    { r: 236, g: 174, b: 212 },
    { r: 236, g: 180, b: 176 },
    { r: 228, g: 196, b: 144 },
    { r: 204, g: 210, b: 120 },
    { r: 180, g: 222, b: 120 },
    { r: 168, g: 226, b: 144 },
    { r: 152, g: 226, b: 180 },
    { r: 160, g: 214, b: 228 },
    { r: 160, g: 162, b: 160 },
    { r: 0, g: 0, b: 0 },
    { r: 0, g: 0, b: 0 }
  ];

  // src/hardware/ppu-2c02.ts
  var Ppu2C02 = class {
    cartridge;
    onNmi;
    logger;
    // PPU Registers
    ppuctrl = 0;
    // 0x2000
    ppumask = 0;
    // Default to 0, let ROM set it
    ppustatus = 0;
    // 0x2002
    oamaddr = 0;
    // 0x2003
    ppuscroll = 0;
    // 0x2005 (write-twice)
    ppuaddr = 0;
    // 0x2006 (write-twice)
    ppudata = 0;
    // 0x2007
    scrollWriteToggle = false;
    addrWriteToggle = false;
    vramAddr = 0;
    tempAddr = 0;
    fineX = 0;
    // Latched scroll values
    latchedVramAddr = 0;
    latchedFineX = 0;
    // Memory
    vram = new Uint8Array(16384);
    // 16KB VRAM
    oam = new Uint8Array(256);
    // Sprite OAM
    palette = new Uint8Array(32);
    // Palette RAM
    readBuffer = 0;
    // PPUDATA read buffer
    // Cycle and frame tracking
    frame = 0;
    scanline = 0;
    cycles = 0;
    // Total PPU cycles
    isVBlank = false;
    // Framebuffer: RGBA, 256x240
    frameBuffer = new Uint8ClampedArray(256 * 240 * 4);
    constructor(cartridge, onNmi) {
      this.cartridge = cartridge;
      this.onNmi = onNmi;
      this.logger = new Logger("PPU", 1);
      this.reset();
    }
    getFrameCount() {
      return this.frame;
    }
    getMirroring() {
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
    step(cpuCycles) {
      const ppuCycles = cpuCycles * 3;
      this.cycles += ppuCycles;
      const totalPpuCyclesPerFrame = 89342;
      if (this.cycles >= totalPpuCyclesPerFrame) {
        this.cycles -= totalPpuCyclesPerFrame;
        this.scanline = 0;
        this.isVBlank = false;
        this.ppustatus &= ~128;
        this.latchedVramAddr = this.tempAddr;
        this.latchedFineX = this.fineX;
        this.frame++;
        this.logger.log(1, `Frame ${this.frame}: latchedVramAddr=0x${this.latchedVramAddr.toString(16)}, fineX=${this.latchedFineX}`);
      }
      const currentScanline = Math.floor(this.cycles % totalPpuCyclesPerFrame / 341);
      if (currentScanline !== this.scanline) {
        this.scanline = currentScanline;
        this.logger.log(2, `Scanline changed to ${this.scanline}`);
        if (this.scanline === 241 && !this.isVBlank) {
          this.isVBlank = true;
          this.ppustatus |= 128;
          this.logger.log(1, `VBlank started at frame ${this.frame}, scanline ${this.scanline}`);
          if (this.ppuctrl & 128) {
            this.onNmi();
            this.logger.log(1, `NMI triggered at frame ${this.frame}`);
          }
        }
      }
    }
    read(address) {
      address &= 7;
      switch (address) {
        case 2:
          const status = this.ppustatus;
          this.ppustatus &= ~128;
          this.scrollWriteToggle = false;
          this.addrWriteToggle = false;
          return status;
        case 4:
          return this.oam[this.oamaddr];
        case 7:
          let data = this.readBuffer;
          this.readBuffer = this.readVram(this.vramAddr);
          if (this.vramAddr >= 16128) {
            data = this.readVram(this.vramAddr);
          }
          this.vramAddr += this.getAddrIncrement();
          return data;
        default:
          return 0;
      }
    }
    write(address, value) {
      address &= 7;
      value &= 255;
      this.logger.log(3, `PPU Write 0x${(8192 + address).toString(16)}: value=0x${value.toString(16)}`);
      switch (address) {
        case 0:
          this.ppuctrl = value;
          this.tempAddr = this.tempAddr & ~3072 | (value & 3) << 10;
          break;
        case 1:
          this.ppumask = value;
          break;
        case 3:
          this.oamaddr = value;
          break;
        case 4:
          this.oam[this.oamaddr] = value;
          this.oamaddr = this.oamaddr + 1 & 255;
          this.logger.log(3, `OAM Write Frame ${this.frame}: addr=0x${this.oamaddr.toString(16)}, value=0x${value.toString(16)}`);
          break;
        case 5:
          if (!this.scrollWriteToggle) {
            this.fineX = value & 7;
            this.tempAddr = this.tempAddr & ~31 | value >> 3;
            this.scrollWriteToggle = true;
          } else {
            this.tempAddr = this.tempAddr & ~29664 | (value & 7) << 12 | value >> 3 << 5;
            this.scrollWriteToggle = false;
          }
          this.logger.log(3, `PPUSCROLL Frame ${this.frame}: fineX=${this.fineX}, tempAddr=0x${this.tempAddr.toString(16)}`);
          break;
        case 6:
          if (!this.addrWriteToggle) {
            this.tempAddr = this.tempAddr & 255 | (value & 63) << 8;
            this.addrWriteToggle = true;
          } else {
            this.tempAddr = this.tempAddr & ~255 | value;
            this.vramAddr = this.tempAddr;
            this.addrWriteToggle = false;
          }
          this.logger.log(3, `PPUADDR: vramAddr=0x${this.vramAddr.toString(16)}`);
          break;
        case 7:
          this.writeVram(this.vramAddr, value);
          this.vramAddr += this.getAddrIncrement();
          break;
      }
    }
    getAddrIncrement() {
      return this.ppuctrl & 4 ? 32 : 1;
    }
    readVram(address) {
      address &= 16383;
      if (address < 8192) {
        return this.cartridge.ppuRead(address);
      } else if (address >= 16128) {
        const palIndex = address & 31;
        if (palIndex >= 16 && palIndex % 4 === 0) {
          return this.palette[palIndex - 16];
        }
        return this.palette[palIndex];
      } else if (address >= 8192 && address < 12288) {
        return this.vram[this.getMirroredNametableAddress(address)];
      }
      return 0;
    }
    writeVram(address, value) {
      address &= 16383;
      if (address < 8192) {
        this.cartridge.ppuWrite(address, value);
        return;
      } else if (address >= 16128) {
        const palIndex = address & 31;
        if (palIndex >= 16 && palIndex % 4 === 0) {
          this.palette[palIndex - 16] = value;
        }
        this.palette[palIndex] = value;
        this.logger.log(3, `Palette write Frame ${this.frame}: addr=0x${address.toString(16)}, value=0x${value.toString(16)}`);
      } else if (address >= 8192 && address < 12288) {
        this.vram[this.getMirroredNametableAddress(address)] = value;
        this.logger.log(3, `VRAM write Frame ${this.frame}: addr=0x${address.toString(16)}, value=0x${value.toString(16)}`);
      }
    }
    getMirroredNametableAddress(address) {
      const baseAddress = address - 8192;
      const tableIndex = Math.floor(baseAddress / 1024);
      let mirroredTable;
      if (this.getMirroring() === "vertical") {
        mirroredTable = [0, 0, 1, 1][tableIndex];
      } else {
        mirroredTable = [0, 1, 0, 1][tableIndex];
      }
      const offset = baseAddress % 1024;
      return 8192 + mirroredTable * 1024 + offset;
    }
    /**
     * Decodes a background pixel from pattern table data.
     * @param tileAddrPattern Base address of the tile in the pattern table
     * @param px X position within the tile (0-7)
     * @param py Y position within the tile (0-7)
     * @returns Palette index (0-3)
     */
    decodeBackgroundPixel(tileAddrPattern, px, py) {
      const lowByte = this.readVram(tileAddrPattern + py);
      const highByte = this.readVram(tileAddrPattern + py + 8);
      const bitLow = lowByte >> 7 - px & 1;
      const bitHigh = highByte >> 7 - px & 1;
      return bitHigh << 1 | bitLow;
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
    decodeSpritePixel(tileAddr, px, py, flipH, flipV) {
      const tilePy = flipV ? 7 - py : py;
      const tilePx = flipH ? 7 - px : px;
      const lowByte = this.readVram(tileAddr + tilePy);
      const highByte = this.readVram(tileAddr + tilePy + 8);
      const bitLow = lowByte >> 7 - tilePx & 1;
      const bitHigh = highByte >> 7 - tilePx & 1;
      return bitHigh << 1 | bitLow;
    }
    /**
     * Sets a pixel's color in the ImageData buffer.
     * @param data ImageData buffer
     * @param screenX X position on screen
     * @param screenY Y position on screen
     * @param colorIdx Palette color index
     */
    setPixelColor(data, screenX, screenY, colorIdx) {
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
    renderBackground(data, backgroundPatterns) {
      const coarseX = this.latchedVramAddr & 31;
      const coarseY = this.latchedVramAddr >> 5 & 31;
      const fineY = this.latchedVramAddr >> 12 & 7;
      const baseNt = this.latchedVramAddr >> 10 & 3;
      const ntAddr = 8192 | baseNt << 10;
      const attrAddr = ntAddr + 960;
      for (let screenY = 0; screenY < 240; screenY++) {
        const totalPixelY = screenY + coarseY * 8 + fineY;
        const tileY = Math.floor(totalPixelY / 8) % 30;
        const py = totalPixelY % 8;
        const ntSelectY = Math.floor(totalPixelY / 240) % 2 ? baseNt ^ 2 : baseNt;
        for (let screenX = 0; screenX < 256; screenX++) {
          const totalPixelX = screenX + coarseX * 8 + this.latchedFineX;
          const tileX = Math.floor(totalPixelX / 8) % 32;
          const px = totalPixelX % 8;
          const ntSelectX = Math.floor(totalPixelX / 256) % 2 ? baseNt ^ 1 : baseNt;
          const ntSelect = this.getMirroring() === "vertical" ? ntSelectY : ntSelectX;
          const tileAddr = (8192 | ntSelect << 10) + tileY * 32 + tileX;
          const tileIndex = this.readVram(tileAddr);
          if (tileIndex === 0 && tileAddr >= 8832 && tileAddr <= 9151 && this.palette[0] === 15) {
            this.setPixelColor(data, screenX, screenY, this.palette[0]);
            continue;
          }
          const tileAddrPattern = backgroundPatterns + tileIndex * 16;
          const attrX = Math.floor(tileX / 4);
          const attrY = Math.floor(tileY / 4);
          const attrByte = this.readVram((8192 | ntSelect << 10) + 960 + attrY * 8 + attrX);
          const quadX = tileX % 4 >= 2 ? 1 : 0;
          const quadY = tileY % 4 >= 2 ? 1 : 0;
          const attrShift = (quadY * 2 + quadX) * 2;
          const palHigh = attrByte >> attrShift & 3;
          const palIdx = this.decodeBackgroundPixel(tileAddrPattern, px, py);
          const colorIdx = palIdx === 0 ? 0 : palHigh * 4 + palIdx;
          this.setPixelColor(data, screenX, screenY, this.palette[colorIdx & 31]);
          if ((screenY < 32 || screenY >= 160) && screenX === 0) {
            this.logger.log(3, `BG Frame ${this.frame}, Y=${screenY}: tileAddr=0x${tileAddr.toString(16)}, tileIndex=0x${tileIndex.toString(16)}, palIdx=${palIdx}, palHigh=${palHigh}, attrAddr=0x${((8192 | ntSelect << 10) + 960).toString(16)}, colorIdx=${colorIdx}, coarseX=${coarseX}, fineX=${this.latchedFineX}, coarseY=${coarseY}, fineY=${fineY}`);
          }
        }
      }
    }
    /**
     * Renders the sprite layer of the frame.
     * @param data ImageData buffer
     * @param spritePatterns Sprite pattern table base address (0x0000 or 0x1000)
     */
    renderSprites(data, spritePatterns) {
      const spriteHeight = 8;
      for (let i = 252; i >= 0; i -= 4) {
        const spriteY = this.oam[i] + 1;
        const tileIndex = this.oam[i + 1];
        const attributes = this.oam[i + 2];
        const spriteX = this.oam[i + 3];
        const palHigh = (attributes & 3) + 4;
        const flipH = (attributes & 64) !== 0;
        const flipV = (attributes & 128) !== 0;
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
            if (palIdx === 0) continue;
            const colorIdx = palHigh * 4 + palIdx & 31;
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
    getFrameBuffer() {
      if (!(this.ppumask & 24)) {
        return null;
      }
      const data = this.frameBuffer;
      const backgroundPatterns = this.ppuctrl & 16 ? 4096 : 0;
      const spritePatterns = this.ppuctrl & 8 ? 4096 : 0;
      if (this.ppumask & 8) {
        this.renderBackground(data, backgroundPatterns);
      }
      if (this.ppumask & 16) {
        this.renderSprites(data, spritePatterns);
      }
      return data;
    }
    getColor(index) {
      return palette_default[index & 63] || { r: 0, g: 0, b: 0 };
    }
  };

  // src/hardware/apu-2a03.ts
  var Apu2A03 = class {
    bus;
    // Pulse channel registers
    pulse1 = {
      duty: 0,
      // 0x4000: DDLC NNNN (Duty, Length Counter Halt, Constant Volume, Volume)
      sweep: 0,
      // 0x4001: EPPP NSSS (Enabled, Period, Negate, Shift)
      timer: 0,
      // 0x4002–0x4003: Low 8 bits, High 3 bits + Length Counter
      length: 0,
      enabled: false,
      phase: 0,
      // Current position in waveform
      output: 0
      // Current output sample
    };
    pulse2 = {
      duty: 0,
      // 0x4004
      sweep: 0,
      // 0x4005
      timer: 0,
      // 0x4006–0x4007
      length: 0,
      enabled: false,
      phase: 0,
      output: 0
    };
    triangle = {
      control: 0,
      // 0x4008: CRRR RRRR (Counter Control, Linear Counter)
      timer: 0,
      // 0x400A–0x400B: Low 8 bits, High 3 bits + Length Counter
      length: 0,
      linearCounter: 0,
      enabled: false,
      phase: 0,
      output: 0
    };
    // Placeholder for noise and DMC
    noise = { enabled: false };
    dmc = { enabled: false };
    status = 0;
    // 0x4015: DMC, Noise, Triangle, Pulse2, Pulse1
    // Audio context for Web Audio API (browser only)
    audioContext = null;
    gainNode = null;
    sampleRate = 44100;
    // Standard audio sample rate
    cyclesPerSample = 1789773 / 44100;
    // NTSC CPU clock / sample rate
    cycles = 0;
    // Total APU cycles
    // Length counter lookup table (based on 0x4011–0x4015 length counter values)
    lengthTable = [
      10,
      254,
      20,
      2,
      40,
      4,
      80,
      6,
      160,
      8,
      60,
      10,
      14,
      12,
      26,
      14,
      12,
      16,
      24,
      18,
      48,
      20,
      96,
      22,
      192,
      24,
      72,
      26,
      16,
      28,
      32,
      30
    ];
    constructor(bus) {
      this.bus = bus;
      this.reset();
      if (typeof window !== "undefined") {
        this.initAudio();
      }
    }
    initAudio() {
      this.audioContext = new AudioContext({ sampleRate: this.sampleRate });
      this.gainNode = this.audioContext.createGain();
      this.gainNode.gain.setValueAtTime(0.1, this.audioContext.currentTime);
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
        this.audioContext.suspend().catch(() => {
        });
      }
    }
    read(address) {
      if (address === 16405) {
        const result = (this.dmc.enabled ? 16 : 0) | (this.noise.enabled ? 8 : 0) | (this.triangle.enabled ? 4 : 0) | (this.pulse2.enabled ? 2 : 0) | (this.pulse1.enabled ? 1 : 0);
        return result;
      }
      return 0;
    }
    write(address, value) {
      value &= 255;
      if (address >= 16384 && address <= 16387) {
        switch (address) {
          case 16384:
            this.pulse1.duty = value;
            break;
          case 16385:
            this.pulse1.sweep = value;
            break;
          case 16386:
            this.pulse1.timer = this.pulse1.timer & 1792 | value;
            break;
          case 16387:
            this.pulse1.timer = this.pulse1.timer & 255 | (value & 7) << 8;
            this.pulse1.length = this.lengthTable[value >> 3 & 31];
            this.pulse1.phase = 0;
            break;
        }
      } else if (address >= 16388 && address <= 16391) {
        switch (address) {
          case 16388:
            this.pulse2.duty = value;
            break;
          case 16389:
            this.pulse2.sweep = value;
            break;
          case 16390:
            this.pulse2.timer = this.pulse2.timer & 1792 | value;
            break;
          case 16391:
            this.pulse2.timer = this.pulse2.timer & 255 | (value & 7) << 8;
            this.pulse2.length = this.lengthTable[value >> 3 & 31];
            this.pulse2.phase = 0;
            break;
        }
      } else if (address >= 16392 && address <= 16395) {
        switch (address) {
          case 16392:
            this.triangle.control = value;
            this.triangle.linearCounter = value & 127;
            break;
          case 16394:
            this.triangle.timer = this.triangle.timer & 1792 | value;
            break;
          case 16395:
            this.triangle.timer = this.triangle.timer & 255 | (value & 7) << 8;
            this.triangle.length = this.lengthTable[value >> 3 & 31];
            this.triangle.phase = 0;
            break;
        }
      } else if (address === 16405) {
        this.pulse1.enabled = (value & 1) !== 0;
        this.pulse2.enabled = (value & 2) !== 0;
        this.triangle.enabled = (value & 4) !== 0;
        this.noise.enabled = (value & 8) !== 0;
        this.dmc.enabled = (value & 16) !== 0;
        this.status = value;
        if (!this.pulse1.enabled) this.pulse1.length = 0;
        if (!this.pulse2.enabled) this.pulse2.length = 0;
        if (!this.triangle.enabled) this.triangle.length = 0;
      } else if (address === 16407) {
      }
    }
    step(cycles) {
      this.cycles += cycles;
      if (this.cycles >= this.cyclesPerSample) {
        this.cycles -= this.cyclesPerSample;
        this.updateChannels();
        this.outputSample();
      }
      if (this.cycles % 14915 === 0) {
        if (this.pulse1.length > 0 && !(this.pulse1.duty & 32)) this.pulse1.length--;
        if (this.pulse2.length > 0 && !(this.pulse2.duty & 32)) this.pulse2.length--;
        if (this.triangle.length > 0 && !(this.triangle.control & 128)) this.triangle.length--;
        if (this.triangle.linearCounter > 0) this.triangle.linearCounter--;
      }
    }
    updateChannels() {
      if (this.pulse1.enabled && this.pulse1.length > 0) {
        const dutyCycle = this.pulse1.duty >> 6 & 3;
        const dutyTable = [
          [0, 0, 0, 0, 0, 0, 0, 1],
          // 12.5%
          [0, 0, 0, 0, 0, 0, 1, 1],
          // 25%
          [0, 0, 0, 0, 1, 1, 1, 1],
          // 50%
          [1, 1, 1, 1, 1, 1, 0, 0]
          // 25% negated
        ];
        const period = this.pulse1.timer + 1;
        this.pulse1.phase = (this.pulse1.phase + 1 / (period / 1789773)) % 1;
        const dutyIndex = Math.floor(this.pulse1.phase * 8);
        this.pulse1.output = dutyTable[dutyCycle][dutyIndex] * (this.pulse1.duty & 15);
      } else {
        this.pulse1.output = 0;
      }
      if (this.pulse2.enabled && this.pulse2.length > 0) {
        const dutyCycle = this.pulse2.duty >> 6 & 3;
        const dutyTable = [
          [0, 0, 0, 0, 0, 0, 0, 1],
          [0, 0, 0, 0, 0, 0, 1, 1],
          [0, 0, 0, 0, 1, 1, 1, 1],
          [1, 1, 1, 1, 1, 1, 0, 0]
        ];
        const period = this.pulse2.timer + 1;
        this.pulse2.phase = (this.pulse2.phase + 1 / (period / 1789773)) % 1;
        const dutyIndex = Math.floor(this.pulse2.phase * 8);
        this.pulse2.output = dutyTable[dutyCycle][dutyIndex] * (this.pulse2.duty & 15);
      } else {
        this.pulse2.output = 0;
      }
      if (this.triangle.enabled && this.triangle.length > 0 && this.triangle.linearCounter > 0) {
        const period = this.triangle.timer + 1;
        this.triangle.phase = (this.triangle.phase + 1 / (period / 1789773)) % 1;
        const triangleWave = [
          15,
          14,
          13,
          12,
          11,
          10,
          9,
          8,
          7,
          6,
          5,
          4,
          3,
          2,
          1,
          0,
          0,
          1,
          2,
          3,
          4,
          5,
          6,
          7,
          8,
          9,
          10,
          11,
          12,
          13,
          14,
          15
        ];
        const index = Math.floor(this.triangle.phase * 32);
        this.triangle.output = triangleWave[index];
      } else {
        this.triangle.output = 0;
      }
    }
    outputSample() {
      const pulseOut = (this.pulse1.output + this.pulse2.output) * 752e-5;
      const triangleOut = this.triangle.output * 851e-5;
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
        if (sample > 0) {
        }
      }
    }
    toString() {
      return `APU: Pulse1:${this.pulse1.enabled ? this.pulse1.output : "Off"} Pulse2:${this.pulse2.enabled ? this.pulse2.output : "Off"} Triangle:${this.triangle.enabled ? this.triangle.output : "Off"} Cycles:${this.cycles}`;
    }
  };

  // src/interfaces/controller.ts
  var NullController = class {
    writeStrobe(_value) {
    }
    read() {
      return 1;
    }
  };

  // src/nes.ts
  var Nes = class {
    ram = new Uint8Array(2048);
    cpu;
    ppu;
    apu;
    cartridge;
    controllers = [new NullController(), new NullController()];
    constructor(cartridge) {
      this.cartridge = cartridge;
      this.cpu = new Cpu(this);
      this.ppu = new Ppu2C02(this.cartridge, () => this.cpu.triggerNMI());
      this.apu = new Apu2A03(this);
      const apuAny = this.apu;
      if (apuAny.setIrqCallback) {
        apuAny.setIrqCallback((asserted) => {
          if (asserted) this.cpu.triggerIRQ();
        });
      }
    }
    setController(port, controller) {
      this.controllers[port] = controller;
    }
    read(address) {
      address &= 65535;
      if (address < 8192) {
        return this.ram[address & 2047];
      } else if (address < 16384) {
        return this.ppu.read(address & 7);
      } else if (address === 16406) {
        return this.controllers[0].read() & 1;
      } else if (address === 16407) {
        return this.controllers[1].read() & 1;
      } else if (address < 16416) {
        return this.apu.read(address);
      } else {
        return this.cartridge.cpuRead(address);
      }
    }
    write(address, value) {
      address &= 65535;
      value &= 255;
      if (address < 8192) {
        this.ram[address & 2047] = value;
      } else if (address < 16384) {
        this.ppu.write(address & 7, value);
      } else if (address === 16404) {
        const startAddr = value << 8;
        for (let i = 0; i < 256; i++) {
          this.ppu.write(4, this.read(startAddr + i));
        }
        this.cpu.stall(513);
      } else if (address === 16406) {
        this.controllers[0].writeStrobe(value);
        this.controllers[1].writeStrobe(value);
      } else if (address < 16416) {
        this.apu.write(address, value);
      } else {
        this.cartridge.cpuWrite(address, value);
      }
    }
    /** Execute one CPU instruction and clock PPU/APU by the elapsed cycles. */
    step() {
      const cpuCycles = this.cpu.step();
      if (cpuCycles === 0) {
        throw new Error(`CPU halted on unknown opcode at ${this.cpu.toString()}`);
      }
      this.ppu.step(cpuCycles);
      this.apu.step(cpuCycles);
      const cart = this.cartridge;
      if (cart.irqPending && cart.irqPending()) {
        this.cpu.triggerIRQ();
      }
      return cpuCycles;
    }
    getCpu() {
      return this.cpu;
    }
    getPpu() {
      return this.ppu;
    }
    getApu() {
      return this.apu;
    }
    getCartridge() {
      return this.cartridge;
    }
  };

  // src/emulator.ts
  var Emulator = class {
    nes;
    constructor(cartridge) {
      this.nes = new Nes(cartridge);
    }
    /** Run until the PPU completes one full frame. */
    stepFrame() {
      const ppu = this.nes.getPpu();
      const targetFrame = ppu.getFrameCount() + 1;
      let guard = 0;
      while (ppu.getFrameCount() < targetFrame) {
        this.nes.step();
        if (++guard > 4e4) {
          throw new Error("stepFrame guard tripped: frame did not complete");
        }
      }
    }
    getNes() {
      return this.nes;
    }
  };

  // src/game/cartridge.ts
  var NromCartridge = class {
    prgRom;
    chr;
    // CHR ROM or CHR RAM
    chrIsRam;
    mirroring;
    constructor(prgRom, chrRom, mirroring) {
      this.prgRom = prgRom;
      this.chrIsRam = !chrRom || chrRom.length === 0;
      this.chr = this.chrIsRam ? new Uint8Array(8192) : chrRom;
      this.mirroring = mirroring;
    }
    cpuRead(address) {
      if (address >= 32768) {
        return this.prgRom[(address - 32768) % this.prgRom.length];
      }
      return 0;
    }
    cpuWrite(_address, _value) {
    }
    ppuRead(address) {
      return this.chr[address & 8191];
    }
    ppuWrite(address, value) {
      if (this.chrIsRam) {
        this.chr[address & 8191] = value;
      }
    }
    getMirroring() {
      return this.mirroring;
    }
  };
  function createCartridge(romBytes) {
    if (romBytes.length < 16 || romBytes[0] !== 78 || romBytes[1] !== 69 || romBytes[2] !== 83 || romBytes[3] !== 26) {
      throw new Error("Not an iNES ROM (bad magic)");
    }
    const prgBanks = romBytes[4];
    const chrBanks = romBytes[5];
    const flags6 = romBytes[6];
    const flags7 = romBytes[7];
    const mapper = flags6 >> 4 | flags7 & 240;
    const hasTrainer = (flags6 & 4) !== 0;
    const mirroring = flags6 & 8 ? "four-screen" : flags6 & 1 ? "vertical" : "horizontal";
    let offset = 16 + (hasTrainer ? 512 : 0);
    const prgSize = prgBanks * 16384;
    const chrSize = chrBanks * 8192;
    const prgRom = romBytes.slice(offset, offset + prgSize);
    offset += prgSize;
    const chrRom = chrSize ? romBytes.slice(offset, offset + chrSize) : null;
    switch (mapper) {
      case 0:
        return new NromCartridge(prgRom, chrRom, mirroring);
      default:
        throw new Error(`Unsupported mapper ${mapper} (only NROM/0 so far)`);
    }
  }

  // src/index.ts
  async function fetchRomBytes(url) {
    const response = await fetch(url);
    return new Uint8Array(await response.arrayBuffer());
  }
  var NesEmulator = class {
    emulator;
    canvas;
    ctx;
    running = false;
    animationFrameId = null;
    constructor(romBytes, canvasId) {
      this.emulator = new Emulator(createCartridge(romBytes));
      this.canvas = document.getElementById(canvasId);
      this.ctx = this.canvas.getContext("2d");
      this.ctx.imageSmoothingEnabled = false;
      this.attachInput();
    }
    getEmulator() {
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
    loadNewRom(romBytes) {
      this.stop();
      this.emulator = new Emulator(createCartridge(romBytes));
      this.attachInput();
    }
    runFrame() {
      if (!this.running) return;
      this.emulator.stepFrame();
      this.renderFrame();
      this.animationFrameId = requestAnimationFrame(() => this.runFrame());
    }
    renderFrame() {
      const buffer = this.emulator.getNes().getPpu().getFrameBuffer();
      if (buffer) {
        this.ctx.putImageData(new ImageData(buffer, 256, 240), 0, 0);
      } else {
        this.ctx.fillStyle = "black";
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      }
    }
    /* ===== BEGIN input-agent section (keyboard/gamepad wiring) =====
     * input-agent may replace the body of attachInput() and add imports from
     * src/hardware/input/**. Everything else in this file is integrator-owned.
     */
    attachInput() {
    }
    /* ===== END input-agent section ===== */
  };
  async function main() {
    const romBytes = await fetchRomBytes("game/smb.nes");
    const emulator = new NesEmulator(romBytes, "nes-screen");
    document.getElementById("start").addEventListener("click", () => emulator.start());
    document.getElementById("stop").addEventListener("click", () => emulator.stop());
    document.getElementById("step-frame").addEventListener("click", () => emulator.stepFrame());
    document.getElementById("rom-input").addEventListener("change", async (event) => {
      const input = event.target;
      if (input.files && input.files[0]) {
        const romBytes2 = new Uint8Array(await input.files[0].arrayBuffer());
        emulator.loadNewRom(romBytes2);
      }
    });
    emulator.start();
  }
  main().catch(console.error);
})();
//# sourceMappingURL=index.js.map
