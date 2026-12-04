export type Fn3 = (x: number, y: number, z: number) => number;

export class ExprError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ExprError";
  }
}

type Tok =
  | { k: "num"; v: number }
  | { k: "id"; v: string }
  | { k: "op"; v: "+" | "-" | "*" | "/" | "^" }
  | { k: "lp" }
  | { k: "rp" }
  | { k: "comma" }
  | { k: "sqrt" }
  | { k: "eof" };

const FN: Record<string, { js: string; argc: number }> = {
  sin: { js: "Math.sin", argc: 1 },
  cos: { js: "Math.cos", argc: 1 },
  tan: { js: "Math.tan", argc: 1 },
  asin: { js: "Math.asin", argc: 1 },
  acos: { js: "Math.acos", argc: 1 },
  atan: { js: "Math.atan", argc: 1 },
  sinh: { js: "Math.sinh", argc: 1 },
  cosh: { js: "Math.cosh", argc: 1 },
  tanh: { js: "Math.tanh", argc: 1 },
  exp: { js: "Math.exp", argc: 1 },
  ln: { js: "Math.log", argc: 1 },
  log: { js: "Math.log", argc: 1 },
  log10: { js: "Math.log10", argc: 1 },
  sqrt: { js: "Math.sqrt", argc: 1 },
  abs: { js: "Math.abs", argc: 1 },
  sign: { js: "Math.sign", argc: 1 },
  floor: { js: "Math.floor", argc: 1 },
  ceil: { js: "Math.ceil", argc: 1 },
  min: { js: "Math.min", argc: 2 },
  max: { js: "Math.max", argc: 2 },
  atan2: { js: "Math.atan2", argc: 2 },
  pow: { js: "Math.pow", argc: 2 },
};

function tokenize(source: string): Tok[] {
  const s = source.trim();
  if (!s) throw new ExprError("Введите подынтегральную функцию.");
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === " " || c === "\t" || c === "\n" || c === "\r") {
      i++;
      continue;
    }
    if (c === "π") {
      out.push({ k: "id", v: "pi" });
      i++;
      continue;
    }
    if (c === "√") {
      out.push({ k: "sqrt" });
      i++;
      continue;
    }
    if (c === "·" || c === "×") {
      out.push({ k: "op", v: "*" });
      i++;
      continue;
    }
    if ("+-*/^".includes(c)) {
      if (c === "*" && s[i + 1] === "*") {
        out.push({ k: "op", v: "^" });
        i += 2;
        continue;
      }
      out.push({ k: "op", v: c as "+" | "-" | "*" | "/" | "^" });
      i++;
      continue;
    }
    if (c === "(") {
      out.push({ k: "lp" });
      i++;
      continue;
    }
    if (c === ")") {
      out.push({ k: "rp" });
      i++;
      continue;
    }
    if (c === ",") {
      out.push({ k: "comma" });
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const start = i;
      let t = "";
      while (i < s.length && /[0-9.]/.test(s[i])) t += s[i++];
      if (i < s.length && (s[i] === "e" || s[i] === "E")) {
        t += s[i++];
        if (i < s.length && (s[i] === "+" || s[i] === "-")) t += s[i++];
        const expStart = i;
        while (i < s.length && /[0-9]/.test(s[i])) t += s[i++];
        if (i === expStart) throw new ExprError(`Незаконченная экспонента около позиции ${start + 1}.`);
      }
      const v = Number(t);
      if (!Number.isFinite(v)) throw new ExprError(`Не понял число «${t}».`);
      out.push({ k: "num", v });
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      let t = "";
      while (i < s.length && /[A-Za-z0-9_]/.test(s[i])) t += s[i++];
      out.push({ k: "id", v: t });
      continue;
    }
    throw new ExprError(`Неизвестный символ «${c}» в позиции ${i + 1}.`);
  }
  out.push({ k: "eof" });
  return out;
}

class Parser {
  private i = 0;
  private readonly toks: Tok[];
  constructor(toks: Tok[]) {
    this.toks = toks;
  }

