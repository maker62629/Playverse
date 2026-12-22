# Playverse game: LIGHTS (TI-84 Evo / Python)
# Lights Out. Arrows move, enter flips a light and the 4 next to it. Clear quits.
import ti_draw as d
from ti_system import get_key
import random

UP, DOWN, LEFT, RIGHT, ENTER, CLEAR = 25, 34, 24, 26, 105, 45
N, S, X0, Y0 = 5, 36, 70, 26
grid = [[0] * N for _ in range(N)]

def flip(r, c):
  for i, j in ((r, c), (r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
    if 0 <= i < N and 0 <= j < N:
      grid[i][j] ^= 1

def cell(r, c, cursor=False):
  x, y = X0 + c * S, Y0 + r * S
  d.set_color(*((255, 255, 255) if cursor else (0, 0, 0)))
  d.fill_rect(x, y, S, S)
  d.set_color(*((255, 210, 60) if grid[r][c] else (30, 40, 55)))
  d.fill_rect(x + 3, y + 3, S - 6, S - 6)

def lit():
  return sum(sum(row) for row in grid)

while lit() == 0:
  for _ in range(random.randint(5, 10)):
    flip(random.randrange(N), random.randrange(N))

d.set_color(0, 0, 0)
d.fill_rect(0, 0, 320, 240)
d.set_color(255, 255, 255)
d.draw_text(10, 18, "LIGHTS OUT")
for r in range(N):
  for c in range(N):
    cell(r, c)
r = c = moves = 0
k = 0
while lit() and k != CLEAR:
  cell(r, c, True)
  k = get_key(1)
  cell(r, c)
  if k == UP and r > 0: r -= 1
  if k == DOWN and r < N - 1: r += 1
  if k == LEFT and c > 0: c -= 1
  if k == RIGHT and c < N - 1: c += 1
  if k == ENTER:
    flip(r, c)
    moves += 1
    for i in range(N):
      for j in range(N):
        cell(i, j)
  d.set_color(0, 0, 0)
  d.fill_rect(0, 212, 320, 28)
  d.set_color(255, 255, 255)
  d.draw_text(10, 230, "Moves: " + str(moves))
if not lit():
  d.set_color(57, 255, 122)
  d.draw_text(150, 18, "ALL OFF! YOU WIN")
  get_key(1)
