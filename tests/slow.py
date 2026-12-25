"""For a computer without a graphics chip, where a game runs at a fifth of its speed (3 or 4 frames a second, and a frame never counts for more than
a twentieth of a second): SLOW=5 python tests/pad.py makes every wait, press and time limit five times as long, so the tests ask the same thing of the
game's own clock. WORKERS=1 runs one game at a time. On an ordinary computer neither is needed."""
import os
SLOW=float(os.environ.get('SLOW',1));WORKERS=int(os.environ.get('WORKERS',0))
def slow(pg):
    if SLOW!=1:
        f,w=pg.wait_for_function,pg.wait_for_timeout
        pg.wait_for_function=lambda js,**k:f(js,**{**k,'timeout':k.get('timeout',30000)*SLOW})
        pg.wait_for_timeout=lambda ms:w(ms*SLOW)
    return pg
