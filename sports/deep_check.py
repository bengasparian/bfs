"""The rules a deep dive must pass (used by sports/stories.py before writing, and by sports/check.py after)."""


def deep_problem(s):
    """what is wrong with a deep dive, or None: too short, a missing number in a table or a stat box (a blank sub-label is fine),
    or a chart value that isn't a number. sports/stories.py drops a piece that fails this before it is written."""
    w = sum(len(b["p"].split()) for b in s["blocks"] if "p" in b)
    if w < 300: return f"only {w} words"
    for b in s["blocks"]:
        cells = [c for r in ((b.get("table") or {}).get("rows") or []) for c in r] + [c for r in (b.get("stats") or []) for c in r[:2]]
        for c in cells:
            if str(c).strip() in ("", "nan", "nan%", "None", "-nan", "+nan") or "nan" in str(c).split(): return f"an empty cell ({c!r})"
        if "chart" in b:
            for r in b["chart"].get("rows") or []:
                if "v" in r and not (isinstance(r["v"], (int, float)) and r["v"] == r["v"]): return "a chart value that isn't a number"
        for t in ([b["p"]] if "p" in b else []):
            if " nan" in t or "nan%" in t or "None" in t: return "a missing number in the text"
    return None
