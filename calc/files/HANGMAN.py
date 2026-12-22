# Playverse game: HANGMAN (TI-84 Evo / Python)
import random
WORDS = ["APPLE", "BEACH", "CHAIR", "DANCE", "EAGLE", "FLAME", "GRAPE",
         "HOUSE", "JUICE", "KNIFE", "LEMON", "MANGO", "NIGHT", "OCEAN",
         "PIANO", "QUEEN", "RIVER", "STONE", "TIGER", "WATER"]
word = random.choice(WORDS)
used = ""
lives = 6
print("HANGMAN")
print("Guess the word")
while lives > 0:
  shown = "".join(c if c in used else "-" for c in word)
  if shown == word:
    break
  print()
  print("Word:", shown)
  print("Lives:", lives, " Used:", used)
  g = input("Letter? ").strip().upper()[:1]
  if not g or not g.isalpha():
    print("Type a letter")
    continue
  if g in used:
    print("Already used", g)
    continue
  used += g
  if g in word:
    print("Yes!")
  else:
    lives -= 1
    print("No", g)
print()
if lives > 0:
  print("YOU GOT IT:", word)
else:
  print("OUT OF LIVES")
  print("The word was", word)
