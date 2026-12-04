import { useEffect, useState } from "react";
import type { Heatmap, SampleDot } from "@/lib/math/integrate";
import { formatNum } from "@/lib/format";

type RGB = { r: number; g: number; b: number };

function parseColor(input: string, fallback: RGB): RGB {
  const hex = input.trim();
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return fallback;
  const n = Number.parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return {
    r: Math.round(a.r + (b.r - a.r) * t),
    g: Math.round(a.g + (b.g - a.g) * t),
    b: Math.round(a.b + (b.b - a.b) * t),
  };
}

function cssColor(name: string, fallback: RGB): RGB {
  if (typeof document === "undefined") return fallback;
  return parseColor(getComputedStyle(document.documentElement).getPropertyValue(name), fallback);
}

export function FieldPlot({ heatmap, samples }: { heatmap: Heatmap; samples: SampleDot[] }) {
  const [url, setUrl] = useState<string | null>(null);
  const diverging = heatmap.min < 0 && heatmap.max > 0;
  const aspect = Math.min(1.65, Math.max(0.7, (heatmap.x1 - heatmap.x0) / (heatmap.y1 - heatmap.y0)));

  useEffect(() => {
    const width = 720;
    const height = Math.round(width / aspect);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const paper = cssColor("--color-bg", { r: 243, g: 239, b: 230 });
    const brass = cssColor("--color-brass", { r: 141, g: 94, b: 46 });
    const ink = cssColor("--color-ink", { r: 28, g: 36, b: 32 });
    const sage = cssColor("--color-sage", { r: 44, g: 107, b: 84 });
    const clay = cssColor("--color-clay", { r: 163, g: 75, b: 56 });
    const muted = cssColor("--color-line", { r: 224, g: 216, b: 202 });

    const image = ctx.createImageData(heatmap.w, heatmap.h);
    const data = image.data;
    for (let j = 0; j < heatmap.h; j++) {
      for (let i = 0; i < heatmap.w; i++) {
        const v = heatmap.values[j * heatmap.w + i];
        let color = muted;
        if (Number.isFinite(v)) {
          if (diverging) {
            if (v < 0) {
              const t = 1 - v / heatmap.min;
              color = mix(sage, paper, t);
            } else {
              const t = v / heatmap.max;
              color = mix(paper, clay, t);
            }
          } else {
            const t = (v - heatmap.min) / (heatmap.max - heatmap.min);
            color = t < 0.5 ? mix(paper, brass, t * 2) : mix(brass, ink, (t - 0.5) * 2);
          }
        }
        const row = heatmap.h - 1 - j;
        const p = (row * heatmap.w + i) * 4;
        data[p] = color.r;
        data[p + 1] = color.g;
        data[p + 2] = color.b;
        data[p + 3] = 255;
      }
    }
    const off = document.createElement("canvas");
    off.width = heatmap.w;
    off.height = heatmap.h;
    off.getContext("2d")?.putImageData(image, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, width, height);

    for (const dot of samples) {
      const px = ((dot.x - heatmap.x0) / (heatmap.x1 - heatmap.x0)) * width;
      const py = (1 - (dot.y - heatmap.y0) / (heatmap.y1 - heatmap.y0)) * height;
      ctx.beginPath();
      ctx.fillStyle = `rgba(${ink.r}, ${ink.g}, ${ink.b}, 0.45)`;
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    setUrl(canvas.toDataURL("image/png"));
  }, [aspect, diverging, heatmap, samples]);

  return (
    <figure className="rounded-xl border border-line bg-surface p-4">
      <figcaption className="mb-3 flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium">
          {heatmap.zSlice == null ? "Поле функции" : `Срез z = ${formatNum(heatmap.zSlice)}`}
        </span>
        <span className="text-sm text-muted">
          {formatNum(heatmap.min)} … {formatNum(heatmap.max)}
        </span>
      </figcaption>
      <div className="flex gap-2">
        <div className="flex flex-col justify-between py-1 text-right text-xs text-muted">
          <span>{formatNum(heatmap.y1)}</span>
          <span>y</span>
          <span>{formatNum(heatmap.y0)}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="overflow-hidden rounded-lg bg-bg" style={{ aspectRatio: `${aspect} / 1` }}>
            {url ? (
              <img src={url} alt="Поле подынтегральной функции на области интегрирования" className="h-full w-full" />
            ) : null}
          </div>
          <div className="mt-1 flex justify-between text-xs text-muted">
            <span>{formatNum(heatmap.x0)}</span>
            <span>x</span>
            <span>{formatNum(heatmap.x1)}</span>
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <div
          className="h-2 flex-1 rounded-full"
          style={{
            background: diverging
              ? "linear-gradient(90deg, var(--color-sage), var(--color-bg), var(--color-clay))"
              : "linear-gradient(90deg, var(--color-bg), var(--color-brass), var(--color-ink))",
          }}
        />
      </div>
      <p className="mt-2 text-xs text-muted">
        {samples.length > 0
          ? "Точки — часть выборки Монте-Карло. Цвет — значение функции."
          : "Цвет — значение функции на срезе."}
      </p>
    </figure>
  );
}
