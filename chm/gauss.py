"""Узлы и веса Гаусса–Лежандра на [-1, 1]. Метод Голуба–Уэлша.

Строится симметричная трёхдиагональная матрица Якоби для многочленов
Лежандра. Её собственные числа — узлы, веса равны 2·v₀² по первой
компоненте нормированного собственного вектора.
"""

from __future__ import annotations

import math

import numpy as np

_cache: dict[int, tuple[np.ndarray, np.ndarray]] = {}


def legendre(n: int) -> tuple[np.ndarray, np.ndarray]:
    if not isinstance(n, (int, np.integer)) or isinstance(n, bool) or n < 1 or n > 24:
        raise ValueError("Число узлов Гаусса должно быть от 1 до 24.")
    n = int(n)
    hit = _cache.get(n)
    if hit is not None:
        return hit
    if n == 1:
        rule = (np.array([0.0]), np.array([2.0]))
        _cache[n] = rule
        return rule

    matrix = np.zeros((n, n), dtype=float)
    for i in range(n - 1):
        beta = (i + 1) / math.sqrt(4 * (i + 1) * (i + 1) - 1)
        matrix[i, i + 1] = beta
        matrix[i + 1, i] = beta

    values, vectors = np.linalg.eigh(matrix)
    weights = 2.0 * vectors[0, :] ** 2
    rule = (values.astype(float), weights.astype(float))
    _cache[n] = rule
    return rule
