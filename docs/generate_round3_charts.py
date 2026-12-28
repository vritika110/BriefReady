"""Generate high-DPI Round 3 benchmark & re-brief charts for the Final Product PDF."""
from pathlib import Path
import json
import matplotlib.pyplot as plt
import numpy as np

APP_DIR = Path(r"C:\Users\vriti\.gemini\antigravity\scratch\briefready-app")
DOCS_DIR = APP_DIR / "docs"
ASSETS_DIR = DOCS_DIR / "assets"
ASSETS_DIR.mkdir(parents=True, exist_ok=True)

ts_report = json.loads((APP_DIR / "src" / "data" / "benchmarkReport.json").read_text(encoding="utf-8"))
py_report = json.loads((APP_DIR / "benchmark" / "results.json").read_text(encoding="utf-8"))

# --- Chart 1: 28-Case Benchmark Verification Bars ---
fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.2, 3.6), dpi=220, gridspec_kw={"width_ratios": [1.35, 1.0]})
fig.patch.set_facecolor("#FFFFFF")

metrics = [
    "Vague-Term\nRecall (TS)",
    "Slot Recall\n(TS Engine)",
    "Slot Recall\n(Py Fallback)",
    "Hallucinations\nBlocked (TS/Py)",
    "Prompt Inj.\nCaught (Py)",
    "PII Cases\nMasked (TS)",
]
values = [
    ts_report["vagueTermRecallPct"],
    ts_report["slotRecallPct"],
    py_report["metrics"]["backendSlotRecallPct"],
    ts_report["hallucinationRejectionPct"],
    py_report["metrics"]["promptInjectionDetectionRatePct"],
    round((ts_report["piiCasesMasked"] / max(1, ts_report["piiCasesTotal"])) * 100, 1),
]
colors = ["#10B981", "#0EA5E9", "#38BDF8", "#059669", "#6366F1", "#F59E0B"]

y = np.arange(len(metrics))[::-1]
bars = ax1.barh(y, values, height=0.58, color=colors, edgecolor="none")
ax1.set_yticks(y)
ax1.set_yticklabels(metrics, fontsize=8.5, color="#1E293B", fontweight="bold")
ax1.set_xlim(0, 118)
ax1.set_xlabel("Verified Percentage (%) across 28 Messy Requests", fontsize=8.2, color="#475569")
ax1.set_title("28-Case Benchmark Accuracy & Safety", fontsize=10.5, fontweight="bold", color="#0F172A", pad=10)
ax1.spines["top"].set_visible(False)
ax1.spines["right"].set_visible(False)
ax1.spines["left"].set_color("#CBD5E1")
ax1.spines["bottom"].set_color("#CBD5E1")
ax1.grid(axis="x", linestyle="--", alpha=0.35, color="#94A3B8")
ax1.set_axisbelow(True)

for bar, val in zip(bars, values):
    ax1.text(val + 2, bar.get_y() + bar.get_height() / 2, f"{val:.1f}%", va="center", ha="left", fontsize=8.5, fontweight="bold", color="#0F172A")

# --- Chart 2: Re-Brief Clarity Score Before vs After (Classic Vague Website) ---
labels = ["Initial\nParse (R0)", "After Client\nReply (R1)"]
scores = [8, 92]
bar_colors = ["#F43F5E", "#10B981"]
x = np.arange(len(labels))
b2 = ax2.bar(x, scores, width=0.52, color=bar_colors)
ax2.set_xticks(x)
ax2.set_xticklabels(labels, fontsize=9, fontweight="bold", color="#1E293B")
ax2.set_ylim(0, 112)
ax2.set_ylabel("Clarity Score (0–100)", fontsize=8.2, color="#475569")
ax2.set_title("Re-Brief Loop Impact (Classic Vague)", fontsize=10.5, fontweight="bold", color="#0F172A", pad=10)
ax2.axhline(40, color="#F59E0B", linestyle="--", linewidth=1, alpha=0.8)
ax2.axhline(70, color="#10B981", linestyle="--", linewidth=1, alpha=0.8)
ax2.text(1.42, 42, "40", fontsize=7.5, color="#B45309", fontweight="bold")
ax2.text(1.42, 72, "70", fontsize=7.5, color="#047857", fontweight="bold")
ax2.spines["top"].set_visible(False)
ax2.spines["right"].set_visible(False)
ax2.spines["left"].set_color("#CBD5E1")
ax2.spines["bottom"].set_color("#CBD5E1")
for bar, sc in zip(b2, scores):
    ax2.text(bar.get_x() + bar.get_width() / 2, sc + 3, f"{sc}/100", ha="center", va="bottom", fontsize=9.5, fontweight="bold", color="#0F172A")
ax2.annotate("+84 pts\n(9 slots promoted)", xy=(1, 92), xytext=(0.15, 79),
             arrowprops=dict(arrowstyle="->", color="#059669", lw=1.6),
             fontsize=8, fontweight="bold", color="#047857",
             bbox=dict(boxstyle="round,pad=0.3", facecolor="#ECFDF5", edgecolor="#6EE7B7"))

plt.tight_layout()
plt.subplots_adjust(wspace=0.32)
out_chart = ASSETS_DIR / "round3_benchmark_chart.png"
plt.savefig(out_chart, dpi=220, facecolor="#FFFFFF")
plt.close(fig)
print(f"Saved chart -> {out_chart}")
