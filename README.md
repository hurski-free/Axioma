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

## Core Philosophy & Mechanics

* **Discrete Double-Buffered Universe ($S_t \to S_{t+1}$):** All entities evolve synchronously in discrete ticks. Within a single artifact, parameters and stateful blocks execute strictly top-to-bottom—allowing symplectic Euler integration without extra boilerplate.
* **8-Opcode Stack Bytecode VM:** Formulas, field interactions, lifecycle triggers, and visual lenses compile into a minimal 8-instruction bytecode executed on either a reference TypeScript `BigInt` engine or a C-compiled WebAssembly core (`core.wasm`).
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

## Game Modes & Features

### 1. Guide Levels (`[Easy]`, `[Medium]`, `[Hard]`)
A progressive campaign of engineering challenges evaluated by a render-independent analyzer:
* **Parametric & Event Victory Contracts:** Thresholds, corridor stability, harmonic oscillation counters, amplitude deltas, reaction events, population caps, and energy budgets.
* **Granular Locks & Black Box Anomalies:** Levels enforce `readonly` structures, `partial` parameter tuning, and `sealed` Black Box anomalies whose internal equations are hidden—requiring players to deduce hidden field laws using Scientific Lenses and probe artifacts.
* **Live HUD Projections:** Real-time objective progress bars, target bands/rings on canvas, and toggleable trajectory trails (`Trails`).

### 2. Architect Sandbox
* Full freedom to configure space dimensions (`1D` / `2D`), precision profile (`Axioma_N_2N`), and field cutoff optimizations (`R_max`).
* **Engineering Library & Portable Scenes:** Create reusable pure **Macros** and stateful **Block Blueprints**, save templates to `localStorage`, or export/import entire universes as self-contained `.axioma.json` bundles.
* **Built-in Telemetry:** Interactive multi-series charts and per-tick execution logs.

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
