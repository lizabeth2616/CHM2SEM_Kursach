"""Окно лабораторной: ввод функции, четыре метода, графики.

Запуск: streamlit run app.py
"""

from __future__ import annotations

import math

import streamlit as st

from chm.expr import ExprError
from chm.integrate import Job, run_study, verdict
from chm.plots import convergence_figure, heatmap_figure, monte_carlo_figure
from chm.presets import INITIAL_PRESET, PRESETS

st.set_page_config(page_title="Кратные интегралы", page_icon="∫", layout="wide")
st.markdown(
    """
    <style>
    @import url('https://fonts.googleapis.com/css2?family=Literata:opsz,wght@7..72,560;7..72,680&family=Source+Sans+3:wght@420;560;680&display=swap');
    html, body, [class*="css"] { font-family: "Source Sans 3", sans-serif; }
    h1, h2, h3 { font-family: Literata, serif !important; letter-spacing: -0.02em; color: #14324c; }
    .stApp { background: #e7f3fb; color: #14324c; }
    .block-container { padding-top: 1.6rem; max-width: 1180px; }
    div[data-testid="stMetric"] {
      background: #f8fcff;
      border: 1px solid #c5dff0;
      padding: 0.7rem 0.9rem 0.4rem;
      border-radius: 12px;
    }
    div[data-testid="stMetric"] label,
    div[data-testid="stMetric"] [data-testid="stMetricValue"] { color: #14324c; }
    .stButton > button {
      background: #f8fcff;
      color: #14324c;
      border: 1px solid #c5dff0;
    }
    .stButton > button:hover {
      border-color: #1a78c2;
      color: #0c4f86;
    }
    div[data-baseweb="slider"] div { color: #1a78c2; }
    </style>
    """,
    unsafe_allow_html=True,
)


def _init() -> None:
    job = INITIAL_PRESET.job
    defaults = {
        "expr": job.expr,
        "dim": job.dim,
        "a": float(job.a),
        "b": float(job.b),
        "c": float(job.c),
        "d": float(job.d),
        "e": float(job.e),
        "f": float(job.f),
        "intervals": int(job.intervals),
        "gauss_n": int(job.gauss_n),
        "samples": int(job.samples),
        "seed": int(job.seed),
        "use_exact": job.exact is not None,
        "exact": 0.0 if job.exact is None else float(job.exact),
    }
    for key, value in defaults.items():
        if key not in st.session_state:
            st.session_state[key] = value


def _apply(preset) -> None:
    job = preset.job
    st.session_state.expr = job.expr
    st.session_state.dim = job.dim
    st.session_state.a = float(job.a)
    st.session_state.b = float(job.b)
    st.session_state.c = float(job.c)
    st.session_state.d = float(job.d)
    st.session_state.e = float(job.e)
    st.session_state.f = float(job.f)
    st.session_state.intervals = int(job.intervals)
    st.session_state.gauss_n = int(job.gauss_n)
    st.session_state.samples = int(job.samples)
    st.session_state.seed = int(job.seed)
    st.session_state.use_exact = job.exact is not None
    st.session_state.exact = 0.0 if job.exact is None else float(job.exact)


def _sci(value: float) -> str:
    if not math.isfinite(value):
        return "—"
    if value == 0 or 1e-3 <= abs(value) < 1e4:
        return f"{value:.8g}"
    return f"{value:.3e}"


_init()

st.title("Кратные интегралы")
st.caption("Трапеции, Симпсон, Гаусс–Лежандр и Монте-Карло на прямоугольной области.")

st.write("**Примеры**")
buttons = st.columns(4)
for index, preset in enumerate(PRESETS):
    if buttons[index % 4].button(preset.title, help=preset.blurb, width="stretch"):
        _apply(preset)
        st.rerun()

left, right = st.columns([1, 1.35], gap="large")

