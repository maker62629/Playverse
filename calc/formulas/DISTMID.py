# Playverse formula: DISTMID - distance, midpoint and slope of two points
from math import sqrt
print("TWO POINTS")
x1 = float(input("x1? "))
y1 = float(input("y1? "))
x2 = float(input("x2? "))
y2 = float(input("y2? "))
print("Dist =", sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2))
print("Mid = (", (x1 + x2) / 2, ",", (y1 + y2) / 2, ")")
if x2 == x1:
  print("Slope = undefined")
  print("Line: x =", x1)
else:
  m = (y2 - y1) / (x2 - x1)
  print("Slope =", m)
  print("y =", m, "x +", y1 - m * x1)
