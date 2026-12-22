# Playverse game: PIG (TI-84 Evo / Python)
# First to 50 wins. Roll as much as you like, but a 1 loses your points for that turn.
import random
GOAL = 50
you = cpu = 0
print("PIG - first to", GOAL)
print("A 1 loses your turn points")
while you < GOAL and cpu < GOAL:
  print()
  print("You:", you, " CPU:", cpu)
  turn = 0
  while True:
    a = input("1 Roll 2 Hold? ").strip()
    if a == "2":
      break
    if a != "1":
      continue
    roll = random.randint(1, 6)
    if roll == 1:
      print("Rolled a 1! Turn over")
      turn = 0
      break
    turn += roll
    print("Rolled", roll, " turn points:", turn)
    if you + turn >= GOAL:
      break
  you += turn
  if you >= GOAL:
    break
  turn = 0
  while turn < 20 and cpu + turn < GOAL:
    roll = random.randint(1, 6)
    if roll == 1:
      print("CPU rolled a 1!")
      turn = 0
      break
    turn += roll
    print("CPU rolled", roll)
  cpu += turn
  print("CPU banks", turn)
print()
print("YOU WIN!" if you >= GOAL else "THE CPU WINS")
print("You:", you, " CPU:", cpu)
