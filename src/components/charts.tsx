import { useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatErr, formatNum } from "@/lib/format";
import type { CurvePoint, MethodId, Study } from "@/lib/math/integrate";

const COLOR: Record<MethodId, string> = {
  trap: "var(--color-clay)",
  simpson: "var(--color-brass)",
  gauss: "var(--color-sage)",
  mc: "var(--color-ink)",
};

const TICK = { fill: "var(--color-muted)", fontSize: 12 };

type Tab = "value" | "error" | "band";

function axisEvals(v: number) {
  if (v >= 1000) return `${Math.round(v / 1000)}k`;
  return String(Math.round(v));
}

function ValueTip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ name?: string; payload?: CurvePoint }>;
}) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-none">
      <div className="text-muted">{payload[0].name}</div>
      <div className="num text-base">{formatNum(point.value)}</div>
      <div className="text-muted">вызовов {point.evals}</div>
      <div className="text-muted">|Δ| {formatErr(point.absErr)}</div>
    </div>
  );
}

export function ConvergenceCharts({ study }: { study: Study }) {
  const [tab, setTab] = useState<Tab>("value");
  const values = study.methods.flatMap((m) => m.curve.map((p) => p.value));
  values.push(study.reference);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = (hi - lo) * 0.12 || Math.abs(hi) * 0.05 || 1;
  const errorSeries = study.methods
    .map((m) => ({
      ...m,
      points: m.curve
        .filter((p) => p.absErr > 1e-12)
        .map((p) => ({ ...p, err: p.absErr })),
    }))
    .filter((m) => m.points.length > 0);

  return (
    <section className="rounded-xl border border-line bg-surface p-4">
      <div className="mb-4 flex flex-wrap gap-2">
        {(
          [
            ["value", "Значение"],
            ["error", "Погрешность"],
            ["band", "Интервал МК"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={
              tab === id
                ? "h-11 rounded-lg bg-ink px-4 text-sm text-bg"
                : "h-11 rounded-lg border border-line bg-bg px-4 text-sm text-ink"
            }
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "value" && (
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
              <CartesianGrid stroke="var(--color-line)" />
              <XAxis
                dataKey="evals"
                type="number"
                scale="log"
                domain={["auto", "auto"]}
                tick={TICK}
                tickFormatter={axisEvals}
                name="Вызовы"
              />
              <YAxis
                dataKey="value"
                type="number"
                domain={[lo - pad, hi + pad]}
                tick={TICK}
                tickFormatter={(v: number) => formatNum(v, 4)}
                width={72}
              />
              <Tooltip content={<ValueTip />} />
              <ReferenceLine
                y={study.reference}
                stroke="var(--color-brass)"
                strokeDasharray="4 4"
                ifOverflow="extendDomain"
              />
              {study.methods.map((m) => (
                <Scatter
                  key={m.id}
                  name={m.name}
                  data={m.curve}
                  fill={COLOR[m.id]}
                  line={{ stroke: COLOR[m.id], strokeWidth: 1.5 }}
                  lineJointType="monotone"
                />
              ))}
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      )}

      {tab === "error" &&
        (errorSeries.length === 0 ? (
          <p className="flex h-72 items-center text-sm text-muted">
            Погрешность всех сеток на уровне округления — логарифмический график был бы пустым. Так
            бывает, когда подынтегральная функция — многочлен невысокой степени.
          </p>
        ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
                <CartesianGrid stroke="var(--color-line)" />
                <XAxis
                  dataKey="evals"
                  type="number"
                  scale="log"
                  domain={["auto", "auto"]}
                  tick={TICK}
                  tickFormatter={axisEvals}
                />
                <YAxis
                  dataKey="err"
                  type="number"
                  scale="log"
                  domain={["auto", "auto"]}
                  tick={TICK}
                  tickFormatter={(v: number) => formatErr(v)}
                  width={72}
                />
                <Tooltip content={<ValueTip />} />
                {errorSeries.map((m) => (
                  <Scatter
                    key={m.id}
                    name={m.name}
                    data={m.points}
                    fill={COLOR[m.id]}
                    line={{ stroke: COLOR[m.id], strokeWidth: 1.5 }}
                    lineJointType="monotone"
                  />
                ))}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        ))}

      {tab === "band" && (
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={study.mcSeries} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
              <CartesianGrid stroke="var(--color-line)" />
              <XAxis dataKey="n" scale="log" type="number" domain={["auto", "auto"]} tick={TICK} tickFormatter={axisEvals} />
              <YAxis
                tick={TICK}
                width={72}
                domain={["auto", "auto"]}
                tickFormatter={(v: number) => formatNum(v, 4)}
              />
              <Tooltip
                formatter={(value) => formatNum(Number(value))}
                labelFormatter={(label) => `N = ${label}`}
              />
              <ReferenceLine y={study.reference} stroke="var(--color-brass)" strokeDasharray="4 4" />
              <Line dataKey="hi" name="верх 95%" stroke="var(--color-sage)" dot={false} strokeDasharray="4 3" />
              <Line dataKey="lo" name="низ 95%" stroke="var(--color-sage)" dot={false} strokeDasharray="4 3" />
              <Line dataKey="estimate" name="оценка" stroke="var(--color-ink)" dot={false} strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted">
        {study.methods.map((m) => (
          <li key={m.id} className="flex items-center gap-2">
            <span className="inline-block size-2 rounded-full" style={{ background: COLOR[m.id] }} />
            {m.name}
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span className="inline-block h-px w-4 border-t border-dashed border-brass" />
          эталон
        </li>
      </ul>
      <p className="mt-2 text-xs text-muted">Ось вызовов логарифмическая: сколько раз посчитана функция.</p>
    </section>
  );
}
