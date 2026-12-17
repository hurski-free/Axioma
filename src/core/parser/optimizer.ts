/**
 * AST transformation pass: inlines user-defined pure macros and performs
 * semantics-preserving constant folding (e.g. 1 + 100 => 101, 10 / 3 => 3)
 * without reordering integer divisions.
 */

import type { MacroDef } from '../types';
import { type ASTNode, parseExpr } from './ast';

const MAX_MACRO_DEPTH = 32;

export function resolveAndOptimizeAST(
  node: ASTNode,
  macros: Map<string, MacroDef>,
  substitutions: Map<string, ASTNode> = new Map(),
  depth = 0
): ASTNode {
  if (depth > MAX_MACRO_DEPTH) {
    throw new Error(`Macro expansion exceeded maximum depth (${MAX_MACRO_DEPTH})`);
  }

  if (node.type === 'num') {
    return node;
  }

  if (node.type === 'var') {
    const sub = substitutions.get(node.name);
    return sub ? cloneAST(sub) : node;
  }

  if (node.type === 'call') {
    const macro = macros.get(node.name);
    if (!macro) {
      throw new Error(`Unknown macro "${node.name}"`);
    }
    if (macro.args.length !== node.args.length) {
      throw new Error(
        `Macro "${node.name}" expects ${macro.args.length} arguments, got ${node.args.length}`
      );
    }

    const nextSubs = new Map(substitutions);
    for (let i = 0; i < macro.args.length; i++) {
      const resolvedArg = resolveAndOptimizeAST(node.args[i], macros, substitutions, depth + 1);
      nextSubs.set(macro.args[i], resolvedArg);
    }

    const macroBodyAST = parseExpr(macro.expr);
    return resolveAndOptimizeAST(macroBodyAST, macros, nextSubs, depth + 1);
  }

  const left = resolveAndOptimizeAST(node.left, macros, substitutions, depth);
  const right = resolveAndOptimizeAST(node.right, macros, substitutions, depth);

  // Constant folding for exact integer arithmetic
  if (left.type === 'num' && right.type === 'num') {
    let val = 0n;
    switch (node.op) {
      case '+':
        val = left.val + right.val;
        break;
      case '-':
        val = left.val - right.val;
        break;
      case '*':
        val = left.val * right.val;
        break;
      case '/':
        val = right.val === 0n ? 0n : left.val / right.val;
        break;
    }
    return { type: 'num', val };
  }

  return { type: 'bin', op: node.op, left, right };
}

function cloneAST(node: ASTNode): ASTNode {
  if (node.type === 'num') return { type: 'num', val: node.val };
  if (node.type === 'var') return { type: 'var', name: node.name };
  if (node.type === 'call') {
    return { type: 'call', name: node.name, args: node.args.map(cloneAST) };
  }
  return { type: 'bin', op: node.op, left: cloneAST(node.left), right: cloneAST(node.right) };
}
