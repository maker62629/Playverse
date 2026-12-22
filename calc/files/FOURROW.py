# Playverse game: FOURROW (TI-84 Evo / Python)
# Four in a row against the calculator. Left/right pick a column, enter drops. Clear quits.
import ti_draw as d
from ti_system import get_key
import random

LEFT, RIGHT, ENTER, CLEAR = 24, 26, 105, 45
ROWS, COLS, S, X0, Y0 = 6, 7, 30, 55, 40
board = [[0] * COLS for _ in range(ROWS)]
COLORS = {0: (20, 30, 45), 1: (255, 210, 60), 2: (255, 70, 70)}

def drop_row(c):
  for r in range(ROWS - 1, -1, -1):
    if board[r][c] == 0:
      return r
  return -1

def wins(r, c, p):
  for dr, dc in ((0, 1), (1, 0), (1, 1), (1, -1)):
    n = 1
    for s in (-1, 1):
      i, j = r + s * dr, c + s * dc
      while 0 <= i < ROWS and 0 <= j < COLS and board[i][j] == p:
        n += 1
        i += s * dr
        j += s * dc
    if n >= 4:
      return True
  return False

def cpu_move():
  for p in (2, 1):
    for c in range(COLS):
      r = drop_row(c)
      if r >= 0:
        board[r][c] = p
        hit = wins(r, c, p)
        board[r][c] = 0
        if hit:
          return c
  while True:
    c = random.randint(0, 3) + random.randint(0, 3)
    if drop_row(c) >= 0:
      return c

def cell(r, c):
  d.set_color(*COLORS[board[r][c]])
  d.fill_rect(X0 + c * S + 3, Y0 + r * S + 3, S - 6, S - 6)

def arrow(c, on):
  d.set_color(*((255, 210, 60) if on else (0, 0, 0)))
  d.fill_rect(X0 + c * S + 8, Y0 - 16, S - 16, 10)

def message(text):
  d.set_color(0, 0, 0)
  d.fill_rect(0, 222, 320, 18)
  d.set_color(255, 255, 255)
  d.draw_text(10, 236, text)

d.set_color(0, 0, 0)
d.fill_rect(0, 0, 320, 240)
d.set_color(30, 70, 160)
d.fill_rect(X0 - 4, Y0 - 4, COLS * S + 8, ROWS * S + 8)
for r in range(ROWS):
  for c in range(COLS):
    cell(r, c)
message("You are yellow. Get 4 in a row!")
col, winner, moves, k = 3, 0, 0, 0
while not winner and moves < ROWS * COLS and k != CLEAR:
  arrow(col, True)
  k = get_key(1)
  arrow(col, False)
  if k == LEFT and col > 0: col -= 1
  if k == RIGHT and col < COLS - 1: col += 1
  if k == ENTER and drop_row(col) >= 0:
    for p in (1, 2):
      if winner or moves == ROWS * COLS:
        break
      c = col if p == 1 else cpu_move()
      r = drop_row(c)
      board[r][c] = p
      cell(r, c)
      moves += 1
      if wins(r, c, p):
        winner = p
if k != CLEAR:
  message({1: "YOU WIN!", 2: "THE CALCULATOR WINS"}.get(winner, "IT'S A DRAW") + "  press any key")
  get_key(1)
