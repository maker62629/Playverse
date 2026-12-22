# Playverse game: 2048 (TI-84 Evo / Python)
# Arrows slide the tiles. Same numbers merge. Clear quits.
import ti_draw as d
from ti_system import get_key
import random

UP, DOWN, LEFT, RIGHT, CLEAR = 25, 34, 24, 26, 45
COLORS = {0: (30, 40, 55), 2: (60, 90, 120), 4: (43, 120, 200), 8: (43, 196, 255),
          16: (57, 200, 150), 32: (57, 255, 122), 64: (200, 230, 60), 128: (255, 200, 40),
          256: (255, 150, 40), 512: (255, 100, 60), 1024: (255, 60, 150), 2048: (255, 60, 207)}
g = [[0] * 4 for _ in range(4)]
score = 0

def add():
  empty = [(r, c) for r in range(4) for c in range(4) if not g[r][c]]
  if empty:
    r, c = random.choice(empty)
    g[r][c] = 4 if random.randint(1, 10) == 1 else 2

def slide(row):
  global score
  t = [v for v in row if v]
  out = []
  i = 0
  while i < len(t):
    if i + 1 < len(t) and t[i] == t[i + 1]:
      out.append(t[i] * 2)
      score += t[i] * 2
      i += 2
    else:
      out.append(t[i])
      i += 1
  return out + [0] * (4 - len(out))

def move(k):
  global g
  before = [r[:] for r in g]
  if k == LEFT:
    g = [slide(r) for r in g]
  elif k == RIGHT:
    g = [slide(r[::-1])[::-1] for r in g]
  elif k in (UP, DOWN):
    cols = [[g[r][c] for r in range(4)] for c in range(4)]
    if k == UP:
      cols = [slide(c) for c in cols]
    else:
      cols = [slide(c[::-1])[::-1] for c in cols]
    g = [[cols[c][r] for c in range(4)] for r in range(4)]
  return g != before

def can_move():
  for r in range(4):
    for c in range(4):
      if not g[r][c]:
        return True
      if c < 3 and g[r][c] == g[r][c + 1]:
        return True
      if r < 3 and g[r][c] == g[r + 1][c]:
        return True
  return False

def draw(msg=""):
  d.set_color(0, 0, 0)
  d.fill_rect(0, 0, 320, 240)
  for r in range(4):
    for c in range(4):
      v = g[r][c]
      d.set_color(*COLORS.get(v, (255, 255, 255)))
      d.fill_rect(70 + c * 46, 20 + r * 46, 42, 42)
      if v:
        d.set_color(0, 0, 0)
        s = str(v)
        d.draw_text(91 + c * 46 - len(s) * 4, 47 + r * 46, s)
  d.set_color(255, 255, 255)
  d.draw_text(10, 208, "score " + str(score) + "  " + msg)

add()
add()
draw()
while True:
  k = get_key(1)
  if k == CLEAR:
    break
  if k in (UP, DOWN, LEFT, RIGHT) and move(k):
    add()
    won = any(2048 in r for r in g)
    over = not can_move()
    draw("YOU MADE 2048!" if won else ("NO MOVES LEFT" if over else ""))
    if over:
      get_key(1)
      break
