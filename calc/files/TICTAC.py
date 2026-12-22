# Playverse game: TICTAC (TI-84 Evo / Python)
# You are X. Press 1-9 like the keypad (7 is top left). Clear quits.
import ti_draw as d
from ti_system import get_key
import random

KEYS = {72: 0, 73: 1, 74: 2, 82: 3, 83: 4, 84: 5, 92: 6, 93: 7, 94: 8}
LINES = [(0,1,2),(3,4,5),(6,7,8),(0,3,6),(1,4,7),(2,5,8),(0,4,8),(2,4,6)]
CLEAR = 45

def winner(b):
  for a, c, e in LINES:
    if b[a] and b[a] == b[c] == b[e]:
      return b[a]
  return ""

def cpu(b):
  for mark in ("O", "X"):
    for line in LINES:
      vals = [b[i] for i in line]
      if vals.count(mark) == 2 and vals.count("") == 1:
        return line[vals.index("")]
  if not b[4]:
    return 4
  return random.choice([i for i in range(9) if not b[i]])

def draw(b, msg):
  d.set_color(0, 0, 0)
  d.fill_rect(0, 0, 320, 240)
  d.set_color(43, 196, 255)
  for i in (1, 2):
    d.fill_rect(85 + i * 50, 30, 3, 150)
    d.fill_rect(85, 30 + i * 50, 150, 3)
  for i in range(9):
    x = 85 + (i % 3) * 50 + 20
    y = 30 + (i // 3) * 50 + 32
    if b[i] == "X":
      d.set_color(57, 255, 122)
      d.draw_text(x, y, "X")
    elif b[i] == "O":
      d.set_color(255, 60, 207)
      d.draw_text(x, y, "O")
    else:
      d.set_color(60, 80, 100)
      d.draw_text(x, y, str([7, 8, 9, 4, 5, 6, 1, 2, 3][i]))
  d.set_color(255, 255, 255)
  d.draw_text(10, 205, msg)

b = [""] * 9
msg = "Your turn (X)"
while True:
  draw(b, msg)
  if winner(b) or "" not in b:
    break
  k = get_key(1)
  if k == CLEAR:
    break
  if k in KEYS and not b[KEYS[k]]:
    b[KEYS[k]] = "X"
    if not winner(b) and "" in b:
      b[cpu(b)] = "O"
w = winner(b)
if w or "" not in b:
  msg = "YOU WIN!" if w == "X" else ("CPU WINS" if w == "O" else "TIE GAME")
  draw(b, msg + "  press any key")
  get_key(1)