with left:
    st.text_input("Функция f", key="expr", help="Переменные x, y и, для тройного интеграла, z. Степень пишется как ^.")
    st.radio("Размерность", (2, 3), horizontal=True, key="dim", format_func=lambda n: "двойной" if n == 2 else "тройной")
    max_intervals = 40 if st.session_state.dim == 2 else 14
    max_gauss = 12 if st.session_state.dim == 2 else 8
    max_samples = 80_000 if st.session_state.dim == 2 else 40_000
    st.session_state.intervals = min(max_intervals, max(2, int(st.session_state.intervals)))
    if st.session_state.intervals % 2:
        st.session_state.intervals = min(max_intervals, st.session_state.intervals + 1)
    st.session_state.gauss_n = min(max_gauss, max(2, int(st.session_state.gauss_n)))
    st.session_state.samples = min(max_samples, max(400, int(st.session_state.samples)))
    c1, c2 = st.columns(2)
    c1.number_input("x от", key="a", format="%.6g")
    c2.number_input("x до", key="b", format="%.6g")
    c1, c2 = st.columns(2)
    c1.number_input("y от", key="c", format="%.6g")
    c2.number_input("y до", key="d", format="%.6g")
    if st.session_state.dim == 3:
        c1, c2 = st.columns(2)
        c1.number_input("z от", key="e", format="%.6g")
        c2.number_input("z до", key="f", format="%.6g")
    st.slider("Интервалов на ось", 2, max_intervals, key="intervals", step=2)
    st.slider("Узлов Гаусса на ось", 2, max_gauss, key="gauss_n")
    st.slider("Точек Монте-Карло", 400, max_samples, key="samples", step=200)
    st.number_input("Зерно выборки", min_value=0, max_value=2**31 - 1, step=1, key="seed")
    st.checkbox("Подставить известный точный ответ", key="use_exact")
    if st.session_state.use_exact:
        st.number_input("Точное значение", key="exact", format="%.10g")

exact = float(st.session_state.exact) if st.session_state.use_exact else None
job = Job(
    dim=int(st.session_state.dim),
    expr=str(st.session_state.expr),
    a=float(st.session_state.a),
    b=float(st.session_state.b),
    c=float(st.session_state.c),
    d=float(st.session_state.d),
    e=float(st.session_state.e),
    f=float(st.session_state.f),
    intervals=int(st.session_state.intervals),
    gauss_n=int(st.session_state.gauss_n),
    samples=int(st.session_state.samples),
    seed=int(st.session_state.seed),
    exact=exact,
)

with right:
    try:
        study = run_study(job)
    except (ExprError, ValueError) as exc:
        st.error(str(exc))
        st.stop()

    st.metric(study.reference_label.capitalize(), _sci(study.reference))
    cards = st.columns(4)
    for card, method in zip(cards, study.methods):
        order = "—" if method.order is None else f"{method.order:.2f}"
        card.metric(method.name, _sci(method.value), delta=f"погр. {_sci(method.abs_err)}", delta_color="off")
        card.caption(f"{method.evals} вызовов · порядок {order}")

    rows = []
    for method in study.methods:
        rows.append(
            {
                "Метод": method.name,
                "Значение": _sci(method.value),
                "Абс. погрешность": _sci(method.abs_err),
                "Вызовы": method.evals,
                "Порядок": "—" if method.order is None else f"{method.order:.2f}",
                "Примечание": method.detail,
            }
        )
    st.dataframe(rows, width="stretch", hide_index=True)
    st.info(verdict(study))

chart_a, chart_b = st.columns(2)
chart_a.pyplot(convergence_figure(study), clear_figure=True)
chart_b.pyplot(monte_carlo_figure(study), clear_figure=True)
heat, note = st.columns([1, 1])
heat.pyplot(heatmap_figure(study), clear_figure=True)
with note:
    st.subheader("Что сравнивается")
    st.markdown(
        """
Одна и та же функция считается четырьмя способами.

- **Трапеции** и **Симпсон** ставят равномерную сетку. У Симпсона веса `1, 4, 2, …, 4, 1`, поэтому при той же сетке он обычно на два порядка точнее.
- **Гаусс–Лежандр** ставит узлы неравномерно. Формула с `n` узлами точна для многочленов до степени `2n − 1`.
- **Монте-Карло** не зависит от гладкости так же сильно, но погрешность падает только как `1/√N`. Полоса на графике — 95% доверительный интервал.

Порядок на карточках — наблюдаемый: по двум последним точкам графика погрешности. У трапеций около 2, у Симпсона около 4, у Монте-Карло около 0,5.
        """
    )
