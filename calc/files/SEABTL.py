# Playverse game: SEABTL (TI-84 Evo / Python)
# Sea Battle. 3 ships (sizes 3, 2, 2) hide in the sea. Sink them in 20 shots.
# Arrows aim, enter fires, clear quits.
import ti_draw as d
from ti_system import get_key
import random

UP, DOWN, LEFT, RIGHT, ENTER, CLEAR = 25, 34, 24, 26, 105, 45
N, S, X0, Y0, SHOTS = 6, 30, 70, 30, 20
ship = [[False] * N for _ in range(N)]
shot = [[False] * N for _ in range(N)]
for size in (3, 2, 2):
  while True:
    down = random.randint(0, 1)
    r = random.randint(0, N - 1 - (size - 1) * down)
    c = random.randint(0, N - 1 - (size - 1) * (1 - down))
    spots = [(r + i * down, c + i * (1 - down)) for i in range(size)]
    if not any(ship[i][j] for i, j in spots):
      for i, j in spots:
        ship[i][j] = True
      break

def cell(r, c, cursor=False, reveal=False):
  x, y = X0 + c * S, Y0 + r * S
  d.set_color(*((255, 255, 255) if cursor else (0, 0, 0)))
  d.fill_rect(x, y, S, S)
  if shot[r][c]:
    col = (255, 70, 70) if ship[r][c] else (90, 140, 200)
  elif reveal and ship[r][c]:
    col = (150, 150, 150)
  else:
    col = (20, 50, 100)
  d.set_color(*col)
  d.fill_rect(x + 2, y + 2, S - 4, S - 4)

def status(hits, left):
  d.set_color(0, 0, 0)
  d.fill_rect(0, 0, 320, 24)
  d.set_color(255, 255, 255)
  d.draw_text(10, 18, "SEA BATTLE  Hits: " + str(hits) + "/7  Shots: " + str(left))

d.set_color(0, 0, 0)
d.fill_rect(0, 0, 320, 240)
for r in range(N):
  for c in range(N):
    cell(r, c)
r = c = hits = used = k = 0
status(0, SHOTS)
while hits < 7 and used < SHOTS and k != CLEAR:
  cell(r, c, True)
  k = get_key(1)
  cell(r, c)
  if k == UP and r > 0: r -= 1
  if k == DOWN and r < N - 1: r += 1
  if k == LEFT and c > 0: c -= 1
  if k == RIGHT and c < N - 1: c += 1
  if k == ENTER and not shot[r][c]:
    shot[r][c] = True
    used += 1
    hits += ship[r][c]
    cell(r, c)
    status(hits, SHOTS - used)
if k != CLEAR:
  for i in range(N):
    for j in range(N):
      cell(i, j, reveal=True)
  d.set_color(255, 255, 255)
  d.draw_text(10, 232, ("ALL SHIPS SUNK! YOU WIN" if hits == 7 else "OUT OF SHOTS") + "  press any key")
  get_key(1)
