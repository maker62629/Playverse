# Playverse game: NIM (TI-84 Evo / Python)
# Take 1, 2 or 3 sticks. Whoever takes the last stick loses.
import random
sticks = random.randint(15, 25)
print("NIM - take 1, 2 or 3 sticks")
print("Whoever takes the last one loses")
loser = ""
while sticks > 0:
  print()
  print("I" * sticks, "(" + str(sticks) + ")")
  a = input("Take 1-3? ").strip()
  if a not in ("1", "2", "3") or int(a) > sticks:
    print("Take 1, 2 or 3 (no more than are left)")
    continue
  sticks -= int(a)
  if sticks == 0:
    loser = "you"
    break
  take = (sticks - 1) % 4 or random.randint(1, min(3, sticks))
  sticks -= take
  print("CPU takes", take)
  if sticks == 0:
    loser = "cpu"
print()
print("You took the last stick. The calculator wins" if loser == "you" else "The calculator took the last stick. YOU WIN!")
