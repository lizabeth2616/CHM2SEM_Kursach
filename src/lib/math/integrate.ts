import { compileExpr, type Fn3 } from "./expr.ts";
import { legendre } from "./gauss.ts";

export type Dim = 2 | 3;
export type MethodId = "trap" | "simpson" | "gauss" | "mc";

export type Job = {
  dim: Dim;
  expr: string;
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
  intervals: number;
  gaussN: number;
  samples: number;
  seed: number;
  exact: number | null;
};

export type CurvePoint = { evals: number; value: number; absErr: number };

export type MethodResult = {
  id: MethodId;
  name: string;
  value: number;
  evals: number;
  absErr: number;
  relErr: number | null;
  statHalf: number | null;
  order: number | null;
  detail: string;
  curve: CurvePoint[];
};

export type McPoint = { n: number; estimate: number; lo: number; hi: number };

export type Heatmap = {
  w: number;
  h: number;
  values: number[];
  min: number;
  max: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  zSlice: number | null;
};

export type SampleDot = { x: number; y: number };

export type Study = {
  signature: string;
  reference: number;
  referenceLabel: string;
  volume: number;
  methods: MethodResult[];
  mcSeries: McPoint[];
  heatmap: Heatmap;
  samples: SampleDot[];
  intervals: number;
  gaussN: number;
  samplesN: number;
};

type Axis = { x: number[]; w: number[] };

function assertBounds(job: Job) {
  const pairs: [number, number, string][] =
    job.dim === 2
      ? [
          [job.a, job.b, "x"],
          [job.c, job.d, "y"],
        ]
      : [
          [job.a, job.b, "x"],
          [job.c, job.d, "y"],
          [job.e, job.f, "z"],
        ];
  for (const [lo, hi, name] of pairs) {
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
      throw new Error(`Границы по ${name} должны быть конечными числами.`);
    }
    if (!(lo < hi)) throw new Error(`Нужно, чтобы левая граница по ${name} была меньше правой.`);
  }
}

function evenIntervals(m: number, dim: Dim): number {
  const max = dim === 2 ? 40 : 14;
  let n = Math.round(m);
  if (!Number.isFinite(n)) n = 8;
  n = Math.min(max, Math.max(2, n));
  if (n % 2 === 1) n = Math.min(max, n + 1);
  if (n % 2 === 1) n -= 1;
  return n;
}

function clampGauss(n: number, dim: Dim): number {
  const max = dim === 2 ? 12 : 8;
  if (!Number.isFinite(n)) return 4;
  return Math.min(max, Math.max(2, Math.round(n)));
}

function clampSamples(n: number, dim: Dim): number {
  const max = dim === 2 ? 80_000 : 40_000;
  if (!Number.isFinite(n)) return 8_000;
  return Math.min(max, Math.max(400, Math.round(n)));
}

function trapAxis(a: number, b: number, m: number): Axis {
  const h = (b - a) / m;
  const x: number[] = [];
  const w: number[] = [];
  for (let i = 0; i <= m; i++) {
    x.push(a + i * h);
    w.push(i === 0 || i === m ? h / 2 : h);
  }
  return { x, w };
}

function simpsonAxis(a: number, b: number, m: number): Axis {
  const h = (b - a) / m;
  const x: number[] = [];
  const w: number[] = [];
  for (let i = 0; i <= m; i++) {
    x.push(a + i * h);
    const end = i === 0 || i === m;
    const odd = i % 2 === 1;
    w.push((h / 3) * (end ? 1 : odd ? 4 : 2));
  }
  return { x, w };
}

function gaussAxis(a: number, b: number, n: number): Axis {
  const rule = legendre(n);
  const mid = (a + b) / 2;
  const half = (b - a) / 2;
  return {
    x: rule.nodes.map((t) => mid + half * t),
    w: rule.weights.map((weight) => half * weight),
  };
}

function tensor(fn: Fn3, dim: Dim, axes: Axis[]): { value: number; evals: number } {
  const [x, y, z] = axes;
  let value = 0;
  let evals = 0;
  if (dim === 2) {
    for (let i = 0; i < x.x.length; i++) {
      for (let j = 0; j < y.x.length; j++) {
        const v = fn(x.x[i], y.x[j], 0);
        if (!Number.isFinite(v)) failFinite();
        value += x.w[i] * y.w[j] * v;
        evals++;
      }
    }
    return { value, evals };
  }
  for (let i = 0; i < x.x.length; i++) {
    for (let j = 0; j < y.x.length; j++) {
      const wxy = x.w[i] * y.w[j];
      for (let k = 0; k < z.x.length; k++) {
        const v = fn(x.x[i], y.x[j], z.x[k]);
        if (!Number.isFinite(v)) failFinite();
        value += wxy * z.w[k] * v;
        evals++;
      }
    }
  }
  return { value, evals };
}

function failFinite(): never {
  throw new Error("Функция приняла бесконечное или нечисловое значение. Сузьте область или измените выражение.");
}

