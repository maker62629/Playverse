# Playverse test game: GUESS (TI-84 Evo / Python)
import random
print("PLAYVERSE GUESS")
print("1 to 100")
n = random.randint(1, 100)
t = 0
g = 0
while g != n:
  try:
    g = int(input("Guess? "))
  except ValueError:
    print("Numbers only")
    continue
  t += 1
  if g < n:
    print("Higher")
  elif g > n:
    print("Lower")
print("You got it!")
print("Tries:", t)
