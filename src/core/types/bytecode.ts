export const enum OpCode {
  PUSH_CONST = 1,     // [opcode, constIndex]
  PUSH_SELF_PREV = 2, // [opcode, slotIndex] -> read target artifact param from S_t
  PUSH_SELF_CURR = 3, // [opcode, slotIndex] -> read target artifact param from S_{t+1} (higher priority)
  PUSH_OTHER = 4,     // [opcode, slotIndex] -> read field/collision source param from S_t
  ADD = 5,
  SUB = 6,
  MUL = 7,
  DIV = 8,            // division by zero evaluates to 0n
}

export interface CompiledParamStep {
  slotIndex: number;
  name: string;
  bytecode: number[];
  opsCount: number;
}

export interface CompiledField {
  targetParamName: string;
  targetSlot: number;
  bytecode: number[];
  opsCount: number;
  cutoffBytecode?: number[];
  cutoffThreshold?: bigint;
}

export interface CompiledLens {
  name: string;
  r: number[];
  g: number[];
  b: number[];
}

export interface CompiledSpawnPayload {
  templateId: string;
  initBytecode: Map<number, number[]>;
  opsCount: number;
}

export interface CompiledSpawnRule {
  conditionBytecode: number[];
  payloads: CompiledSpawnPayload[];
  opsCount: number;
}

export interface CompiledAbsorbRule {
  requiredTargetSlots: number[];
  conditionBytecode: number[];
  destroySelf: boolean;
  absorberEffects: Map<number, number[]>;
  spawns: CompiledSpawnPayload[];
  opsCount: number;
}

export interface CompiledDestroyRule {
  conditionBytecode: number[];
  opsCount: number;
}

export interface CompiledLifecycle {
  spawns: CompiledSpawnRule[];
  absorbs: CompiledAbsorbRule[];
  destroys: CompiledDestroyRule[];
}

export interface CompiledArtifact {
  id: string;
  templateId: string;
  ownedSlots: Set<number>;
  initialValues: Map<number, bigint>;
  steps: CompiledParamStep[];
  fields: CompiledField[];
  posBytecode: { x: number[]; y: number[]; z: number[] };
  lenses: CompiledLens[];
  lifecycle: CompiledLifecycle;
}

export interface CompiledWorld {
  totalSlots: number;
  paramNameToSlot: Map<string, number>;
  constants: bigint[];
  artifacts: CompiledArtifact[];
  templates: Map<string, CompiledArtifact>;
}