function axesFor(
  kind: "trap" | "simpson" | "gauss",
  job: Job,
  dim: Dim,
  level: number,
): Axis[] {
  const spans: [number, number][] =
    dim === 2
      ? [
          [job.a, job.b],
          [job.c, job.d],
        ]
      : [
          [job.a, job.b],
          [job.c, job.d],
          [job.e, job.f],
        ];
  return spans.map(([lo, hi]) => {
    if (kind === "trap") return trapAxis(lo, hi, level);
    if (kind === "simpson") return simpsonAxis(lo, hi, level);
    return gaussAxis(lo, hi, level);
  });
}

function rel(err: number, reference: number): number | null {
  if (!Number.isFinite(reference) || Math.abs(reference) < 1e-12) return null;
  return err / Math.abs(reference);
}

export function observedOrder(points: CurvePoint[], dimFactor: number): number | null {
  const usable = points.filter((p) => p.absErr > 1e-12 && Number.isFinite(p.absErr));
  if (usable.length < 2) return null;
  const left = usable[usable.length - 2];
  const right = usable[usable.length - 1];
  if (!(right.evals > left.evals)) return null;
  const slope = Math.log(right.absErr / left.absErr) / Math.log(right.evals / left.evals);
  const order = -slope * dimFactor;
  if (!Number.isFinite(order) || order < 0.15 || order > 30) return null;
  return order;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mcCheckpoints(total: number): number[] {
  const marks = new Set<number>();
  let n = Math.min(total, Math.max(400, Math.round(total / 24)));
  let guard = 0;
  while (n < total && guard++ < 48) {
    marks.add(n);
    n = Math.min(total, Math.max(n + 1, Math.round(n * 1.75)));
  }
  marks.add(total);
  return [...marks].sort((p, q) => p - q);
}

function stepList(max: number): number[] {
  const out: number[] = [];
  for (let m = 2; m < max; m *= 2) out.push(m);
  if (out[out.length - 1] !== max) out.push(max);
  return out;
}

function volumeOf(job: Job, dim: Dim): number {
  const vol = (job.b - job.a) * (job.d - job.c);
  return dim === 3 ? vol * (job.f - job.e) : vol;
}

function buildHeatmap(fn: Fn3, job: Job, dim: Dim): Heatmap {
  const w = dim === 2 ? 72 : 56;
  const h = w;
  const values = new Array<number>(w * h);
  let min = Infinity;
  let max = -Infinity;
  const zSlice = dim === 3 ? (job.e + job.f) / 2 : null;
  for (let j = 0; j < h; j++) {
    const y = job.c + ((j + 0.5) / h) * (job.d - job.c);
    for (let i = 0; i < w; i++) {
      const x = job.a + ((i + 0.5) / w) * (job.b - job.a);
      const v = fn(x, y, zSlice ?? 0);
      values[j * w + i] = v;
      if (Number.isFinite(v)) {
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) failFinite();
  if (max - min < 1e-15) max = min + 1;
  return { w, h, values, min, max, x0: job.a, x1: job.b, y0: job.c, y1: job.d, zSlice };
}

export function jobSignature(job: Job): string {
  return JSON.stringify([
    job.dim,
    job.expr.trim(),
    job.a,
    job.b,
    job.c,
    job.d,
    job.e,
    job.f,
    job.intervals,
    job.gaussN,
    job.samples,
    job.seed,
    job.exact,
  ]);
}

export function runStudy(job: Job): Study {
  assertBounds(job);
  const fn = compileExpr(job.expr);
  const dim = job.dim;
  const intervals = evenIntervals(job.intervals, dim);
  const gaussN = clampGauss(job.gaussN, dim);
  const samplesN = clampSamples(job.samples, dim);
  const volume = volumeOf(job, dim);

  let reference = job.exact;
  let referenceLabel = "точное значение";
  if (reference == null || !Number.isFinite(reference)) {
    const nRef = dim === 2 ? 20 : 10;
    reference = tensor(fn, dim, axesFor("gauss", job, dim, nRef)).value;
    referenceLabel = `эталон Гаусса–Лежандра, ${nRef} узлов на ось`;
  }

  const finish = (
    id: MethodId,
    name: string,
    detail: string,
    value: number,
    evals: number,
    curve: CurvePoint[],
    statHalf: number | null,
    dimFactor: number,
  ): MethodResult => {
    const absErr = Math.abs(value - reference);
    return {
      id,
      name,
      value,
      evals,
      absErr,
      relErr: rel(absErr, reference),
      statHalf,
      order: observedOrder(curve, dimFactor),
      detail,
      curve,
    };
  };

  const quadCurve = (kind: "trap" | "simpson" | "gauss", levels: number[]) => {
    const curve: CurvePoint[] = [];
    let last = { value: 0, evals: 0 };
    for (const level of levels) {
      last = tensor(fn, dim, axesFor(kind, job, dim, level));
      curve.push({ evals: last.evals, value: last.value, absErr: Math.abs(last.value - reference) });
    }
    return { curve, last };
  };

  const trapLevels = stepList(intervals);
  const trap = quadCurve("trap", trapLevels);
  const simp = quadCurve("simpson", trapLevels);
  const gaussLevels = Array.from({ length: gaussN - 1 }, (_, i) => i + 2);
  const gauss = quadCurve("gauss", gaussLevels);

  const rand = mulberry32(job.seed >>> 0);
  const marks = new Set(mcCheckpoints(samplesN));
  const mcSeries: McPoint[] = [];
  const dots: SampleDot[] = [];
  const stride = Math.max(1, Math.ceil(samplesN / 320));
  let mean = 0;
  let m2 = 0;
  for (let i = 1; i <= samplesN; i++) {
    const x = job.a + (job.b - job.a) * rand();
    const y = job.c + (job.d - job.c) * rand();
    const z = dim === 3 ? job.e + (job.f - job.e) * rand() : 0;
    const v = fn(x, y, z);
    if (!Number.isFinite(v)) failFinite();
    const delta = v - mean;
    mean += delta / i;
    m2 += delta * (v - mean);
    if (dim === 2 && i % stride === 0 && dots.length < 320) dots.push({ x, y });
    if (marks.has(i)) {
      const variance = i > 1 ? m2 / (i - 1) : 0;
      const se = Math.sqrt(Math.max(0, variance) / i) * volume;
      const estimate = mean * volume;
      mcSeries.push({
        n: i,
        estimate,
        lo: estimate - 1.96 * se,
        hi: estimate + 1.96 * se,
      });
    }
  }
  const lastMc = mcSeries[mcSeries.length - 1];
  const mcCurve: CurvePoint[] = mcSeries.map((p) => ({
    evals: p.n,
    value: p.estimate,
    absErr: Math.abs(p.estimate - reference),
  }));

  const h = intervals > 0 ? (job.b - job.a) / intervals : 0;
  const methods: MethodResult[] = [
    finish(
      "trap",
      "Трапеции",
      `${intervals} интервалов на ось · шаг по x ${formatStep(h)}`,
      trap.last.value,
      trap.last.evals,
      trap.curve,
      null,
      dim,
    ),
    finish(
      "simpson",
      "Симпсон",
      `${intervals} интервалов на ось · веса 1–4–2–…–1`,
      simp.last.value,
      simp.last.evals,
      simp.curve,
      null,
      dim,
    ),
    finish(
      "gauss",
      "Гаусс–Лежандр",
      `${gaussN} узлов на ось · степень точности ${2 * gaussN - 1}`,
      gauss.last.value,
      gauss.last.evals,
      gauss.curve,
      null,
      dim,
    ),
    finish(
      "mc",
      "Монте-Карло",
      `${groupInt(samplesN)} точек · зерно ${job.seed >>> 0}`,
      lastMc.estimate,
      samplesN,
      mcCurve,
      (lastMc.hi - lastMc.lo) / 2,
      1,
    ),
  ];

  return {
    signature: jobSignature(job),
    reference,
    referenceLabel,
    volume,
    methods,
    mcSeries,
    heatmap: buildHeatmap(fn, job, dim),
    samples: dots,
    intervals,
    gaussN,
    samplesN,
  };
}

function formatStep(h: number): string {
  if (!Number.isFinite(h)) return "—";
  const a = Math.abs(h);
  if (a !== 0 && (a < 1e-3 || a >= 1e4)) return h.toExponential(2);
  return String(Math.round(h * 1e6) / 1e6);
}

function groupInt(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function verdict(study: Study): string {
  const ranked = [...study.methods].sort((p, q) => p.absErr - q.absErr);
  const best = ranked[0];
  const trap = study.methods.find((m) => m.id === "trap");
  const simp = study.methods.find((m) => m.id === "simpson");
  const mc = study.methods.find((m) => m.id === "mc");
  const parts: string[] = [];
  if (best && best.absErr < 1e-8) {
    parts.push(`«${best.name}» совпал с эталоном с точностью до округления.`);
  } else if (best) {
    parts.push(`Меньшая погрешность у метода «${best.name}».`);
  }
  if (trap && simp && trap.absErr > 1e-14 && simp.absErr > 0 && trap.absErr / simp.absErr > 2) {
    const ratio = trap.absErr / simp.absErr;
    const pretty = ratio >= 10 ? ratio.toExponential(1) : ratio.toFixed(ratio >= 10 ? 0 : 1);
    parts.push(`Симпсон точнее трапеций примерно в ${pretty.replace(".", ",")} раз при той же сетке.`);
  }
  if (mc?.statHalf != null) {
    const covers = Math.abs(mc.value - study.reference) <= mc.statHalf * 1.05;
    parts.push(
      covers
        ? "95% интервал Монте-Карло накрывает эталон."
        : "Эталон вне 95% интервала Монте-Карло: так бывает примерно в одном запуске из двадцати, либо пик функции узкий для равномерной выборки.",
    );
  }
  return parts.join(" ");
}
