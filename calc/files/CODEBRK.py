# Playverse game: CODEBRK (TI-84 Evo / Python)
# Crack the 4 digit code. Digits are 1 to 6. 10 tries.
import random
code = [random.randint(1, 6) for _ in range(4)]
print("CODE BREAKER")
print("Digits 1 to 6, 10 tries")
print("R = right digit, right spot")
print("W = right digit, wrong spot")
tries = 0
right = 0
while tries < 10 and right < 4:
  g = input("Guess? ").strip()
  if len(g) != 4 or any(ch not in "123456" for ch in g):
    print("Use 4 digits, 1 to 6")
    continue
  guess = [int(ch) for ch in g]
  tries += 1
  right = sum(a == b for a, b in zip(code, guess))
  common = sum(min(code.count(n), guess.count(n)) for n in range(1, 7))
  print(g, " R" + str(right), " W" + str(common - right))
if right == 4:
  print("YOU CRACKED IT in", tries, "tries!")
else:
  print("Out of tries. The code was", "".join(str(n) for n in code))
