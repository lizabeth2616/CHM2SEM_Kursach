import { runStudy } from "../src/lib/math/integrate.ts";
import { PRESETS } from "../src/lib/math/presets.ts";
import { legendre } from "../src/lib/math/gauss.ts";

function assert(cond: boolean, message: string) {
  if (!cond) throw new Error(message);
}

const n2 = legendre(2);
assert(Math.abs(n2.nodes[0] + 1 / Math.sqrt(3)) < 1e-10, "узел Гаусса n=2");
assert(Math.abs(n2.weights.reduce((s, w) => s + w, 0) - 2) < 1e-10, "сумма весов");

const n3 = legendre(3);
assert(Math.abs(n3.nodes[1]) < 1e-10, "центральный узел n=3");
assert(Math.abs(n3.weights[1] - 8 / 9) < 1e-8, "вес n=3");

for (const preset of PRESETS) {
  if (preset.job.exact == null) continue;
  const study = runStudy(preset.job);
  const gauss = study.methods.find((m) => m.id === "gauss");
  const trap = study.methods.find((m) => m.id === "trap");
  if (!gauss || !trap) throw new Error(preset.id);
  if (gauss.absErr >= 1e-5) {
    throw new Error(`${preset.id}: Гаусс слишком далеко от точного значения, |Δ|=${gauss.absErr}`);
  }
  console.log(
    `${preset.id}: эталон ${study.reference.toPrecision(8)}, Гаусс |Δ|=${gauss.absErr.toExponential(2)}, трапеции |Δ|=${trap.absErr.toExponential(2)}`,
  );
}

console.log("Проверки прошли.");
