# Playverse formula: CIRCLE - equation of a circle from center and a point
from math import sqrt
print("CIRCLE EQUATION")
h = float(input("center x? "))
k = float(input("center y? "))
x = float(input("point x? "))
y = float(input("point y? "))
r2 = (x - h) ** 2 + (y - k) ** 2
print("r =", sqrt(r2))
print("(x-", h, ")^2+(y-", k, ")^2 =", r2)
