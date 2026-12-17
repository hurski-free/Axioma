<div align="center">

# AXIOMA

**Discrete-Time Ontological Physics Simulator & Engineering Puzzle Game**

[![License: CC0-1.0](https://shields.io)](http://creativecommons.org)
[![TypeScript](https://shields.io)](https://typescriptlang.org)
[![Vue 3](https://shields.io)](https://vuejs.org)
[![WebAssembly](https://shields.io)](https://webassembly.org)

*Postulate the fundamental laws of nature from empty vacuum using pure integer arithmetic.*

</div>

---

## Overview

**Axioma** is a 100% client-side discrete-time universe simulator and engineering sandbox where **zero physical laws come pre-installed**. There is no built-in gravity, friction, collision engine, distance metric, `Math.random()`, `dt` variable, or `if/else` branching.

Instead, every entity (**Artifact**) is constructed from empty vacuum (`items: [], fields: []`) by defining ordered state registers, pure arithmetic formulas (`+`, `-`, `*`, `/`), macro-fields, and threshold-driven lifecycle reactions (`spawns`, `absorbs`, `destroys`).

---

## Core Architecture & Philosophy

* **Discrete Double-Buffered Universe ($S_t \to S_{t+1}$):** All entities evolve synchronously in discrete ticks. Within a single artifact, parameters and stateful blocks execute strictly top-to-bottom—allowing symplectic Euler integration without extra boilerplate.
* **Pure SoA Memory Layout:** Structure-of-Arrays contiguous buffers store *only* user-defined parameter slots (`0..K`) with deterministic reverse Swap & Pop compaction and zero per-tick heap allocations.
* **8-Opcode Stack Bytecode VM:** Formulas, field interactions, lifecycle triggers, and visual lenses compile into a minimal 8-instruction bytecode (`PUSH_CONST`, `PUSH_SELF_PREV`, `PUSH_SELF_CURR`, `PUSH_OTHER`, `ADD`, `SUB`, `MUL`, `DIV`) with exact constant folding.
* **Scientific Lenses & Dark Matter:** Coordinate projections `[x, y, z]` and color channels `[r, g, b]` are decoupled from physics memory. Artifacts with `[0, 0, 0]` in the active lens act as invisible "dark matter" until revealed by switching to a specialized Scientific Lens.
* **Principle of Least Action:** Every active operation, field evaluation, and lifecycle reaction consumes **Action Energy**, turning engineering puzzles into optimization challenges.

---

## Quantization Profiles (`Axioma_N_2N`)

Each universe runs under an explicit bit-width profile: parameter memory is clamped to **$N$ bits** between ticks (singularity saturation), while the intermediate formula compute stack evaluates in **$2N$ bits** to prevent overflow in products like $\Delta x^2 + \Delta y^2$.

| Profile | Storage ($N$) | Compute Stack ($2N$) | Storage Range | Typical Use Case |
| :--- | :---: | :---: | :--- | :--- |
| **`Axioma_16_32`** | `16-bit` | `32-bit` | $[-32\,768 \dots 32\,767]$ | 1D logic circuits, micro-worlds, high-speed swarms |
| **`Axioma_32_64`** | `32-bit` | `64-bit` | $[-2.14 \times 10^9 \dots 2.14 \times 10^9]$ | Default engineering sweet spot, 2D mechanics, multi-register gates |
| **`Axioma_64_128`** | `64-bit` | `128-bit` | $[-9.22 \times 10^{18} \dots 9.22 \times 10^{18}]$ | Stellar systems, steep inverse-power laws ($1/r^3$) |
| **`Axioma_128_256`** | `128-bit` | `256-bit` | $[-1.70 \times 10^{38} \dots 1.70 \times 10^{38}]$ | Extreme cosmology ($10^{30}+$ scales), Stefan–Boltzmann ($T^4$) |

---

## Dual Compute Engine: JS (`BigInt`) vs WebAssembly (`C`)

Axioma features a bit-exact dual-backend VM: a reference TypeScript `BigInt` engine and a standalone C-compiled WebAssembly module (`public/core.wasm`) with zero-branch specialized kernels for every profile (`_16`, `_32`, `_64`, `_128`) and pointer-based 256-bit arithmetic (`int256.h`).

### Benchmark (300 Ticks · 3,810 Peak Entities · 108,238,680 Ops)

| Backend / Profile | Total Compute Time | Avg Tick | Max Frame Spike (Jitter) | Speedup vs JS |
| :--- | :---: | :---: | :---: | :---: |
| **JS (`BigInt`)** | `2 252.0 ms` | `7.51 ms` | `133.3 ms` *(GC spike)* | `1.00x` |
| **WASM `Axioma_16_32`** | **`386.1 ms`** | **`1.29 ms`** | **`3.0 ms`** | **`5.83x`** |
| **WASM `Axioma_32_64`** | **`456.3 ms`** | **`1.52 ms`** | **`3.5 ms`** | **`4.94x`** |
| **WASM `Axioma_64_128`** | **`847.3 ms`** | **`2.82 ms`** | **`6.1 ms`** | **`2.66x`** |
| **WASM `Axioma_128_256`** *(Cosmological $10^{30}$)* | **`964.0 ms`** | **`3.21 ms`** | **`6.6 ms`** | **`2.63x`** |
## Game Modes & Features

### 1. Guide Levels (`[Easy]`, `[Medium]`, `[Hard]`)
A progressive campaign of engineering challenges evaluated by a render-independent `LevelAnalyzer`:
* **Parametric & Event Victory Contracts:** Thresholds (`param_threshold`), corridor stability (`param_range_hold`), harmonic oscillation counters (`oscillation`), amplitude deltas (`param_delta`), reaction events (`event_count`), population caps (`entity_count`), and energy budgets (`max_energy`).
* **Granular Locks & Black Box Anomalies:** Levels enforce `readonly` structures, `partial` parameter tuning, and `sealed` Black Box anomalies whose internal equations are hidden—requiring players to deduce hidden field laws using Scientific Lenses and probe artifacts.
* **Live HUD Projections:** Real-time objective progress bars, target bands/rings on canvas, and toggleable trajectory trails (`Trails`).

### 2. Architect Sandbox
* Full freedom to configure space dimensions (`1D` / `2D`), precision profile (`Axioma_N_2N`), and field cutoff optimizations (`R_max`).
* **Engineering Library & Self-Contained Bundles:** Create reusable pure **Macros** and stateful **Block Blueprints**, save templates to `localStorage`, or export/import entire universes as portable `.axioma.json` **SceneBundles**.
* **Built-in Telemetry Profiler:** Interactive multi-series charts, per-tick execution logs, and one-click JSON benchmark export.

---

## Project Structure

```text
src/
├── core/
│   ├── types.ts               # Core AST, artifact, blueprint, and profile contracts
│   ├── parser/                # Tokenizer, recursive-descent parser, macro inliner & constant folder
│   ├── compiler/              # SoA slot allocator, block flattener & bytecode emitter
│   ├── vm/                    # Dual-backend VM (js-vm.ts, wasm-vm.ts, stack.ts)
│   └── analyzer/              # Render-independent LevelAnalyzer & built-in Guide Levels
├── wasm/
│   ├── vm_types.h             # Shared C structs & linear memory layout
│   ├── int256.h               # Pointer-based 256-bit arithmetic with 128-bit fast-paths
│   ├── vm_kernel.inc          # Zero-branch template kernel instantiated for 16/32/64/128-bit profiles
│   └── core.c                 # Standalone WebAssembly entry points & static BSS pools
├── renderer/
│   └── canvas2d.ts            # BigInt-scaled 2D viewport, trajectory trails & condition guides
├── composables/               # Simulation loop, persistent library, autocomplete, onboarding tour
└── components/                # Thin Vue 3 UI editors, HUD, telemetry charts & modals
```

---

## Local Development & Building

### Prerequisites
* **Node.js** 20+
* **Emscripten SDK (`emcc`)** *(optional — only required if modifying C files in `src/wasm/`, as `public/core.wasm` is pre-compiled)*

### Setup & Run

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build production bundle
npm run build
```

### Recompiling WebAssembly Core (Optional)

```bash
npm run build:wasm
```

---

## License

Dedicated to the public domain under **[CC0 1.0 Universal](LICENSE)**. Use, modify, and build upon it freely.
