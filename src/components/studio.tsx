import { useEffect, useMemo, useState } from "react";
import { ConvergenceCharts } from "@/components/charts";
import { FieldPlot } from "@/components/field-plot";
import { formatErr, formatNum } from "@/lib/format";
import { compileExpr } from "@/lib/math/expr";
import {
  jobSignature,
  runStudy,
  verdict,
  type Job,
  type MethodId,
  type MethodResult,
  type Study,
} from "@/lib/math/integrate";
import { INITIAL_PRESET, PRESETS } from "@/lib/math/presets";

const SWATCH: Record<MethodId, string> = {
  trap: "bg-clay",
  simpson: "bg-brass",
  gauss: "bg-sage",
  mc: "bg-ink",
};

function orderLine(method: MethodResult): string | null {
  if (method.absErr < 1e-9) return "погрешность на уровне округления";
  if (method.order == null) return null;
  if (method.order > 12) return "сходимость быстрее степенной";
  return `наблюдаемый порядок ≈ ${formatNum(method.order, 3)}`;
}

function Limits({ lo, hi }: { lo: number; hi: number }) {
  return (
    <span className="mx-1 inline-flex flex-col items-center leading-none">
      <span className="text-xs text-muted">{formatNum(hi)}</span>
      <span className="display text-3xl leading-none">∫</span>
      <span className="text-xs text-muted">{formatNum(lo)}</span>
    </span>
  );
}

function reportText(job: Job, study: Study): string {
  const lines = [
    `I = интеграл ${job.expr}`,
    `Область: x∈[${job.a}; ${job.b}], y∈[${job.c}; ${job.d}]${job.dim === 3 ? `, z∈[${job.e}; ${job.f}]` : ""}`,
    `Объём: ${study.volume}`,
    `${study.referenceLabel}: ${study.reference}`,
    "",
    ...study.methods.map(
      (m) =>
        `${m.name}: ${m.value}  |Δ|=${m.absErr}  вызовов=${m.evals}` +
        (m.statHalf != null ? `  полуширина 95%=${m.statHalf}` : "") +
        (m.order != null ? `  порядок≈${m.order.toFixed(2)}` : ""),
    ),
    "",
    verdict(study),
  ];
  return lines.join("\n");
}

