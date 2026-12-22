# Playverse game: SNAKE (TI-84 Evo / Python)
# Arrows move, clear quits. Eat the red squares to grow.
import ti_draw as d
from ti_system import get_key
import random, time

W, H, S, TOP = 32, 18, 10, 26
UP, DOWN, LEFT, RIGHT, CLEAR, ENTER = 25, 34, 24, 26, 45, 105
MOVES = {UP: (0, -1), DOWN: (0, 1), LEFT: (-1, 0), RIGHT: (1, 0)}

def box(x, y, c):
  d.set_color(*c)
  d.fill_rect(x * S, TOP + y * S, S, S)

def header(score):
  d.set_color(0, 0, 0)
  d.fill_rect(0, 0, 320, TOP)
  d.set_color(57, 255, 122)
  d.draw_text(4, 20, "SNAKE   score " + str(score))

def play():
  d.set_color(0, 0, 0)
  d.fill_rect(0, 0, 320, 240)
  d.set_color(20, 40, 60)
  d.fill_rect(0, TOP, W * S, H * S)
  snake = [(5, 9), (4, 9), (3, 9)]
  for p in snake:
    box(p[0], p[1], (57, 255, 122))
  dx, dy = 1, 0
  score = 0
  header(score)
  food = None
  while food is None or food in snake:
    food = (random.randint(0, W - 1), random.randint(0, H - 1))
  box(food[0], food[1], (255, 60, 60))
  last = time.monotonic()
  while True:
    k = get_key(0)
    if k == CLEAR:
      return score
    if k in MOVES:
      nx, ny = MOVES[k]
      if (nx, ny) != (-dx, -dy):
        dx, dy = nx, ny
    if time.monotonic() - last < max(0.06, 0.16 - score * 0.004):
      continue
    last = time.monotonic()
    head = (snake[0][0] + dx, snake[0][1] + dy)
    if not (0 <= head[0] < W and 0 <= head[1] < H) or head in snake[:-1]:
      return score
    snake.insert(0, head)
    box(head[0], head[1], (57, 255, 122))
    if head == food:
      score += 1
      header(score)
      while food in snake:
        food = (random.randint(0, W - 1), random.randint(0, H - 1))
      box(food[0], food[1], (255, 60, 60))
    else:
      t = snake.pop()
      if t != head:
        box(t[0], t[1], (20, 40, 60))

while True:
  s = play()
  d.set_color(0, 0, 0)
  d.fill_rect(60, 80, 200, 70)
  d.set_color(255, 255, 255)
  d.draw_text(110, 105, "GAME OVER")
  d.draw_text(100, 125, "score " + str(s))
  d.draw_text(70, 145, "enter=again clear=quit")
  k = 0
  while k not in (ENTER, CLEAR):
    k = get_key(1)
  if k == CLEAR:
    break
