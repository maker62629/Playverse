# Playverse game: FIFTEEN (TI-84 Evo / Python)
# Slide the tiles back into order. Arrows slide a tile into the gap. Clear quits.
import ti_draw as d
from ti_system import get_key
import random

UP, DOWN, LEFT, RIGHT, CLEAR = 25, 34, 24, 26, 45
S, X0, Y0 = 44, 72, 28
tiles = list(range(1, 16)) + [0]
blank = 15

def slide(t):
  global blank
  tiles[blank], tiles[t] = tiles[t], 0
  blank = t

def target(k):
  r, c = divmod(blank, 4)
  if k == UP and r < 3: return blank + 4
  if k == DOWN and r > 0: return blank - 4
  if k == LEFT and c < 3: return blank + 1
  if k == RIGHT and c > 0: return blank - 1
  return -1

def solved():
  return tiles[:15] == list(range(1, 16))

while solved():
  for _ in range(200):
    t = target(random.choice((UP, DOWN, LEFT, RIGHT)))
    if t >= 0:
      slide(t)

def draw(i):
  r, c = divmod(i, 4)
  x, y = X0 + c * S, Y0 + r * S
  d.set_color(0, 0, 0)
  d.fill_rect(x, y, S, S)
  v = tiles[i]
  if v:
    d.set_color(*((57, 255, 122) if v == i + 1 else (40, 90, 160)))
    d.fill_rect(x + 2, y + 2, S - 4, S - 4)
    d.set_color(255, 255, 255)
    s = str(v)
    d.draw_text(x + S // 2 - len(s) * 4, y + S // 2 + 6, s)

d.set_color(0, 0, 0)
d.fill_rect(0, 0, 320, 240)
d.set_color(255, 255, 255)
d.draw_text(10, 18, "FIFTEEN")
for i in range(16):
  draw(i)
moves = 0
k = 0
while not solved() and k != CLEAR:
  k = get_key(1)
  t = target(k)
  if t >= 0:
    old = blank
    slide(t)
    draw(old)
    draw(t)
    moves += 1
    d.set_color(0, 0, 0)
    d.fill_rect(200, 0, 120, 24)
    d.set_color(255, 255, 255)
    d.draw_text(220, 18, "Moves: " + str(moves))
if solved():
  d.set_color(57, 255, 122)
  d.draw_text(80, 18, "SOLVED!")
  get_key(1)
