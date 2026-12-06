import { parse, type MathNode } from "mathjs";

export const ALLOWED_FUNCTIONS = new Set([
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "sinh",
  "cosh",
  "tanh",
  "exp",
  "log",
  "ln",
  "log10",
  "log2",
  "sqrt",
  "cbrt",
  "abs",
  "floor",
  "ceil",
  "round",
  "sign",
  "min",
  "max",
  "pow",
]);

export const ALLOWED_CONSTANTS = new Set(["pi", "e", "PI", "E"]);

const SAFE_SCOPE_FUNCTIONS: Record<string, unknown> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  exp: Math.exp,
  log: Math.log,
  ln: Math.log,
  log10: Math.log10,
  log2: Math.log2,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign,
  min: Math.min,
  max: Math.max,
  pow: Math.pow,
  pi: Math.PI,
  PI: Math.PI,
  e: Math.E,
  E: Math.E,
};

const FORBIDDEN_NODE_TYPES = new Set([
  "AssignmentNode",
  "FunctionAssignmentNode",
  "AccessorNode",
  "IndexNode",
  "BlockNode",
  "ObjectNode",
  "ArrayNode",
  "RangeNode",
]);

export interface ParseSuccess {
  ok: true;
  expression: string;
  evaluate: (x: number) => number;
}

export interface ParseFailure {
  ok: false;
  error: string;
}

export type ParseResult = ParseSuccess | ParseFailure;

function validateAst(
  node: MathNode,
  allowX: boolean
): { valid: true } | { valid: false; error: string } {
  let error: string | null = null;

  node.traverse((child, _path, parent) => {
    if (error) return;

    if (FORBIDDEN_NODE_TYPES.has(child.type)) {
      error = `Disallowed syntax (${child.type}) in expression.`;
      return;
    }

    if (child.type === "FunctionNode") {
      const fnNode = child as MathNode & { fn?: { name?: string } };
      const fnName = fnNode.fn?.name;
      if (!fnName || !ALLOWED_FUNCTIONS.has(fnName)) {
        error = `Function "${fnName ?? "unknown"}" is not allowed.`;
        return;
      }
    }

    if (child.type === "SymbolNode") {
      const symNode = child as MathNode & { name: string };
      const name = symNode.name;

      // Skip function name symbol when it is the callee of a FunctionNode
      if (
        parent &&
        parent.type === "FunctionNode" &&
        (parent as MathNode & { fn?: MathNode }).fn === child
      ) {
        return;
      }

      if (name === "x") {
        if (!allowX) {
          error = `Variable "x" is not allowed in a constant expression.`;
        }
        return;
      }

      if (!ALLOWED_CONSTANTS.has(name)) {
        error = `Unknown symbol "${name}". Only variable "x", constants (pi, e), and standard math functions are allowed.`;
      }
    }
  });

  if (error) {
    return { valid: false, error };
  }
  return { valid: true };
}

/**
 * Safely parses and compiles a mathematical expression f(x) using math.js AST
 * validation (parse + compile only, never eval).
 */
export function parseFunctionExpression(raw: string): ParseResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Expression cannot be empty." };
  }
  if (trimmed.length > 300) {
    return { ok: false, error: "Expression is too long (max 300 characters)." };
  }

  try {
    const ast = parse(trimmed);
    const check = validateAst(ast, true);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }

    const compiled = ast.compile();
    const evaluate = (x: number): number => {
      const val = compiled.evaluate({ ...SAFE_SCOPE_FUNCTIONS, x });
      if (typeof val === "number") {
        return val;
      }
      if (typeof val === "boolean") {
        return val ? 1 : 0;
      }
      // Complex numbers or non-numeric results are flagged as NaN
      return Number.NaN;
    };

    return {
      ok: true,
      expression: trimmed,
      evaluate,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Invalid mathematical expression.";
    return { ok: false, error: `Syntax error: ${message}` };
  }
}

/**
 * Safely parses a constant numeric expression such as "pi", "pi/4", "e - 1", or "(1 - cos(50))/50".
 */
export function parseConstantExpression(
  raw: string
): { ok: true; value: number } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Value cannot be empty." };
  }

  try {
    const ast = parse(trimmed);
    const check = validateAst(ast, false);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }

    const compiled = ast.compile();
    const val = compiled.evaluate({ ...SAFE_SCOPE_FUNCTIONS });
    if (typeof val !== "number" || !Number.isFinite(val)) {
      return { ok: false, error: "Expression did not evaluate to a finite number." };
    }
    return { ok: true, value: val };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid numeric expression.";
    return { ok: false, error: message };
  }
}
