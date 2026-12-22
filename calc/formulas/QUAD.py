# Playverse formula: QUAD - quadratic formula
# Solves ax^2 + bx + c = 0
from math import sqrt
print("QUADRATIC")
print("ax^2+bx+c=0")
a = float(input("a? "))
b = float(input("b? "))
c = float(input("c? "))
if a == 0:
  if b == 0:
    print("No x term")
  else:
    print("x =", -c / b)
else:
  d = b * b - 4 * a * c
  print("Discrim =", d)
  if d > 0:
    print("x1 =", (-b + sqrt(d)) / (2 * a))
    print("x2 =", (-b - sqrt(d)) / (2 * a))
  elif d == 0:
    print("x =", -b / (2 * a))
  else:
    re = -b / (2 * a)
    im = sqrt(-d) / (2 * a)
    print("x1 =", re, "+", abs(im), "i")
    print("x2 =", re, "-", abs(im), "i")
