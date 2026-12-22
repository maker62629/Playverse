# Playverse game: MEMORY (TI-84 Evo / Python)
# Find all 8 pairs. Arrows move, enter flips a card. Clear quits.
import ti_draw as d
from ti_system import get_key
import random

UP, DOWN, LEFT, RIGHT, ENTER, CLEAR = 25, 34, 24, 26, 105, 45
S, X0, Y0 = 46, 68, 26
cards = [i // 2 for i in range(16)]
for i in range(15, 0, -1):
  j = random.randint(0, i)
  cards[i], cards[j] = cards[j], cards[i]
shown = [False] * 16
LETTERS = "ABCDEFGH"
COLORS = [(255, 80, 80), (255, 170, 50), (255, 230, 60), (60, 220, 90),
          (60, 200, 255), (90, 110, 255), (200, 90, 255), (255, 110, 200)]

def cell(i, face=False, cursor=False):
  r, c = divmod(i, 4)
  x, y = X0 + c * S, Y0 + r * S
  d.set_color(*((255, 255, 255) if cursor else (0, 0, 0)))
  d.fill_rect(x, y, S, S)
  if face or shown[i]:
    d.set_color(*COLORS[cards[i]])
    d.fill_rect(x + 3, y + 3, S - 6, S - 6)
    d.set_color(0, 0, 0)
    d.draw_text(x + S // 2 - 4, y + S // 2 + 6, LETTERS[cards[i]])
  else:
    d.set_color(40, 60, 90)
    d.fill_rect(x + 3, y + 3, S - 6, S - 6)
    d.set_color(120, 150, 190)
    d.draw_text(x + S // 2 - 4, y + S // 2 + 6, "?")

def status(text):
  d.set_color(0, 0, 0)
  d.fill_rect(0, 0, 320, 22)
  d.set_color(255, 255, 255)
  d.draw_text(10, 18, text)

d.set_color(0, 0, 0)
d.fill_rect(0, 0, 320, 240)
for i in range(16):
  cell(i)
status("MEMORY MATCH   Moves: 0")
pos, first, pairs, moves, k = 0, -1, 0, 0, 0
while pairs < 8 and k != CLEAR:
  cell(pos, pos == first, True)
  k = get_key(1)
  cell(pos, pos == first)
  r, c = divmod(pos, 4)
  if k == UP and r > 0: pos -= 4
  if k == DOWN and r < 3: pos += 4
  if k == LEFT and c > 0: pos -= 1
  if k == RIGHT and c < 3: pos += 1
  if k == ENTER and not shown[pos] and pos != first:
    cell(pos, True)
    if first < 0:
      first = pos
    else:
      moves += 1
      if cards[pos] == cards[first]:
        shown[pos] = shown[first] = True
        pairs += 1
        status("MEMORY MATCH   Moves: " + str(moves))
      else:
        status("No match. Press a key")
        get_key(1)
        status("MEMORY MATCH   Moves: " + str(moves))
        cell(pos)
        cell(first)
      first = -1
if pairs == 8:
  status("ALL PAIRS FOUND in " + str(moves) + " moves!")
  get_key(1)
