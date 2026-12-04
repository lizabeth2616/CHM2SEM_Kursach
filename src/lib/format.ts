export function formatNum(v: number, digits = 6): string {
  if (!Number.isFinite(v)) return "—";
  const sign = v < 0 ? "−" : "";
  const a = Math.abs(v);
  if (a === 0) return "0";
  if (a < 1e-12) return "0";
  const exp = Math.floor(Math.log10(a));
  if (exp >= 6 || exp < -4) {
    const mantissa = (a / 10 ** exp).toFixed(4).replace(".", ",");
    return `${sign}${mantissa}·10^${exp}`;
  }
  const places = Math.max(0, Math.min(8, digits - exp - 1));
  const factor = 10 ** places;
  const rounded = Math.round(a * factor) / factor;
  let text = rounded.toFixed(places);
  if (text.includes(".")) {
    text = text.replace(/0+$/, "").replace(/\.$/, "");
  }
  return sign + text.replace(".", ",");
}

export function formatErr(v: number): string {
  if (!Number.isFinite(v)) return "—";
  if (v < 5e-13) return "0";
  if (v === 0) return "0";
  const exp = Math.floor(Math.log10(v));
  if (exp < -3 || exp >= 4) {
    const mantissa = (v / 10 ** exp).toFixed(2).replace(".", ",");
    return `${mantissa}·10^${exp}`;
  }
  return formatNum(v, 4);
}
