"""Печать таблицы и сохранение графиков без окна.

    python main.py
    python main.py --all
    python main.py --expr "x*y" --a 0 --b 1 --c 0 --d 1 --exact 0.25
"""

from __future__ import annotations

import argparse
import math
from pathlib import Path

from chm.integrate import Job, run_study, verdict
from chm.plots import convergence_figure, heatmap_figure, monte_carlo_figure
from chm.presets import INITIAL_PRESET, PRESETS


def _sci(value: float) -> str:
    if not math.isfinite(value):
        return "—"
    if value == 0 or (1e-3 <= abs(value) < 1e4):
        return f"{value:.8g}"
    return f"{value:.3e}"


def print_study(title: str, study) -> None:
    print(f"\n{title}")
    print(f"Эталон: {_sci(study.reference)}  ({study.reference_label})")
    print(f"{'Метод':<16} {'Значение':>14} {'Погрешность':>14} {'Вызовы':>10} {'Порядок':>8}")
    for method in study.methods:
        order = "—" if method.order is None else f"{method.order:.2f}"
        print(
            f"{method.name:<16} {_sci(method.value):>14} {_sci(method.abs_err):>14} "
            f"{method.evals:>10} {order:>8}"
        )
    print(verdict(study))


def save_figures(study, folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    convergence_figure(study).savefig(folder / "convergence.png", dpi=160)
    monte_carlo_figure(study).savefig(folder / "monte_carlo.png", dpi=160)
    heatmap_figure(study).savefig(folder / "heatmap.png", dpi=160)


def job_from_args(args: argparse.Namespace) -> Job:
    exact = None if args.exact is None else float(args.exact)
    return Job(
        dim=args.dim,
        expr=args.expr,
        a=args.a,
        b=args.b,
        c=args.c,
        d=args.d,
        e=args.e,
        f=args.f,
        intervals=args.intervals,
        gauss_n=args.gauss,
        samples=args.samples,
        seed=args.seed,
        exact=exact,
    )


def main() -> None:
    base = INITIAL_PRESET.job
    parser = argparse.ArgumentParser(description="Кратные интегралы: сравнение четырёх методов")
    parser.add_argument("--all", action="store_true", help="прогнать все примеры")
    parser.add_argument("--expr", default=base.expr)
    parser.add_argument("--dim", type=int, default=base.dim, choices=(2, 3))
    parser.add_argument("--a", type=float, default=base.a)
    parser.add_argument("--b", type=float, default=base.b)
    parser.add_argument("--c", type=float, default=base.c)
    parser.add_argument("--d", type=float, default=base.d)
    parser.add_argument("--e", type=float, default=base.e)
    parser.add_argument("--f", type=float, default=base.f)
    parser.add_argument("--intervals", type=int, default=base.intervals)
    parser.add_argument("--gauss", type=int, default=base.gauss_n)
    parser.add_argument("--samples", type=int, default=base.samples)
    parser.add_argument("--seed", type=int, default=base.seed)
    parser.add_argument("--exact", type=float, default=base.exact)
    parser.add_argument("--out", default="figures")
    args = parser.parse_args()

    if args.all:
        for preset in PRESETS:
            print_study(f"{preset.title}: {preset.job.expr}", run_study(preset.job))
        return

    study = run_study(job_from_args(args))
    print_study(args.expr, study)
    folder = Path(args.out)
    save_figures(study, folder)
    print(f"Графики: {folder.resolve()}/convergence.png, monte_carlo.png, heatmap.png")


if __name__ == "__main__":
    main()
