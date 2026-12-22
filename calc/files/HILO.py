# Playverse game: HILO (TI-84 Evo / Python)
# Higher or lower? One wrong guess ends it.
import random
NAMES = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"]
card = random.randint(1, 13)
streak = 0
print("HIGHER OR LOWER")
print("One wrong guess ends it")
while True:
  print()
  print("Card:", NAMES[card], "  streak:", streak)
  a = input("1 Higher 2 Lower? ").strip()
  if a not in ("1", "2"):
    continue
  nxt = random.randint(1, 13)
  print("Next card:", NAMES[nxt])
  if nxt == card:
    print("Same card, free pass")
  elif (a == "1") == (nxt > card):
    streak += 1
    print("Right!")
  else:
    print("Wrong! Final streak:", streak)
    break
  card = nxt
