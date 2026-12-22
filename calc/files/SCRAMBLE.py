# Playverse game: SCRAMBLE (TI-84 Evo / Python)
# Unscramble 5 words. 2 tries each.
import random
WORDS = ["PLANET", "GUITAR", "ORANGE", "PENCIL", "SCHOOL", "RABBIT", "CASTLE",
         "DRAGON", "JUNGLE", "ROCKET", "WINTER", "PUZZLE", "CANDLE", "FLOWER",
         "MONKEY", "SILVER", "BUTTON", "GARDEN", "TURTLE", "WIZARD", "PIRATE",
         "COOKIE", "HAMMER", "ISLAND", "BRIDGE"]
score = 0
print("WORD SCRAMBLE - 5 words")
for n in range(1, 6):
  word = random.choice(WORDS)
  mixed = word
  while mixed == word:
    letters = list(word)
    for i in range(len(letters) - 1, 0, -1):
      j = random.randint(0, i)
      letters[i], letters[j] = letters[j], letters[i]
    mixed = "".join(letters)
  print()
  print("Word", n, "of 5:", mixed)
  for t in range(2):
    if input("Guess? ").strip().upper() == word:
      print("Correct!")
      score += 1
      break
    print("Nope")
  else:
    print("It was", word)
print()
print("You got", score, "out of 5")
