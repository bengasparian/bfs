"""The rules a deep dive must pass (used by sports/stories.py before writing, and by sports/check.py after)."""
import re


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
            if " nan" in t or "nan%" in t or re.search(r"\bNone\b(?! of)", t): return "a missing number in the text"
    return None


def news_problem(s):
    """what is wrong with a news explainer, or None: every timeline line needs an outlet, a headline, a time and a web link;
    no missing numbers in the text or tables; and enough substance (200+ words) to be an explainer, not a headline dump."""
    import datetime
    items = [x for b in s["blocks"] for x in (b.get("news") or [])]
    if len(items) < 3: return "fewer than 3 timeline items"
    for x in items:
        if not (x.get("s") and x.get("hl") and str(x.get("u", "")).startswith(("https://", "http://"))): return f"a timeline item without an outlet, headline or link ({x.get('hl')!r})"
        try: datetime.datetime.fromisoformat(str(x["d"]).replace("Z", "+00:00"))
        except Exception: return f"a timeline item without a time ({x.get('hl')!r})"
    w = sum(len(b["p"].split()) for b in s["blocks"] if "p" in b)
    if w < 200: return f"only {w} words"
    for b in s["blocks"]:
        for c in [c for r in ((b.get("table") or {}).get("rows") or []) for c in r]:
            if str(c).strip() in ("", "nan", "None") or "nan" in str(c).split(): return f"an empty cell ({c!r})"
        for t in ([b["p"]] if "p" in b else []):
            if " nan" in t or "nan%" in t or re.search(r"\bNone\b(?! of)", t): return "a missing number in the text"
    return None
