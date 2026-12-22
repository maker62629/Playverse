# Playverse game: MATHQUIZ (TI-84 Evo / Python)
# 10 quick math questions.
import random
score = 0
print("MATH QUIZ")
print("10 questions: + - *")
for q in range(1, 11):
  op = random.choice("+-*")
  a = random.randint(2, 12)
  b = random.randint(2, 12)
  if op == "-" and a < b:
    a, b = b, a
  ans = a + b if op == "+" else (a - b if op == "-" else a * b)
  print()
  print("Q" + str(q) + ":", a, op, b, "=")
  try:
    x = int(input("Answer? "))
  except ValueError:
    x = None
  if x == ans:
    score += 1
    print("Right!")
  else:
    print("Nope, it was", ans)
print()
print("You got", score, "out of 10")