  parse(): string {
    const body = this.expr();
    if (this.peek().k !== "eof") {
      throw new ExprError("В выражении остались лишние символы.");
    }
    return body;
  }

  private peek(): Tok {
    return this.toks[this.i] ?? { k: "eof" };
  }

  private eat(): Tok {
    return this.toks[this.i++];
  }

  private expr(): string {
    return this.sum();
  }

  private sum(): string {
    let left = this.prod();
    for (;;) {
      const t = this.peek();
      if (t.k === "op" && (t.v === "+" || t.v === "-")) {
        this.eat();
        left = `(${left}${t.v}${this.prod()})`;
      } else break;
    }
    return left;
  }

  private prod(): string {
    let left = this.pow();
    for (;;) {
      const t = this.peek();
      if (t.k === "op" && (t.v === "*" || t.v === "/")) {
        this.eat();
        left = `(${left}${t.v}${this.pow()})`;
      } else if (this.startsPrimary()) {
        left = `(${left}*${this.pow()})`;
      } else break;
    }
    return left;
  }

  private pow(): string {
    const base = this.unary();
    const t = this.peek();
    if (t.k === "op" && t.v === "^") {
      this.eat();
      return `Math.pow(${base},${this.pow()})`;
    }
    return base;
  }

  private unary(): string {
    const t = this.peek();
    if (t.k === "op" && t.v === "-") {
      this.eat();
      return `(-(${this.unary()}))`;
    }
    if (t.k === "op" && t.v === "+") {
      this.eat();
      return this.unary();
    }
    if (t.k === "sqrt") {
      this.eat();
      return `Math.sqrt(${this.unary()})`;
    }
    return this.primary();
  }

  private startsPrimary(): boolean {
    const t = this.peek();
    return t.k === "num" || t.k === "id" || t.k === "lp" || t.k === "sqrt";
  }

  private primary(): string {
    const t = this.eat();
    if (t.k === "num") return `(${t.v})`;
    if (t.k === "lp") {
      const inner = this.expr();
      const close = this.eat();
      if (close.k !== "rp") throw new ExprError("Не хватает закрывающей скобки.");
      return `(${inner})`;
    }
    if (t.k === "id") {
      const name = t.v.toLowerCase();
      if (name === "x" || name === "y" || name === "z") {
        if (this.peek().k === "lp") {
          throw new ExprError(`«${name}» — переменная, а не функция.`);
        }
        return name;
      }
      if (name === "pi" || name === "π") return `(${Math.PI})`;
      if (name === "e") return `(${Math.E})`;
      const spec = FN[name];
      if (!spec) throw new ExprError(`Неизвестное имя «${t.v}».`);
      if (this.peek().k !== "lp") {
        throw new ExprError(`У функции ${name} нужны скобки: ${name}(…).`);
      }
      this.eat();
      const args: string[] = [];
      if (this.peek().k !== "rp") {
        args.push(this.expr());
        while (this.peek().k === "comma") {
          this.eat();
          args.push(this.expr());
        }
      }
      const close = this.eat();
      if (close.k !== "rp") throw new ExprError(`Не закрыта скобка у ${name}.`);
      if (args.length !== spec.argc) {
        throw new ExprError(
          `${name} принимает ${spec.argc === 1 ? "один аргумент" : `${spec.argc} аргумента`}, а не ${args.length}.`,
        );
      }
      return `${spec.js}(${args.join(",")})`;
    }
    throw new ExprError("Ожидалось число, переменная или скобка.");
  }
}

export function compileExpr(source: string): Fn3 {
  const body = new Parser(tokenize(source)).parse();
  let fn: Fn3;
  try {
    fn = new Function("x", "y", "z", `"use strict"; return (${body});`) as Fn3;
  } catch {
    throw new ExprError("Не удалось разобрать выражение.");
  }
  const probe = fn(0.2, 0.3, 0.4);
  if (typeof probe !== "number") throw new ExprError("Выражение не возвращает число.");
  return fn;
}
