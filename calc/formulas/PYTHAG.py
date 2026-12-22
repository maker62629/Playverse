# Playverse formula: PYTHAG - Pythagorean theorem
# Enter 0 for the side you want to find.
from math import sqrt
print("PYTHAGOREAN")
print("Enter 0 for unknown")
a = float(input("leg a? "))
b = float(input("leg b? "))
c = float(input("hyp c? "))
if c == 0:
  print("c =", sqrt(a * a + b * b))
elif a == 0 and c > b:
  print("a =", sqrt(c * c - b * b))
elif b == 0 and c > a:
  print("b =", sqrt(c * c - a * a))
else:
  print("Check your numbers")
