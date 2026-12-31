"""
Draws the report's charts from the measured results in ml/models/report.json. Needs nothing installed:

    python docs/make_charts.py

The charts are SVG files. The PNG copies beside them are pictures of the same charts, for programs that do not take SVG.
"""
import json
import os
from html import escape

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "figures")
GREEN, GREY, INK, SOFT, LINE = "#14806b", "#a3aeab", "#17211e", "#55625e", "#d9dfdd"
WIDTH, LEFT, RIGHT = 960, 290, 90

def text(x, y, words, size=16, colour=INK, anchor="start", weight=400):
    return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{colour}" text-anchor="{anchor}" font-weight="{weight}">{escape(str(words))}</text>'

def bars(name, title, subtitle, groups, unit, legend=None):
    """groups: (label, [(value, colour)]). Bars start at zero and carry their value."""
    top = 128 if legend else 100
    each = [26 * len(values) + 20 for _, values in groups]
    height = top + sum(each) + 20
    most = max(v for _, values in groups for v, _ in values)
    scale = (WIDTH - LEFT - RIGHT) / most
    out = [text(32, 44, title, 23, weight=600), text(32, 70, subtitle, 15, SOFT)]
    x = 32
    for words, colour in legend or []:
        out += [f'<rect x="{x}" y="89" width="13" height="13" rx="2" fill="{colour}"/>', text(x + 20, 101, words, 15, SOFT)]
        x += 44 + 8 * len(words)
    y = top
    for (label, values), space in zip(groups, each):
        out.append(text(LEFT - 14, y + 13 * len(values) + 5, label, 16, anchor="end"))
        for k, (value, colour) in enumerate(values):
            out += [f'<rect x="{LEFT}" y="{y + 26 * k + 2}" width="{max(1, value * scale):.1f}" height="22" rx="3" fill="{colour}"/>',
                    text(LEFT + value * scale + 9, y + 26 * k + 18, f"{value:.1f}{unit}" if unit != "%" else f"{value:.0f}%", 15)]
        y += space
    out.append(f'<line x1="{LEFT}" x2="{LEFT}" y1="{top - 6}" y2="{y - 10}" stroke="{LINE}"/>')
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {WIDTH} {height}" width="{WIDTH}" height="{height}" role="img" aria-label="{escape(title)}" '
           f'font-family="Segoe UI, Arial, sans-serif"><rect width="100%" height="100%" fill="#ffffff"/>{"".join(out)}</svg>')
    with open(os.path.join(OUT, f"{name}.svg"), "w", encoding="utf-8", newline="\n") as f:
        f.write(svg)
    print(name, WIDTH, height)

def main():
    with open(os.path.join(HERE, "..", "ml", "models", "report.json"), encoding="utf-8") as f:
        r = json.load(f)
    os.makedirs(OUT, exist_ok=True)
    plan = r["planning"]
    bars("result_1_waiting", "Average wait for a berth",
         f"{plan['ships']:,} real ships at {len(plan['ports'])} terminals, {r['tested_on']}, replayed under both ways of working",
         [("As it was" if b["traffic_percent"] == 100 else f"{b['traffic_percent'] - 100}% more traffic", [(b["first"]["mean"], GREY), (b["plan"]["mean"], GREEN)]) for b in plan["busier"]],
         " h", [("First come, first served", GREY), ("AI plan", GREEN)])
    for n, key, what in ((2, "stay", "time at the berth"), (3, "wait", "wait for a berth")):
        bars(f"result_{n}_{key}_models", f"Predicting the {what}", f"Average miss in hours on {r['test']:,} ships the models had never seen. Shorter is better",
             [(c["name"] + (" (used)" if c.get("used") else ""), [(c["mae"], GREEN if c.get("used") else GREY)]) for c in r[key]["compared"]], " h")
    for n, key, what in ((4, "stay", "time at the berth"), (5, "wait", "wait for a berth")):
        bars(f"result_{n}_{key}_reasons", f"What matters most: {what}", "Average hours each fact moves the prediction (SHAP values)",
             [(f["label"], [(f["hours"], GREEN)]) for f in r[key]["importance"][:8]], " h")
    bars("result_6_long_waits", "Does a high chance really mean a long wait?", "Share of ships that really waited over a day, by the chance the AI gave them",
         [(f"AI said {c['said']}", [(c["happened_percent"], GREEN)]) for c in r["long_wait"]["checked"]], "%")

if __name__ == "__main__":
    main()
