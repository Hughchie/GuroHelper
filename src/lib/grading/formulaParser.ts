type Token =
  | { type: 'number'; value: number; pos: number }
  | { type: 'ident'; value: string; pos: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/'; pos: number }
  | { type: 'lparen'; pos: number }
  | { type: 'rparen'; pos: number }
  | { type: 'eof'; pos: number };

type AstNode =
  | { kind: 'number'; value: number }
  | { kind: 'ident'; name: string }
  | { kind: 'unary'; op: '+' | '-'; operand: AstNode }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/'; left: AstNode; right: AstNode };

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen', pos: i });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen', pos: i });
      i++;
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'op', value: ch, pos: i });
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      const start = i;
      let seenDot = false;
      let digits = 0;

      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        if (expr[i] === '.') {
          if (seenDot) {
            throw new Error(`Invalid number literal at position ${i + 1}`);
          }
          seenDot = true;
        } else {
          digits++;
        }
        i++;
      }

      if (digits === 0) {
        throw new Error(`Invalid number literal at position ${start + 1}`);
      }

      const raw = expr.slice(start, i);
      const value = Number(raw);
      if (!Number.isFinite(value)) {
        throw new Error(`Invalid number "${raw}" at position ${start + 1}`);
      }

      tokens.push({ type: 'number', value, pos: start });
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      while (i < expr.length && /[A-Za-z0-9_]/.test(expr[i])) {
        i++;
      }
      tokens.push({ type: 'ident', value: expr.slice(start, i), pos: start });
      continue;
    }

    throw new Error(`Unexpected character "${ch}" at position ${i + 1}`);
  }

  tokens.push({ type: 'eof', pos: expr.length });
  return tokens;
}

class Parser {
  private readonly tokens: Token[];
  private index = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token {
    return this.tokens[this.index];
  }

  private consume(): Token {
    const token = this.tokens[this.index];
    this.index++;
    return token;
  }

  parse(): AstNode {
    const node = this.parseExpr();
    const trailing = this.peek();
    if (trailing.type !== 'eof') {
      throw new Error(`Unexpected token at position ${trailing.pos + 1}`);
    }
    return node;
  }

  private parseExpr(): AstNode {
    let left = this.parseTerm();
    while (true) {
      const tok = this.peek();
      if (tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        this.consume();
        const right = this.parseTerm();
        left = { kind: 'binary', op: tok.value, left, right };
      } else {
        break;
      }
    }
    return left;
  }

  private parseTerm(): AstNode {
    let left = this.parseUnary();
    while (true) {
      const tok = this.peek();
      if (tok.type === 'op' && (tok.value === '*' || tok.value === '/')) {
        this.consume();
        const right = this.parseUnary();
        left = { kind: 'binary', op: tok.value, left, right };
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): AstNode {
    const tok = this.peek();
    if (tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
      this.consume();
      const operand = this.parseUnary();
      return { kind: 'unary', op: tok.value, operand };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): AstNode {
    const tok = this.peek();

    if (tok.type === 'number') {
      this.consume();
      return { kind: 'number', value: tok.value };
    }

    if (tok.type === 'ident') {
      this.consume();
      return { kind: 'ident', name: tok.value };
    }

    if (tok.type === 'lparen') {
      this.consume();
      const inner = this.parseExpr();
      const closing = this.peek();
      if (closing.type !== 'rparen') {
        throw new Error(`Missing closing parenthesis for "(" at position ${tok.pos + 1}`);
      }
      this.consume();
      return inner;
    }

    throw new Error(`Expected number, variable, or "(" at position ${tok.pos + 1}`);
  }
}

function collectIdentifiers(node: AstNode, out: string[]): void {
  switch (node.kind) {
    case 'number':
      return;
    case 'ident':
      out.push(node.name);
      return;
    case 'unary':
      collectIdentifiers(node.operand, out);
      return;
    case 'binary':
      collectIdentifiers(node.left, out);
      collectIdentifiers(node.right, out);
      return;
  }
}

function parseFormula(expr: string): AstNode {
  if (typeof expr !== 'string' || expr.trim().length === 0) {
    throw new Error('Formula expression cannot be empty');
  }
  const tokens = tokenize(expr);
  return new Parser(tokens).parse();
}

function evalAst(node: AstNode, varsUpper: Map<string, number>): number {
  switch (node.kind) {
    case 'number':
      return node.value;
    case 'ident': {
      const value = varsUpper.get(node.name.toUpperCase());
      if (value === undefined || !Number.isFinite(value)) {
        throw new Error(`Unknown variable "${node.name}"`);
      }
      return value;
    }
    case 'unary': {
      const val = evalAst(node.operand, varsUpper);
      return node.op === '-' ? -val : val;
    }
    case 'binary': {
      const left = evalAst(node.left, varsUpper);
      const right = evalAst(node.right, varsUpper);
      switch (node.op) {
        case '+':
          return left + right;
        case '-':
          return left - right;
        case '*':
          return left * right;
        case '/':
          if (right === 0) {
            throw new Error('Division by zero in formula expression');
          }
          return left / right;
      }
    }
  }
}

/**
 * Validates a formula expression's syntax and ensures only allowed category codes are referenced.
 */
export function validateFormulaExpression(
  expr: string,
  allowedCodes: string[],
): { valid: boolean; error?: string } {
  try {
    const ast = parseFormula(expr);
    const allowedUpper = new Set(allowedCodes.map((c) => c.trim().toUpperCase()).filter(Boolean));
    const usedIdentifiers: string[] = [];
    collectIdentifiers(ast, usedIdentifiers);

    for (const ident of usedIdentifiers) {
      if (!allowedUpper.has(ident.toUpperCase())) {
        return {
          valid: false,
          error: `Unknown category code "${ident}". Allowed codes: ${allowedCodes.join(', ') || 'none'}`,
        };
      }
    }

    return { valid: true };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid formula expression',
    };
  }
}

/**
 * Safely evaluates a mathematical formula expression using a recursive-descent parser.
 * Supports +, -, *, /, unary +/-, parentheses, decimals, and case-insensitive variables.
 */
export function evaluateFormulaExpression(expr: string, vars: Record<string, number>): number {
  const ast = parseFormula(expr);
  const varsUpper = new Map<string, number>();
  for (const [key, value] of Object.entries(vars)) {
    varsUpper.set(key.toUpperCase(), value);
  }

  const result = evalAst(ast, varsUpper);
  if (!Number.isFinite(result)) {
    throw new Error('Formula evaluated to a non-finite number');
  }
  return result;
}