export function Studio() {
  const [job, setJob] = useState<Job>(INITIAL_PRESET.job);
  const [ran, setRan] = useState<Job>(INITIAL_PRESET.job);
  const [presetId, setPresetId] = useState<string | null>(INITIAL_PRESET.id);
  const [study, setStudy] = useState<Study>(() => runStudy(INITIAL_PRESET.job));
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const parseError = useMemo(() => {
    try {
      compileExpr(job.expr);
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : "Не разобрал выражение.";
    }
  }, [job.expr]);

  const stale = jobSignature(job) !== study.signature;
  const maxIntervals = job.dim === 2 ? 40 : 14;
  const maxGauss = job.dim === 2 ? 12 : 8;
  const maxSamples = job.dim === 2 ? 80_000 : 40_000;

  function edit(partial: Partial<Job>, keepExact: boolean) {
    setPresetId(null);
    setJob((current) => ({
      ...current,
      ...partial,
      exact: keepExact ? current.exact : null,
    }));
  }

  function compute(next: Job = job) {
    try {
      const result = runStudy(next);
      setStudy(result);
      setRan(next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось посчитать интеграл.");
    }
  }

  function applyPreset(id: string) {
    const preset = PRESETS.find((item) => item.id === id);
    if (!preset) return;
    setPresetId(id);
    setJob(preset.job);
    compute(preset.job);
  }

  async function copyReport() {
    const text = reportText(ran, study);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 md:px-8 md:py-12">
      <header className="max-w-3xl">
        <div className="mb-4 flex items-center gap-3 text-brass">
          <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
            <rect x="3" y="3" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="11" cy="11" r="2" fill="currentColor" />
            <circle cx="21" cy="11" r="2" fill="currentColor" />
            <circle cx="11" cy="21" r="2" fill="currentColor" />
            <circle cx="21" cy="21" r="2" fill="currentColor" />
          </svg>
          <p className="text-xs tracking-widest text-muted uppercase">Численные методы · тема 9</p>
        </div>
        <h1 className="display text-5xl text-ink sm:text-6xl">Квадратура</h1>
        <p className="mt-4 max-w-2xl text-base text-muted">
          Кратные интегралы по прямоугольнику: составные трапеции и Симпсон, тензорный Гаусс–Лежандр и
          Монте-Карло с 95% интервалом.
        </p>
      </header>

      <div className="mt-10 grid items-start gap-6 lg:grid-cols-3">
        <form
          className="order-3 rounded-xl border border-line bg-surface p-4 lg:order-none lg:col-start-1 lg:row-start-1"
          onSubmit={(event) => {
            event.preventDefault();
            compute();
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                [2, "Двойной"],
                [3, "Тройной"],
              ] as const
            ).map(([dim, label]) => (
              <button
                key={dim}
                type="button"
                onClick={() => edit({ dim }, true)}
                className={
                  job.dim === dim
                    ? "h-11 rounded-lg bg-ink text-sm text-bg"
                    : "h-11 rounded-lg border border-line bg-bg text-sm"
                }
              >
                {label}
              </button>
            ))}
          </div>

          <label className="mt-4 block text-sm">
            Подынтегральная функция
            <textarea
              className="field mt-1"
              value={job.expr}
              spellCheck={false}
              rows={2}
              aria-invalid={parseError != null}
              onChange={(event) => edit({ expr: event.target.value }, false)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                  event.preventDefault();
                  compute();
                }
              }}
            />
          </label>
          <p className={`mt-1 text-xs ${parseError ? "text-clay" : "text-muted"}`}>
            {parseError ?? "x, y, z · sin cos exp ln sqrt · pi, e · степень ^ · Ctrl+Enter"}
          </p>

          <fieldset className="mt-4">
            <legend className="text-sm">Область</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(
                [
                  ["a", "x от", job.a],
                  ["b", "x до", job.b],
                  ["c", "y от", job.c],
                  ["d", "y до", job.d],
                  ["e", "z от", job.e],
                  ["f", "z до", job.f],
                ] as const
              )
                .filter(([key]) => job.dim === 3 || (key !== "e" && key !== "f"))
                .map(([key, label, value]) => (
                  <BoundField
                    key={key}
                    label={label}
                    value={value}
                    onCommit={(next) => edit({ [key]: next }, false)}
                  />
                ))}
            </div>
          </fieldset>

          <div className="mt-4 space-y-3">
            <Slider
              label="Интервалы на ось"
              value={Math.min(job.intervals, maxIntervals)}
              min={2}
              max={maxIntervals}
              step={2}
              onChange={(intervals) => edit({ intervals }, true)}
            />
            <Slider
              label="Узлы Гаусса на ось"
              value={Math.min(job.gaussN, maxGauss)}
              min={2}
              max={maxGauss}
              step={1}
              onChange={(gaussN) => edit({ gaussN }, true)}
            />
            <Slider
              label="Точки Монте-Карло"
              value={Math.min(job.samples, maxSamples)}
              min={400}
              max={maxSamples}
              step={400}
              display={formatNum(Math.min(job.samples, maxSamples), 6)}
              onChange={(samples) => edit({ samples }, true)}
            />
            <label className="block text-sm">
              <span className="flex justify-between">
                Зерно выборки
                <span className="num text-muted">{job.seed}</span>
              </span>
              <input
                className="field num mt-1"
                type="number"
                step={1}
                value={job.seed}
                onChange={(event) => {
                  const seed = Number(event.target.value);
                  if (Number.isFinite(seed)) edit({ seed: Math.round(seed) }, true);
                }}
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={parseError != null}
            className="mt-4 h-11 w-full rounded-lg bg-ink text-sm font-medium text-bg disabled:opacity-40"
          >
            Вычислить
          </button>
          {error && <p className="mt-2 text-sm text-clay">{error}</p>}
          {stale && !error && (
            <p className="mt-2 text-sm text-brass">Параметры изменились — результат ниже от прошлого запуска.</p>
          )}

          <div className="mt-5">
            <p className="text-xs tracking-wide text-muted uppercase">Пресеты</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={
                    presetId === preset.id
                      ? "rounded-lg bg-ink px-3 py-2 text-left text-sm text-bg"
                      : "rounded-lg border border-line bg-bg px-3 py-2 text-left text-sm"
                  }
                >
                  <span className="block leading-none">{preset.title}</span>
                  <span className={`mt-1 block text-xs ${presetId === preset.id ? "text-bg/80" : "text-muted"}`}>
                    {preset.blurb}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </form>

        <div className="order-1 grid gap-4 lg:order-none lg:col-span-2 lg:col-start-2 lg:row-start-1">
          <section className="rounded-xl border border-line bg-surface p-5">
            <p className="text-sm text-muted">{study.referenceLabel}</p>
            <p className="display num mt-1 text-4xl sm:text-5xl">{formatNum(study.reference)}</p>
            <p className="mt-4 flex flex-wrap items-center">
              <span className="display text-2xl italic">I</span>
              <span className="mx-2 text-muted">=</span>
              <Limits lo={ran.a} hi={ran.b} />
              <Limits lo={ran.c} hi={ran.d} />
              {ran.dim === 3 && <Limits lo={ran.e} hi={ran.f} />}
              <span className="display ml-1 text-xl italic break-words">{ran.expr}</span>
              <span className="ml-2 text-sm text-muted">{ran.dim === 3 ? "dx dy dz" : "dx dy"}</span>
            </p>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed">{verdict(study)}</p>
            <p className="mt-2 text-xs text-muted">Объём области {formatNum(study.volume)}</p>
          </section>

          <div className="grid gap-3 sm:grid-cols-2">
            {study.methods.map((method) => {
              const note = orderLine(method);
              return (
                <article key={method.id} className="rounded-xl border border-line bg-surface p-4">
                  <div className="flex items-center gap-2">
                    <span className={`size-2.5 rounded-full ${SWATCH[method.id]}`} />
                    <h2 className="text-sm font-medium">{method.name}</h2>
                  </div>
                  <p className="display num mt-3 text-3xl">{formatNum(method.value)}</p>
                  {method.statHalf != null && (
                    <p className="num mt-1 text-sm text-sage">± {formatErr(method.statHalf)} · 95%</p>
                  )}
                  <dl className="mt-3 space-y-1 text-sm text-muted">
                    <div className="flex justify-between gap-3">
                      <dt>модуль ошибки</dt>
                      <dd className="num text-ink">{formatErr(method.absErr)}</dd>
                    </div>
                    {method.relErr != null && (
                      <div className="flex justify-between gap-3">
                        <dt>относительная</dt>
                        <dd className="num text-ink">{formatErr(method.relErr)}</dd>
                      </div>
                    )}
                    <div className="flex justify-between gap-3">
                      <dt>вызовов f</dt>
                      <dd className="num text-ink">{formatNum(method.evals, 8)}</dd>
                    </div>
                  </dl>
                  <p className="mt-3 text-xs text-muted">{method.detail}</p>
                  {note && <p className="mt-1 text-xs text-ink">{note}</p>}
                </article>
              );
            })}
          </div>
        </div>
        <div className="order-2 grid gap-4 lg:order-none lg:col-span-3 lg:grid-cols-2">
          <ConvergenceCharts study={study} />
          <FieldPlot heatmap={study.heatmap} samples={study.samples} />
        </div>
      </div>

      <section className="mt-6 rounded-xl border border-line bg-surface p-5">
        <h2 className="display text-2xl">Как устроены методы</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <MethodNote
            title="Трапеции"
            text="На каждом шаге функция заменяется хордой. Составные веса: h/2, h, …, h, h/2. На прямоугольнике одномерные веса перемножаются — это тензорная формула. Для гладкой функции ошибка ведёт себя как h²."
          />
          <MethodNote
            title="Симпсон"
            text="На двойном шаге строится парабола. Веса h/3 · (1, 4, 2, …, 4, 1), число интервалов чётное. Тензорное произведение точно для многочленов степени не выше 3 по каждой переменной отдельно. Наблюдаемый порядок около 4."
          />
          <MethodNote
            title="Гаусс–Лежандр"
            text="n узлов на оси — корни многочлена Лежандра, веса из задачи на собственные значения матрицы Якоби. Формула точна до степени 2n−1. На отрезок [a, b] узлы переносятся линейно. На гладких функциях обгоняет Симпсона при малом числе вызовов."
          />
          <MethodNote
            title="Монте-Карло"
            text="N точек равномерно в параллелепипеде объёма V. Оценка — V, умноженное на среднее значение. Типичная ошибка порядка V σ / √N и не зависит от размерности так же жёстко, как у сеток. Полоса — 95% доверительный интервал по выборочной дисперсии."
          />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void copyReport()}
            className="h-11 rounded-lg border border-line bg-bg px-4 text-sm"
          >
            {copied ? "Скопировано" : "Скопировать отчёт"}
          </button>
          <details className="min-w-0 flex-1">
            <summary className="text-sm text-muted">Текст для курсовой</summary>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-bg p-3 text-xs leading-relaxed whitespace-pre-wrap">
              {reportText(ran, study)}
            </pre>
          </details>
        </div>
      </section>
    </main>
  );
}

function trimBound(n: number): string {
  if (!Number.isFinite(n)) return "";
  const abs = Math.abs(n);
  if (abs !== 0 && (abs < 1e-4 || abs >= 1e6)) return n.toExponential(6);
  return String(Number(n.toPrecision(10)));
}

function BoundField({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: number;
  onCommit: (value: number) => void;
}) {
  const [text, setText] = useState(() => trimBound(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(trimBound(value));
  }, [focused, value]);
  return (
    <label className="text-xs text-muted">
      {label}
      <input
        className="field num mt-1"
        inputMode="decimal"
        value={text}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          const next = Number(text.replace(",", "."));
          if (Number.isFinite(next)) onCommit(next);
          else setText(trimBound(value));
        }}
        onChange={(event) => {
          const raw = event.target.value;
          setText(raw);
          const next = Number(raw.replace(",", "."));
          if (raw.trim() !== "" && raw !== "-" && raw !== "." && Number.isFinite(next)) onCommit(next);
        }}
      />
    </label>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block text-sm">
      <span className="flex justify-between gap-3">
        {label}
        <span className="num text-muted">{display ?? value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function MethodNote({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h3 className="text-sm font-medium">{title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-muted">{text}</p>
    </div>
  );
}
