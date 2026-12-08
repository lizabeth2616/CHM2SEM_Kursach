"""Рисунки для отчёта и окна программы."""

from __future__ import annotations

import math

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.figure import Figure

from chm.integrate import Study

COLORS = {
    "trap": "#0c4f86",
    "simpson": "#1a78c2",
    "gauss": "#3c97d4",
    "mc": "#14324c",
}

plt.rcParams.update(
    {
        "font.family": "DejaVu Serif",
        "axes.titlesize": 13,
        "axes.labelsize": 11,
        "xtick.labelsize": 9,
        "ytick.labelsize": 9,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.edgecolor": "#14324c",
        "text.color": "#14324c",
        "axes.labelcolor": "#14324c",
        "xtick.color": "#14324c",
        "ytick.color": "#14324c",
        "figure.facecolor": "#e7f3fb",
        "axes.facecolor": "#f8fcff",
        "axes.grid": True,
        "grid.color": "#d3e6f4",
        "grid.linewidth": 0.6,
    }
)


def _style(ax) -> None:
    ax.set_axisbelow(True)


def convergence_figure(study: Study) -> Figure:
    fig, ax = plt.subplots(figsize=(7.2, 4.4), layout="constrained")
    for method in study.methods:
        xs = [p.evals for p in method.curve if p.abs_err > 0]
        ys = [p.abs_err for p in method.curve if p.abs_err > 0]
        if not xs:
            continue
        ax.loglog(xs, ys, marker="o", ms=4.5, lw=1.6, color=COLORS[method.id], label=method.name)
    ax.set_title("Сходимость: абсолютная погрешность")
    ax.set_xlabel("Число вызовов функции")
    ax.set_ylabel("|ответ − эталон|")
    ax.legend(frameon=False)
    _style(ax)
    return fig


def monte_carlo_figure(study: Study) -> Figure:
    fig, ax = plt.subplots(figsize=(7.2, 4.4), layout="constrained")
    ns = [p.n for p in study.mc_series]
    est = [p.estimate for p in study.mc_series]
    lo = [p.lo for p in study.mc_series]
    hi = [p.hi for p in study.mc_series]
    ax.fill_between(ns, lo, hi, color=COLORS["mc"], alpha=0.16, label="95% интервал")
    ax.plot(ns, est, color=COLORS["mc"], lw=1.8, label="Оценка")
    ax.axhline(study.reference, color="#1a78c2", lw=1.2, ls="--", label="Эталон")
    ax.set_xscale("log")
    ax.set_title("Монте-Карло")
    ax.set_xlabel("Число точек")
    ax.set_ylabel("Оценка интеграла")
    ax.legend(frameon=False)
    _style(ax)
    return fig


def heatmap_figure(study: Study) -> Figure:
    heat = study.heatmap
    grid = [heat.values[j * heat.w : (j + 1) * heat.w] for j in range(heat.h)]
    cmap = "Blues"
    fig, ax = plt.subplots(figsize=(5.6, 4.8), layout="constrained")
    image = ax.imshow(
        grid,
        origin="lower",
        extent=(heat.x0, heat.x1, heat.y0, heat.y1),
        aspect="auto",
        cmap=cmap,
        interpolation="bilinear",
    )
    if study.samples:
        ax.scatter(
            [p.x for p in study.samples],
            [p.y for p in study.samples],
            s=8,
            c="#14324c",
            alpha=0.35,
            linewidths=0,
        )
    title = "Поле f(x, y)"
    if heat.z_slice is not None and math.isfinite(heat.z_slice):
        title += f", срез z = {heat.z_slice:.4g}"
    ax.set_title(title)
    ax.set_xlabel("x")
    ax.set_ylabel("y")
    fig.colorbar(image, ax=ax, fraction=0.046, pad=0.04)
    return fig
