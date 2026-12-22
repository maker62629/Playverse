# Playverse game: MINES (TI-84 Evo / Python)
# Arrows move, enter digs, 2nd flags, clear quits. 10 mines on a 9x9 board.
import ti_draw as d
from ti_system import get_key
import random

UP, DOWN, LEFT, RIGHT, ENTER, SECOND, CLEAR = 25, 34, 24, 26, 105, 21, 45
N, MINES, S, X0, Y0 = 9, 10, 20, 70, 14
mine = [[False] * N for _ in range(N)]
state = [[0] * N for _ in range(N)]  # 0 hidden, 1 open, 2 flag
for _ in range(MINES):
  r, c = random.randrange(N), random.randrange(N)
  while mine[r][c]:
    r, c = random.randrange(N), random.randrange(N)
  mine[r][c] = True

def count(r, c):
  return sum(mine[i][j] for i in range(max(0, r - 1), min(N, r + 2))
             for j in range(max(0, c - 1), min(N, c + 2)))

def cell(r, c, cursor=False):
  x, y = X0 + c * S, Y0 + r * S
  d.set_color(*((255, 255, 255) if cursor else (0, 0, 0)))
  d.fill_rect(x, y, S, S)
  st = state[r][c]
  d.set_color(*((40, 60, 80) if st == 0 else (10, 20, 30)) if st != 2 else (255, 200, 40))
  d.fill_rect(x + 2, y + 2, S - 4, S - 4)
  if st == 1:
    n = count(r, c)
    if mine[r][c]:
      d.set_color(255, 60, 60)
      d.draw_text(x + 6, y + 16, "*")
    elif n:
      d.set_color(57, 255, 122)
      d.draw_text(x + 6, y + 16, str(n))

def dig(r, c):
  todo = [(r, c)]
  opened = 0
  while todo:
    r, c = todo.pop()
    if state[r][c] != 0:
      continue
    state[r][c] = 1
    opened += 1
    cell(r, c)
    if count(r, c) == 0:
      for i in range(max(0, r - 1), min(N, r + 2)):
        for j in range(max(0, c - 1), min(N, c + 2)):
          if state[i][j] == 0:
            todo.append((i, j))
  return opened

d.set_color(0, 0, 0)
d.fill_rect(0, 0, 320, 240)
for r in range(N):
  for c in range(N):
    cell(r, c)
r = c = 0
opened = 0
result = ""
while not result:
  cell(r, c, True)
  k = get_key(1)
  cell(r, c)
  if k == CLEAR:
    break
  if k == UP and r > 0: r -= 1
  if k == DOWN and r < N - 1: r += 1
  if k == LEFT and c > 0: c -= 1
  if k == RIGHT and c < N - 1: c += 1
  if k == SECOND and state[r][c] != 1:
    state[r][c] = 2 - state[r][c]
  if k == ENTER and state[r][c] == 0:
    if mine[r][c]:
      result = "BOOM! GAME OVER"
    else:
      opened += dig(r, c)
      if opened == N * N - MINES:
        result = "YOU CLEARED IT!"
if result:
  for i in range(N):
    for j in range(N):
      if mine[i][j]:
        state[i][j] = 1
        cell(i, j)
  d.set_color(255, 255, 255)
  d.draw_text(10, 208, result + "  press any key")
  get_key(1)
