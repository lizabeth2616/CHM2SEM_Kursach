"""Разбор подынтегральной функции в вызываемый объект f(x, y, z).

Поддерживаются + - * / ^, скобки, неявное умножение (2x, sin(x)cos(y)),
π и функции sin, cos, tan, exp, ln, sqrt, abs и другие из белого списка.
В функцию попадает только то, что собрал парсер, а не исходная строка.
"""

from __future__ import annotations

import math
from typing import Callable

Fn3 = Callable[[float, float, float], float]


class ExprError(Exception):
    pass


_FN = {
    "sin": (math.sin, 1),
    "cos": (math.cos, 1),
    "tan": (math.tan, 1),
    "asin": (math.asin, 1),
    "acos": (math.acos, 1),
    "atan": (math.atan, 1),
    "sinh": (math.sinh, 1),
    "cosh": (math.cosh, 1),
    "tanh": (math.tanh, 1),
    "exp": (math.exp, 1),
    "ln": (math.log, 1),
    "log": (math.log, 1),
    "log10": (math.log10, 1),
    "sqrt": (math.sqrt, 1),
    "abs": (math.fabs, 1),
    "sign": (math.copysign, 0),  # обрабатывается отдельно
    "floor": (math.floor, 1),
    "ceil": (math.ceil, 1),
    "min": (min, 2),
    "max": (max, 2),
    "atan2": (math.atan2, 2),
    "pow": (math.pow, 2),
}


def tokenize(source: str) -> list[tuple]:
    s = source.strip()
    if not s:
        raise ExprError("Введите подынтегральную функцию.")
    out: list[tuple] = []
    i = 0
    while i < len(s):
        c = s[i]
        if c in " \t\n\r":
            i += 1
            continue
        if c == "π":
            out.append(("id", "pi"))
            i += 1
            continue
        if c == "√":
            out.append(("sqrt",))
            i += 1
            continue
        if c in "·×":
            out.append(("op", "*"))
            i += 1
            continue
        if c in "+-*/^":
            if c == "*" and i + 1 < len(s) and s[i + 1] == "*":
                out.append(("op", "^"))
                i += 2
                continue
            out.append(("op", c))
            i += 1
            continue
        if c == "(":
            out.append(("lp",))
            i += 1
            continue
        if c == ")":
            out.append(("rp",))
            i += 1
            continue
        if c == ",":
            out.append(("comma",))
            i += 1
            continue
        if c.isdigit() or c == ".":
            start = i
            t = ""
            while i < len(s) and (s[i].isdigit() or s[i] == "."):
                t += s[i]
                i += 1
            if i < len(s) and s[i] in "eE":
                t += s[i]
                i += 1
                if i < len(s) and s[i] in "+-":
                    t += s[i]
                    i += 1
                exp_start = i
                while i < len(s) and s[i].isdigit():
                    t += s[i]
                    i += 1
                if i == exp_start:
                    raise ExprError(f"Незаконченная экспонента около позиции {start + 1}.")
            try:
                value = float(t)
            except ValueError as exc:
                raise ExprError(f"Не понял число «{t}».") from exc
            if not math.isfinite(value):
                raise ExprError(f"Не понял число «{t}».")
            out.append(("num", value))
            continue
        if c.isalpha() or c == "_":
            t = ""
            while i < len(s) and (s[i].isalnum() or s[i] == "_"):
                t += s[i]
                i += 1
            out.append(("id", t))
            continue
        raise ExprError(f"Неизвестный символ «{c}» в позиции {i + 1}.")
    out.append(("eof",))
    return out


class Parser:
    def __init__(self, toks: list[tuple]):
        self.toks = toks
        self.i = 0

    def parse(self) -> str:
        body = self.expr()
        if self.peek()[0] != "eof":
            raise ExprError("В выражении остались лишние символы.")
        return body

    def peek(self) -> tuple:
        if self.i >= len(self.toks):
            return ("eof",)
        return self.toks[self.i]

    def eat(self) -> tuple:
        tok = self.peek()
        self.i += 1
        return tok

    def expr(self) -> str:
        return self.sum()

    def sum(self) -> str:
        left = self.prod()
        while True:
            t = self.peek()
            if t[0] == "op" and t[1] in "+-":
                self.eat()
                left = f"({left}{t[1]}{self.prod()})"
            else:
                break
        return left

    def prod(self) -> str:
        left = self.pow()
        while True:
            t = self.peek()
            if t[0] == "op" and t[1] in "*/":
                self.eat()
                left = f"({left}{t[1]}{self.pow()})"
            elif self.starts_primary():
                left = f"({left}*{self.pow()})"
            else:
                break
        return left

    def pow(self) -> str:
        base = self.unary()
        t = self.peek()
        if t[0] == "op" and t[1] == "^":
            self.eat()
            return f"math.pow({base},{self.pow()})"
        return base

    def unary(self) -> str:
        t = self.peek()
        if t[0] == "op" and t[1] == "-":
            self.eat()
            return f"(-({self.unary()}))"
        if t[0] == "op" and t[1] == "+":
            self.eat()
            return self.unary()
        if t[0] == "sqrt":
            self.eat()
            return f"math.sqrt({self.unary()})"
        return self.primary()

    def starts_primary(self) -> bool:
        return self.peek()[0] in ("num", "id", "lp", "sqrt")

    def primary(self) -> str:
        t = self.eat()
        if t[0] == "num":
            return f"({t[1]!r})"
        if t[0] == "lp":
            inner = self.expr()
            close = self.eat()
            if close[0] != "rp":
                raise ExprError("Не хватает закрывающей скобки.")
            return f"({inner})"
        if t[0] == "id":
            name = t[1].lower()
            if name in ("x", "y", "z"):
                if self.peek()[0] == "lp":
                    raise ExprError(f"«{name}» — переменная, а не функция.")
                return name
            if name == "pi":
                return "(math.pi)"
            if name == "e":
                return "(math.e)"
            spec = _FN.get(name)
            if spec is None:
                raise ExprError(f"Неизвестное имя «{t[1]}».")
            if self.peek()[0] != "lp":
                raise ExprError(f"У функции {name} нужны скобки: {name}(…).")
            self.eat()
            args: list[str] = []
            if self.peek()[0] != "rp":
                args.append(self.expr())
                while self.peek()[0] == "comma":
                    self.eat()
                    args.append(self.expr())
            close = self.eat()
            if close[0] != "rp":
                raise ExprError(f"Не закрыта скобка у {name}.")
            _fn, argc = spec
            if name == "sign":
                argc = 1
            if len(args) != argc:
                word = "один аргумент" if argc == 1 else f"{argc} аргумента"
                raise ExprError(f"{name} принимает {word}, а не {len(args)}.")
            if name == "sign":
                return f"math.copysign(1.0,{args[0]})"
            return f"_fn_{name}({','.join(args)})"
        raise ExprError("Ожидалось число, переменная или скобка.")


def compile_expr(source: str) -> Fn3:
    body = Parser(tokenize(source)).parse()
    env: dict = {"__builtins__": {}, "math": math}
    for name, (fn, _argc) in _FN.items():
        if name == "sign":
            continue
        env[f"_fn_{name}"] = fn
    try:
        compiled = eval(f"lambda x, y, z: ({body})", env)  # noqa: S307
    except Exception as exc:
        raise ExprError("Не удалось разобрать выражение.") from exc
    probe = compiled(0.2, 0.3, 0.4)
    if isinstance(probe, bool) or not isinstance(probe, (int, float)):
        raise ExprError("Выражение не возвращает число.")
    return compiled
