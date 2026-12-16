/**
 * Recursive descent parser for Axioma pure arithmetic expressions (+, -, *, /).
 * Supports integer literals, unary negation, macro invocations, and scoped identifiers (e.g. Block.param).
 */

export type ASTNode =
  | { type: 'num'; val: bigint }
  | { type: 'var'; name: string }
  | { type: 'call'; name: string; args: ASTNode[] }

  | { type: 'bin'; op: '+' | '-' | '*' | '/'; left: ASTNode; right: ASTNode };

export function parseExpr(input: string): ASTNode {
  const tokens =
    input
      .replace(/\s+/g, '')
      .match(/(\d+|[a-zA-Z_][a-zA-Z0-9_.]*|[+\-*/(),])/g) || [];
  let pos = 0;

  const peek = (): string | undefined => tokens[pos];
  const consume = (): string | undefined => tokens[pos++];

  function parseAddSub(): ASTNode {
    let node = parseMulDiv();
    while (peek() === '+' || peek() === '-') {
      const op = consume() as '+' | '-';
      node = { type: 'bin', op, left: node, right: parseMulDiv() };
    }
    return node;
  }

  function parseMulDiv(): ASTNode {
    let node = parsePrimary();
    while (peek() === '*' || peek() === '/') {
      const op = consume() as '*' | '/';
      node = { type: 'bin', op, left: node, right: parsePrimary() };
    }
    return node;
  }

  function parsePrimary(): ASTNode {
    const tok = peek();
    if (!tok) {
      throw new Error('Unexpected end of expression');
    }

    if (tok === '(') {
      consume();
      const node = parseAddSub();
      if (consume() !== ')') {
        throw new Error('Expected closing parenthesis ")"');
      }
      return node;
    }

    if (tok === '-') {
      consume();
      return {
        type: 'bin',
        op: '-',
        left: { type: 'num', val: 0n },
        right: parsePrimary(),
      };
    }

    if (/^\d+$/.test(tok)) {
      consume();
      return { type: 'num', val: BigInt(tok) };
    }

    if (/^[a-zA-Z_]/.test(tok)) {
      const name = consume()!;
      if (peek() === '(') {
        consume();
        const args: ASTNode[] = [];
        if (peek() !== ')') {
          args.push(parseAddSub());
          while (peek() === ',') {
            consume();
            args.push(parseAddSub());
          }
        }
        if (consume() !== ')') {
          throw new Error(`Expected ")" after arguments for macro "${name}"`);
        }
        return { type: 'call', name, args };
      }
      return { type: 'var', name };
    }

    throw new Error(`Unexpected token in expression: "${tok}"`);
  }

  const root = parseAddSub();
  if (pos < tokens.length) {
    throw new Error(`Unexpected trailing token: "${tokens[pos]}"`);
  }
  return root;
}
