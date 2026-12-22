// =====================================================
//  FORMULA LIST
//  To add one: put NAME.py in calc/formulas/ (NAME = 1-8 letters/numbers,
//  starting with a letter), then add an entry below.
// =====================================================
window.FORMULAS = [
  { name: "QUAD", what: "Quadratic formula", eq: "x = (-b ± √(b²-4ac)) / 2a",
    desc: "Solves ax²+bx+c=0. Shows the discriminant and both roots, including complex ones." },
  { name: "DISTMID", what: "Distance, midpoint & slope", eq: "d = √((x₂-x₁)²+(y₂-y₁)²)",
    desc: "Enter two points. Get the distance, the midpoint, the slope and the line through them." },
  { name: "PYTHAG", what: "Pythagorean theorem", eq: "a² + b² = c²",
    desc: "Enter two sides and 0 for the one you want. Finds the missing side." },
  { name: "AREA", what: "Area & perimeter", eq: "circle · rectangle · triangle · trapezoid",
    desc: "Pick a shape from the menu, enter its sizes, get the area (and perimeter where it applies)." },
  { name: "CIRCLE", what: "Circle equation", eq: "(x-h)² + (y-k)² = r²",
    desc: "Enter the center and one point on the circle. Get the radius and the equation." }
];
