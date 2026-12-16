/**
 * Stack-based arithmetic bytecode evaluator operating within 2N compute bounds.
 * Uses per-slot contiguous arrays (stride = 1) for zero-overhead memory access.
 */

import { OpCode, type ProfileConfig } from '../types';

export type StateBuffer = BigInt64Array | bigint[];

export interface EvalContext {
  constants: bigint[];
  currSlots: StateBuffer[];
  nextSlots: StateBuffer[];
  targetIdx: number;
  sourceIdx: number;
  profile: ProfileConfig;
  stack: bigint[];
}

export function evalBytecode(code: number[], ctx: EvalContext): bigint {
  let sp = 0;
  const { constants, currSlots, nextSlots, targetIdx, sourceIdx, profile, stack } = ctx;

  for (let pc = 0; pc < code.length; pc++) {
    const op = code[pc];

    switch (op) {
      case OpCode.PUSH_CONST: {
        stack[sp++] = constants[code[++pc]];
        break;
      }
      case OpCode.PUSH_SELF_PREV: {
        stack[sp++] = currSlots[code[++pc]][targetIdx];
        break;
      }
      case OpCode.PUSH_SELF_CURR: {
        stack[sp++] = nextSlots[code[++pc]][targetIdx];
        break;
      }
      case OpCode.PUSH_OTHER: {
        stack[sp++] = currSlots[code[++pc]][sourceIdx];
        break;
      }
      case OpCode.ADD: {
        const b = stack[--sp];
        stack[sp - 1] = clampCompute(stack[sp - 1] + b, profile);
        break;
      }
      case OpCode.SUB: {
        const b = stack[--sp];
        stack[sp - 1] = clampCompute(stack[sp - 1] - b, profile);
        break;
      }
      case OpCode.MUL: {
        const b = stack[--sp];
        stack[sp - 1] = clampCompute(stack[sp - 1] * b, profile);
        break;
      }
      case OpCode.DIV: {
        const b = stack[--sp];
        stack[sp - 1] = b === 0n ? 0n : clampCompute(stack[sp - 1] / b, profile);
        break;
      }
    }
  }

  return sp > 0 ? stack[0] : 0n;
}

function clampCompute(val: bigint, profile: ProfileConfig): bigint {
  if (val > profile.computeMax) return profile.computeMax;
  if (val < profile.computeMin) return profile.computeMin;
  return val;
}
