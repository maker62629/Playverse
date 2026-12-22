# Playverse game: SLOTS (TI-84 Evo / Python)
# Each spin costs 10. Three 7s pay 100, any other three pay 40, any pair pays 15.
import random
SYMBOLS = "7OX+="
coins = 100
print("SLOTS - you have 100 coins")
print("777 pays 100, 3 alike 40, pair 15")
while coins >= 10:
  a = input("Enter spins, 0 quits: ").strip()
  if a == "0":
    break
  coins -= 10
  reels = [random.choice(SYMBOLS) for _ in range(3)]
  print("[ " + " | ".join(reels) + " ]")
  win = 0
  if reels[0] == reels[1] == reels[2]:
    win = 100 if reels[0] == "7" else 40
  elif len(set(reels)) == 2:
    win = 15
  coins += win
  print(("You win " + str(win)) if win else "No luck", " coins:", coins)
if coins < 10:
  print("Out of coins!")
print("You left with", coins, "coins")
