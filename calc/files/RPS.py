# Playverse game: RPS (TI-84 Evo / Python)
# Rock paper scissors. First to 3 wins.
import random
NAMES = ["", "ROCK", "PAPER", "SCISSORS"]
you = cpu = 0
print("ROCK PAPER SCISSORS")
print("First to 3 wins")
while you < 3 and cpu < 3:
  print()
  print("1 Rock 2 Paper 3 Scissors")
  p = input("Pick 1-3? ").strip()
  if p not in ("1", "2", "3"):
    print("Pick 1, 2 or 3")
    continue
  p = int(p)
  q = random.randint(1, 3)
  print("You:", NAMES[p], " CPU:", NAMES[q])
  if p == q:
    print("Tie round")
  elif (p - q) % 3 == 1:
    you += 1
    print("You win the round")
  else:
    cpu += 1
    print("CPU wins the round")
  print("Score: you", you, "- cpu", cpu)
print()
print("YOU WIN THE GAME!" if you == 3 else "CPU WINS THE GAME")
