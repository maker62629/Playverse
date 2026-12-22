# Playverse game: REACT (TI-84 Evo / Python)
# Wait for GO, then press any key as fast as you can. 5 rounds. Lower is better.
import ti_draw as d
from ti_system import get_key
import random, time

def screen(color, text, sub=""):
  d.set_color(*color)
  d.fill_rect(0, 0, 320, 240)
  d.set_color(255, 255, 255)
  d.draw_text(160 - len(text) * 4, 120, text)
  d.draw_text(160 - len(sub) * 4, 150, sub)

total = 0
for rnd in range(1, 6):
  screen((40, 40, 60), "Round " + str(rnd), "wait for GO...")
  while get_key(0):
    pass
  wait = time.monotonic() + random.uniform(1.5, 4.0)
  early = False
  while time.monotonic() < wait:
    if get_key(0):
      early = True
      break
  if early:
    screen((160, 40, 40), "TOO SOON!", "+500 ms")
    total += 500
  else:
    screen((20, 150, 60), "GO!")
    t0 = time.monotonic()
    while not get_key(0):
      pass
    ms = int((time.monotonic() - t0) * 1000)
    total += ms
    screen((40, 40, 60), str(ms) + " ms")
  time.sleep(1.2)
screen((40, 40, 60), "Average: " + str(total // 5) + " ms", "press any key")
get_key(1)
