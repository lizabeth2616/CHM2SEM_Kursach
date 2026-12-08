"""Кратный интеграл на прямоугольнике четырьмя методами.

Трапеции, Симпсон и Гаусс–Лежандр считаются как тензорное произведение
одномерных формул. Монте-Карло берёт равномерные точки и домножает
среднее значение функции на объём области.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

from chm.expr import Fn3, compile_expr
from chm.gauss import legendre


@dataclass
class Job:
    dim: int
    expr: str
    a: float
    b: float
    c: float
    d: float
    e: float
    f: float
    intervals: int
    gauss_n: int
    samples: int
    seed: int
    exact: float | None


@dataclass
class CurvePoint:
    evals: int
    value: float
    abs_err: float


@dataclass
class MethodResult:
    id: str
    name: str
    value: float
    evals: int
    abs_err: float
    rel_err: float | None
    stat_half: float | None
    order: float | None
    detail: str
    curve: list[CurvePoint]


@dataclass
class McPoint:
    n: int
    estimate: float
    lo: float
    hi: float


@dataclass
class Heatmap:
    w: int
    h: int
    values: list[float]
    min: float
    max: float
    x0: float
    x1: float
    y0: float
    y1: float
    z_slice: float | None


@dataclass
class SampleDot:
    x: float
    y: float


@dataclass
class Study:
    reference: float
    reference_label: str
    volume: float
    methods: list[MethodResult]
    mc_series: list[McPoint]
    heatmap: Heatmap
    samples: list[SampleDot]
    intervals: int
    gauss_n: int
    samples_n: int


def _fail_finite() -> None:
    raise ValueError("Функция приняла бесконечное или нечисловое значение. Сузьте область или измените выражение.")


def _assert_bounds(job: Job) -> None:
    pairs = [(job.a, job.b, "x"), (job.c, job.d, "y")]
    if job.dim == 3:
        pairs.append((job.e, job.f, "z"))
    elif job.dim != 2:
        raise ValueError("Размерность должна быть 2 или 3.")
    for lo, hi, name in pairs:
        if not math.isfinite(lo) or not math.isfinite(hi):
            raise ValueError(f"Границы по {name} должны быть конечными числами.")
        if not lo < hi:
            raise ValueError(f"Нужно, чтобы левая граница по {name} была меньше правой.")


def _even_intervals(m: float, dim: int) -> int:
    limit = 40 if dim == 2 else 14
    n = int(round(m))
    if not math.isfinite(n):
        n = 8
    n = min(limit, max(2, n))
    if n % 2 == 1:
        n = min(limit, n + 1)
    if n % 2 == 1:
        n -= 1
    return n


def _clamp_gauss(n: float, dim: int) -> int:
    limit = 12 if dim == 2 else 8
    if not math.isfinite(n):
        return 4
    return min(limit, max(2, int(round(n))))


def _clamp_samples(n: float, dim: int) -> int:
    limit = 80_000 if dim == 2 else 40_000
    if not math.isfinite(n):
        return 8_000
    return min(limit, max(400, int(round(n))))


def _trap_axis(a: float, b: float, m: int) -> tuple[list[float], list[float]]:
    h = (b - a) / m
    xs: list[float] = []
    ws: list[float] = []
    for i in range(m + 1):
        xs.append(a + i * h)
        ws.append(h / 2 if i == 0 or i == m else h)
    return xs, ws


def _simpson_axis(a: float, b: float, m: int) -> tuple[list[float], list[float]]:
    h = (b - a) / m
    xs: list[float] = []
    ws: list[float] = []
    for i in range(m + 1):
        xs.append(a + i * h)
        end = i == 0 or i == m
        odd = i % 2 == 1
        coef = 1 if end else 4 if odd else 2
        ws.append((h / 3) * coef)
    return xs, ws


def _gauss_axis(a: float, b: float, n: int) -> tuple[list[float], list[float]]:
    nodes, weights = legendre(n)
    mid = (a + b) / 2
    half = (b - a) / 2
    xs = [mid + half * float(t) for t in nodes]
    ws = [half * float(weight) for weight in weights]
    return xs, ws


def _tensor(fn: Fn3, dim: int, axes: list[tuple[list[float], list[float]]]) -> tuple[float, int]:
    xs, xw = axes[0]
    ys, yw = axes[1]
    value = 0.0
    evals = 0
    if dim == 2:
        for i, x in enumerate(xs):
            for j, y in enumerate(ys):
                v = fn(x, y, 0.0)
                if not math.isfinite(v):
                    _fail_finite()
                value += xw[i] * yw[j] * v
                evals += 1
        return value, evals
    zs, zw = axes[2]
    for i, x in enumerate(xs):
        for j, y in enumerate(ys):
            wxy = xw[i] * yw[j]
            for k, z in enumerate(zs):
                v = fn(x, y, z)
                if not math.isfinite(v):
                    _fail_finite()
                value += wxy * zw[k] * v
                evals += 1
    return value, evals


def _axes_for(kind: str, job: Job, dim: int, level: int) -> list[tuple[list[float], list[float]]]:
    spans = [(job.a, job.b), (job.c, job.d)]
    if dim == 3:
        spans.append((job.e, job.f))
    axes = []
    for lo, hi in spans:
        if kind == "trap":
            axes.append(_trap_axis(lo, hi, level))
        elif kind == "simpson":
            axes.append(_simpson_axis(lo, hi, level))
        else:
            axes.append(_gauss_axis(lo, hi, level))
    return axes


def _rel(err: float, reference: float) -> float | None:
    if not math.isfinite(reference) or abs(reference) < 1e-12:
        return None
    return err / abs(reference)


def observed_order(points: list[CurvePoint], dim_factor: float) -> float | None:
    usable = [p for p in points if p.abs_err > 1e-12 and math.isfinite(p.abs_err)]
    if len(usable) < 2:
        return None
    left, right = usable[-2], usable[-1]
    if not right.evals > left.evals:
        return None
    slope = math.log(right.abs_err / left.abs_err) / math.log(right.evals / left.evals)
    order = -slope * dim_factor
    if not math.isfinite(order) or order < 0.15 or order > 30:
        return None
    return order


def _u32(x: int) -> int:
    return x & 0xFFFFFFFF


def _i32(x: int) -> int:
    x = _u32(x)
    return x - 0x100000000 if x >= 0x80000000 else x


def _imul(a: int, b: int) -> int:
    return _i32(_i32(a) * _i32(b))


def _mulberry32(seed: int):
    """Тот же генератор, что в браузерной версии: одно зерно — одна выборка."""
    a = _u32(seed)

    def rand() -> float:
        nonlocal a
        a = _i32(a + 0x6D2B79F5)
        au = _u32(a)
        t = _imul(au ^ (au >> 15), 1 | au)
        tu = _u32(t)
        inner = _imul(tu ^ (tu >> 7), 61 | tu)
        t = _i32(_i32(t + inner) ^ _i32(t))
        tu = _u32(t)
        return (tu ^ (tu >> 14)) / 4294967296

    return rand


def _mc_checkpoints(total: int) -> list[int]:
    marks: set[int] = set()
    n = min(total, max(400, int(round(total / 24))))
    guard = 0
    while n < total and guard < 48:
        guard += 1
        marks.add(n)
        n = min(total, max(n + 1, int(round(n * 1.75))))
    marks.add(total)
    return sorted(marks)


def _step_list(max_n: int) -> list[int]:
    out: list[int] = []
    m = 2
    while m < max_n:
        out.append(m)
        m *= 2
    if not out or out[-1] != max_n:
        out.append(max_n)
    return out


def _volume(job: Job, dim: int) -> float:
    vol = (job.b - job.a) * (job.d - job.c)
    return vol * (job.f - job.e) if dim == 3 else vol


def _heatmap(fn: Fn3, job: Job, dim: int) -> Heatmap:
    w = 72 if dim == 2 else 56
    h = w
    values = [0.0] * (w * h)
    lo = math.inf
    hi = -math.inf
    z_slice = (job.e + job.f) / 2 if dim == 3 else None
    for j in range(h):
        y = job.c + ((j + 0.5) / h) * (job.d - job.c)
        for i in range(w):
            x = job.a + ((i + 0.5) / w) * (job.b - job.a)
            v = fn(x, y, 0.0 if z_slice is None else z_slice)
            values[j * w + i] = v
            if math.isfinite(v):
                if v < lo:
                    lo = v
                if v > hi:
                    hi = v
    if not math.isfinite(lo) or not math.isfinite(hi):
        _fail_finite()
    if hi - lo < 1e-15:
        hi = lo + 1
    return Heatmap(w, h, values, lo, hi, job.a, job.b, job.c, job.d, z_slice)


def _format_step(h: float) -> str:
    if not math.isfinite(h):
        return "—"
    a = abs(h)
    if a != 0 and (a < 1e-3 or a >= 1e4):
        return f"{h:.2e}"
    return f"{round(h * 1e6) / 1e6:g}"


def _group_int(n: int) -> str:
    return f"{int(round(n)):_}".replace("_", " ")


def run_study(job: Job) -> Study:
    _assert_bounds(job)
    fn = compile_expr(job.expr)
    dim = job.dim
    intervals = _even_intervals(job.intervals, dim)
    gauss_n = _clamp_gauss(job.gauss_n, dim)
    samples_n = _clamp_samples(job.samples, dim)
    volume = _volume(job, dim)

    reference = job.exact
    reference_label = "точное значение"
    if reference is None or not math.isfinite(reference):
        n_ref = 20 if dim == 2 else 10
        reference = _tensor(fn, dim, _axes_for("gauss", job, dim, n_ref))[0]
        reference_label = f"эталон Гаусса–Лежандра, {n_ref} узлов на ось"

    def finish(mid, name, detail, value, evals, curve, stat_half, dim_factor) -> MethodResult:
        abs_err = abs(value - reference)
        return MethodResult(
            mid,
            name,
            value,
            evals,
            abs_err,
            _rel(abs_err, reference),
            stat_half,
            observed_order(curve, dim_factor),
            detail,
            curve,
        )

    def quad_curve(kind: str, levels: list[int]):
        curve: list[CurvePoint] = []
        last = (0.0, 0)
        for level in levels:
            last = _tensor(fn, dim, _axes_for(kind, job, dim, level))
            curve.append(CurvePoint(last[1], last[0], abs(last[0] - reference)))
        return curve, last

    trap_levels = _step_list(intervals)
    trap_curve, trap_last = quad_curve("trap", trap_levels)
    simp_curve, simp_last = quad_curve("simpson", trap_levels)
    gauss_levels = list(range(2, gauss_n + 1))
    gauss_curve, gauss_last = quad_curve("gauss", gauss_levels)

    rand = _mulberry32(job.seed & 0xFFFFFFFF)
    marks = set(_mc_checkpoints(samples_n))
    mc_series: list[McPoint] = []
    dots: list[SampleDot] = []
    stride = max(1, math.ceil(samples_n / 320))
    mean = 0.0
    m2 = 0.0
    for i in range(1, samples_n + 1):
        x = job.a + (job.b - job.a) * rand()
        y = job.c + (job.d - job.c) * rand()
        z = job.e + (job.f - job.e) * rand() if dim == 3 else 0.0
        v = fn(x, y, z)
        if not math.isfinite(v):
            _fail_finite()
        delta = v - mean
        mean += delta / i
        m2 += delta * (v - mean)
        if dim == 2 and i % stride == 0 and len(dots) < 320:
            dots.append(SampleDot(x, y))
        if i in marks:
            variance = m2 / (i - 1) if i > 1 else 0.0
            se = math.sqrt(max(0.0, variance) / i) * volume
            estimate = mean * volume
            mc_series.append(McPoint(i, estimate, estimate - 1.96 * se, estimate + 1.96 * se))

    last_mc = mc_series[-1]
    mc_curve = [CurvePoint(p.n, p.estimate, abs(p.estimate - reference)) for p in mc_series]
    h = (job.b - job.a) / intervals if intervals else 0.0
    methods = [
        finish(
            "trap",
            "Трапеции",
            f"{intervals} интервалов на ось · шаг по x {_format_step(h)}",
            trap_last[0],
            trap_last[1],
            trap_curve,
            None,
            dim,
        ),
        finish(
            "simpson",
            "Симпсон",
            f"{intervals} интервалов на ось · веса 1–4–2–…–1",
            simp_last[0],
            simp_last[1],
            simp_curve,
            None,
            dim,
        ),
        finish(
            "gauss",
            "Гаусс–Лежандр",
            f"{gauss_n} узлов на ось · степень точности {2 * gauss_n - 1}",
            gauss_last[0],
            gauss_last[1],
            gauss_curve,
            None,
            dim,
        ),
        finish(
            "mc",
            "Монте-Карло",
            f"{_group_int(samples_n)} точек · зерно {job.seed & 0xFFFFFFFF}",
            last_mc.estimate,
            samples_n,
            mc_curve,
            (last_mc.hi - last_mc.lo) / 2,
            1,
        ),
    ]
    return Study(
        reference,
        reference_label,
        volume,
        methods,
        mc_series,
        _heatmap(fn, job, dim),
        dots,
        intervals,
        gauss_n,
        samples_n,
    )


def verdict(study: Study) -> str:
    ranked = sorted(study.methods, key=lambda m: m.abs_err)
    best = ranked[0]
    trap = next(m for m in study.methods if m.id == "trap")
    simp = next(m for m in study.methods if m.id == "simpson")
    mc = next(m for m in study.methods if m.id == "mc")
    parts: list[str] = []
    if best.abs_err < 1e-8:
        parts.append(f"«{best.name}» совпал с эталоном с точностью до округления.")
    else:
        parts.append(f"Меньшая погрешность у метода «{best.name}».")
    if trap.abs_err > 1e-14 and simp.abs_err > 0 and trap.abs_err / simp.abs_err > 2:
        ratio = trap.abs_err / simp.abs_err
        pretty = f"{ratio:.1e}" if ratio >= 10 else f"{ratio:.1f}"
        parts.append(
            f"Симпсон точнее трапеций примерно в {pretty.replace('.', ',')} раз при той же сетке."
        )
    if mc.stat_half is not None:
        covers = abs(mc.value - study.reference) <= mc.stat_half * 1.05
        parts.append(
            "95% интервал Монте-Карло накрывает эталон."
            if covers
            else "Эталон вне 95% интервала Монте-Карло: так бывает примерно в одном запуске из двадцати, либо пик функции узкий для равномерной выборки."
        )
    return " ".join(parts)
