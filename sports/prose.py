"""House-style and grammar fixes for every story BFS publishes, and the checks sports/check.py runs on them.

fix(text) corrects the slips a template can make when the numbers change:
  - "a"/"an" before numbers and words ("an 18-point win", "an 82-game season", "an NBA record", "a one-point game")
  - a plural noun after exactly one ("1 assist", not "1 assists"), never touching decimals like "1.1 wins"
  - a word typed twice ("the the"), doubled spaces, a space before punctuation
issues(text) lists what is still wrong after fixing (unbalanced brackets or bold markers, doubled words, a/an), so the
check can refuse a stories file that would show a broken sentence.
"""
import re

SING = {"points": "point", "assists": "assist", "rebounds": "rebound", "goals": "goal", "games": "game", "yards": "yard",
        "touchdowns": "touchdown", "wins": "win", "losses": "loss", "runs": "run", "hits": "hit", "steals": "steal",
        "blocks": "block", "saves": "save", "sacks": "sack", "interceptions": "interception", "catches": "catch",
        "threes": "three", "minutes": "minute", "seasons": "season", "shots": "shot", "carries": "carry",
        "receptions": "reception", "strikeouts": "strikeout", "walks": "walk", "homers": "homer", "innings": "inning",
        "turnovers": "turnover", "fumbles": "fumble", "starts": "start", "days": "day", "weeks": "week", "times": "time",
        "teams": "team", "players": "player", "plays": "play", "drives": "drive", "passes": "pass", "attempts": "attempt",
        "completions": "completion", "tackles": "tackle", "fouls": "foul", "corners": "corner", "cards": "card", "matches": "match"}
VOWEL_SOUND_LETTERS = set("AEFHILMNORSX")                 # an FBI, an MVP, an NBA, an R ... (letters said one by one)
CONSONANT_U = re.compile(r"^(u[bcdfgjklmnpqrstvwxz][aeiou]|uni|use|usu|ura|ure|uti|eu|ewe|one\b|once\b|ufc)", re.I)
SILENT_H = re.compile(r"^(hour|honest|honor|honour|heir)", re.I)
ART = re.compile(r"(?<![\d%] )(?<![\d%])\b(a|an|A|An)\s+([\"'(*_]*[\w,]+)")   # not the "A" in "54 A" (assists)

def an_word(w):
    """does this word (or number) take "an"? None when it can't tell"""
    w = re.sub(r"^[\"'(*_+]+", "", w)
    m = re.match(r"[\d,]+", w)
    if m:
        n = m.group(0).replace(",", "")
        if not n: return None
        # said aloud, 8, 11, 18, 80-89, 800-899, 8,000 and 11,000 / 18,000 start with a vowel sound
        return n.startswith("8") or n in ("11", "18") or (len(n) == 5 and n[:2] in ("11", "18"))
    head = re.match(r"[A-Za-z]+", w)
    if not head: return None
    h = head.group(0)
    if len(h) >= 2 and h.isupper() and h not in ("UEFA", "NASCAR", "FIFA", "UFC"):
        return h[0] in VOWEL_SOUND_LETTERS
    if SILENT_H.match(h): return True
    if CONSONANT_U.match(h): return False
    return h[0].lower() in "aeiou"

def _letter(m):
    """a capital A in the middle of a sentence is a name ("Serie A in goals", "Group A"), not the word "a\""""
    return m.group(1)[0].isupper() and bool(re.search(r"[\w,;)]\s*$", m.string[:m.start()]))

def _aan(m):
    art, w = m.group(1), m.group(2)
    if _letter(m): return m.group(0)
    want = an_word(w)
    if want is None: return m.group(0)
    new = "an" if want else "a"
    return f"{new.capitalize() if art[0].isupper() else new} {w}"

ONE = re.compile(r"(?<![\d.,])\b1 (" + "|".join(SING) + r")\b(?!-)")
DOUBLE = re.compile(r"\b([A-Za-z]{2,})(\s+)\1\b")
KEEP2 = ("that", "had", "is")

def _named(m):
    """the 1 is part of a name ("Ligue 1 matches", "Week 1 games", "No. 1 seeds"), not a count"""
    return bool(re.search(r"(?:[A-Z][\w.]*|No\.|no\.|#)\s$", m.string[max(0, m.start() - 14):m.start()]))

def fix(t):
    if not isinstance(t, str) or not t: return t
    t = ART.sub(_aan, t)
    t = ONE.sub(lambda m: m.group(0) if _named(m) else "1 " + SING[m.group(1)], t)
    t = DOUBLE.sub(lambda m: m.group(1) if m.group(1).lower() not in KEEP2 else m.group(0), t)
    t = re.sub(r"(?<=\S) {2,}(?=\S)", " ", t)
    t = re.sub(r"(?<=\w) +([,.;:!?])(?=\s|$)", r"\1", t)
    return t

def issues(t):
    out = []
    if not isinstance(t, str): return out
    if t.count("(") != t.count(")"): out.append("unbalanced brackets")
    if t.count("**") % 2: out.append("unbalanced bold")
    for m in DOUBLE.finditer(t):
        if m.group(1).lower() not in KEEP2: out.append(f"doubled word '{m.group(0)}'")
    for m in ART.finditer(t):
        want = an_word(m.group(2))
        if want is not None and not _letter(m) and (m.group(1).lower() == "an") != want: out.append(f"'{m.group(0)}'")
    for m in ONE.finditer(t):
        if not _named(m): out.append(f"'{m.group(0)}'")
    return out

TEXT_KEYS = {"title", "dek", "p", "t", "h", "cap", "note", "q", "x", "sub", "lede", "why"}
def walk(o, fn, key=None):
    """apply fn to every prose string in a story (not ids, links or field names)"""
    if isinstance(o, dict): return {k: walk(v, fn, k) for k, v in o.items()}
    if isinstance(o, list): return [walk(v, fn, key) for v in o]
    if isinstance(o, str) and key in TEXT_KEYS: return fn(o)
    return o

def texts(o, key=None):
    if isinstance(o, dict):
        for k, v in o.items(): yield from texts(v, k)
    elif isinstance(o, list):
        for v in o: yield from texts(v, key)
    elif isinstance(o, str) and key in TEXT_KEYS: yield o
