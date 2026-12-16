/**
 * AST transformation pass: inlines user-defined pure macros and hoists
 * multiplications ahead of integer divisions to preserve precision in 2N compute registers.
 */

import type { MacroDef } from '../types';
import { type ASTNode, parseExpr } from './ast';

const MAX_MACRO_DEPTH = 32;

function isSameNumericConstant(a: ASTNode, b: ASTNode): boolean {
  return a.type === 'num' && b.type === 'num' && a.val === b.val;
}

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

  if (node.op === '*') {
    // Hoist multiplication before division: (a / b) * c => (a * c) / b
    // Skip when b and c are identical constants to preserve integer quantization patterns
    if (left.type === 'bin' && left.op === '/' && !isSameNumericConstant(left.right, right)) {
      return {
        type: 'bin',
        op: '/',
        left: { type: 'bin', op: '*', left: left.left, right },
        right: left.right,
      };
    }

    // Symmetric case: c * (a / b) => (c * a) / b
    if (right.type === 'bin' && right.op === '/' && !isSameNumericConstant(right.right, left)) {
      return {
        type: 'bin',
        op: '/',
        left: { type: 'bin', op: '*', left, right: right.left },
        right: right.right,
      };
    }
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
