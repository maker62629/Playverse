# Playverse game: DODGE (TI-84 Evo / Python)
# Left/right move. Dodge the falling blocks. Clear quits.
import ti_draw as d
from ti_system import get_key
import random, time

LEFT, RIGHT, CLEAR, ENTER = 24, 26, 45, 105
BG = (0, 0, 0)

def rect(x, y, w, h, c):
  d.set_color(*c)
  d.fill_rect(int(x), int(y), w, h)

def play():
  rect(0, 0, 320, 240, BG)
  px = 150
  blocks = []
  score = 0
  speed = 3.0
  last = time.monotonic()
  spawn = 0
  while True:
    k = get_key(0)
    if k == CLEAR:
      return score
    old = px
    if k == LEFT:
      px = max(0, px - 14)
    if k == RIGHT:
      px = min(300, px + 14)
    if old != px:
      rect(old, 190, 20, 10, BG)
    rect(px, 190, 20, 10, (43, 196, 255))
    if time.monotonic() - last < 0.03:
      continue
    last = time.monotonic()
    spawn -= 1
    if spawn <= 0:
      blocks.append([random.randint(0, 300), 24.0])
      spawn = max(6, 18 - score // 4)
    for b in blocks[:]:
      rect(b[0], b[1], 20, 12, BG)
      b[1] += speed
      if b[1] > 200:
        blocks.remove(b)
        score += 1
        speed = min(9, 3 + score * 0.12)
        continue
      if b[1] + 12 >= 190 and b[0] < px + 20 and b[0] + 20 > px:
        return score
      rect(b[0], b[1], 20, 12, (255, 60, 60))
    rect(0, 0, 320, 22, BG)
    d.set_color(57, 255, 122)
    d.draw_text(4, 18, "DODGE   dodged " + str(score))

while True:
  s = play()
  rect(60, 80, 200, 70, BG)
  d.set_color(255, 255, 255)
  d.draw_text(110, 105, "GAME OVER")
  d.draw_text(95, 125, "dodged " + str(s))
  d.draw_text(70, 145, "enter=again clear=quit")
  k = 0
  while k not in (ENTER, CLEAR):
    k = get_key(1)
  if k == CLEAR:
    break
