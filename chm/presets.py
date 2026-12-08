"""Готовые примеры. Первый открывается при запуске."""

from __future__ import annotations

import math
from dataclasses import dataclass

from chm.integrate import Job

# (√π · erf(1))² — интеграл exp(-(x²+y²)) по [-1, 1]².
GAUSS_SQUARE = 2.230985141404134


@dataclass(frozen=True)
class Preset:
    id: str
    title: str
    blurb: str
    job: Job


_BASE = dict(intervals=16, gauss_n=6, samples=12_000, seed=7)

PRESETS: list[Preset] = [
    Preset(
        "sines",
        "Синусы",
        "Точно 4",
        Job(dim=2, expr="sin(x)*sin(y)", a=0, b=math.pi, c=0, d=math.pi, e=0, f=1, exact=4, **_BASE),
    ),
    Preset(
        "linear",
        "Линейная",
        "Все методы точны",
        Job(dim=2, expr="x + y", a=0, b=1, c=0, d=1, e=0, f=1, exact=1, **_BASE),
    ),
    Preset(
        "bell",
        "Колокол",
        "Гладкая, Гаусс быстр",
        Job(
            dim=2,
            expr="exp(-(x^2+y^2))",
            a=-1,
            b=1,
            c=-1,
            d=1,
            e=0,
            f=1,
            exact=GAUSS_SQUARE,
            **_BASE,
        ),
    ),
    Preset(
        "peak",
        "Узкий пик",
        "Монте-Карло шумит",
        Job(
            dim=2,
            expr="exp(-30*((x-0.35)^2+(y-0.7)^2))",
            a=0,
            b=1,
            c=0,
            d=1,
            e=0,
            f=1,
            intervals=16,
            gauss_n=6,
            samples=20_000,
            seed=7,
            exact=None,
        ),
    ),
    Preset(
        "rational",
        "Рациональная",
        "Умеренная гладкость",
        Job(dim=2, expr="1/(1+x^2+y^2)", a=0, b=1, c=0, d=1, e=0, f=1, exact=None, **_BASE),
    ),
    Preset(
        "monomial",
        "Тройной моном",
        "Точно 1/8",
        Job(
            dim=3,
            expr="x*y*z",
            a=0,
            b=1,
            c=0,
            d=1,
            e=0,
            f=1,
            intervals=8,
            gauss_n=5,
            samples=20_000,
            seed=7,
            exact=0.125,
        ),
    ),
    Preset(
        "triple-sine",
        "Тройной синус",
        "Точно 8",
        Job(
            dim=3,
            expr="sin(x)*sin(y)*sin(z)",
            a=0,
            b=math.pi,
            c=0,
            d=math.pi,
            e=0,
            f=math.pi,
            intervals=10,
            gauss_n=6,
            samples=24_000,
            seed=7,
            exact=8,
        ),
    ),
]

INITIAL_PRESET = PRESETS[0]
