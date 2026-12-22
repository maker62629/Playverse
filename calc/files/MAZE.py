# Playverse game: MAZE (TI-84 Evo / Python)
# Arrows move. Get to the green exit. Clear quits.
import ti_draw as d
from ti_system import get_key
import random

UP, DOWN, LEFT, RIGHT, CLEAR = 25, 34, 24, 26, 45
W, H, S, X0, Y0 = 25, 9, 12, 10, 40
MAZES = [
  "++++++++++++++++++++++++++ +                   + ++ + +++++++++++ +++++ + ++ +     +       +   + + ++ + +++++ +++++++ + + + ++ + +     +   +   + + + ++ +++ +++++ + + +++ + + ++     +     +     +    E++++++++++++++++++++++++++",
  "++++++++++++++++++++++++++   +         +   +     ++++ +++ +++++ + + + +++ ++ +     + +   + + +   + ++ +++++++ + +++ + + +++ ++ +   +   +     + + +   ++ + + + + +++++++ +++ + ++   +   +             +E++++++++++++++++++++++++++",
  "++++++++++++++++++++++++++ +     +               ++ + +++ + +++++++ +++++ ++   + + + +     +   +   ++++++ + + + +++ +++++ + ++ +   + + +   +   +   + ++ + + + +++++ +++ + +++ ++   +         +     +  E++++++++++++++++++++++++++",
  "++++++++++++++++++++++++++   +               +   ++++ +++ +++++ +++++ +++ ++ +   + +   +     + +   ++ +++ +++ + + +++ + + + ++     +   + + +   +   + ++ +++++ +++ +++ +++++++ ++       +       +      E++++++++++++++++++++++++++",
  "++++++++++++++++++++++++++     +                 ++++++ + +++++++ +++++++ ++     +       + +     + ++ +++++++++++++ + +++++ ++ +   +       + +       ++ + + + +++++ + + ++++++++   +   +       +      E++++++++++++++++++++++++++"
]
m = random.choice(MAZES)
def at(x, y):
  return m[y * W + x]
def tile(x, y, col):
  d.set_color(*col)
  d.fill_rect(X0 + x * S, Y0 + y * S, S, S)
d.set_color(0, 0, 0)
d.fill_rect(0, 0, 320, 240)
for y in range(H):
  for x in range(W):
    ch = at(x, y)
    tile(x, y, (43, 196, 255) if ch == "+" else ((57, 255, 122) if ch == "E" else (0, 0, 0)))
px, py, moves = 1, 1, 0
d.set_color(255, 255, 255)
d.draw_text(10, 25, "MAZE  reach the green exit")
while at(px, py) != "E":
  tile(px, py, (255, 60, 207))
  k = get_key(1)
  if k == CLEAR:
    break
  nx = px + (k == RIGHT) - (k == LEFT)
  ny = py + (k == DOWN) - (k == UP)
  if at(nx, ny) != "+" and (nx, ny) != (px, py):
    tile(px, py, (0, 0, 0))
    px, py = nx, ny
    moves += 1
if at(px, py) == "E":
  d.set_color(255, 255, 255)
  d.draw_text(10, 175, "YOU ESCAPED in " + str(moves) + " moves!")
  d.draw_text(10, 195, "press any key")
  get_key(1)
