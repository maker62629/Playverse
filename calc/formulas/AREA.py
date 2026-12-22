# Playverse formula: AREA - area and perimeter of common shapes
from math import pi, sqrt
print("AREA")
print("1 Circle")
print("2 Rectangle")
print("3 Triangle")
print("4 Trapezoid")
s = input("Shape #? ")
if s == "1":
  r = float(input("radius? "))
  print("Area =", pi * r * r)
  print("Circ =", 2 * pi * r)
elif s == "2":
  l = float(input("length? "))
  w = float(input("width? "))
  print("Area =", l * w)
  print("Perim =", 2 * (l + w))
elif s == "3":
  b = float(input("base? "))
  h = float(input("height? "))
  print("Area =", b * h / 2)
elif s == "4":
  a = float(input("base 1? "))
  b = float(input("base 2? "))
  h = float(input("height? "))
  print("Area =", (a + b) * h / 2)
else:
  print("Pick 1 to 4")
