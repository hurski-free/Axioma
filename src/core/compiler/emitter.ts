/**
 * Emits flat stack-VM bytecode from an optimized AST node and tracks operation cost.
 */

import type { ASTNode } from '../parser';
import { OpCode } from '../types';

export const VM_MAX_STACK_DEPTH = 64;

export interface EmitContext {
  getOrCreateSlot: (name: string) => number;
  addConstant: (val: bigint) => number;
  computedInCurrentTick: Set<number>;
  isFieldContext: boolean;
}

export interface EmitResult {
  bytecode: number[];
  opsCount: number;
  maxStackDepth: number;
}

export function emitBytecode(root: ASTNode, ctx: EmitContext): EmitResult {
  const bytecode: number[] = [];
  let opsCount = 0;
  let currentDepth = 0;
  let maxStackDepth = 0;

  const pushStack = (): void => {
    currentDepth++;
    if (currentDepth > maxStackDepth) {
      maxStackDepth = currentDepth;
    }
    if (currentDepth > VM_MAX_STACK_DEPTH) {
      throw new Error(`Formula exceeds maximum VM stack depth (${VM_MAX_STACK_DEPTH})`);
    }
  };

  function walk(node: ASTNode): void {
    if (node.type === 'num') {
      bytecode.push(OpCode.PUSH_CONST, ctx.addConstant(node.val));
      pushStack();
      return;
    }

    if (node.type === 'var') {
      if (ctx.isFieldContext) {
        if (node.name.startsWith('self.')) {
          const slot = ctx.getOrCreateSlot(node.name.slice(5));
          bytecode.push(OpCode.PUSH_OTHER, slot);
          pushStack();
          return;
        }
        if (node.name.startsWith('target.')) {
          const slot = ctx.getOrCreateSlot(node.name.slice(7));
          bytecode.push(OpCode.PUSH_SELF_PREV, slot);
          pushStack();
          return;
        }
      }

      const slot = ctx.getOrCreateSlot(node.name);
      // Top-down priority: read S_{t+1} if already computed above, otherwise S_t
      if (ctx.computedInCurrentTick.has(slot)) {
        bytecode.push(OpCode.PUSH_SELF_CURR, slot);
      } else {
        bytecode.push(OpCode.PUSH_SELF_PREV, slot);
      }
      pushStack();
      return;
    }

    if (node.type === 'bin') {
      walk(node.left);
      walk(node.right);
      currentDepth--; // binary op pops 2 values and pushes 1

      switch (node.op) {
        case '+':
          bytecode.push(OpCode.ADD);
          opsCount += 1;
          break;
        case '-':
          bytecode.push(OpCode.SUB);
          opsCount += 1;
          break;
        case '*':
          bytecode.push(OpCode.MUL);
          opsCount += 1;
          break;
        case '/':
          bytecode.push(OpCode.DIV);
          opsCount += 3; // integer division carries higher energy weight
          break;
      }
    }
  }

  walk(root);
  return { bytecode, opsCount, maxStackDepth };
}
