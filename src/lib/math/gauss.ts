/** Gauss–Legendre nodes and weights on [-1, 1] via the Golub–Welsch Jacobi matrix. */

export type GaussRule = { nodes: number[]; weights: number[] };

const cache = new Map<number, GaussRule>();

/**
 * Symmetric Jacobi eigen-decomposition. Columns of V are orthonormal eigenvectors.
 * Written for the small (n ≤ 24) tridiagonal Legendre matrix.
 */
function jacobiEigen(matrix: number[][]): { values: number[]; vectors: number[][] } {
  const n = matrix.length;
  const a = matrix.map((row) => row.slice());
  const v = Array.from({ length: n }, (_, i) => {
    const row = new Array<number>(n).fill(0);
    row[i] = 1;
    return row;
  });

  for (let sweep = 0; sweep < 48; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) off += a[p][q] * a[p][q];
    }
    if (off < 1e-30) break;

    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = a[p][q];
        if (Math.abs(apq) < 1e-16) continue;
        const app = a[p][p];
        const aqq = a[q][q];
        const tau = (aqq - app) / (2 * apq);
        const t =
          tau === 0 ? 1 : Math.sign(tau) / (Math.abs(tau) + Math.sqrt(1 + tau * tau));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;

        a[p][p] = app - t * apq;
        a[q][q] = aqq + t * apq;
        a[p][q] = 0;
        a[q][p] = 0;

        for (let k = 0; k < n; k++) {
          if (k === p || k === q) continue;
          const akp = a[k][p];
          const akq = a[k][q];
          const nextP = c * akp - s * akq;
          const nextQ = s * akp + c * akq;
          a[k][p] = nextP;
          a[p][k] = nextP;
          a[k][q] = nextQ;
          a[q][k] = nextQ;
        }

        for (let k = 0; k < n; k++) {
          const vip = v[k][p];
          const viq = v[k][q];
          v[k][p] = c * vip - s * viq;
          v[k][q] = s * vip + c * viq;
        }
      }
    }
  }

  return { values: a.map((row, i) => row[i]), vectors: v };
}

export function legendre(n: number): GaussRule {
  if (!Number.isInteger(n) || n < 1 || n > 24) {
    throw new Error("Число узлов Гаусса должно быть от 1 до 24.");
  }
  const hit = cache.get(n);
  if (hit) return hit;
  if (n === 1) {
    const rule = { nodes: [0], weights: [2] };
    cache.set(n, rule);
    return rule;
  }

  const j = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n - 1; i++) {
    const beta = (i + 1) / Math.sqrt(4 * (i + 1) * (i + 1) - 1);
    j[i][i + 1] = beta;
    j[i + 1][i] = beta;
  }

  const { values, vectors } = jacobiEigen(j);
  const order = values.map((_, i) => i).sort((i, k) => values[i] - values[k]);
  const rule = {
    nodes: order.map((i) => values[i]),
    weights: order.map((i) => 2 * vectors[0][i] * vectors[0][i]),
  };
  cache.set(n, rule);
  return rule;
}
