import type { Job } from "./integrate.ts";

export type Preset = {
  id: string;
  title: string;
  blurb: string;
  job: Job;
};

const base = {
  intervals: 16,
  gaussN: 6,
  samples: 12_000,
  seed: 7,
} satisfies Pick<Job, "intervals" | "gaussN" | "samples" | "seed">;

/** (√π · erf(1))² — integral of exp(-(x²+y²)) over [-1, 1]². */
const GAUSS_SQUARE = 2.230985141404134;

export const PRESETS: Preset[] = [
  {
    id: "sines",
    title: "Синусы",
    blurb: "Точно 4",
    job: {
      ...base,
      dim: 2,
      expr: "sin(x)*sin(y)",
      a: 0,
      b: Math.PI,
      c: 0,
      d: Math.PI,
      e: 0,
      f: 1,
      exact: 4,
    },
  },
  {
    id: "linear",
    title: "Линейная",
    blurb: "Все методы точны",
    job: {
      ...base,
      dim: 2,
      expr: "x + y",
      a: 0,
      b: 1,
      c: 0,
      d: 1,
      e: 0,
      f: 1,
      exact: 1,
    },
  },
  {
    id: "bell",
    title: "Колокол",
    blurb: "Гладкая, Гаусс быстр",
    job: {
      ...base,
      dim: 2,
      expr: "exp(-(x^2+y^2))",
      a: -1,
      b: 1,
      c: -1,
      d: 1,
      e: 0,
      f: 1,
      exact: GAUSS_SQUARE,
    },
  },
  {
    id: "peak",
    title: "Узкий пик",
    blurb: "Монте-Карло шумит",
    job: {
      ...base,
      samples: 20_000,
      dim: 2,
      expr: "exp(-30*((x-0.35)^2+(y-0.7)^2))",
      a: 0,
      b: 1,
      c: 0,
      d: 1,
      e: 0,
      f: 1,
      exact: null,
    },
  },
  {
    id: "rational",
    title: "Рациональная",
    blurb: "Умеренная гладкость",
    job: {
      ...base,
      dim: 2,
      expr: "1/(1+x^2+y^2)",
      a: 0,
      b: 1,
      c: 0,
      d: 1,
      e: 0,
      f: 1,
      exact: null,
    },
  },
  {
    id: "monomial",
    title: "Тройной моном",
    blurb: "Точно 1/8",
    job: {
      ...base,
      dim: 3,
      intervals: 8,
      gaussN: 5,
      samples: 20_000,
      expr: "x*y*z",
      a: 0,
      b: 1,
      c: 0,
      d: 1,
      e: 0,
      f: 1,
      exact: 0.125,
    },
  },
  {
    id: "triple-sine",
    title: "Тройной синус",
    blurb: "Точно 8",
    job: {
      ...base,
      dim: 3,
      intervals: 10,
      gaussN: 6,
      samples: 24_000,
      expr: "sin(x)*sin(y)*sin(z)",
      a: 0,
      b: Math.PI,
      c: 0,
      d: Math.PI,
      e: 0,
      f: Math.PI,
      exact: 8,
    },
  },
];

export const INITIAL_PRESET = PRESETS[0];
